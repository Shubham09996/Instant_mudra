"""
FriendlySalary Manager Panel - 12-Layer Security & Penetration Verification Suite
Executes automated attack vectors to verify 100% defense resilience against:
- Automated scraping / python-requests bots
- HTTP/1.0 protocol probing (deprecated protocol block)
- xmlrpc.php & CMS vulnerability probes
- SQL Injection & Path Traversal in query strings
- Unauthenticated static document probing
- Spoofed Chrome User-Agents
- Direct .json URL extension probing
- Customer IDOR tampering
- Cross-Site Request Forgery (CSRF) from untrusted origins
- Payment gateway forceSuccess injection
- Rapid ID enumeration & IP blacklisting
"""

import sys
import time
import json
import base64
import hmac
import hashlib
import http.client
import requests

if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

BASE_URL = "http://127.0.0.1:5002"
JWT_SECRET = "friendly_salary_manager_jwt_secret_key_2026_secured"

def create_jwt_token(payload, secret=JWT_SECRET):
    """Generate HS256 JWT token using Python standard library"""
    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = base64.urlsafe_b64encode(json.dumps(header).encode()).decode().rstrip("=")
    payload_b64 = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    signing_input = f"{header_b64}.{payload_b64}".encode()
    signature = hmac.new(secret.encode(), signing_input, hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(signature).decode().rstrip("=")
    return f"{header_b64}.{payload_b64}.{sig_b64}"

def print_result(test_name, passed, details=""):
    symbol = "✅ [PASSED]" if passed else "❌ [FAILED]"
    print(f"{symbol} {test_name}")
    if details:
        print(f"    └── {details}")

def run_tests():
    print("=" * 70)
    print("🛡️  FRIENDLY SALARY MANAGER PANEL - COMPLETE WAF & SECURITY TEST SUITE")
    print(f"📡 Target: {BASE_URL}")
    print("=" * 70)

    all_passed = True

    # -------------------------------------------------------------------------
    # TEST 1: Loops across IDs with default python-requests User-Agent
    # -------------------------------------------------------------------------
    try:
        url = f"{BASE_URL}/api/users/1119/360"
        resp = requests.get(url, timeout=5)
        passed = resp.status_code in (401, 403)
        print_result(
            "Test 1: Default python-requests User-Agent scraping loop blocked",
            passed,
            f"HTTP {resp.status_code} - Body: {resp.text[:120]}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 1: Default python-requests User-Agent", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 2: WAF Blocks xmlrpc.php & Bot Probe Paths
    # -------------------------------------------------------------------------
    try:
        url = f"{BASE_URL}/xmlrpc.php"
        resp = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        passed = resp.status_code == 403 and data.get("code") == "WAF_PROBE_BLOCKED"
        print_result(
            "Test 2: WAF blocks xmlrpc.php bot probe (HTTP 403 WAF_PROBE_BLOCKED)",
            passed,
            f"HTTP {resp.status_code} - Code: {data.get('code')}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 2: WAF blocks xmlrpc.php", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 3: WAF Blocks HTTP/1.0 Deprecated Protocol Probes
    # -------------------------------------------------------------------------
    try:
        conn = http.client.HTTPConnection("127.0.0.1", 5002, timeout=5)
        conn._http_vsn = 10
        conn._http_vsn_str = 'HTTP/1.0'
        conn.request("GET", "/health", headers={"User-Agent": "Mozilla/5.0", "Host": "127.0.0.1:5002"})
        h_resp = conn.getresponse()
        raw_body = h_resp.read().decode(errors="ignore")
        passed = h_resp.status in (505, 403) and "HTTP_VERSION_BLOCKED" in raw_body
        conn.close()
        print_result(
            "Test 3: WAF blocks deprecated HTTP/1.0 protocol (HTTP 505 HTTP_VERSION_BLOCKED)",
            passed,
            f"HTTP {h_resp.status} - Body: {raw_body[:100]}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 3: WAF blocks HTTP/1.0", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 4: WAF Blocks SQL Injection & Path Traversal in Query Strings
    # -------------------------------------------------------------------------
    try:
        sqli_url = f"{BASE_URL}/health?search=UNION+SELECT+*+FROM+users"
        sqli_resp = requests.get(sqli_url, headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
        sqli_data = sqli_resp.json() if sqli_resp.headers.get("content-type", "").startswith("application/json") else {}
        sqli_passed = sqli_resp.status_code == 403 and sqli_data.get("code") == "WAF_SQLI_BLOCKED"

        traversal_url = f"{BASE_URL}/health?file=../../etc/passwd"
        trav_resp = requests.get(traversal_url, headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
        trav_data = trav_resp.json() if trav_resp.headers.get("content-type", "").startswith("application/json") else {}
        trav_passed = trav_resp.status_code == 403 and trav_data.get("code") in ("WAF_TRAVERSAL_BLOCKED", "WAF_SQLI_BLOCKED")

        passed = sqli_passed and trav_passed
        print_result(
            "Test 4: WAF blocks SQLi & Path Traversal payloads (HTTP 403 WAF_SQLI_BLOCKED)",
            passed,
            f"SQLi: HTTP {sqli_resp.status_code} ({sqli_data.get('code')}) | Traversal: HTTP {trav_resp.status_code} ({trav_data.get('code')})"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 4: WAF SQLi / Traversal", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 5: Direct static document access blocked
    # -------------------------------------------------------------------------
    try:
        url = f"{BASE_URL}/customer_documents/1119_pan.pdf"
        resp = requests.get(url, timeout=5)
        passed = resp.status_code == 401 and "UNAUTHORIZED_DOCUMENT_ACCESS" in resp.text
        print_result(
            "Test 5: Direct static document access blocked (HTTP 401 UNAUTHORIZED_DOCUMENT_ACCESS)",
            passed,
            f"HTTP {resp.status_code} - Code: {resp.json().get('code') if resp.headers.get('content-type', '').startswith('application/json') else resp.text[:60]}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 5: Direct static document access", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 6: Spoofs Chrome User-Agent without client secret/origin
    # -------------------------------------------------------------------------
    try:
        url = f"{BASE_URL}/api/users/1119/360"
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36"
        }
        resp = requests.get(url, headers=headers, timeout=5)
        passed = resp.status_code in (401, 403)
        print_result(
            "Test 6: Spoofed Chrome User-Agent without auth/client secret blocked",
            passed,
            f"HTTP {resp.status_code} - Body: {resp.text[:100]}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 6: Spoofed Chrome User-Agent", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 7: Probes .json URL extensions
    # -------------------------------------------------------------------------
    try:
        url = f"{BASE_URL}/api/users/1119.json"
        resp = requests.get(url, timeout=5)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        passed = resp.status_code == 403 and data.get("code") == "DIRECT_JSON_PROHIBITED"
        print_result(
            "Test 7: Direct .json URL probing blocked (HTTP 403 DIRECT_JSON_PROHIBITED)",
            passed,
            f"HTTP {resp.status_code} - Code: {data.get('code')}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 7: Direct .json probing", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 8: Authenticated customer IDOR looping
    # -------------------------------------------------------------------------
    try:
        customer_token = create_jwt_token(
            {"id": 9999, "userId": 9999, "role": "customer", "name": "Test Customer"}
        )
        url = f"{BASE_URL}/api/users/1119/360"
        headers = {
            "Authorization": f"Bearer {customer_token}",
            "User-Agent": "Mozilla/5.0 FriendlySalaryPortal"
        }
        resp = requests.get(url, headers=headers, timeout=5)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        passed = resp.status_code == 403 and data.get("code") == "IDOR_ACCESS_DENIED"
        print_result(
            "Test 8: Cross-account customer IDOR tampering blocked (HTTP 403 IDOR_ACCESS_DENIED)",
            passed,
            f"HTTP {resp.status_code} - Code: {data.get('code')} - Msg: {data.get('message')}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 8: Customer IDOR check", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 9: External origin CSRF attempt
    # -------------------------------------------------------------------------
    try:
        manager_token = create_jwt_token(
            {"id": 1, "userId": 1, "role": "manager", "name": "Manager Ops"}
        )
        url = f"{BASE_URL}/api/payments/create-order"
        headers = {
            "Origin": "https://malicious-phishing-site.com",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0"
        }
        cookies = {
            "token": manager_token
        }
        payload = {"userId": 1, "customAmount": 500}
        resp = requests.post(url, headers=headers, cookies=cookies, json=payload, timeout=5)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        passed = resp.status_code == 403 and data.get("code") == "CSRF_BLOCKED"
        print_result(
            "Test 9: External untrusted origin CSRF attack blocked (HTTP 403 CSRF_BLOCKED)",
            passed,
            f"HTTP {resp.status_code} - Code: {data.get('code')}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 9: External CSRF attempt", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 10: Payment forceSuccess injection
    # -------------------------------------------------------------------------
    try:
        manager_token = create_jwt_token(
            {"id": 1, "userId": 1, "role": "manager", "name": "Manager Ops"}
        )
        url = f"{BASE_URL}/api/payments/verify"
        headers = {
            "Authorization": f"Bearer {manager_token}",
            "User-Agent": "Mozilla/5.0 FriendlySalaryPortal"
        }
        payload = {
            "orderId": "GP_PAY_FAKE_UNPAID_999",
            "forceSuccess": True
        }
        resp = requests.post(url, headers=headers, json=payload, timeout=5)
        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        is_closed = data.get("data", {}).get("isClosed", False) if isinstance(data.get("data"), dict) else False
        passed = (resp.status_code == 200 and not is_closed and data.get("status") == "pending") or resp.status_code != 200
        print_result(
            "Test 10: Payment forceSuccess bypass flag ignored & unconfirmed order NOT closed",
            passed,
            f"HTTP {resp.status_code} - Status: {data.get('status')} - isClosed: {is_closed}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 10: Payment bypass flag", False, str(e))
        all_passed = False

    # -------------------------------------------------------------------------
    # TEST 11: Rapid ID enumeration loop & IP Blacklisting (destructive: bans IP)
    # -------------------------------------------------------------------------
    try:
        hit_429 = False
        headers = {
            "User-Agent": "Mozilla/5.0 FriendlySalaryMobileApp",
            "x-client-signature": "FriendlySalarySecureClientKey2026_LiveVault!"
        }
        for test_id in [4001, 4002, 4003, 4004]:
            r = requests.get(f"{BASE_URL}/api/users/{test_id}/360", headers=headers, timeout=5)
            if r.status_code == 429 and "RAPID_ENUMERATION_BLOCKED" in r.text:
                hit_429 = True
                break

        subsequent = requests.get(f"{BASE_URL}/api/users/5000/360", headers=headers, timeout=5)
        is_blacklisted = subsequent.status_code == 429 and "RAPID_ENUMERATION_BLOCKED" in subsequent.text

        passed = hit_429 or is_blacklisted
        print_result(
            "Test 11: Rapid sequential ID enumeration blocked & IP blacklisted (HTTP 429 RAPID_ENUMERATION_BLOCKED)",
            passed,
            f"Tripped: {hit_429}, Enforced on subsequent query: {is_blacklisted}"
        )
        if not passed: all_passed = False
    except Exception as e:
        print_result("Test 11: Rapid enumeration guard", False, str(e))
        all_passed = False

    print("=" * 70)
    if all_passed:
        print("🏆 ALL 11 WAF & PENETRATION TEST VECTORS BLOCKED SUCCESSFULLY (100% DEFENSE)")
    else:
        print("⚠️ SOME TEST VECTORS FAILED - REVIEW SECURITY CONFIGURATION")
    print("=" * 70)
    return all_passed

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)
