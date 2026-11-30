from datetime import date, timedelta
from html import escape

from core import db, new_id, now_iso, today_br, logger, send_email, EMAIL_FROM_NAME, REMINDER_OFFSETS


def occurrence_in_year(d: date, year: int) -> date:
    try:
        return d.replace(year=year)
    except ValueError:
        return date(year, 2, 28)


def next_occurrence(event: dict, today: date):
    base = date.fromisoformat(event["event_date"])
    if not event.get("recurring"):
        return base if base >= today else None
    occ = occurrence_in_year(base, today.year)
    if occ < today:
        occ = occurrence_in_year(base, today.year + 1)
    return occ


async def generate_for_event(event: dict, today: date) -> int:
    occ = next_occurrence(event, today)
    if not occ:
        return 0
    offsets = sorted(event.get("reminder_schedule") or REMINDER_OFFSETS, reverse=True)
    created = 0
    passed = [o for o in offsets if occ - timedelta(days=o) < today]
    if any(occ - timedelta(days=o) == today for o in offsets):
        passed = []
    for off in offsets:
        rd = occ - timedelta(days=off)
        if rd < today and (not passed or off != min(passed)):
            continue
        if rd < today:
            rd = today  # catch-up reminder for the closest passed offset
        res = await db.reminders.update_one(
            {"event_id": event["id"], "occurrence_date": occ.isoformat(), "offset_days": off},
            {"$setOnInsert": {
                "id": new_id("rem"), "tenant_id": event["tenant_id"], "customer_id": event["customer_id"],
                "reminder_date": rd.isoformat(), "status": "pending", "snoozed_until": None,
                "notes": [], "created_at": now_iso(),
            }},
            upsert=True,
        )
        created += 1 if res.upserted_id else 0
    return created


async def clear_open_reminders(event_id: str):
    await db.reminders.delete_many({"event_id": event_id, "status": {"$in": ["pending", "snoozed"]}})


async def run_engine(tenant_id: str | None = None, today: date | None = None) -> int:
    today = today or today_br()
    q = {"archived": True}
    if tenant_id:
        q["tenant_id"] = tenant_id
    archived = {c["id"] async for c in db.customers.find(q, {"_id": 0, "id": 1})}
    eq = {"tenant_id": tenant_id} if tenant_id else {}
    total = 0
    async for ev in db.events.find(eq, {"_id": 0}):
        if ev["customer_id"] in archived:
            continue
        total += await generate_for_event(ev, today)
    return total


async def due_today(tenant_id: str, today: date):
    t = today.isoformat()
    return await db.reminders.find({"tenant_id": tenant_id, "$or": [
        {"status": "pending", "reminder_date": t},
        {"status": "snoozed", "snoozed_until": {"$lte": t}},
    ]}, {"_id": 0}).to_list(1000)


def digest_html(tenant_name: str, items: list[dict]) -> str:
    rows = "".join(
        f'<tr><td style="padding:8px 0;border-bottom:1px solid #F3E8EE">'
        f'<strong>{escape(i["customer"])}</strong><br><span style="color:#6E656B">{escape(i["event"])} · faltam {i["days"]} dias</span></td></tr>'
        for i in items
    )
    return (
        '<table role="presentation" width="100%"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#1E1B1D">'
        f'<h2 style="color:#E91E63;margin:0 0 8px">Clientes para contatar hoje</h2>'
        f'<p style="margin:0 0 16px">{escape(tenant_name)}, você tem {len(items)} lembrete(s) de eventos se aproximando.</p>'
        f'<table role="presentation" width="100%">{rows}</table>'
        '<p style="margin-top:16px">Abra o app Doce Recall para enviar a mensagem pelo WhatsApp.</p>'
        f'<p style="font-size:12px;color:#888">Enviado por {escape(EMAIL_FROM_NAME)}. Nunca pedimos sua senha por e-mail.</p>'
        '</td></tr></table>'
    )


async def build_digest_items(tenant_id: str, today: date):
    rems = await due_today(tenant_id, today)
    if not rems:
        return []
    evs = {e["id"]: e async for e in db.events.find({"id": {"$in": [r["event_id"] for r in rems]}}, {"_id": 0})}
    cus = {c["id"]: c async for c in db.customers.find({"id": {"$in": [r["customer_id"] for r in rems]}}, {"_id": 0})}
    items = []
    for r in rems:
        ev, cu = evs.get(r["event_id"]), cus.get(r["customer_id"])
        if not ev or not cu:
            continue
        days = (date.fromisoformat(r["occurrence_date"]) - today).days
        items.append({"reminder_id": r["id"], "customer": cu["name"], "event": ev["event_name"], "days": days})
    return items


async def notify_tenant(tenant: dict, today: date, send_mail: bool = True):
    items = await build_digest_items(tenant["id"], today)
    for i in items:
        await db.notifications.update_one(
            {"tenant_id": tenant["id"], "reminder_id": i["reminder_id"], "date": today.isoformat()},
            {"$setOnInsert": {"id": new_id("ntf"), "title": f"Contatar {i['customer']}",
                              "body": f"{i['event']} em {i['days']} dias", "read": False, "created_at": now_iso()}},
            upsert=True,
        )
    if not items or not send_mail:
        return len(items)
    key = {"tenant_id": tenant["id"], "date": today.isoformat()}
    if await db.digests.find_one(key):
        return len(items)
    owners = await db.users.find({"tenant_id": tenant["id"], "role": "owner"}, {"_id": 0}).to_list(20)
    for o in owners:
        try:
            await send_email(to=o["email"], subject=f"{len(items)} cliente(s) para contatar hoje", html=digest_html(tenant["name"], items))
        except Exception as e:
            logger.error(f"digest email failed for {tenant['id']}: {e}")
    await db.digests.insert_one({**key, "sent_at": now_iso(), "count": len(items)})
    return len(items)


async def daily_job(run_id: str):
    today = today_br()
    try:
        created = await run_engine(None, today)
        async for t in db.tenants.find({}, {"_id": 0}):
            await notify_tenant(t, today)
        await db.cron_runs.update_one({"run_id": run_id}, {"$set": {"status": "done", "created": created, "finished_at": now_iso()}})
    except Exception as e:
        logger.exception("daily job failed")
        await db.cron_runs.update_one({"run_id": run_id}, {"$set": {"status": "failed", "error": str(e)}})
