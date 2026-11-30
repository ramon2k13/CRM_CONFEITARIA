import asyncio
import hmac
import os
import logging
from collections import defaultdict
from contextlib import suppress
from datetime import datetime, timezone, timedelta, date
from typing import Optional, List

import httpx
from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request, Response, UploadFile, File, Form, Query, BackgroundTasks
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

from core import (db, client, logger, new_id, now_iso, today_br, get_current_user, require_owner, init_storage,
                  put_object, get_object, send_email, PLANS, BR_TZ, DEFAULT_TEMPLATE, APP_NAME, REMINDER_OFFSETS)
from engine import (generate_for_event, clear_open_reminders, run_engine, next_occurrence, daily_job,
                    build_digest_items, digest_html, notify_tenant)
from seed import ensure_demo_tenant, seed_tenant

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

INDEXES = {
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True), IndexModel([("email", ASCENDING)], name="email")],
    "user_sessions": [IndexModel([("session_token", ASCENDING)], name="token", unique=True)],
    "tenants": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "invites": [IndexModel([("email", ASCENDING)], name="email")],
    "customers": [IndexModel([("tenant_id", ASCENDING), ("id", ASCENDING)], name="t_id"), IndexModel([("tenant_id", ASCENDING), ("name", ASCENDING)], name="t_name")],
    "events": [IndexModel([("tenant_id", ASCENDING), ("customer_id", ASCENDING)], name="t_cust"), IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "orders": [IndexModel([("tenant_id", ASCENDING), ("order_date", DESCENDING)], name="t_date"), IndexModel([("tenant_id", ASCENDING), ("customer_id", ASCENDING)], name="t_cust")],
    "files": [IndexModel([("tenant_id", ASCENDING), ("order_id", ASCENDING)], name="t_order")],
    "reminders": [IndexModel([("event_id", ASCENDING), ("occurrence_date", ASCENDING), ("offset_days", ASCENDING)], name="uniq_rem", unique=True),
                  IndexModel([("tenant_id", ASCENDING), ("reminder_date", ASCENDING)], name="t_date")],
    "notifications": [IndexModel([("tenant_id", ASCENDING), ("created_at", DESCENDING)], name="t_created")],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run_id", unique=True)],
}


async def ensure_indexes():
    for coll, models in INDEXES.items():
        for m in models:
            try:
                await db[coll].create_indexes([m])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", coll, m.document["name"], exc)


app = FastAPI(title="Doce Recall API")
api = APIRouter(prefix="/api")

EVENT_TYPES = ["aniversario_infantil", "aniversario_adulto", "casamento", "bodas", "cha_de_bebe", "formatura", "corporativo", "outro"]


# ---------- Models ----------
class SessionIn(BaseModel):
    session_id: str


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = ""
    whatsapp: str = ""
    instagram: str = ""
    email: str = ""
    address: str = ""
    notes: str = ""


class EventIn(BaseModel):
    customer_id: str
    event_name: str = Field(min_length=1, max_length=120)
    event_type: str = "outro"
    event_date: date
    recurring: bool = True
    reminder_schedule: List[int] = Field(default_factory=lambda: list(REMINDER_OFFSETS))


class OrderIn(BaseModel):
    customer_id: str
    event_id: Optional[str] = None
    order_date: date
    delivery_date: Optional[date] = None
    total_value: float = Field(ge=0)
    product_category: str = "Outros"
    theme: str = ""
    description: str = ""
    notes: str = ""


class SnoozeIn(BaseModel):
    days: int = Field(default=3, ge=1, le=30)


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


class TenantIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    subtitle: str = ""
    instagram: str = ""
    message_template: str = Field(min_length=1, max_length=1500)


class InviteIn(BaseModel):
    email: str
    role: str = "staff"


class PlanIn(BaseModel):
    plan: str

class AccessRequestIn(BaseModel):
    name: str
    email: str
    whatsapp: str = ""
    business_name: str
    instagram: str = ""

  

# ---------- Helpers ----------
def tq(user, **extra):
    return {"tenant_id": user["tenant_id"], **extra}


async def get_owned(coll: str, user: dict, _id: str) -> dict:
    doc = await db[coll].find_one(tq(user, id=_id), {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Registro não encontrado")
    return doc


def br_date(iso: str) -> str:
    if len(iso) <= 10:
        return iso
    return datetime.fromisoformat(iso).astimezone(BR_TZ).date().isoformat()


def file_out(f: dict) -> dict:
    return {"id": f["id"], "order_id": f["order_id"], "kind": f.get("kind", "cake"), "created_at": f["created_at"],
            "file_url": f["file_url"] or f"/api/files/{f['id']}", "external": bool(f.get("file_url"))}


async def order_stats(tenant_id: str) -> dict:
    stats = defaultdict(lambda: {"total_orders": 0, "total_revenue": 0.0, "last_purchase": None})
    async for o in db.orders.find({"tenant_id": tenant_id}, {"_id": 0, "customer_id": 1, "total_value": 1, "order_date": 1}):
        s = stats[o["customer_id"]]
        s["total_orders"] += 1
        s["total_revenue"] += o.get("total_value", 0)
        if not s["last_purchase"] or o["order_date"] > s["last_purchase"]:
            s["last_purchase"] = o["order_date"]
    return stats


async def upcoming_events(tenant_id: str, days: int = 60, customer_id: str | None = None):
    today = today_br()
    q = {"tenant_id": tenant_id}
    if customer_id:
        q["customer_id"] = customer_id
    archived = {c["id"] async for c in db.customers.find({"tenant_id": tenant_id, "archived": True}, {"_id": 0, "id": 1})}
    evs = await db.events.find(q, {"_id": 0}).to_list(5000)
    cus = {c["id"]: c async for c in db.customers.find({"tenant_id": tenant_id}, {"_id": 0, "id": 1, "name": 1, "whatsapp": 1, "phone": 1})}
    out = []
    for e in evs:
        if e["customer_id"] in archived:
            continue
        occ = next_occurrence(e, today)
        if not occ or (occ - today).days > days:
            continue
        c = cus.get(e["customer_id"], {})
        out.append({**e, "next_date": occ.isoformat(), "days_remaining": (occ - today).days,
                    "customer_name": c.get("name"), "customer_whatsapp": c.get("whatsapp") or c.get("phone")})
    return sorted(out, key=lambda x: x["days_remaining"])


# ---------- Auth ----------
@api.post("/auth/session")
async def auth_session(body: SessionIn, response: Response):
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get("https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data", headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Sessão do Google inválida")
    data = r.json()
    email = data["email"].lower()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if user:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"name": data.get("name") or user["name"], "picture": data.get("picture")}})
    else:
        invite = await db.invites.find_one({"email": email}, {"_id": 0})
        if invite:
            tenant_id, role = invite["tenant_id"], invite["role"]
            await db.invites.delete_one({"id": invite["id"]})
        else:
            raise HTTPException(
                status_code=403,
                detail="Novos cadastros estão temporariamente fechados. Solicite acesso ao administrador."
            )
        user = {"user_id": new_id("user"), "tenant_id": tenant_id, "name": data.get("name") or email, "email": email,
                "picture": data.get("picture"), "role": role, "created_at": now_iso()}
        await db.users.insert_one(dict(user))
    token = data["session_token"]
    await db.user_sessions.insert_one({"user_id": user["user_id"], "session_token": token,
                                       "expires_at": datetime.now(timezone.utc) + timedelta(days=7), "created_at": now_iso()})
    response.set_cookie("session_token", token, httponly=True, secure=True, samesite="none", path="/", max_age=7 * 24 * 3600)
    return await me_payload(user["user_id"])


async def me_payload(user_id: str):
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    tenant = await db.tenants.find_one({"id": user["tenant_id"]}, {"_id": 0})
    return {"user": user, "tenant": tenant, "plan": PLANS.get(tenant.get("plan"), PLANS["starter"])}


@api.get("/auth/me")
async def auth_me(user=Depends(get_current_user)):
    return await me_payload(user["user_id"])


@api.post("/auth/logout")
async def auth_logout(request: Request, response: Response):
    token = request.cookies.get("session_token")

    if token:
        await db.user_sessions.delete_one(
            {"session_token": token}
        )

    response.delete_cookie(
        "session_token",
        path="/",
        secure=True,
        samesite="none"
    )

    return {"ok": True}


@api.post("/access-request")
async def create_access_request(body: AccessRequestIn):

    existing = await db.access_requests.find_one(
        {"email": body.email.lower()},
        {"_id": 0}
    )

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Já existe uma solicitação para este e-mail."
        )

    doc = {
        "id": new_id("req"),
        "name": body.name,
        "email": body.email.lower(),
        "whatsapp": body.whatsapp,
        "business_name": body.business_name,
        "instagram": body.instagram,
        "status": "pending",
        "created_at": now_iso()
    }

    await db.access_requests.insert_one(doc)

    return {
        "ok": True,
        "message": "Solicitação enviada com sucesso."
    }


@api.get("/access-requests")
async def list_access_requests(status: Optional[str] = None, user=Depends(require_owner)):
    query = {}
    if status:
        if status not in {"pending", "approved", "rejected"}:
            raise HTTPException(status_code=400, detail="Status inválido")
        query["status"] = status
    requests = await db.access_requests.find(
    query,
    {
        "_id": 0,
        "id": 1,
        "name": 1,
        "email": 1,
        "whatsapp": 1,
        "business_name": 1,
        "instagram": 1,
        "status": 1,
        "created_at": 1
    }
).sort("created_at", -1).to_list(500)
    return {"items": requests}


@api.post("/access-requests/{request_id}/approve")
async def approve_access_request(request_id: str, user=Depends(require_owner)):
    req = await db.access_requests.find_one({"id": request_id}, {"_id": 0})
    if not req:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if req.get("status") != "pending":
        raise HTTPException(status_code=400, detail="Solicitação já processada")

    email = req["email"].strip().lower()
    existing_user = await db.users.find_one({"email": email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Este e-mail já possui uma conta")

    invite = {
        "id": new_id("inv"),
        "tenant_id": user["tenant_id"],
        "email": email,
        "role": "owner",
        "created_at": now_iso(),
    }
    await db.invites.update_one({"email": email}, {"$set": invite}, upsert=True)
    await db.access_requests.update_one(
        {"id": request_id},
        {"$set": {"status": "approved", "approved_at": now_iso(), "approved_by": user["user_id"]}},
    )
    return {"ok": True, "invite": invite}


@api.post("/access-requests/{request_id}/reject")
async def reject_access_request(request_id: str, user=Depends(require_owner)):
    req = await db.access_requests.find_one({"id": request_id}, {"_id": 0})
    if not req:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    if req.get("status") != "pending":
        raise HTTPException(status_code=400, detail="Solicitação já processada")

    await db.access_requests.update_one(
        {"id": request_id},
        {"$set": {"status": "rejected", "rejected_at": now_iso(), "rejected_by": user["user_id"]}},
    )
    return {"ok": True}


# ---------- Tenant / team / billing ----------
@api.put("/tenant")
async def update_tenant(body: TenantIn, user=Depends(require_owner)):
    await db.tenants.update_one({"id": user["tenant_id"]}, {"$set": body.model_dump()})
    return await me_payload(user["user_id"])


@api.post("/tenant/sample-data")
async def load_sample(user=Depends(require_owner)):
    if await db.customers.count_documents(tq(user)) > 0:
        raise HTTPException(status_code=400, detail="Os dados de exemplo só podem ser carregados em uma conta vazia")
    await seed_tenant(user["tenant_id"])
    return {"ok": True}


@api.get("/team")
async def team(user=Depends(require_owner)):
    members = await db.users.find(tq(user), {"_id": 0}).to_list(200)
    invites = await db.invites.find(tq(user), {"_id": 0}).to_list(200)
    return {"members": members, "invites": invites}


@api.post("/team/invites")
async def invite(body: InviteIn, user=Depends(require_owner)):
    email = body.email.strip().lower()
    if body.role != "staff" or "@" not in email:
        raise HTTPException(status_code=400, detail="Dados de convite inválidos")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Este e-mail já possui uma conta")
    other = await db.invites.find_one({"email": email, "tenant_id": {"$ne": user["tenant_id"]}})
    if other:
        raise HTTPException(status_code=400, detail="Este e-mail já foi convidado por outra confeitaria")
    doc = {"id": new_id("inv"), "tenant_id": user["tenant_id"], "email": email, "role": body.role, "created_at": now_iso()}
    await db.invites.update_one({"email": email}, {"$set": doc}, upsert=True)
    return doc


@api.delete("/team/invites/{invite_id}")
async def delete_invite(invite_id: str, user=Depends(require_owner)):
    await db.invites.delete_one(tq(user, id=invite_id))
    return {"ok": True}


@api.get("/billing")
async def billing(user=Depends(require_owner)):
    tenant = await db.tenants.find_one({"id": user["tenant_id"]}, {"_id": 0})
    used = await db.customers.count_documents(tq(user, archived=False))
    return {"current_plan": tenant.get("plan", "starter"), "plans": list(PLANS.values()), "customers_used": used,
            "stripe_enabled": False}


@api.post("/billing/plan")
async def change_plan(body: PlanIn, user=Depends(require_owner)):
    if body.plan not in PLANS:
        raise HTTPException(status_code=400, detail="Plano inválido")
    await db.tenants.update_one({"id": user["tenant_id"]}, {"$set": {"plan": body.plan}})
    return {"ok": True, "plan": body.plan, "note": "Pagamento via Stripe ainda não configurado (placeholder)"}


# ---------- Customers ----------
@api.get("/customers")
async def list_customers(q: str = "", status: str = "active", month: Optional[int] = None, user=Depends(get_current_user)):
    query = tq(user, archived=(status == "archived"))
    if q:
        import re
        rx = {"$regex": re.escape(q), "$options": "i"}
        query["$or"] = [{"name": rx}, {"phone": rx}, {"whatsapp": rx}, {"email": rx}, {"instagram": rx}]
    customers = await db.customers.find(query, {"_id": 0}).sort("name", 1).to_list(5000)
    stats = await order_stats(user["tenant_id"])
    ups = {}
    for e in await upcoming_events(user["tenant_id"], days=366):
        ups.setdefault(e["customer_id"], e)
    month_ids = None
    if month:
        month_ids = {e["customer_id"] async for e in db.events.find(tq(user), {"_id": 0, "customer_id": 1, "event_date": 1}) if int(e["event_date"][5:7]) == month}
    out = []
    for c in customers:
        if month_ids is not None and c["id"] not in month_ids:
            continue
        nxt = ups.get(c["id"])
        out.append({**c, **stats.get(c["id"], {"total_orders": 0, "total_revenue": 0.0, "last_purchase": None}),
                    "next_event": {"event_name": nxt["event_name"], "days_remaining": nxt["days_remaining"], "next_date": nxt["next_date"]} if nxt else None})
    return out


@api.post("/customers")
async def create_customer(body: CustomerIn, user=Depends(get_current_user)):
    tenant = await db.tenants.find_one({"id": user["tenant_id"]}, {"_id": 0})
    limit = PLANS.get(tenant.get("plan"), PLANS["starter"])["customer_limit"]
    if limit and await db.customers.count_documents(tq(user, archived=False)) >= limit:
        raise HTTPException(status_code=402, detail=f"Limite de {limit} clientes do seu plano atingido")
    doc = {"id": new_id("cus"), "tenant_id": user["tenant_id"], **body.model_dump(), "archived": False, "created_at": now_iso()}
    if not doc["whatsapp"]:
        doc["whatsapp"] = doc["phone"]
    await db.customers.insert_one(dict(doc))
    return doc


@api.get("/customers/{cid}")
async def get_customer(cid: str, user=Depends(get_current_user)):
    c = await get_owned("customers", user, cid)
    orders = await db.orders.find(tq(user, customer_id=cid), {"_id": 0}).sort("order_date", -1).to_list(1000)
    events = await db.events.find(tq(user, customer_id=cid), {"_id": 0}).to_list(500)
    today = today_br()
    for e in events:
        occ = next_occurrence(e, today)
        e["next_date"] = occ.isoformat() if occ else None
        e["days_remaining"] = (occ - today).days if occ else None
    ev_names = {e["id"]: e["event_name"] for e in events}
    files = await db.files.find(tq(user, order_id={"$in": [o["id"] for o in orders]}, is_deleted=False), {"_id": 0}).to_list(2000)
    fmap = defaultdict(list)
    for f in files:
        fmap[f["order_id"]].append(file_out(f))
    for o in orders:
        o["files"] = fmap.get(o["id"], [])
        o["event_name"] = ev_names.get(o.get("event_id"))
    done = await db.reminders.find(tq(user, customer_id=cid, status="completed"), {"_id": 0}).to_list(500)
    timeline = [{"type": "order", "date": o["order_date"], "title": f"Pedido · {o['product_category']}", "subtitle": o.get("theme") or o.get("description"), "value": o["total_value"]} for o in orders]
    timeline += [{"type": "event", "date": br_date(e["created_at"]), "title": f"Evento cadastrado · {e['event_name']}", "subtitle": date.fromisoformat(e["event_date"]).strftime("%d/%m/%Y")} for e in events]
    timeline += [{"type": "contact", "date": br_date(r.get("completed_at") or r["reminder_date"]), "title": "Cliente contatado", "subtitle": ev_names.get(r["event_id"], "")} for r in done]
    timeline.append({"type": "created", "date": br_date(c["created_at"]), "title": "Cliente cadastrado", "subtitle": ""})
    timeline.sort(key=lambda x: x["date"], reverse=True)
    upcoming = [e for e in events if e["days_remaining"] is not None]
    return {"customer": c, "orders": orders, "events": sorted(upcoming, key=lambda e: e["days_remaining"]) + [e for e in events if e["days_remaining"] is None],
            "timeline": timeline,
            "stats": {"total_orders": len(orders), "total_revenue": sum(o["total_value"] for o in orders),
                      "last_purchase": orders[0]["order_date"] if orders else None, "upcoming_events": len(upcoming)}}


@api.put("/customers/{cid}")
async def update_customer(cid: str, body: CustomerIn, user=Depends(get_current_user)):
    await get_owned("customers", user, cid)
    upd = body.model_dump()
    upd["whatsapp"] = upd["whatsapp"] or upd["phone"]
    await db.customers.update_one(tq(user, id=cid), {"$set": upd})
    return await get_owned("customers", user, cid)


@api.post("/customers/{cid}/archive")
async def archive_customer(cid: str, archived: bool = True, user=Depends(require_owner)):
    await get_owned("customers", user, cid)
    await db.customers.update_one(tq(user, id=cid), {"$set": {"archived": archived}})
    if archived:
        await db.reminders.update_many(tq(user, customer_id=cid, status={"$in": ["pending", "snoozed"]}), {"$set": {"status": "archived"}})
    else:
        await db.reminders.update_many(tq(user, customer_id=cid, status="archived"), {"$set": {"status": "pending"}})
        await run_engine(user["tenant_id"])
    return {"ok": True}


# ---------- Events ----------
@api.get("/events")
async def list_events(user=Depends(get_current_user)):
    today = today_br()
    cus = {c["id"]: c async for c in db.customers.find(tq(user), {"_id": 0, "id": 1, "name": 1, "whatsapp": 1, "phone": 1, "archived": 1})}
    out = []
    async for e in db.events.find(tq(user), {"_id": 0}):
        c = cus.get(e["customer_id"], {})
        if c.get("archived"):
            continue
        occ = next_occurrence(e, today)
        out.append({**e, "customer_name": c.get("name"), "customer_whatsapp": c.get("whatsapp") or c.get("phone"),
                    "next_date": occ.isoformat() if occ else None, "days_remaining": (occ - today).days if occ else None})
    return sorted(out, key=lambda x: (x["days_remaining"] is None, x["days_remaining"] or 0))


def _clean_schedule(s):
    return sorted({int(x) for x in s if 1 <= int(x) <= 180}, reverse=True) or list(REMINDER_OFFSETS)


@api.post("/events")
async def create_event(body: EventIn, user=Depends(get_current_user)):
    await get_owned("customers", user, body.customer_id)
    if body.event_type not in EVENT_TYPES:
        raise HTTPException(status_code=400, detail="Tipo de evento inválido")
    doc = {"id": new_id("evt"), "tenant_id": user["tenant_id"], **body.model_dump(), "event_date": body.event_date.isoformat(),
           "reminder_schedule": _clean_schedule(body.reminder_schedule), "created_at": now_iso()}
    await db.events.insert_one(dict(doc))
    await generate_for_event(doc, today_br())
    return doc


@api.put("/events/{eid}")
async def update_event(eid: str, body: EventIn, user=Depends(get_current_user)):
    await get_owned("events", user, eid)
    await get_owned("customers", user, body.customer_id)
    upd = {**body.model_dump(), "event_date": body.event_date.isoformat(), "reminder_schedule": _clean_schedule(body.reminder_schedule)}
    await db.events.update_one(tq(user, id=eid), {"$set": upd})
    ev = await get_owned("events", user, eid)
    await clear_open_reminders(eid)
    await generate_for_event(ev, today_br())
    return ev


@api.delete("/events/{eid}")
async def delete_event(eid: str, user=Depends(require_owner)):
    await get_owned("events", user, eid)
    await db.events.delete_one(tq(user, id=eid))
    await clear_open_reminders(eid)
    return {"ok": True}


# ---------- Orders ----------
@api.get("/orders")
async def list_orders(q: str = "", month: Optional[str] = None, category: Optional[str] = None, limit: int = Query(500, le=2000), user=Depends(get_current_user)):
    query = tq(user)
    if month:
        query["order_date"] = {"$regex": f"^{month}"}
    if category:
        query["product_category"] = category
    orders = await db.orders.find(query, {"_id": 0}).sort("order_date", -1).to_list(limit)
    cus = {c["id"]: c["name"] async for c in db.customers.find(tq(user), {"_id": 0, "id": 1, "name": 1})}
    evs = {e["id"]: e["event_name"] async for e in db.events.find(tq(user), {"_id": 0, "id": 1, "event_name": 1})}
    files = await db.files.find(tq(user, order_id={"$in": [o["id"] for o in orders]}, is_deleted=False), {"_id": 0}).to_list(5000)
    fmap = defaultdict(list)
    for f in files:
        fmap[f["order_id"]].append(file_out(f))
    out = []
    for o in orders:
        o.update(customer_name=cus.get(o["customer_id"]), event_name=evs.get(o.get("event_id")), files=fmap.get(o["id"], []))
        if q and q.lower() not in f"{o['customer_name']} {o.get('theme')} {o.get('description')}".lower():
            continue
        out.append(o)
    return out


async def _validate_order(body: OrderIn, user):
    await get_owned("customers", user, body.customer_id)
    if body.event_id:
        ev = await get_owned("events", user, body.event_id)
        if ev["customer_id"] != body.customer_id:
            raise HTTPException(status_code=400, detail="Evento não pertence a este cliente")


def _order_doc(body: OrderIn):
    d = body.model_dump()
    d["order_date"] = body.order_date.isoformat()
    d["delivery_date"] = body.delivery_date.isoformat() if body.delivery_date else None
    return d


@api.post("/orders")
async def create_order(body: OrderIn, user=Depends(get_current_user)):
    await _validate_order(body, user)
    doc = {"id": new_id("ord"), "tenant_id": user["tenant_id"], **_order_doc(body), "created_at": now_iso()}
    await db.orders.insert_one(dict(doc))
    return {**doc, "files": []}


@api.put("/orders/{oid}")
async def update_order(oid: str, body: OrderIn, user=Depends(get_current_user)):
    await get_owned("orders", user, oid)
    await _validate_order(body, user)
    await db.orders.update_one(tq(user, id=oid), {"$set": _order_doc(body)})
    return await get_owned("orders", user, oid)


@api.delete("/orders/{oid}")
async def delete_order(oid: str, user=Depends(require_owner)):
    await get_owned("orders", user, oid)
    await db.orders.delete_one(tq(user, id=oid))
    await db.files.update_many(tq(user, order_id=oid), {"$set": {"is_deleted": True}})
    return {"ok": True}


ALLOWED_IMG = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic"}


@api.post("/orders/{oid}/files")
async def upload_file(oid: str, file: UploadFile = File(...), kind: str = Form("cake"), user=Depends(get_current_user)):
    await get_owned("orders", user, oid)
    ext = ALLOWED_IMG.get(file.content_type or "")
    if not ext:
        raise HTTPException(status_code=400, detail="Envie uma imagem (JPG, PNG, WEBP)")
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Imagem maior que 10MB")
    path = f"{APP_NAME}/{user['tenant_id']}/{oid}/{new_id('img')}.{ext}"
    result = await asyncio.to_thread(put_object, path, data, file.content_type)
    doc = {"id": new_id("fil"), "tenant_id": user["tenant_id"], "order_id": oid, "kind": "inspiration" if kind == "inspiration" else "cake",
           "file_url": None, "storage_path": result["path"], "content_type": file.content_type, "original_filename": file.filename,
           "is_deleted": False, "created_at": now_iso()}
    await db.files.insert_one(dict(doc))
    return file_out(doc)


@api.get("/files/{fid}")
async def download_file(fid: str, user=Depends(get_current_user)):
    f = await db.files.find_one(tq(user, id=fid, is_deleted=False), {"_id": 0})
    if not f or not f.get("storage_path"):
        raise HTTPException(status_code=404, detail="Arquivo não encontrado")
    data, ct = await asyncio.to_thread(get_object, f["storage_path"])
    return Response(content=data, media_type=f.get("content_type") or ct, headers={"Cache-Control": "private, max-age=86400"})


@api.delete("/files/{fid}")
async def delete_file(fid: str, user=Depends(require_owner)):
    await get_owned("files", user, fid)
    await db.files.update_one(tq(user, id=fid), {"$set": {"is_deleted": True}})
    return {"ok": True}


# ---------- Reminders ----------
async def enrich_reminders(user, rems):
    today = today_br()
    evs = {e["id"]: e async for e in db.events.find(tq(user, id={"$in": [r["event_id"] for r in rems]}), {"_id": 0})}
    cus = {c["id"]: c async for c in db.customers.find(tq(user, id={"$in": [r["customer_id"] for r in rems]}), {"_id": 0})}
    out = []
    for r in rems:
        e, c = evs.get(r["event_id"]), cus.get(r["customer_id"])
        if not e or not c or c.get("archived"):
            continue
        out.append({**r, "event_name": e["event_name"], "event_type": e["event_type"], "customer_name": c["name"],
                    "customer_whatsapp": c.get("whatsapp") or c.get("phone"),
                    "days_remaining": (date.fromisoformat(r["occurrence_date"]) - today).days})
    return out


@api.get("/reminders")
async def list_reminders(bucket: str = "today", user=Depends(get_current_user)):
    t = today_br().isoformat()
    window = (today_br() - timedelta(days=30)).isoformat()
    queries = {
        "today": {"$or": [{"status": "pending", "reminder_date": t}, {"status": "snoozed", "snoozed_until": {"$lte": t}}]},
        "upcoming": {"status": "pending", "reminder_date": {"$gt": t}},
        "snoozed": {"status": "snoozed", "snoozed_until": {"$gt": t}},
        "missed": {"status": "pending", "reminder_date": {"$lt": t}, "occurrence_date": {"$gte": window}},
        "completed": {"status": "completed"},
    }
    if bucket not in queries:
        raise HTTPException(status_code=400, detail="Filtro inválido")
    sort = [("completed_at", -1)] if bucket == "completed" else [("reminder_date", 1)]
    rems = await db.reminders.find(tq(user, **queries[bucket]), {"_id": 0}).sort(sort).to_list(500)
    if bucket == "missed":
        rems = await _latest_missed(user, rems, t)
    return await enrich_reminders(user, rems)


async def _latest_missed(user, rems, t):
    # Hide older offsets once a newer reminder for the same occurrence is already due.
    newest = {}
    async for r in db.reminders.find(tq(user, status={"$in": ["pending", "snoozed", "completed"]}, reminder_date={"$lte": t}), {"_id": 0, "id": 1, "event_id": 1, "occurrence_date": 1, "reminder_date": 1, "offset_days": 1, "status": 1}):
        k = (r["event_id"], r["occurrence_date"])
        rank = ("9999", 0) if r["status"] == "completed" else (r["reminder_date"], -r["offset_days"])
        if k not in newest or rank > newest[k][0]:
            newest[k] = (rank, r["id"])
    return [r for r in rems if newest.get((r["event_id"], r["occurrence_date"]), (None, None))[1] == r["id"]]


@api.get("/reminders/counts")
async def reminder_counts(user=Depends(get_current_user)):
    res = {}
    for b in ("today", "upcoming", "snoozed", "missed"):
        res[b] = len(await list_reminders(b, user))
    return res


@api.post("/reminders/{rid}/complete")
async def complete_reminder(rid: str, user=Depends(get_current_user)):
    r = await get_owned("reminders", user, rid)
    await db.reminders.update_many(
        tq(user, event_id=r["event_id"], occurrence_date=r["occurrence_date"], status={"$in": ["pending", "snoozed"]},
           reminder_date={"$lte": max(r["reminder_date"], today_br().isoformat())}),
        {"$set": {"status": "completed", "completed_at": now_iso(), "completed_by": user["name"]}})
    return {"ok": True}


@api.post("/reminders/{rid}/snooze")
async def snooze_reminder(rid: str, body: SnoozeIn, user=Depends(get_current_user)):
    await get_owned("reminders", user, rid)
    until = (today_br() + timedelta(days=body.days)).isoformat()
    await db.reminders.update_one(tq(user, id=rid), {"$set": {"status": "snoozed", "snoozed_until": until}})
    return {"ok": True, "snoozed_until": until}


@api.post("/reminders/{rid}/notes")
async def add_note(rid: str, body: NoteIn, user=Depends(get_current_user)):
    await get_owned("reminders", user, rid)
    note = {"text": body.text, "author": user["name"], "created_at": now_iso()}
    await db.reminders.update_one(tq(user, id=rid), {"$push": {"notes": note}})
    return note


@api.post("/reminders/{rid}/contacted")
async def mark_contacted(rid: str, user=Depends(get_current_user)):
    await get_owned("reminders", user, rid)
    await db.reminders.update_one(tq(user, id=rid), {"$set": {"last_contacted_at": now_iso()}})
    return {"ok": True}


@api.post("/reminders/recalculate")
async def recalc(user=Depends(require_owner)):
    created = await run_engine(user["tenant_id"])
    tenant = await db.tenants.find_one({"id": user["tenant_id"]}, {"_id": 0})
    await notify_tenant(tenant, today_br(), send_mail=False)
    return {"created": created}


# ---------- Notifications ----------
@api.get("/notifications")
async def notifications(user=Depends(get_current_user)):
    items = await db.notifications.find(tq(user), {"_id": 0}).sort("created_at", -1).to_list(50)
    return {"items": items, "unread": sum(1 for i in items if not i["read"])}


@api.post("/notifications/read-all")
async def read_all(user=Depends(get_current_user)):
    await db.notifications.update_many(tq(user, read=False), {"$set": {"read": True}})
    return {"ok": True}


@api.post("/notifications/email-digest")
async def email_digest(user=Depends(require_owner)):
    tenant = await db.tenants.find_one({"id": user["tenant_id"]}, {"_id": 0})
    items = await build_digest_items(user["tenant_id"], today_br())
    if not items:
        return {"sent": False, "count": 0}
    email_id = await send_email(to=user["email"], subject=f"{len(items)} cliente(s) para contatar hoje", html=digest_html(tenant["name"], items))
    return {"sent": True, "count": len(items), "email_id": email_id}


# ---------- Dashboard / analytics ----------
def month_keys(n: int):
    t = today_br().replace(day=1)
    keys = []
    for _ in range(n):
        keys.append(t.strftime("%Y-%m"))
        t = (t - timedelta(days=1)).replace(day=1)
    return list(reversed(keys))


@api.get("/dashboard")
async def dashboard(user=Depends(get_current_user)):
    tid = user["tenant_id"]
    today = today_br()
    cm = today.strftime("%Y-%m")
    orders = await db.orders.find({"tenant_id": tid}, {"_id": 0}).sort("order_date", -1).to_list(20000)
    total_customers = await db.customers.count_documents({"tenant_id": tid, "archived": False})
    year_ago = (today - timedelta(days=365)).isoformat()
    per_c = defaultdict(int)
    for o in orders:
        per_c[o["customer_id"]] += 1
    active = len({o["customer_id"] for o in orders if o["order_date"] >= year_ago})
    month_orders = [o for o in orders if o["order_date"].startswith(cm)]
    revenue_month = sum(o["total_value"] for o in month_orders)
    ups = await upcoming_events(tid, 60)
    keys = month_keys(12)
    rev = defaultdict(float)
    for o in orders:
        rev[o["order_date"][:7]] += o["total_value"]
    recent = orders[:6]
    cus = {c["id"]: c["name"] async for c in db.customers.find({"tenant_id": tid, "id": {"$in": [o["customer_id"] for o in recent]}}, {"_id": 0, "id": 1, "name": 1})}
    files = {}
    async for f in db.files.find({"tenant_id": tid, "order_id": {"$in": [o["id"] for o in recent]}, "is_deleted": False}, {"_id": 0}):
        files.setdefault(f["order_id"], file_out(f)["file_url"])
    for o in recent:
        o["customer_name"] = cus.get(o["customer_id"])
        o["cover"] = files.get(o["id"])
    contact_today = await list_reminders("today", user)
    return {
        "kpis": {"total_customers": total_customers, "active_customers": active,
                 "upcoming_events": len([e for e in ups if e["days_remaining"] <= 30]),
                 "orders_this_month": len(month_orders), "revenue_this_month": revenue_month,
                 "average_ticket": (sum(o["total_value"] for o in orders) / len(orders)) if orders else 0,
                 "returning_customers": len([c for c, n in per_c.items() if n >= 2])},
        "upcoming_events": ups[:8], "contact_today": contact_today, "recent_orders": recent,
        "monthly_revenue": [{"month": k, "revenue": round(rev.get(k, 0), 2)} for k in keys],
    }


@api.get("/analytics")
async def analytics(user=Depends(require_owner)):
    tid = user["tenant_id"]
    today = today_br()
    orders = await db.orders.find({"tenant_id": tid}, {"_id": 0}).to_list(50000)
    evtype = {e["id"]: e["event_type"] async for e in db.events.find({"tenant_id": tid}, {"_id": 0, "id": 1, "event_type": 1})}
    cus = {c["id"]: c["name"] async for c in db.customers.find({"tenant_id": tid}, {"_id": 0, "id": 1, "name": 1})}
    by_c = defaultdict(lambda: {"revenue": 0.0, "orders": 0})
    by_type, by_prod, rev = defaultdict(float), defaultdict(int), defaultdict(float)
    for o in orders:
        by_c[o["customer_id"]]["revenue"] += o["total_value"]
        by_c[o["customer_id"]]["orders"] += 1
        by_type[evtype.get(o.get("event_id"), "sem_evento")] += o["total_value"]
        by_prod[o.get("product_category") or "Outros"] += 1
        rev[o["order_date"][:7]] += o["total_value"]
    buyers = len(by_c)
    repeat = len([1 for v in by_c.values() if v["orders"] >= 2])
    y1, y2 = (today - timedelta(days=365)).isoformat(), (today - timedelta(days=730)).isoformat()
    prev = {o["customer_id"] for o in orders if y2 <= o["order_date"] < y1}
    curr = {o["customer_id"] for o in orders if o["order_date"] >= y1}
    top = sorted(by_c.items(), key=lambda x: -x[1]["revenue"])[:10]
    return {
        "top_customers": [{"customer_id": k, "name": cus.get(k, "—"), **v} for k, v in top],
        "revenue_by_month": [{"month": k, "revenue": round(rev.get(k, 0), 2)} for k in month_keys(12)],
        "revenue_by_event_type": [{"type": k, "revenue": round(v, 2)} for k, v in sorted(by_type.items(), key=lambda x: -x[1])],
        "popular_products": [{"product": k, "count": v} for k, v in sorted(by_prod.items(), key=lambda x: -x[1])],
        "repeat_customer_rate": round(repeat / buyers * 100, 1) if buyers else 0,
        "retention_rate": round(len(prev & curr) / len(prev) * 100, 1) if prev else 0,
        "average_ticket": round(sum(o["total_value"] for o in orders) / len(orders), 2) if orders else 0,
        "total_revenue": round(sum(o["total_value"] for o in orders), 2), "total_orders": len(orders),
    }


# ---------- AI (rule-based until OpenAI is enabled) ----------
UPSELLS = {
    "aniversario_infantil": ["Decoração com balões", "Kit doces (100 brigadeiros)", "Pacote festa completo"],
    "aniversario_adulto": ["Bolo premium", "Kit doces finos", "Decoração com balões"],
    "casamento": ["Mesa de doces finos", "Bolo premium 3 andares", "Bem-casados"],
    "bodas": ["Bolo premium", "Kit doces finos", "Cesta romântica"],
    "cha_de_bebe": ["Cupcakes personalizados", "Kit doces", "Decoração com balões"],
}


@api.get("/ai/insights")
async def ai_insights(user=Depends(require_owner)):
    tid = user["tenant_id"]
    today = today_br()
    tenant = await db.tenants.find_one({"id": tid}, {"_id": 0})
    customers = await db.customers.find({"tenant_id": tid, "archived": False}, {"_id": 0}).to_list(5000)
    orders = await db.orders.find({"tenant_id": tid}, {"_id": 0}).to_list(50000)
    events = await db.events.find({"tenant_id": tid}, {"_id": 0}).to_list(10000)
    by_c = defaultdict(list)
    for o in orders:
        by_c[o["customer_id"]].append(o)
    ev_by_c = defaultdict(list)
    for e in events:
        ev_by_c[e["customer_id"]].append(e)
    insights = []
    for c in customers:
        os_ = sorted(by_c.get(c["id"], []), key=lambda o: o["order_date"])
        years = sorted({int(o["order_date"][:4]) for o in os_})
        streak = best = 1 if years else 0
        for a, b in zip(years, years[1:]):
            streak = streak + 1 if b == a + 1 else 1
            best = max(best, streak)
        evs = ev_by_c.get(c["id"], [])
        nxt = sorted([(next_occurrence(e, today), e) for e in evs if next_occurrence(e, today)], key=lambda x: x[0])
        etype = nxt[0][1]["event_type"] if nxt else (evs[0]["event_type"] if evs else "aniversario_adulto")
        avg = sum(o["total_value"] for o in os_) / len(os_) if os_ else 0
        if best >= 3:
            insights.append({"customer_id": c["id"], "customer_name": c["name"], "kind": "loyal",
                             "text": f"Esta cliente comprou por {best} anos consecutivos.", "upsells": UPSELLS.get(etype, UPSELLS["aniversario_adulto"])[:2],
                             "predicted_revenue": round(avg * 1.15, 2)})
        if os_:
            months = (today - date.fromisoformat(os_[-1]["order_date"])).days // 30
            if months >= 12:
                insights.append({"customer_id": c["id"], "customer_name": c["name"], "kind": "inactive",
                                 "text": f"Esta cliente não compra há {months} meses.", "upsells": ["Cupom de retorno 10%"], "predicted_revenue": round(avg, 2)})
        if nxt and (nxt[0][0] - today).days <= 30:
            d, e = nxt[0]
            insights.append({"customer_id": c["id"], "customer_name": c["name"], "kind": "upcoming",
                             "text": f"{e['event_name']} em {(d - today).days} dias. Ótimo momento para oferecer um pacote.",
                             "upsells": UPSELLS.get(e["event_type"], UPSELLS["aniversario_adulto"]), "predicted_revenue": round(avg * 1.25 if avg else 250, 2),
                             "suggested_message": (tenant.get("message_template") or DEFAULT_TEMPLATE).replace("{{customer_name}}", c["name"].split()[0]).replace("{{event_name}}", e["event_name"])})
    return {"ai_enabled": False, "provider": "OpenAI (desativado)", "insights": insights[:30]}


# ---------- Cron ----------
@api.post("/cron/daily")
async def cron_daily(request: Request, background: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    auth = request.headers.get("Authorization", "")
    secret = os.environ["WEBHOOK_CRON_SECRET"]
    if not auth.startswith("Bearer ") or not hmac.compare_digest(auth[7:], secret):
        raise HTTPException(status_code=401, detail="unauthorized")
    try:
        body = await request.json()
    except Exception:
        body = None
    if body is not None and not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="invalid body")
    run_id = request.headers.get("X-Webhook-Id") or (body or {}).get("run_id") or new_id("run")
    res = await db.cron_runs.update_one({"run_id": run_id}, {"$setOnInsert": {"run_id": run_id, "status": "queued", "created_at": now_iso()}}, upsert=True)
    if res.upserted_id:
        background.add_task(daily_job, run_id)
    return {"accepted": True, "duplicate": not bool(res.upserted_id)}


@api.get("/")
async def root():
    return {"app": "Doce Recall", "ok": True}


app.include_router(api)
_origins = os.environ.get('CORS_ORIGINS', '*').split(',')
app.add_middleware(CORSMiddleware, allow_credentials=True,
                   allow_origins=[] if _origins == ['*'] else _origins,
                   allow_origin_regex=r"https://([a-z0-9-]+\.)*(emergentagent\.com|emergent\.host)" if _origins == ['*'] else None,
                   allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    try:
        await ensure_demo_tenant()
        await run_engine()
    except Exception as e:
        logger.exception(f"seed/engine failed: {e}")
    try:
        await asyncio.to_thread(init_storage)
    except Exception as e:
        logger.error(f"Storage init failed: {e}")


@app.on_event("shutdown")
async def shutdown():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
