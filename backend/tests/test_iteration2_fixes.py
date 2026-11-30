"""Regression for iteration_1 fixes: restore reminders, cross-tenant invite, whatsapp fallback, CORS, missed dedupe, BR timeline dates."""
import os
from datetime import timedelta, date, datetime, timezone

import requests

from conftest import BASE_URL, today_br

API = f"{BASE_URL}/api"
S = {}


def _base(days, year=2020):
    occ = today_br() + timedelta(days=days)
    if occ.month == 2 and occ.day == 29:
        return date(year, 2, 28)
    return date(year, occ.month, occ.day)


# ---- setup customer + event ----
def test_setup(owner, created):
    r = owner.post(f"{API}/customers", json={"name": "TEST_Iter2 Cliente", "phone": "11911112222"})
    assert r.status_code == 200
    S["cid"] = r.json()["id"]
    created["customers"].append(S["cid"])
    r = owner.post(f"{API}/events", json={"customer_id": S["cid"], "event_name": "TEST_Iter2 Niver", "event_type": "aniversario_adulto",
                                          "event_date": _base(40).isoformat(), "recurring": True})
    assert r.status_code == 200
    S["eid"] = r.json()["id"]
    created["events"].append(S["eid"])


# ---- Restore archived customer -> reminders back to pending ----
def test_restore_brings_reminders_back(owner, mdb):
    cid = S["cid"]
    before_up = len([r for r in owner.get(f"{API}/reminders", params={"bucket": "upcoming"}).json() if r["customer_id"] == cid])
    before_today = len([r for r in owner.get(f"{API}/reminders", params={"bucket": "today"}).json() if r["customer_id"] == cid])
    assert before_up == 3 and before_today == 1
    counts_before = owner.get(f"{API}/reminders/counts").json()
    assert owner.post(f"{API}/customers/{cid}/archive").status_code == 200
    assert mdb.reminders.count_documents({"customer_id": cid, "status": "archived"}) == 4
    counts_arch = owner.get(f"{API}/reminders/counts").json()
    assert counts_arch["upcoming"] == counts_before["upcoming"] - 3
    assert owner.post(f"{API}/customers/{cid}/archive", params={"archived": "false"}).status_code == 200
    assert mdb.reminders.count_documents({"customer_id": cid, "status": "archived"}) == 0
    assert mdb.reminders.count_documents({"customer_id": cid, "status": "pending"}) == 4
    after_up = [r for r in owner.get(f"{API}/reminders", params={"bucket": "upcoming"}).json() if r["customer_id"] == cid]
    after_today = [r for r in owner.get(f"{API}/reminders", params={"bucket": "today"}).json() if r["customer_id"] == cid]
    assert len(after_up) == 3 and len(after_today) == 1
    assert owner.get(f"{API}/reminders/counts").json()["upcoming"] == counts_before["upcoming"]
    # no duplicate docs per key
    assert mdb.reminders.count_documents({"event_id": S["eid"]}) == 4


# ---- Cross-tenant invite ----
def test_invite_cross_tenant_rejected(owner, other_tenant, mdb):
    email = f"test_iter2_inv_{os.urandom(3).hex()}@example.com"
    try:
        r1 = owner.post(f"{API}/team/invites", json={"email": email, "role": "staff"})
        assert r1.status_code == 200
        r2 = other_tenant.post(f"{API}/team/invites", json={"email": email, "role": "owner"})
        assert r2.status_code == 400 and "outra" in r2.json()["detail"]
        inv = mdb.invites.find_one({"email": email})
        assert inv["tenant_id"] == "tenant_docessonhos" and inv["role"] == "staff"
        # same tenant re-invite (role change) still allowed
        r3 = owner.post(f"{API}/team/invites", json={"email": email.upper(), "role": "owner"})
        assert r3.status_code == 200
        assert mdb.invites.count_documents({"email": email}) == 1
        assert mdb.invites.find_one({"email": email})["role"] == "owner"
    finally:
        mdb.invites.delete_many({"email": email})


# ---- WhatsApp fallback ----
def test_update_empty_whatsapp_falls_back(owner, mdb):
    cid = S["cid"]
    r = owner.put(f"{API}/customers/{cid}", json={"name": "TEST_Iter2 Cliente", "phone": "11933334444", "whatsapp": ""})
    assert r.status_code == 200 and r.json()["whatsapp"] == "11933334444"
    assert mdb.customers.find_one({"id": cid})["whatsapp"] == "11933334444"
    # events fallback: force empty whatsapp in DB
    mdb.customers.update_one({"id": cid}, {"$set": {"whatsapp": ""}})
    ev = next(e for e in owner.get(f"{API}/events").json() if e["id"] == S["eid"])
    assert ev["customer_whatsapp"] == "11933334444"
    assert ev["next_date"] == (today_br() + timedelta(days=40)).isoformat()
    mdb.customers.update_one({"id": cid}, {"$set": {"whatsapp": "11933334444"}})


# ---- CORS ----
def test_cors_evil_not_reflected():
    for origin in ("https://evil.example", "https://evil.emergentagent.com.attacker.io", "http://doce-recall--9980khk6.preview.emergentagent.com"):
        r = requests.options(f"{API}/auth/me", headers={"Origin": origin, "Access-Control-Request-Method": "GET"})
        assert r.headers.get("access-control-allow-origin") != origin, origin
        g = requests.get(f"{API}/health" if False else f"{API}/auth/me", headers={"Origin": origin})
        assert g.headers.get("access-control-allow-origin") not in (origin, "*"), origin


def test_cors_preview_reflected():
    origin = BASE_URL
    r = requests.options(f"{API}/auth/me", headers={"Origin": origin, "Access-Control-Request-Method": "GET"})
    assert r.headers.get("access-control-allow-origin") == origin
    assert r.headers.get("access-control-allow-credentials") == "true"


# ---- Missed bucket dedupe ----
def test_missed_one_per_occurrence(owner, mdb):
    missed = owner.get(f"{API}/reminders", params={"bucket": "missed"}).json()
    keys = [(r["event_id"], r["occurrence_date"]) for r in missed]
    assert len(keys) == len(set(keys)), "duplicate occurrence in missed"
    today = owner.get(f"{API}/reminders", params={"bucket": "today"}).json()
    tkeys = {(r["event_id"], r["occurrence_date"]) for r in today}
    assert not (set(keys) & tkeys), "occurrence in both missed and today"
    for k in keys:
        assert mdb.reminders.count_documents({"event_id": k[0], "occurrence_date": k[1], "status": "completed"}) == 0
    counts = owner.get(f"{API}/reminders/counts").json()
    assert counts["missed"] == len(missed)


def test_missed_synthetic_dedupe(owner, mdb):
    """Insert 2 past pending reminders for TEST event occurrence -> only newest shows; complete one -> hidden."""
    t = today_br()
    occ = (t + timedelta(days=3)).isoformat()
    base = {"tenant_id": "tenant_docessonhos", "customer_id": S["cid"], "event_id": S["eid"], "occurrence_date": occ,
            "status": "pending", "snoozed_until": None, "notes": [], "created_at": datetime.now(timezone.utc).isoformat()}
    ids = [f"rem_TEST_{os.urandom(3).hex()}" for _ in range(3)]
    mdb.reminders.insert_many([
        {**base, "id": ids[0], "offset_days": 30, "reminder_date": (t - timedelta(days=10)).isoformat()},
        {**base, "id": ids[1], "offset_days": 15, "reminder_date": (t - timedelta(days=5)).isoformat()},
    ])
    try:
        mine = [r for r in owner.get(f"{API}/reminders", params={"bucket": "missed"}).json() if r["occurrence_date"] == occ and r["event_id"] == S["eid"]]
        assert [r["id"] for r in mine] == [ids[1]]
        mdb.reminders.insert_one({**base, "id": ids[2], "offset_days": 7, "reminder_date": (t - timedelta(days=1)).isoformat(),
                                  "status": "completed", "completed_at": datetime.now(timezone.utc).isoformat()})
        mine = [r for r in owner.get(f"{API}/reminders", params={"bucket": "missed"}).json() if r["occurrence_date"] == occ and r["event_id"] == S["eid"]]
        assert mine == []
    finally:
        mdb.reminders.delete_many({"id": {"$in": ids}})


# ---- Timeline BR dates ----
def test_timeline_br_dates(owner, mdb):
    cid = S["cid"]
    # created_at at 02:30 UTC == 23:30 previous day in São Paulo
    mdb.customers.update_one({"id": cid}, {"$set": {"created_at": "2026-03-10T02:30:00+00:00"}})
    mdb.events.update_one({"id": S["eid"]}, {"$set": {"created_at": "2026-03-10T02:30:00+00:00"}})
    d = owner.get(f"{API}/customers/{cid}").json()
    created = next(t for t in d["timeline"] if t["type"] == "created")
    assert created["date"] == "2026-03-09"
    ev = next(t for t in d["timeline"] if t["type"] == "event")
    assert ev["date"] == "2026-03-09"
    exp = date.fromisoformat(_base(40).isoformat()).strftime("%d/%m/%Y")
    assert ev["subtitle"] == exp
