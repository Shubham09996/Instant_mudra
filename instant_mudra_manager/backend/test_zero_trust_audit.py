#!/usr/bin/env python3
"""
FriendlySalary Manager Panel - Zero-Trust Security Audit Verification Script
Validates all 6 core security requirements against live endpoints.
"""
import sys
import time
import json
import hmac
import hashlib
import base64
import http.client
import requests

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

BASE_URL = "http://127.0.0.1:5002"
JWT_SECRET = "friendly_salary_manager_jwt_secret_key_2026_secured"

def create_valid_jwt(role="manager", user_id=1):
    def b64url(b): return base64.urlsafe_b64encode(b).decode().rstrip('=')
    header = b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    payload = b64url(json.dumps({
        "id": user_id,
        "email": "test@friendlysalary.in",
        "role": role,
        "exp": int(time.time()) + 3600
    }).encode())
    sig = b64url(hmac.new(JWT_SECRET.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"

passed_tests = 0
failed_tests = 0

def test_assertion(name, condition, details=""):
    global passed_tests, failed_tests
    if condition:
        print(f"  [PASS] {name}")
        passed_tests += 1
    else:
        print(f"  [FAIL] {name} - {details}")
        failed_tests += 1

print("=" * 70)
print("  FRIENDLY SALARY MANAGER PANEL: ZERO-TRUST COMPREHENSIVE SECURITY AUDIT")
print("=" * 70)

# ============================================================================
# 1. ZERO-TRUST BACKEND AUTHENTICATION GATE
# ============================================================================
print("\n[1] Testing Zero-Trust Backend Authentication Gate...")
endpoints = [
    "/api/dashboard",
    "/api/users",
    "/api/customers",
    "/api/staff",
    "/api/applications",
    "/api/loans",
    "/api/rejected_loans",
    "/api/documents",
    "/api/reports/catalog",
    "/api/audit",
    "/api/search?q=test",
    "/api/system/settings",
    "/api/dsa",
    "/api/accountant/overview",
    "/api/telecaller-monitoring",
    "/api/api-logs/stats",
    "/api/payments/create-order"
]

all_endpoints_gated = True
for ep in endpoints:
    r = requests.get(f"{BASE_URL}{ep}", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
    data = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
    if r.status_code != 401 or data.get("code") != "UNAUTHORIZED_ACCESS":
        all_endpoints_gated = False
        print(f"      Endpoint {ep} leaked or bypassed! Status: {r.status_code}, Body: {r.text[:60]}")

test_assertion("All 17 Sensitive Resource Endpoints return 401 UNAUTHORIZED_ACCESS", all_endpoints_gated)

# Health endpoint status check
r_health = requests.get(f"{BASE_URL}/health", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
h_data = r_health.json()
test_assertion("Health endpoint returns system status without data leak", r_health.status_code == 200 and h_data.get("status") == "online")

# ============================================================================
# 2. BLOCK DIRECT BROWSER GET ON ACTION ENDPOINTS
# ============================================================================
print("\n[2] Testing Action Endpoint GET Blocking & Registration Gate...")
r_login_get = requests.get(f"{BASE_URL}/api/auth/login", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
d_login = r_login_get.json()
test_assertion("GET /api/auth/login returns 405 METHOD_NOT_ALLOWED", r_login_get.status_code == 405 and d_login.get("code") == "METHOD_NOT_ALLOWED")

r_reg_get = requests.get(f"{BASE_URL}/api/auth/register", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
d_reg = r_reg_get.json()
test_assertion("GET /api/auth/register returns 405 METHOD_NOT_ALLOWED", r_reg_get.status_code == 405 and d_reg.get("code") == "METHOD_NOT_ALLOWED")

# Registration without master key
r_reg_nokey = requests.post(f"{BASE_URL}/api/auth/register", 
    headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"},
    json={"name": "Attacker", "email": "att@evil.com", "password": "password123"},
    timeout=5)
d_nokey = r_reg_nokey.json()
test_assertion("POST /api/auth/register without key returns 403 REGISTRATION_RESTRICTED", r_reg_nokey.status_code == 403 and d_nokey.get("code") == "REGISTRATION_RESTRICTED")

# Registration with master key
r_reg_key = requests.post(f"{BASE_URL}/api/auth/register", 
    headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json", "x-admin-registration-key": "FS-MASTER-REG-2026-KEY-friendlysalary.com"},
    json={"name": "LegitAdmin", "email": "admin@friendlysalary.in", "password": "password123"},
    timeout=5)
test_assertion("POST /api/auth/register with master key allowed past security gate", r_reg_key.status_code in (200, 201, 400))

# ============================================================================
# 3. SECURE STATIC UPLOADS & DOCUMENTS
# ============================================================================
print("\n[3] Testing Static Documents Authorization & Traversal Protection...")
valid_token = create_valid_jwt()

# No token
r_doc_unauth = requests.get(f"{BASE_URL}/customer_documents/1119_pan.pdf", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
test_assertion("Direct GET to document without token returns 401", r_doc_unauth.status_code == 401 and "UNAUTHORIZED_ACCESS" in r_doc_unauth.text)

# Path traversal
r_doc_trav = requests.get(f"{BASE_URL}/uploads/..%2f..%2fsecret.txt", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
test_assertion("Document Path traversal attempt blocked with 403", r_doc_trav.status_code == 403)

# Invalid JWT
r_doc_badjwt = requests.get(f"{BASE_URL}/customer_documents/1119_pan.pdf?token=invalid.jwt.token", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
test_assertion("Document request with invalid token returns 401", r_doc_badjwt.status_code == 401)

# Valid JWT query param
r_doc_jwt_query = requests.get(f"{BASE_URL}/customer_documents/1119_pan.pdf?token={valid_token}", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
test_assertion("Document request with valid JWT passed authentication gate", r_doc_jwt_query.status_code != 401)

# Valid JWT Bearer header
r_doc_bearer = requests.get(f"{BASE_URL}/uploads/sample.pdf", headers={"User-Agent": "Mozilla/5.0", "Authorization": f"Bearer {valid_token}"}, timeout=5)
test_assertion("Document request with Bearer header passed authentication gate", r_doc_bearer.status_code != 401)

# ============================================================================
# 4. WAF & PROBING PROTECTION
# ============================================================================
print("\n[4] Testing WAF, Tool Blocking, and Extension Probing Protection...")

# HTTP/1.0
try:
    conn = http.client.HTTPConnection("127.0.0.1", 5002, timeout=5)
    conn._http_vsn = 10
    conn._http_vsn_str = "HTTP/1.0"
    conn.request("GET", "/health", headers={"User-Agent": "Mozilla/5.0", "Host": "127.0.0.1:5002"})
    resp_10 = conn.getresponse()
    test_assertion("HTTP/1.0 request blocked with 505", resp_10.status == 505)
    conn.close()
except Exception as e:
    test_assertion("HTTP/1.0 request blocked", False, str(e))

# Disallowed scraper
r_scraper = requests.get(f"{BASE_URL}/health", headers={"User-Agent": "PostmanRuntime/7.29.0"}, timeout=5)
test_assertion("Scraper User-Agent (PostmanRuntime) blocked with 403", r_scraper.status_code == 403)

# Extension probes
probes = [".json", ".sql", ".env", ".bak", ".git"]
all_probes_blocked = True
for ext in probes:
    r_probe = requests.get(f"{BASE_URL}/api/backup{ext}", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
    if r_probe.status_code != 403:
        all_probes_blocked = False
test_assertion("All probe extensions (.json, .sql, .env, .bak, .git) blocked with 403", all_probes_blocked)

# SQLi in query string
r_sqli_q = requests.get(f"{BASE_URL}/health?q=1+union+select+null,null", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
test_assertion("SQLi in query string blocked with 403", r_sqli_q.status_code == 403)

# XSS in query string
r_xss_q = requests.get(f"{BASE_URL}/health?q=<script>alert(1)</script>", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
test_assertion("XSS in query string blocked with 403", r_xss_q.status_code == 403)

# SQLi in request body
r_sqli_b = requests.post(f"{BASE_URL}/api/auth/login", 
    headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"},
    json={"identifier": "admin' union select 1--", "password": "pass"},
    timeout=5)
test_assertion("SQLi in request body blocked with 403 WAF_SQLI_BLOCKED", r_sqli_b.status_code == 403)

# ============================================================================
# 5. SENSITIVE DATA ANTI-CACHING HEADERS
# ============================================================================
print("\n[5] Testing Anti-Caching Headers...")
r_cache = requests.get(f"{BASE_URL}/health", headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
h = r_cache.headers
cache_ctrl = h.get("Cache-Control", "")
pragma = h.get("Pragma", "")
expires = h.get("Expires", "")

test_assertion("Cache-Control contains no-store, no-cache, must-revalidate", 
    "no-store" in cache_ctrl and "no-cache" in cache_ctrl and "must-revalidate" in cache_ctrl)
test_assertion("Pragma header is no-cache", pragma == "no-cache")
test_assertion("Expires header is 0", expires == "0")

print("\n" + "=" * 70)
print(f"AUDIT SUMMARY: {passed_tests} PASSED, {failed_tests} FAILED")
print("=" * 70)

if failed_tests == 0:
    print("ALL ZERO-TRUST SECURITY REQUIREMENTS VERIFIED AND ENFORCED!")
    sys.exit(0)
else:
    print("SOME SECURITY CHECKS FAILED.")
    sys.exit(1)
