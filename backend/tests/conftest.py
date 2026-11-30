import os
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
OWNER_TOKEN = "test_session_owner"
STAFF_TOKEN = "test_session_staff"


def today_br():
    return datetime.now(ZoneInfo("America/Sao_Paulo")).date()


@pytest.fixture(scope="session")
def mdb():
    c = MongoClient(os.environ["MONGO_URL"])
    yield c[os.environ["DB_NAME"]]
    c.close()


def _client(token):
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {token}"})
    return s


@pytest.fixture(scope="module")
def owner():
    return _client(OWNER_TOKEN)


@pytest.fixture(scope="module")
def staff():
    return _client(STAFF_TOKEN)


@pytest.fixture(scope="module")
def other_tenant(mdb):
    """Second tenant (TEST_) with its own owner session for isolation tests."""
    suffix = os.urandom(4).hex()
    tid, uid, tok = f"TEST_tenant_{suffix}", f"TEST_user_{suffix}", f"TEST_sess_{suffix}"
    mdb.tenants.insert_one({"id": tid, "name": "TEST_Other Bakery", "plan": "starter", "message_template": "Olá {{customer_name}}",
                            "subtitle": "", "instagram": "", "created_at": datetime.now(timezone.utc).isoformat()})
    mdb.users.insert_one({"user_id": uid, "tenant_id": tid, "name": "TEST Other", "email": f"test_other_{suffix}@example.com",
                          "role": "owner", "created_at": datetime.now(timezone.utc).isoformat()})
    mdb.user_sessions.insert_one({"user_id": uid, "session_token": tok, "expires_at": datetime.now(timezone.utc) + timedelta(days=1)})
    yield _client(tok)
    mdb.user_sessions.delete_one({"session_token": tok})
    mdb.users.delete_one({"user_id": uid})
    mdb.tenants.delete_one({"id": tid})


@pytest.fixture(scope="module")
def created(mdb):
    """Track ids created by tests; cleaned up by id at module teardown."""
    ids = {"customers": [], "events": [], "orders": [], "files": []}
    yield ids
    if ids["events"]:
        mdb.reminders.delete_many({"event_id": {"$in": ids["events"]}})
        mdb.events.delete_many({"id": {"$in": ids["events"]}})
    if ids["orders"]:
        mdb.orders.delete_many({"id": {"$in": ids["orders"]}})
        mdb.files.delete_many({"order_id": {"$in": ids["orders"]}})
    if ids["customers"]:
        mdb.reminders.delete_many({"customer_id": {"$in": ids["customers"]}})
        mdb.customers.delete_many({"id": {"$in": ids["customers"]}})
