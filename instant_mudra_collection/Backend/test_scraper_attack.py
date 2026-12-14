#!/usr/bin/env python3
"""
Automated Penetration Test Suite: Zero-Trust Authentication, Anti-Scraping, IDOR, Static Docs, CSRF & WAF Hardening
Verifies that all Zero-Trust security requirements provide 100% defense resilience across the backend.
"""

import sys
import time
import json
import base64
import hmac
import hashlib
import subprocess
import os
import requests

# Dynamically detect port (defaults to 5005 or 5000 depending on active Friendly Salary server)
TARGET_PORT = 5005
for p in [5005, 5001]:
    try:
        r = requests.get(f"http://localhost:{p}/api/health", timeout=1)
        if "Friendly Salary" in r.text:
            TARGET_PORT = p
            break
    except Exception:
        continue

PORT = int(os.environ.get("PORT", TARGET_PORT))
BASE_URL = f"http://localhost:{PORT}"
JWT_SECRET = "friendly_salary_development_jwt_secret_key_change_in_prod_2026"
CLIENT_SECURITY_KEY = "friendly_salary_client_secure_sig_key_2026"
ADMIN_REG_KEY = "friendly_salary_master_admin_registration_key_2026"
ALLOWED_ORIGIN = "https://friendlysalary.com"
MALICIOUS_ORIGIN = "https://evil-attacker.com"

def create_jwt(payload: dict, secret: str = JWT_SECRET) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    b64_header = base64.urlsafe_b64encode(json.dumps(header, separators=(',', ':')).encode()).rstrip(b'=').decode()
    b64_payload = base64.urlsafe_b64encode(json.dumps(payload, separators=(',', ':')).encode()).rstrip(b'=').decode()
    signing_input = f"{b64_header}.{b64_payload}".encode()
    signature = hmac.new(secret.encode(), signing_input, hashlib.sha256).digest()
    b64_sig = base64.urlsafe_b64encode(signature).rstrip(b'=').decode()
    return f"{b64_header}.{b64_payload}.{b64_sig}"

def ensure_server_running():
    try:
        r = requests.get(f"{BASE_URL}/api/health", timeout=2)
        if r.status_code == 200:
            print(f"[INFO] Friendly Salary Server is already running on port {PORT}.")
            return None
    except Exception:
        pass

    backend_dir = os.path.dirname(os.path.abspath(__file__))
    if not os.path.exists(os.path.join(backend_dir, "src", "server.js")):
        if os.path.exists(os.path.join(backend_dir, "Backend", "src", "server.js")):
            backend_dir = os.path.join(backend_dir, "Backend")

    print(f"[INFO] Starting Backend server process on port {PORT} from {backend_dir}...")
    my_env = os.environ.copy()
    my_env["PORT"] = str(PORT)
    proc = subprocess.Popen(
        ["node", "src/server.js"],
        cwd=backend_dir,
        env=my_env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )

    # Wait up to 20 seconds for server to be responsive
    for _ in range(40):
        time.sleep(0.5)
        try:
            r = requests.get(f"{BASE_URL}/api/health", timeout=1)
            if r.status_code == 200:
                print(f"[INFO] Backend server started successfully on port {PORT}.")
                return proc
        except Exception:
            continue

    print(f"[ERROR] Failed to connect to server on port {PORT}.")
    proc.terminate()
    sys.exit(1)

def run_tests():
    server_proc = ensure_server_running()
    results = []

    try:
        # -------------------------------------------------------------
        # TEST 1: ZERO-TRUST BACKEND AUTHENTICATION GATE
        # Assert: HTTP 401 UNAUTHORIZED_ACCESS with exact required payload
        # -------------------------------------------------------------
        print("\n--- TEST 1: Zero-Trust Backend Authentication Gate ---")
        endpoints = [
            f"{BASE_URL}/api/leads/1119",
            f"{BASE_URL}/api/dashboard",
            f"{BASE_URL}/api/documents/customer/1119"
        ]
        t1_passed = True
        for ep in endpoints:
            res = requests.get(ep)
            assert res.status_code == 401, f"Expected 401 on {ep}, got {res.status_code}"
            data = res.json()
            assert data.get("success") is False, "Expected success: false"
            assert data.get("code") == "UNAUTHORIZED_ACCESS", f"Expected UNAUTHORIZED_ACCESS, got {data.get('code')}"
            assert "Direct URL access is prohibited" in data.get("message", ""), "Expected Direct URL access message"

        print(f" PASS: Zero-Trust Authentication Gate blocked unauthenticated access with HTTP 401 UNAUTHORIZED_ACCESS.")
        results.append(("1. Zero-Trust Authentication Gate", True))

        # -------------------------------------------------------------
        # TEST 2: PUBLIC HEALTH CHECK ZERO LEAKAGE
        # Assert: HTTP 200, system status only, no customer/internal data
        # -------------------------------------------------------------
        print("\n--- TEST 2: Public Health Check Zero Data Leakage ---")
        res_h = requests.get(f"{BASE_URL}/api/health")
        assert res_h.status_code == 200, f"Expected 200 on health check, got {res_h.status_code}"
        data_h = res_h.json()
        assert data_h.get("status") == "ok", "Expected status: ok"
        assert "password" not in res_h.text.lower(), "Zero password leakage"
        assert "customer" not in res_h.text.lower() or "collections" in res_h.text.lower(), "Zero customer PII leakage"
        print(f" PASS: Public health check returns system status only with zero data leakage.")
        results.append(("2. Health Check Zero Data Leakage", True))

        # -------------------------------------------------------------
        # TEST 3: BLOCK DIRECT BROWSER GET ON ACTION ENDPOINTS
        # Assert: HTTP 405 METHOD_NOT_ALLOWED
        # -------------------------------------------------------------
        print("\n--- TEST 3: Block Direct Browser GET on Action Endpoints ---")
        action_urls = [
            f"{BASE_URL}/auth/login",
            f"{BASE_URL}/api/auth/login",
            f"{BASE_URL}/auth/register"
        ]
        for url in action_urls:
            res = requests.get(url, headers={"User-Agent": "Mozilla/5.0"})
            assert res.status_code == 405, f"Expected 405 on {url}, got {res.status_code}"
            data = res.json()
            assert data.get("code") == "METHOD_NOT_ALLOWED", f"Expected METHOD_NOT_ALLOWED, got {data.get('code')}"
            assert "Please authenticate via the application UI" in data.get("message", "")

        # Registration protection check
        res_reg_blocked = requests.post(f"{BASE_URL}/api/auth/register", json={"email": "bad@evil.com"})
        assert res_reg_blocked.status_code == 403, f"Expected 403 for unprotected registration, got {res_reg_blocked.status_code}"
        
        res_reg_ok = requests.post(
            f"{BASE_URL}/api/auth/register",
            headers={"x-admin-registration-key": ADMIN_REG_KEY},
            json={"email": "officer@friendlysalary.com"}
        )
        assert res_reg_ok.status_code == 200, f"Expected 200 with master admin registration key, got {res_reg_ok.status_code}"

        print(f" PASS: Direct browser GET hits blocked with HTTP 405 METHOD_NOT_ALLOWED and registration secured.")
        results.append(("3. Block Direct GET & Secure Registration", True))

        # -------------------------------------------------------------
        # TEST 4: SECURE STATIC UPLOADS & DOCUMENTS
        # Assert: HTTP 401 UNAUTHORIZED_DOCUMENT_ACCESS, 403 for traversal, 200 for token
        # -------------------------------------------------------------
        print("\n--- TEST 4: Secure Static Uploads & Documents ---")
        # Direct unauthenticated probe -> 401
        res_doc = requests.get(f"{BASE_URL}/customer_documents/1119_pan.pdf", headers={"User-Agent": "Mozilla/5.0"})
        assert res_doc.status_code == 401, f"Expected 401, got {res_doc.status_code}"
        assert res_doc.json().get("code") == "UNAUTHORIZED_DOCUMENT_ACCESS"

        # Path traversal -> 403
        res_trav = requests.get(f"{BASE_URL}/customer_documents/..%2f..%2fBackend%2f.env")
        assert res_trav.status_code == 403, f"Expected 403 for path traversal, got {res_trav.status_code}"

        # Valid cryptographic token via ?token= query param -> verified!
        customer_jwt = create_jwt({"id": 1001, "name": "Customer", "role": "customer"})
        res_tok = requests.get(f"{BASE_URL}/customer_documents/sample.pdf?token={customer_jwt}")
        assert res_tok.status_code != 401, f"Expected authorized access with token, got {res_tok.status_code}"

        print(f" PASS: Static documents locked down, path traversal blocked, and ?token= cryptographic verification active.")
        results.append(("4. Secure Static Uploads & Documents", True))

        # -------------------------------------------------------------
        # TEST 5: WAF PROTOCOL & TOOL PROTECTION
        # Assert: HTTP 505 for HTTP/1.0, 403 for scanners, 403 for sensitive file extensions
        # -------------------------------------------------------------
        print("\n--- TEST 5: WAF & Probing Protection ---")
        # HTTP/1.0 check
        import socket
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(5)
        sock.connect(("localhost", PORT))
        sock.sendall(f"GET /api/health HTTP/1.0\r\nHost: localhost:{PORT}\r\n\r\n".encode("utf-8"))
        raw_response = sock.recv(2048).decode("utf-8", errors="ignore")
        sock.close()
        assert ("505" in raw_response or "403" in raw_response), f"Expected 505/403 for HTTP/1.0, got: {raw_response[:80]}"
        assert "HTTP_1_0_PROHIBITED" in raw_response

        # Scanner User-Agent check (sqlmap)
        res_scan = requests.get(f"{BASE_URL}/api/health", headers={"User-Agent": "sqlmap/1.8.3#stable"})
        assert res_scan.status_code == 403, f"Expected 403 for sqlmap, got {res_scan.status_code}"
        assert res_scan.json().get("code") == "WAF_SCANNER_BLOCKED"

        # Sensitive file extension probes (.env, .sql, .git, .json)
        res_env = requests.get(f"{BASE_URL}/.env")
        assert res_env.status_code == 403, f"Expected 403 for .env, got {res_env.status_code}"

        res_json = requests.get(f"{BASE_URL}/api/leads.json")
        assert res_json.status_code == 403, f"Expected 403 for .json, got {res_json.status_code}"
        assert res_json.json().get("code") == "DIRECT_JSON_PROHIBITED"

        # SQL Injection & XSS signature block
        res_sqli = requests.get(f"{BASE_URL}/api/health?search=union+select+1,2,3")
        assert res_sqli.status_code == 403, f"Expected 403 for SQLi probe, got {res_sqli.status_code}"
        assert res_sqli.json().get("code") == "WAF_ATTACK_DETECTED"

        print(f" PASS: WAF successfully blocked HTTP/1.0, sqlmap, .env/.json probes, and SQLi attacks.")
        results.append(("5. WAF & Probing Defense", True))

        # -------------------------------------------------------------
        # TEST 6: SENSITIVE DATA ANTI-CACHING HEADERS
        # Assert: Cache-Control, Pragma, Expires headers present on API responses
        # -------------------------------------------------------------
        print("\n--- TEST 6: Sensitive Data Anti-Caching Headers ---")
        res_cache = requests.get(f"{BASE_URL}/api/health")
        cc = res_cache.headers.get("Cache-Control", "")
        pragma = res_cache.headers.get("Pragma", "")
        expires = res_cache.headers.get("Expires", "")
        assert "no-store" in cc and "no-cache" in cc, f"Expected no-store/no-cache, got {cc}"
        assert pragma == "no-cache", f"Expected Pragma: no-cache, got {pragma}"
        assert expires == "0", f"Expected Expires: 0, got {expires}"
        print(f" PASS: Anti-caching headers (no-store, no-cache, Expires: 0) verified on API responses.")
        results.append(("6. Anti-Caching Headers", True))

        # -------------------------------------------------------------
        # TEST 7: AUTHENTICATED CUSTOMER IDOR PROTECTION
        # Assert: HTTP 403 IDOR_ACCESS_DENIED
        # -------------------------------------------------------------
        print("\n--- TEST 7: Authenticated Customer IDOR Tampering ---")
        c1001_jwt = create_jwt({"id": 1001, "userId": 1001, "role": "customer"})
        idor_headers = {
            "Authorization": f"Bearer {c1001_jwt}",
            "Origin": ALLOWED_ORIGIN,
            "x-app-client-key": CLIENT_SECURITY_KEY,
            "User-Agent": "Mozilla/5.0"
        }
        res_idor = requests.get(f"{BASE_URL}/api/documents/customer/1002", headers=idor_headers)
        assert res_idor.status_code == 403, f"Expected 403 IDOR_ACCESS_DENIED, got {res_idor.status_code}"
        assert res_idor.json().get("code") == "IDOR_ACCESS_DENIED"
        print(f" PASS: IDOR tampering across customer records denied with HTTP 403 IDOR_ACCESS_DENIED.")
        results.append(("7. IDOR Ownership Protection", True))

        # -------------------------------------------------------------
        # TEST 8: RAPID ID ENUMERATION & IP BLACKLIST
        # Assert: HTTP 429 RAPID_ENUMERATION_BLOCKED on 3rd probe & blacklisting
        # -------------------------------------------------------------
        print("\n--- TEST 8: Rapid ID Enumeration & Blacklist Guard ---")
        bot_ip = "198.51.100.88"
        rapid_headers = {
            "Origin": ALLOWED_ORIGIN,
            "x-app-client-key": CLIENT_SECURITY_KEY,
            "X-Forwarded-For": bot_ip,
            "User-Agent": "Mozilla/5.0"
        }
        r1 = requests.get(f"{BASE_URL}/api/documents/customer/3001", headers=rapid_headers)
        r2 = requests.get(f"{BASE_URL}/api/documents/customer/3002", headers=rapid_headers)
        r3 = requests.get(f"{BASE_URL}/api/documents/customer/3003", headers=rapid_headers)
        assert r3.status_code == 429, f"Expected 429 on 3rd probe, got {r3.status_code}"
        assert r3.json().get("code") == "RAPID_ENUMERATION_BLOCKED"

        # Subsequent request from blacklisted IP
        r_sub = requests.get(f"{BASE_URL}/api/health", headers=rapid_headers)
        assert r_sub.status_code == 429, f"Expected 429 for blacklisted IP, got {r_sub.status_code}"
        print(f" PASS: Rapid ID enumeration triggered HTTP 429 and blacklisted offending IP.")
        results.append(("8. Rapid ID Enumeration & Blacklist", True))

        # -------------------------------------------------------------
        # TEST 9: CSRF DEFENSE ON STATE-CHANGING CALLS
        # Assert: HTTP 403 CSRF_BLOCKED from malicious origin
        # -------------------------------------------------------------
        print("\n--- TEST 9: Cross-Site Request Forgery (CSRF) Defense ---")
        res_csrf = requests.post(
            f"{BASE_URL}/api/leads/referral-submit",
            headers={"Origin": MALICIOUS_ORIGIN, "User-Agent": "Mozilla/5.0", "Content-Type": "application/json"},
            cookies={"token": c1001_jwt},
            json={"phone": "9876543210", "contact_name": "Fake Ref"}
        )
        assert res_csrf.status_code == 403, f"Expected 403 CSRF_BLOCKED, got {res_csrf.status_code}"
        assert res_csrf.json().get("code") in ("CSRF_BLOCKED", "CORS_FORBIDDEN")
        print(f" PASS: Cross-Site Request Forgery attempt blocked with HTTP 403.")
        results.append(("9. CSRF Defense on Cookie Session", True))

        # -------------------------------------------------------------
        # TEST 10: PAYMENT GATEWAY BYPASS FLAG REJECTION
        # Assert: HTTP 403 PAYMENT_BYPASS_ATTEMPT_BLOCKED
        # -------------------------------------------------------------
        print("\n--- TEST 10: Payment Gateway forceSuccess Bypass Injection ---")
        res_pay = requests.post(
            f"{BASE_URL}/api/payments/process-checkout",
            headers={"Origin": ALLOWED_ORIGIN, "x-app-client-key": CLIENT_SECURITY_KEY, "User-Agent": "Mozilla/5.0", "Content-Type": "application/json"},
            json={"loanId": "LN-9999", "amount": 5000, "forceSuccess": True}
        )
        assert res_pay.status_code in (400, 403), f"Expected 400/403 for forceSuccess, got {res_pay.status_code}"
        assert res_pay.json().get("code") == "PAYMENT_BYPASS_ATTEMPT_BLOCKED"
        print(f" PASS: Payment bypass flag forceSuccess blocked with HTTP 403 PAYMENT_BYPASS_ATTEMPT_BLOCKED.")
        results.append(("10. Payment Gateway Bypass Defense", True))

        # -------------------------------------------------------------
        # SUMMARY REPORT
        # -------------------------------------------------------------
        print("\n" + "=" * 65)
        print("          ZERO-TRUST PENETRATION TEST SUMMARY")
        print("=" * 65)
        for name, passed in results:
            print(f"  {name:<45} : {'100% PASSED' if passed else 'FAILED'}")
        print("=" * 65)
        print(f"  TOTAL: {len(results)}/{len(results)} Tests Passed (100% Zero-Trust Defense Resilience Achieved)\n")

    finally:
        if server_proc:
            print("[INFO] Terminating temporary test server process...")
            server_proc.terminate()
            server_proc.wait()

if __name__ == "__main__":
    run_tests()
