"""Cron daily webhook auth + idempotency."""
import os
import requests
from conftest import BASE_URL

API = f"{BASE_URL}/api"


class TestCron:
    def test_no_auth(self):
        assert requests.post(f"{API}/cron/daily").status_code == 401

    def test_wrong_secret(self):
        assert requests.post(f"{API}/cron/daily", headers={"Authorization": "Bearer wrong"}).status_code == 401

    def test_correct_and_duplicate(self):
        h = {"Authorization": f"Bearer {os.environ['WEBHOOK_CRON_SECRET']}", "X-Webhook-Id": f"TEST_run_{os.urandom(4).hex()}"}
        r = requests.post(f"{API}/cron/daily", headers=h, json={})
        assert r.status_code == 200 and r.json() == {"accepted": True, "duplicate": False}
        r2 = requests.post(f"{API}/cron/daily", headers=h, json={})
        assert r2.status_code == 200 and r2.json()["duplicate"] is True
