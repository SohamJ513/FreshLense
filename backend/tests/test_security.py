"""Run from backend/:  pip install -r requirements-dev.txt && pytest tests
Uses an in-memory database; sends no email and calls no paid service."""
import os, sys, asyncio, time
from datetime import datetime, timedelta
os.environ.update(EMAIL_ENABLED="false", AI_SUMMARIES_ENABLED="false", SECRET_KEY="test-only-secret-key-that-is-long-enough", OPENAI_API_KEY="")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import mongomock, pymongo
shared = mongomock.MongoClient()
pymongo.MongoClient = lambda *a, **k: shared
import pytest
from fastapi.testclient import TestClient
from app import database, crawler, main
from app.services.diff_service import DiffService
from app.main import app
from app.routers import auth, fact_check

codes = []
async def fake_mfa(to_email, mfa_code, user_email): codes.append((to_email, mfa_code))
async def fake_setup(user_email): pass
auth.send_mfa_email, auth.send_mfa_setup_email = fake_mfa, fake_setup
c = TestClient(app)
PW = "Str0ng!Passw0rd"

def register(email):
    database.users_collection.delete_many({"email": email})
    r = c.post("/api/auth/register", json={"email": email, "password": PW}); assert r.status_code < 300, r.text
    codes.clear()

def signin(email, **extra):
    r = c.post("/api/auth/login", json={"email": email, "password": PW}); assert r.status_code == 200, r.text
    if "access_token" in r.json(): token = r.json()["access_token"]
    else:
        r = c.post("/api/auth/verify-mfa", json={"email": email, "mfa_code": codes[-1][1], **extra}); assert r.status_code == 200, r.text
        token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

# --- attacks that must fail ---
def test_takeover_by_email_alone():
    register("victim@gmail.com")
    c.post("/api/auth/setup-mfa", json={"email": "victim@gmail.com", "mfa_email": "evil@gmail.com"})
    c.post("/api/auth/send-mfa-code", json={"email": "victim@gmail.com"})
    assert codes == [], "a code was sent without a password"

def test_stranger_cannot_change_or_read_mfa():
    register("victim@gmail.com")
    assert c.post("/api/auth/setup-mfa", json={"email": "victim@gmail.com"}).status_code == 401
    assert c.post("/api/auth/disable-mfa", json={"email": "victim@gmail.com"}).status_code == 401
    assert c.get("/api/auth/mfa-status", params={"email": "victim@gmail.com"}).status_code == 401

def test_logged_in_user_cannot_change_someone_else():
    register("victim@gmail.com"); register("other@gmail.com")
    h = signin("other@gmail.com")
    c.post("/api/auth/setup-mfa", json={"email": "victim@gmail.com", "mfa_email": "evil@gmail.com"}, headers=h)
    assert not database.users_collection.find_one({"email": "victim@gmail.com"}).get("mfa_enabled")

def test_code_guessing_is_capped():
    register("victim@gmail.com")
    c.post("/api/auth/login", json={"email": "victim@gmail.com", "password": PW})
    right = codes[-1][1]; wrong = "000000" if right != "000000" else "111111"
    for _ in range(5):
        assert c.post("/api/auth/verify-mfa", json={"email": "victim@gmail.com", "mfa_code": wrong}).status_code == 400
    c.post("/api/auth/send-mfa-code", json={"email": "victim@gmail.com"})
    assert c.post("/api/auth/verify-mfa", json={"email": "victim@gmail.com", "mfa_code": codes[-1][1]}).status_code != 200

@pytest.mark.parametrize("method,path", [("get", "/api/debug/email-config"), ("post", "/api/test/email"),
    ("post", "/api/auth/debug-token-test"), ("get", "/api/fact-check/debug-serb")])
def test_debug_routes_gone(method, path):
    register("a@gmail.com")
    assert path not in {r.path for r in app.routes}
    assert c.request(method, path, headers=signin("a@gmail.com")).status_code in (404, 405)

def make_page_version(pid):
    vid = database.versions_collection.insert_one({"page_id": database.ObjectId(pid), "timestamp": datetime.utcnow() - timedelta(days=1),
                                                  "text_content": "older words", "change_significance_score": 1.0}).inserted_id
    return pid, str(vid)

def make_page(owner):
    uid = database.users_collection.find_one({"email": owner})["_id"]
    pid = database.pages_collection.insert_one({"user_id": uid, "url": f"https://example.com/{uid}", "is_active": True}).inserted_id
    vid = database.versions_collection.insert_one({"page_id": pid, "timestamp": datetime.utcnow(), "text_content": "private words",
                                                  "change_significance_score": 1.0}).inserted_id
    return str(pid), str(vid)

def test_fact_check_is_private():
    register("owner@gmail.com"); register("other@gmail.com")
    pid, vid = make_page("owner@gmail.com"); h = signin("other@gmail.com")
    for r in [c.get(f"/api/fact-check/pages/{pid}/versions", headers=h), c.get(f"/api/fact-check/versions/{vid}", headers=h),
              c.get(f"/api/fact-check/pages/{pid}/versioning-stats", headers=h),
              c.post("/api/fact-check/check", json={"version_id": vid}, headers=h),
              c.post("/api/fact-check/compare", json={"old_version_id": vid, "new_version_id": vid}, headers=h)]:
        assert r.status_code == 404, (r.request.url, r.status_code)

# --- things that must keep working ---
def test_normal_signin_resend_and_mfa_settings():
    register("user@gmail.com")
    c.post("/api/auth/login", json={"email": "user@gmail.com", "password": PW})
    c.post("/api/auth/send-mfa-code", json={"email": "user@gmail.com"})
    assert len(codes) == 2, "resend must work during sign-in"
    r = c.post("/api/auth/verify-mfa", json={"email": "user@gmail.com", "mfa_code": codes[-1][1], "remember_for_day": True})
    assert r.status_code == 200
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert c.post("/api/auth/setup-mfa", json={"email": "user@gmail.com"}, headers=h).status_code == 200
    assert c.get("/api/auth/mfa-status", params={"email": "user@gmail.com"}, headers=h).json()["mfa_enabled"] is True
    assert c.post("/api/auth/disable-mfa", json={"email": "user@gmail.com"}, headers=h).status_code == 200

def test_owner_still_reads_own_history():
    register("owner@gmail.com"); h = signin("owner@gmail.com"); pid, vid = make_page("owner@gmail.com")
    assert c.get(f"/api/fact-check/pages/{pid}/versions", headers=h).json()["versions"][0]["id"] == vid
    assert c.get(f"/api/fact-check/versions/{vid}", headers=h).status_code == 200
    assert c.get(f"/api/fact-check/pages/{pid}/versioning-stats", headers=h).status_code == 200
    assert c.post("/api/fact-check/compare", json={"old_version_id": vid, "new_version_id": vid}, headers=h).status_code == 200
    assert c.get("/api/health").status_code == 200
    assert c.get("/").status_code == 200

def test_email_html_is_escaped(monkeypatch):
    sent = []
    monkeypatch.setenv("RESEND_API_KEY", "x")
    monkeypatch.setattr(fact_check.resend.Emails, "send", lambda p: sent.append(p) or {"id": "1"})
    fact_check.send_fact_check_email("a@gmail.com", "<a href=x>click</a>", "<img src=x>", {"total_claims": 0})
    assert "<a href=x>" not in sent[0]["html"] and "<img" not in sent[0]["html"]

def test_direct_check_only_emails_yourself(monkeypatch):
    register("me@gmail.com"); h = signin("me@gmail.com"); to = []
    async def none(*a, **k): return []
    monkeypatch.setattr(fact_check.FactCheckService, "check_content", none)
    monkeypatch.setattr(fact_check, "send_fact_check_email", lambda **k: to.append(k["to_email"]) or True)
    monkeypatch.setenv("EMAIL_ENABLED", "true")
    r = c.post("/api/fact-check/check-direct", json={"content": "Python 3.0 was released in 2008.", "user_email": "stranger@gmail.com"}, headers=h)
    assert r.status_code == 200, r.text
    assert to == ["me@gmail.com"]
    assert c.post("/api/fact-check/check-direct", json={"content": "x"}).status_code == 401

# ---------------- account actions ----------------
def test_profile_and_notification_settings_are_saved():
    register("p@gmail.com"); h = signin("p@gmail.com")
    for _ in range(2):  # saving the same value again is fine too
        assert c.put("/api/user/profile", json={"display_name": "Soham"}, headers=h).status_code == 200
    assert c.get("/api/user/profile", headers=h).json()["display_name"] == "Soham"
    body = {"email_alerts": False, "alert_frequency": "daily", "default_check_interval": 1440}
    assert c.put("/api/user/settings/notifications", json=body, headers=h).status_code == 200
    assert c.get("/api/user/settings", headers=h).json()["email_alerts"] is False

def test_change_password_works_and_ends_old_sessions():
    register("pw@gmail.com"); h = signin("pw@gmail.com")
    new = "An0ther!Passw0rd"
    assert c.put("/api/user/password", json={"current_password": "wrong-pass", "new_password": new}, headers=h).status_code == 400
    time.sleep(1.1)  # token times are whole seconds
    assert c.put("/api/user/password", json={"current_password": PW, "new_password": new}, headers=h).status_code == 200
    assert c.get("/api/user/profile", headers=h).status_code == 401
    token = h["Authorization"].split()[1]
    assert c.post("/api/auth/validate-token", json={"token": token}).json()["valid"] is False
    assert c.post("/api/auth/login", json={"email": "pw@gmail.com", "password": new}).status_code == 200

def test_delete_account_really_deletes():
    register("gone@gmail.com"); h = signin("gone@gmail.com"); make_page("gone@gmail.com")
    uid = database.users_collection.find_one({"email": "gone@gmail.com"})["_id"]
    assert c.delete("/api/user/account", headers=h).status_code == 200
    assert database.users_collection.find_one({"_id": uid}) is None
    assert database.pages_collection.count_documents({"user_id": uid}) == 0

# ---------------- sign-in ----------------
def test_ten_wrong_passwords_lock_the_account():
    register("lock@gmail.com")
    for _ in range(10):
        assert c.post("/api/auth/login", json={"email": "lock@gmail.com", "password": "nope"}).status_code == 401
    assert c.post("/api/auth/login", json={"email": "lock@gmail.com", "password": PW}).status_code == 429

def test_code_is_skipped_only_on_the_verified_device():
    register("dev@gmail.com")
    c.post("/api/auth/login", json={"email": "dev@gmail.com", "password": PW})
    session = c.post("/api/auth/verify-mfa", json={"email": "dev@gmail.com", "mfa_code": codes[-1][1], "remember_for_day": True}).json()["mfa_session_token"]
    creds = {"email": "dev@gmail.com", "password": PW}
    assert "requires_mfa" in c.post("/api/auth/login", json=creds).json()
    assert "requires_mfa" in c.post("/api/auth/login", json={**creds, "mfa_session_token": "guess"}).json()
    assert "access_token" in c.post("/api/auth/login", json={**creds, "mfa_session_token": session}).json()

def test_app_refuses_a_missing_or_public_secret_key():
    import subprocess
    backend = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for key in ("", "your-secret-key-change-in-production"):
        r = subprocess.run([sys.executable, "-c", "import app.utils.security"], cwd=backend,
                           env={**os.environ, "SECRET_KEY": key}, capture_output=True, text=True)
        assert r.returncode != 0 and "SECRET_KEY" in r.stderr

# ---------------- pages ----------------
def test_fetcher_refuses_internal_addresses(monkeypatch):
    for url in ["http://127.0.0.1/", "http://169.254.169.254/latest/", "http://10.0.0.5/", "http://[::1]/",
                "http://localhost:8000/", "file:///etc/passwd", "javascript:alert(1)"]:
        assert not crawler.is_public_url(url), url
    monkeypatch.setattr(crawler, "is_public_url", lambda url: "internal" not in url)
    fetched = []
    class Redirect:
        is_redirect, headers = True, {"location": "http://internal/secret"}
        def close(self): pass
    f = crawler.ContentFetcher()
    monkeypatch.setattr(f.session, "get", lambda url, **k: fetched.append(url) or Redirect())
    assert f.fetch_url("http://public.example/") is None
    assert fetched == ["http://public.example/"], "the redirect target must not be requested"

def test_adding_a_page_is_checked(monkeypatch):
    register("add@gmail.com"); h = signin("add@gmail.com")
    monkeypatch.setattr(main, "is_public_url", lambda url: url.startswith("https://"))
    add = lambda **body: c.post("/api/pages", json=body, headers=h).status_code
    assert add(url="ftp://x") == 400
    assert add(url="https://a.example", check_interval_minutes=0) == 422
    assert add(url="https://a.example") == 200
    assert add(url="https://a.example") == 409
    monkeypatch.setattr(main, "MAX_PAGES_PER_USER", 1)
    assert add(url="https://b.example") == 400

def test_page_routes_work():
    register("r@gmail.com"); h = signin("r@gmail.com"); pid, vid = make_page("r@gmail.com")
    _, older = make_page_version(pid)
    url = database.pages_collection.find_one({"_id": database.ObjectId(pid)})["url"]
    database.pages_collection.update_one({"_id": database.ObjectId(pid)}, {"$set": {"created_at": datetime.utcnow(), "check_interval_minutes": 60, "is_active": True, "display_name": "d"}})
    base = f"/api/pages/{pid}"
    for path in [base, f"{base}/versions?include_summary=true", f"{base}/versions/{vid}", f"{base}/versions/{vid}/summary",
                 f"{base}/versions/compare/{older}/{vid}", f"/api/pages/by-url?url={url}", "/api/changes"]:
        r = c.get(path, headers=h); assert r.status_code == 200, (path, r.text)
    assert c.post(f"{base}/versions/{vid}/regenerate-summary", headers=h).status_code == 200
    database.db.change_logs.insert_one({"page_id": database.ObjectId(pid), "user_id": database.users_collection.find_one({"email": "r@gmail.com"})["_id"], "timestamp": datetime.utcnow()})
    assert c.get("/api/changes", headers=h).status_code == 200
    assert c.delete(base, headers=h).status_code == 200
    assert database.versions_collection.count_documents({"page_id": database.ObjectId(pid)}) == 0
    assert database.db.change_logs.count_documents({"page_id": database.ObjectId(pid)}) == 0

def test_scheduler_saves_one_change_and_one_log(monkeypatch):
    register("s@gmail.com"); pid, _ = make_page("s@gmail.com")
    oid = database.ObjectId(pid); s = main.monitoring_scheduler
    s.versioning_service.set_collections(database.versions_collection, database.pages_collection, database.changes_collection)
    async def fetch(url): return "A completely different security release with breaking changes to the API.\n" * 3
    monkeypatch.setattr(s, "_fetch_page_content", fetch)
    page = database.pages_collection.find_one({"_id": oid})
    asyncio.run(s._check_single_page_smart(page, asyncio.Semaphore(1)))
    assert database.versions_collection.count_documents({"page_id": oid}) == 2
    assert database.changes_collection.count_documents({"page_id": oid}) == 1

# ---------------- diffs are safe to show as HTML ----------------
def test_page_text_cannot_inject_html():
    evil = "<img src=x onerror=alert(1)>"
    d = DiffService()
    for old, new in [(f"same {evil} one\nkeep {evil}\n", f"same {evil} two\nkeep {evil}\n"), ("", evil), (evil, ""), ("a\n", f"a\n{evil}\n")]:
        shown = [x for ch in d.compare_text(old, new) for x in (ch.highlighted_old, ch.highlighted_new)]
        shown += [x for row in d.get_side_by_side_diff(old, new) for x in (row["old_line"], row["new_line"])]
        shown.append(d.generate_html_diff(old, new))
        assert not any("<img" in x for x in shown), (old, new)
