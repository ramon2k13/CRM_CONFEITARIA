"""Doce Recall backend regression: auth, RBAC, tenant isolation, customers, events/reminder engine, reminders, orders/files, dashboards."""
import io
import os
import struct
import zlib
from datetime import timedelta, date

import pytest
import requests

from conftest import BASE_URL, today_br

API = f"{BASE_URL}/api"
STATE = {}


def png_bytes():
    raw = b"\x00\xff\x00\x00"
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


# ---- Auth ----
def test_auth_me_owner(owner):
    r = owner.get(f"{API}/auth/me")
    assert r.status_code == 200
    d = r.json()
    assert d["user"]["role"] == "owner" and d["tenant"]["id"] == "tenant_docessonhos"
    assert "_id" not in d["user"] and "plan" in d


def test_auth_me_unauth():
    assert requests.get(f"{API}/auth/me").status_code == 401
    assert requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer nope"}).status_code == 401


# ---- Customers ----
def test_customer_create_and_get(owner, created):
    r = owner.post(f"{API}/customers", json={"name": "TEST_Maria Bolo", "phone": "11988887777", "email": "test_maria@example.com"})
    assert r.status_code == 200, r.text
    c = r.json()
    assert c["whatsapp"] == "11988887777" and c["archived"] is False
    created["customers"].append(c["id"])
    STATE["cid"] = c["id"]
    g = owner.get(f"{API}/customers/{c['id']}")
    assert g.status_code == 200
    gd = g.json()
    assert gd["customer"]["name"] == "TEST_Maria Bolo"
    assert set(gd["stats"].keys()) >= {"total_orders", "total_revenue", "last_purchase", "upcoming_events"}
    assert any(t["type"] == "created" for t in gd["timeline"])


def test_customer_update_and_search(owner):
    cid = STATE["cid"]
    r = owner.put(f"{API}/customers/{cid}", json={"name": "TEST_Maria Bolo Editada", "phone": "11988887777", "whatsapp": "11988887777"})
    assert r.status_code == 200 and r.json()["name"] == "TEST_Maria Bolo Editada"
    s = owner.get(f"{API}/customers", params={"q": "maria bolo edit"})
    assert s.status_code == 200 and any(c["id"] == cid for c in s.json())


def test_customer_update_clears_whatsapp_when_empty(owner):
    """Create copies phone->whatsapp but update doesn't: report if whatsapp is wiped."""
    cid = STATE["cid"]
    r = owner.put(f"{API}/customers/{cid}", json={"name": "TEST_Maria Bolo Editada", "phone": "11988887777"})
    STATE["wa_after_update"] = r.json().get("whatsapp")
    owner.put(f"{API}/customers/{cid}", json={"name": "TEST_Maria Bolo Editada", "phone": "11988887777", "whatsapp": "11988887777"})
    assert STATE["wa_after_update"] == "11988887777", "PUT /customers wipes whatsapp when omitted (create falls back to phone)"


# ---- Events / reminder engine ----
def test_event_recurring_40_days_generates_reminders(owner, created, mdb):
    t = today_br()
    occ = t + timedelta(days=40)
    base = date(2020, occ.month, occ.day) if not (occ.month == 2 and occ.day == 29) else date(2020, 2, 28)
    r = owner.post(f"{API}/events", json={"customer_id": STATE["cid"], "event_name": "TEST_Aniversário", "event_type": "aniversario_adulto",
                                          "event_date": base.isoformat(), "recurring": True})
    assert r.status_code == 200, r.text
    ev = r.json()
    created["events"].append(ev["id"])
    STATE["eid"] = ev["id"]
    rems = list(mdb.reminders.find({"event_id": ev["id"]}, {"_id": 0}))
    by_off = {x["offset_days"]: x for x in rems}
    assert set(by_off) == {60, 30, 15, 7}, by_off.keys()
    assert by_off[60]["reminder_date"] == t.isoformat()
    for off in (30, 15, 7):
        assert by_off[off]["reminder_date"] == (occ - timedelta(days=off)).isoformat()
    assert all(x["occurrence_date"] == occ.isoformat() for x in rems)


def test_event_nonrecurring_past_generates_none(owner, created, mdb):
    r = owner.post(f"{API}/events", json={"customer_id": STATE["cid"], "event_name": "TEST_Casamento passado", "event_type": "casamento",
                                          "event_date": "2021-03-10", "recurring": False})
    assert r.status_code == 200
    created["events"].append(r.json()["id"])
    STATE["eid_past"] = r.json()["id"]
    assert mdb.reminders.count_documents({"event_id": r.json()["id"]}) == 0


def test_event_invalid_type_and_foreign_customer(owner):
    r = owner.post(f"{API}/events", json={"customer_id": STATE["cid"], "event_name": "x", "event_type": "bad", "event_date": "2020-01-01"})
    assert r.status_code == 400
    r = owner.post(f"{API}/events", json={"customer_id": "cus_doesnotexist", "event_name": "x", "event_date": "2020-01-01"})
    assert r.status_code == 404


def test_event_update_regenerates(owner, mdb):
    t = today_br()
    occ = t + timedelta(days=20)
    base = date(2019, occ.month, occ.day) if not (occ.month == 2 and occ.day == 29) else date(2019, 2, 28)
    r = owner.put(f"{API}/events/{STATE['eid']}", json={"customer_id": STATE["cid"], "event_name": "TEST_Aniversário", "event_type": "aniversario_adulto",
                                                       "event_date": base.isoformat(), "recurring": True})
    assert r.status_code == 200
    rems = list(mdb.reminders.find({"event_id": STATE["eid"], "status": "pending"}, {"_id": 0}))
    by_off = {x["offset_days"]: x for x in rems}
    # 60 & 30 passed -> only catch-up for 30 (closest passed) today, plus 15 & 7
    assert set(by_off) == {30, 15, 7}, by_off.keys()
    assert by_off[30]["reminder_date"] == t.isoformat()
    assert all(x["occurrence_date"] == occ.isoformat() for x in rems)
    ev_list = owner.get(f"{API}/events").json()
    e = next(x for x in ev_list if x["id"] == STATE["eid"])
    assert e["days_remaining"] == 20


# ---- Reminders ----
def test_reminder_buckets_and_counts(owner):
    today = owner.get(f"{API}/reminders", params={"bucket": "today"}).json()
    mine = [r for r in today if r["event_id"] == STATE["eid"]]
    assert len(mine) == 1 and mine[0]["days_remaining"] == 20 and mine[0]["customer_name"].startswith("TEST_")
    STATE["rid_today"] = mine[0]["id"]
    up = owner.get(f"{API}/reminders", params={"bucket": "upcoming"}).json()
    ups = [r for r in up if r["event_id"] == STATE["eid"]]
    assert len(ups) == 2
    STATE["rid_up"] = ups[0]["id"]
    counts = owner.get(f"{API}/reminders/counts").json()
    assert set(counts) == {"today", "upcoming", "snoozed", "missed"} and counts["today"] == len(today)
    assert owner.get(f"{API}/reminders", params={"bucket": "bogus"}).status_code == 400


def test_reminder_note(owner, mdb):
    r = owner.post(f"{API}/reminders/{STATE['rid_today']}/notes", json={"text": "TEST_ligar à tarde"})
    assert r.status_code == 200 and r.json()["text"] == "TEST_ligar à tarde"
    doc = mdb.reminders.find_one({"id": STATE["rid_today"]})
    assert doc["notes"][-1]["text"] == "TEST_ligar à tarde"
    assert owner.post(f"{API}/reminders/{STATE['rid_today']}/notes", json={"text": ""}).status_code == 422


@pytest.mark.parametrize("days", [1, 3, 7])
def test_reminder_snooze(owner, days):
    r = owner.post(f"{API}/reminders/{STATE['rid_up']}/snooze", json={"days": days})
    assert r.status_code == 200
    assert r.json()["snoozed_until"] == (today_br() + timedelta(days=days)).isoformat()
    sn = owner.get(f"{API}/reminders", params={"bucket": "snoozed"}).json()
    assert any(x["id"] == STATE["rid_up"] for x in sn)


def test_reminder_snooze_invalid(owner):
    assert owner.post(f"{API}/reminders/{STATE['rid_up']}/snooze", json={"days": 0}).status_code == 422


def test_reminder_complete(owner):
    r = owner.post(f"{API}/reminders/{STATE['rid_today']}/complete")
    assert r.status_code == 200
    today = owner.get(f"{API}/reminders", params={"bucket": "today"}).json()
    assert not any(x["id"] == STATE["rid_today"] for x in today)
    comp = owner.get(f"{API}/reminders", params={"bucket": "completed"}).json()
    c = next(x for x in comp if x["id"] == STATE["rid_today"])
    assert c["status"] == "completed" and c["completed_by"]
    det = owner.get(f"{API}/customers/{STATE['cid']}").json()
    assert any(t["type"] == "contact" for t in det["timeline"])


# ---- Orders / files ----
def test_order_create_and_photo_upload(owner, created):
    r = owner.post(f"{API}/orders", json={"customer_id": STATE["cid"], "event_id": STATE["eid"], "order_date": today_br().isoformat(),
                                          "total_value": 250.5, "product_category": "Bolo", "theme": "TEST_Unicórnio"})
    assert r.status_code == 200, r.text
    oid = r.json()["id"]
    created["orders"].append(oid)
    STATE["oid"] = oid
    up = owner.post(f"{API}/orders/{oid}/files", files={"file": ("cake.png", io.BytesIO(png_bytes()), "image/png")}, data={"kind": "cake"})
    assert up.status_code == 200, up.text
    f = up.json()
    STATE["fid"] = f["id"]
    assert f["kind"] == "cake" and f["file_url"] == f"/api/files/{f['id']}"
    g = owner.get(f"{API}/files/{f['id']}")
    assert g.status_code == 200 and g.headers["content-type"].startswith("image/png") and g.content[:4] == b"\x89PNG"
    insp = owner.post(f"{API}/orders/{oid}/files", files={"file": ("i.png", io.BytesIO(png_bytes()), "image/png")}, data={"kind": "inspiration"})
    assert insp.status_code == 200 and insp.json()["kind"] == "inspiration"
    lst = owner.get(f"{API}/orders", params={"q": "TEST_Unicórnio"}).json()
    o = next(x for x in lst if x["id"] == oid)
    assert len(o["files"]) == 2 and o["event_name"] == "TEST_Aniversário"


def test_upload_rejects_non_image(owner):
    r = owner.post(f"{API}/orders/{STATE['oid']}/files", files={"file": ("a.txt", io.BytesIO(b"hello"), "text/plain")}, data={"kind": "cake"})
    assert r.status_code == 400


def test_order_event_mismatch(owner, mdb):
    other_event = mdb.events.find_one({"tenant_id": "tenant_docessonhos", "customer_id": {"$ne": STATE["cid"]}})
    r = owner.post(f"{API}/orders", json={"customer_id": STATE["cid"], "event_id": other_event["id"], "order_date": "2026-01-01", "total_value": 10})
    assert r.status_code == 400


def test_customer_detail_stats_after_order(owner):
    d = owner.get(f"{API}/customers/{STATE['cid']}").json()
    assert d["stats"]["total_orders"] == 1 and d["stats"]["total_revenue"] == 250.5
    assert len(d["orders"][0]["files"]) == 2


def test_customer_month_filter(owner):
    occ_month = (today_br() + timedelta(days=20)).month
    lst = owner.get(f"{API}/customers", params={"month": occ_month}).json()
    assert any(c["id"] == STATE["cid"] for c in lst)
    other = 1 if occ_month not in (1, 3) else 6
    lst2 = owner.get(f"{API}/customers", params={"month": other}).json()
    assert not any(c["id"] == STATE["cid"] for c in lst2)


# ---- RBAC ----
@pytest.mark.parametrize("method,path", [("get", "/analytics"), ("get", "/billing"), ("get", "/ai/insights"), ("get", "/team"),
                                         ("post", "/billing/plan"), ("put", "/tenant"), ("post", "/reminders/recalculate")])
def test_staff_forbidden(staff, method, path):
    r = getattr(staff, method)(f"{API}{path}", json={"plan": "starter", "name": "x", "message_template": "x"})
    assert r.status_code == 403, f"{path} -> {r.status_code}"


def test_staff_forbidden_deletes_archive(staff):
    assert staff.delete(f"{API}/events/{STATE['eid']}").status_code == 403
    assert staff.delete(f"{API}/orders/{STATE['oid']}").status_code == 403
    assert staff.post(f"{API}/customers/{STATE['cid']}/archive").status_code == 403
    assert staff.delete(f"{API}/files/{STATE['fid']}").status_code == 403


def test_staff_can_create(staff, created):
    c = staff.post(f"{API}/customers", json={"name": "TEST_Staff Cliente", "phone": "11911112222"})
    assert c.status_code == 200
    cid = c.json()["id"]
    created["customers"].append(cid)
    e = staff.post(f"{API}/events", json={"customer_id": cid, "event_name": "TEST_Staff evt", "event_type": "outro", "event_date": "2020-06-01"})
    assert e.status_code == 200
    created["events"].append(e.json()["id"])
    o = staff.post(f"{API}/orders", json={"customer_id": cid, "order_date": "2026-11-01", "total_value": 99})
    assert o.status_code == 200
    created["orders"].append(o.json()["id"])
    assert staff.get(f"{API}/dashboard").status_code == 200


# ---- Tenant isolation ----
def test_tenant_isolation(other_tenant):
    for path in ["/customers", "/events", "/orders", "/reminders?bucket=today", "/reminders?bucket=upcoming", "/reminders?bucket=completed"]:
        r = other_tenant.get(f"{API}{path}")
        assert r.status_code == 200 and r.json() == [], f"{path} leaked {len(r.json())}"
    assert other_tenant.get(f"{API}/customers/{STATE['cid']}").status_code == 404
    assert other_tenant.put(f"{API}/customers/{STATE['cid']}", json={"name": "hacked"}).status_code == 404
    assert other_tenant.post(f"{API}/customers/{STATE['cid']}/archive").status_code == 404
    assert other_tenant.put(f"{API}/events/{STATE['eid']}", json={"customer_id": STATE["cid"], "event_name": "h", "event_date": "2020-01-01"}).status_code == 404
    assert other_tenant.delete(f"{API}/events/{STATE['eid']}").status_code == 404
    assert other_tenant.put(f"{API}/orders/{STATE['oid']}", json={"customer_id": STATE["cid"], "order_date": "2020-01-01", "total_value": 1}).status_code == 404
    assert other_tenant.delete(f"{API}/orders/{STATE['oid']}").status_code == 404
    assert other_tenant.get(f"{API}/files/{STATE['fid']}").status_code == 404
    assert other_tenant.post(f"{API}/orders/{STATE['oid']}/files", files={"file": ("c.png", io.BytesIO(png_bytes()), "image/png")}).status_code == 404
    rid = STATE["rid_up"]
    assert other_tenant.post(f"{API}/reminders/{rid}/complete").status_code == 404
    assert other_tenant.post(f"{API}/reminders/{rid}/snooze", json={"days": 1}).status_code == 404
    assert other_tenant.post(f"{API}/reminders/{rid}/notes", json={"text": "x"}).status_code == 404
    d = other_tenant.get(f"{API}/dashboard").json()
    assert d["kpis"]["total_customers"] == 0 and d["recent_orders"] == []
    assert other_tenant.get(f"{API}/analytics").json()["total_orders"] == 0
    assert other_tenant.get(f"{API}/notifications").json()["items"] == []


# ---- Archive / restore ----
def test_archive_and_restore(owner, mdb):
    cid = STATE["cid"]
    assert owner.post(f"{API}/customers/{cid}/archive").status_code == 200
    assert not any(c["id"] == cid for c in owner.get(f"{API}/customers").json())
    assert any(c["id"] == cid for c in owner.get(f"{API}/customers", params={"status": "archived"}).json())
    assert mdb.reminders.count_documents({"customer_id": cid, "status": {"$in": ["pending", "snoozed"]}}) == 0
    assert owner.post(f"{API}/customers/{cid}/archive", params={"archived": "false"}).status_code == 200
    assert any(c["id"] == cid for c in owner.get(f"{API}/customers").json())


# ---- Dashboard / analytics / insights / billing / team / settings ----
def test_dashboard(owner):
    d = owner.get(f"{API}/dashboard").json()
    assert set(d["kpis"]) >= {"total_customers", "active_customers", "upcoming_events", "orders_this_month", "revenue_this_month", "average_ticket", "returning_customers"}
    assert len(d["monthly_revenue"]) == 12 and d["kpis"]["total_customers"] > 0


def test_analytics_insights_billing(owner):
    a = owner.get(f"{API}/analytics")
    assert a.status_code == 200 and a.json()["total_orders"] > 0 and len(a.json()["revenue_by_month"]) == 12
    i = owner.get(f"{API}/ai/insights")
    assert i.status_code == 200 and i.json()["ai_enabled"] is False and isinstance(i.json()["insights"], list)
    b = owner.get(f"{API}/billing").json()
    assert {p["id"] for p in b["plans"]} == {"starter", "professional", "enterprise"} and b["stripe_enabled"] is False
    assert owner.post(f"{API}/billing/plan", json={"plan": "gold"}).status_code == 400
    cur = b["current_plan"]
    r = owner.post(f"{API}/billing/plan", json={"plan": "enterprise"})
    assert r.status_code == 200 and owner.get(f"{API}/billing").json()["current_plan"] == "enterprise"
    owner.post(f"{API}/billing/plan", json={"plan": cur})
    assert owner.get(f"{API}/billing").json()["current_plan"] == cur


def test_settings_tenant_update_roundtrip(owner):
    me = owner.get(f"{API}/auth/me").json()["tenant"]
    orig = {k: me.get(k) or "" for k in ("name", "subtitle", "instagram", "message_template")}
    r = owner.put(f"{API}/tenant", json={**orig, "subtitle": "TEST_sub"})
    assert r.status_code == 200 and r.json()["tenant"]["subtitle"] == "TEST_sub"
    owner.put(f"{API}/tenant", json=orig)
    assert owner.get(f"{API}/auth/me").json()["tenant"]["subtitle"] == orig["subtitle"]


def test_team_invite(owner, mdb):
    email = f"test_invite_{os.urandom(3).hex()}@example.com"
    r = owner.post(f"{API}/team/invites", json={"email": email, "role": "staff"})
    assert r.status_code == 200
    inv_id = r.json()["id"]
    assert any(i["email"] == email for i in owner.get(f"{API}/team").json()["invites"])
    assert owner.post(f"{API}/team/invites", json={"email": "bad", "role": "staff"}).status_code == 400
    assert owner.post(f"{API}/team/invites", json={"email": "owner.test@example.com"}).status_code == 400
    assert owner.delete(f"{API}/team/invites/{inv_id}").status_code == 200
    assert not any(i["email"] == email for i in owner.get(f"{API}/team").json()["invites"])


def test_invite_cross_tenant_overwrite(owner, other_tenant, mdb):
    """Invites are upserted by email only -> another tenant can hijack a pending invite."""
    email = f"test_hijack_{os.urandom(3).hex()}@example.com"
    owner.post(f"{API}/team/invites", json={"email": email, "role": "staff"})
    other_tenant.post(f"{API}/team/invites", json={"email": email, "role": "owner"})
    inv = mdb.invites.find_one({"email": email})
    mdb.invites.delete_many({"email": email})
    assert inv["tenant_id"] == "tenant_docessonhos", "Tenant B overwrote tenant A's pending invite (cross-tenant)"


def test_notifications(owner):
    r = owner.get(f"{API}/notifications")
    assert r.status_code == 200 and "unread" in r.json()


def test_email_digest_once(owner):
    r = owner.post(f"{API}/notifications/email-digest")
    assert r.status_code in (200, 503), r.text
    if r.status_code == 200:
        assert "sent" in r.json()
