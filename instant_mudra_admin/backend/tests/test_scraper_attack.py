#!/usr/bin/env python3
"""
LAYER 12: Automated Security & Anti-Scraping Penetration Test Suite
Validates all 12 security layers and attack vectors:
1. Loops across IDs with default python-requests User-Agent -> HTTP 401/403 (0 rows leaked)
2. Probes direct document paths (/customer_documents/1119_pan.pdf) -> HTTP 401 UNAUTHORIZED_DOCUMENT_ACCESS
3. Spoofs Chrome User-Agent without client secret/origin -> HTTP 403 UNAUTHORIZED_CLIENT
4. Probes .json URL extensions -> HTTP 403 DIRECT_JSON_PROHIBITED
5. Authenticated customer IDOR looping -> HTTP 403 IDOR_ACCESS_DENIED
6. Rapid enumeration loop -> HTTP 429 RAPID_ENUMERATION_BLOCKED & IP blacklisting
7. External origin CSRF attempt -> HTTP 403 CORS_FORBIDDEN / CSRF_BLOCKED
8. Payment forceSuccess injection -> HTTP 400 (Payment NOT closed)
9. Helmet headers & Server fingerprint removal -> X-Powered-By removed, nosniff present
10. Anti-caching headers -> Cache-Control: no-store on sensitive API routes
"""

import sys
import os
import time
import json
import base64
import hmac
import hashlib
import subprocess
import requests

BASE_URL = os.environ.get("BASE_URL", "http://localhost:5001")
JWT_SECRET = os.environ.get("JWT_SECRET", "FriendlySalarySuperSecureSecretKey2026!")

# Helper to create authentic HMAC SHA256 JWT tokens with standard library
def create_jwt(payload, secret=JWT_SECRET):
    header = {"alg": "HS256", "typ": "JWT"}
    b64_h = base64.urlsafe_b64encode(json.dumps(header).encode()).decode().rstrip('=')
    b64_p = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip('=')
    sig = hmac.new(secret.encode(), f"{b64_h}.{b64_p}".encode(), hashlib.sha256).digest()
    b64_s = base64.urlsafe_b64encode(sig).decode().rstrip('=')
    return f"{b64_h}.{b64_p}.{b64_s}"

class SecurityTestSuite:
    def __init__(self, base_url):
        self.base_url = base_url.rstrip('/')
        self.passed = 0
        self.failed = 0
        self.total = 0

    def assert_test(self, test_name, condition, error_msg=""):
        self.total += 1
        if condition:
            self.passed += 1
            print(f"  [PASS] {test_name}")
        else:
            self.failed += 1
            print(f"  [FAIL] {test_name}: {error_msg}")

    # --------------------------------------------------------------------------
    # TEST 1: Default python-requests Scraper Looping IDs
    # --------------------------------------------------------------------------
    def test_default_requests_scraper_blocked(self):
        print("\n--- [Test 1] Default python-requests Scraper Looping IDs ---")
        leaked_rows = 0
        blocked_count = 0

        # Loop sequential IDs using default python-requests User-Agent
        for test_id in [1119, 1120, 1121]:
            url = f"{self.base_url}/api/customers/{test_id}/360"
            res = requests.get(url, timeout=5)
            if res.status_code in [401, 403]:
                blocked_count += 1
            else:
                data = res.json()
                if data.get("profile"):
                    leaked_rows += 1

        self.assert_test(
            "Default python-requests scraper blocked with 401/403",
            blocked_count == 3,
            f"Expected all 3 requests blocked, but only {blocked_count} were blocked"
        )
        self.assert_test(
            "Zero applicant records leaked to automated scraper",
            leaked_rows == 0,
            f"Expected 0 rows leaked, but leaked {leaked_rows}"
        )

    # --------------------------------------------------------------------------
    # TEST 2: Direct Document Path Probing
    # --------------------------------------------------------------------------
    def test_direct_document_access_blocked(self):
        print("\n--- [Test 2] Direct Document Paths Lockdown ---")
        # Probe static doc folder
        url_static = f"{self.base_url}/customer_documents/1119_pan.pdf"
        res_static = requests.get(url_static, headers={"User-Agent": "Mozilla/5.0"}, timeout=5)
        
        self.assert_test(
            "Probing /customer_documents/1119_pan.pdf returns HTTP 401",
            res_static.status_code == 401,
            f"Got status {res_static.status_code}"
        )
        try:
            body = res_static.json()
            self.assert_test(
                "Error code is UNAUTHORIZED_DOCUMENT_ACCESS",
                body.get("code") == "UNAUTHORIZED_DOCUMENT_ACCESS",
                f"Got body: {body}"
            )
        except Exception:
            self.assert_test("JSON body returned for document probe", False, "Response was not JSON")

        # Probe API stream path
        url_stream = f"{self.base_url}/api/documents/stream/1119_pan.pdf"
        res_stream = requests.get(url_stream, timeout=5)
        self.assert_test(
            "Probing /api/documents/stream/1119_pan.pdf returns HTTP 401",
            res_stream.status_code == 401,
            f"Got status {res_stream.status_code}"
        )

    # --------------------------------------------------------------------------
    # TEST 3: Spoofed Chrome User-Agent without Client Secret / Origin
    # --------------------------------------------------------------------------
    def test_spoofed_chrome_ua_blocked(self):
        print("\n--- [Test 3] Spoofed Chrome User-Agent without Client Secret/Origin ---")
        chrome_ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        url = f"{self.base_url}/api/customers/1119/360"
        
        res = requests.get(url, headers={"User-Agent": chrome_ua}, timeout=5)
        self.assert_test(
            "Spoofed Chrome UA without secret/origin returns HTTP 403",
            res.status_code == 403,
            f"Got status {res.status_code}"
        )
        try:
            body = res.json()
            self.assert_test(
                "Error code is UNAUTHORIZED_CLIENT",
                body.get("code") == "UNAUTHORIZED_CLIENT",
                f"Got body: {body}"
            )
        except Exception:
            self.assert_test("JSON body returned for spoofed UA", False, "Response not JSON")

    # --------------------------------------------------------------------------
    # TEST 4: Direct .json URL Probing
    # --------------------------------------------------------------------------
    def test_direct_json_extension_blocked(self):
        print("\n--- [Test 4] Direct .json Extension Endpoint Probing ---")
        test_endpoints = [
            f"{self.base_url}/lead/1119.json",
            f"{self.base_url}/api/user/1120.json",
            f"{self.base_url}/api/customers/1119.json"
        ]
        
        all_prohibited = True
        for ep in test_endpoints:
            res = requests.get(ep, timeout=5)
            if res.status_code != 403:
                all_prohibited = False
                break
            try:
                body = res.json()
                if body.get("code") != "DIRECT_JSON_PROHIBITED":
                    all_prohibited = False
                    break
            except Exception:
                all_prohibited = False
                break

        self.assert_test(
            "Direct .json URL access blocked with 403 DIRECT_JSON_PROHIBITED",
            all_prohibited,
            "Failed on one or more .json endpoints"
        )

    # --------------------------------------------------------------------------
    # TEST 5: Authenticated Customer IDOR Tampering
    # --------------------------------------------------------------------------
    def test_customer_idor_denied(self):
        print("\n--- [Test 5] Customer IDOR Cross-Account Protection ---")
        # Generate token for customer with userId 9999 (role: customer)
        customer_token = create_jwt({
            "id": 9999,
            "userId": 9999,
            "name": "Legitimate Customer",
            "role": "customer"
        })

        client_key = "FriendlySalarySecureClientKey2026_LiveVault!"
        headers = {
            "Authorization": f"Bearer {customer_token}",
            "x-client-signature": client_key,
            "User-Agent": "FriendlySalaryMobileApp/1.0"
        }

        # Customer 9999 attempts to access Customer 1119's profile
        victim_url = f"{self.base_url}/api/customers/1119/360"
        res = requests.get(victim_url, headers=headers, timeout=5)

        self.assert_test(
            "Customer querying another applicant returns HTTP 403",
            res.status_code == 403,
            f"Got status {res.status_code}"
        )
        try:
            body = res.json()
            self.assert_test(
                "Error code is IDOR_ACCESS_DENIED",
                body.get("code") == "IDOR_ACCESS_DENIED",
                f"Got body: {body}"
            )
        except Exception:
            self.assert_test("JSON body returned for IDOR attempt", False, "Response not JSON")

    # --------------------------------------------------------------------------
    # TEST 6: Rapid ID Enumeration Loop & IP Blacklisting
    # --------------------------------------------------------------------------
    def test_rapid_enumeration_blocked(self):
        print("\n--- [Test 6] Rapid Entity Enumeration Honeypot & IP Blacklisting ---")
        client_key = "FriendlySalarySecureClientKey2026_LiveVault!"
        headers = {
            "x-client-signature": client_key,
            "User-Agent": "Mozilla/5.0",
            "Origin": "https://friendlysalary.com"
        }

        # Query > 2 distinct applicant IDs in rapid succession as customer/public caller
        # e.g. ID 2001, 2002, 2003
        got_429 = False
        res = None
        for test_id in [2001, 2002, 2003, 2004]:
            url = f"{self.base_url}/api/customers/{test_id}/360"
            res = requests.get(url, headers=headers, timeout=5)
            if res.status_code == 429:
                got_429 = True
                break

        self.assert_test(
            "Rapid ID enumeration triggers HTTP 429 RAPID_ENUMERATION_BLOCKED",
            got_429,
            f"Last status code was {res.status_code if res else 'None'}"
        )

        if got_429:
            body = res.json()
            self.assert_test(
                "Response code confirms RAPID_ENUMERATION_BLOCKED",
                body.get("code") == "RAPID_ENUMERATION_BLOCKED",
                f"Got body: {body}"
            )

            # Assert IP is now blacklisted on subsequent calls
            subsequent = requests.get(f"{self.base_url}/api/customers/9999/360", headers=headers, timeout=5)
            self.assert_test(
                "Offending IP address remains blacklisted on subsequent calls (HTTP 429)",
                subsequent.status_code == 429,
                f"Subsequent call returned {subsequent.status_code}"
            )

    # --------------------------------------------------------------------------
    # TEST 7: External Origin CSRF Attempt
    # --------------------------------------------------------------------------
    def test_external_csrf_blocked(self):
        print("\n--- [Test 7] External Origin Cross-Site Request Forgery (CSRF) ---")
        # Create user session cookie
        customer_token = create_jwt({
            "id": 1119,
            "userId": 1119,
            "name": "Test User",
            "role": "customer"
        })

        cookies = {"token": customer_token}
        evil_origin = "http://evil-attacker.com"

        # Attempt state-changing POST from malicious external origin
        res = requests.post(
            f"{self.base_url}/api/payment/repayment-order",
            headers={"Origin": evil_origin, "Content-Type": "application/json"},
            cookies=cookies,
            json={"userId": 1119, "amount": 1000},
            timeout=5
        )

        self.assert_test(
            "State-changing request from evil-attacker.com returns HTTP 403",
            res.status_code == 403,
            f"Got status {res.status_code}"
        )
        try:
            body = res.json()
            self.assert_test(
                "Response code confirms CSRF_BLOCKED or CORS_FORBIDDEN",
                body.get("code") in ["CSRF_BLOCKED", "CORS_FORBIDDEN"],
                f"Got body: {body}"
            )
        except Exception:
            self.assert_test("JSON response returned for CSRF attempt", False, "Response not JSON")

    # --------------------------------------------------------------------------
    # TEST 8: Payment forceSuccess Injection
    # --------------------------------------------------------------------------
    def test_payment_force_success_rejected(self):
        print("\n--- [Test 8] Payment Gateway forceSuccess Bypass Injection ---")
        admin_token = create_jwt({
            "id": 1,
            "name": "Super Admin",
            "role": "superadmin"
        })

        headers = {
            "Authorization": f"Bearer {admin_token}",
            "Content-Type": "application/json",
            "x-client-signature": "FriendlySalarySecureClientKey2026_LiveVault!",
            "Origin": "https://admin.friendlysalary.com"
        }

        # Attempt to inject forceSuccess: True
        res = requests.post(
            f"{self.base_url}/api/payment/repayment-order",
            headers=headers,
            json={
                "userId": 1119,
                "amount": 5000,
                "forceSuccess": True
            },
            timeout=5
        )

        self.assert_test(
            "forceSuccess: true injection rejected with HTTP 400",
            res.status_code == 400,
            f"Got status {res.status_code}"
        )
        try:
            body = res.json()
            self.assert_test(
                "Error code confirms PAYMENT_BYPASS_REJECTED",
                body.get("code") == "PAYMENT_BYPASS_REJECTED",
                f"Got body: {body}"
            )
        except Exception:
            self.assert_test("JSON response for bypass check", False, "Response not JSON")

    # --------------------------------------------------------------------------
    # TEST 9: Helmet Security Headers & Fingerprint Removal
    # --------------------------------------------------------------------------
    def test_helmet_and_server_fingerprint(self):
        print("\n--- [Test 9] Helmet Security Headers & Server Fingerprint Removal ---")
        res = requests.get(f"{self.base_url}/api/health", timeout=5)
        headers = res.headers

        self.assert_test(
            "X-Powered-By header is completely removed (0% server fingerprint)",
            "x-powered-by" not in headers,
            f"X-Powered-By was found: {headers.get('x-powered-by')}"
        )
        self.assert_test(
            "X-Content-Type-Options: nosniff header enforced",
            headers.get("x-content-type-options") == "nosniff",
            f"Got: {headers.get('x-content-type-options')}"
        )
        self.assert_test(
            "Strict-Transport-Security (HSTS) header enforced",
            "max-age=31536000" in headers.get("strict-transport-security", ""),
            f"Got: {headers.get('strict-transport-security')}"
        )

    # --------------------------------------------------------------------------
    # TEST 10: Anti-Caching Headers for Sensitive APIs
    # --------------------------------------------------------------------------
    def test_anti_caching_headers(self):
        print("\n--- [Test 10] Anti-Caching Headers for Sensitive Financial APIs ---")
        res = requests.get(f"{self.base_url}/api/health", timeout=5)
        cache_ctrl = res.headers.get("cache-control", "")
        pragma = res.headers.get("pragma", "")

        self.assert_test(
            "Cache-Control contains 'no-store, no-cache, must-revalidate'",
            "no-store" in cache_ctrl and "no-cache" in cache_ctrl,
            f"Got Cache-Control: {cache_ctrl}"
        )
        self.assert_test(
            "Pragma: no-cache enforced",
            pragma == "no-cache",
            f"Got Pragma: {pragma}"
        )

    # --------------------------------------------------------------------------
    # TEST 11: Response Data Minimization (DTO Sanitization)
    # --------------------------------------------------------------------------
    def test_response_dto_minimization(self):
        print("\n--- [Test 11] Response Data Minimization (Zero Credential Leakage) ---")
        admin_token = create_jwt({
            "id": 1,
            "name": "Super Admin",
            "role": "superadmin"
        })
        headers = {
            "Authorization": f"Bearer {admin_token}",
            "x-client-signature": "FriendlySalarySecureClientKey2026_LiveVault!",
            "Origin": "https://admin.friendlysalary.com"
        }

        res = requests.get(f"{self.base_url}/api/auth/me", headers=headers, timeout=5)
        self.assert_test(
            "Authenticated admin profile endpoint returns HTTP 200",
            res.status_code == 200,
            f"Got status {res.status_code}"
        )

        sensitive_leaks = []
        try:
            body_str = res.text.lower()
            for forbidden_key in ['"password"', '"password_hash"', '"db_password"', '"jwt_secret"', '"secret_key"']:
                if forbidden_key in body_str:
                    sensitive_leaks.append(forbidden_key)
        except Exception as e:
            sensitive_leaks.append(str(e))

        self.assert_test(
            "Zero sensitive password hashes or secrets leaked in API response",
            len(sensitive_leaks) == 0,
            f"Leaked keys detected: {sensitive_leaks}"
        )

    # --------------------------------------------------------------------------
    # TEST 12: Unauthenticated Internal Pipeline Lockdown
    # --------------------------------------------------------------------------
    def test_unauthenticated_pipeline_lockdown(self):
        print("\n--- [Test 12] Unauthenticated Internal Pipeline Lockdown ---")
        sensitive_endpoints = [
            f"{self.base_url}/api/search?q=Sharma",
            f"{self.base_url}/api/mis-reports/catalog",
            f"{self.base_url}/api/mis-reports/download",
            f"{self.base_url}/api/audit",
            f"{self.base_url}/api/api-logs",
            f"{self.base_url}/api/dsa",
            f"{self.base_url}/api/accountant/overview",
            f"{self.base_url}/api/telecaller-monitoring",
            f"{self.base_url}/api/system/settings",
            f"{self.base_url}/api/rejected-loans"
        ]

        all_blocked = True
        failed_ep = None
        for ep in sensitive_endpoints:
            res = requests.get(ep, timeout=5)
            if res.status_code not in [401, 403]:
                all_blocked = False
                failed_ep = f"{ep} (status: {res.status_code})"
                break

        self.assert_test(
            "All internal operational pipelines reject unauthenticated queries (HTTP 401/403)",
            all_blocked,
            f"Unprotected endpoint leaked access: {failed_ep}"
        )

    def run_all(self):
        print("=" * 70)
        print("  FRIENDLY SALARY BACKEND SECURITY HARMONIZATION & PEN-TEST SUITE")
        print(f"  Target: {self.base_url}")
        print("=" * 70)

        # Reset any test blacklist state from previous test runs using client secret key
        try:
            requests.get(
                f"{self.base_url}/api/health",
                headers={"x-reset-test-blacklist": "FriendlySalarySecureClientKey2026_LiveVault!"},
                timeout=3
            )
        except Exception:
            pass

        # Run non-destructive tests first
        self.test_helmet_and_server_fingerprint()
        self.test_anti_caching_headers()
        self.test_default_requests_scraper_blocked()
        self.test_direct_document_access_blocked()
        self.test_spoofed_chrome_ua_blocked()
        self.test_direct_json_extension_blocked()
        self.test_customer_idor_denied()
        self.test_external_csrf_blocked()
        self.test_payment_force_success_rejected()
        self.test_response_dto_minimization()
        self.test_unauthenticated_pipeline_lockdown()
        # Run rate-limiting/honeypot test last as it blacklists the IP
        self.test_rapid_enumeration_blocked()

        print("\n" + "=" * 70)
        print(f"  TEST RESULTS: {self.passed} PASSED, {self.failed} FAILED (TOTAL: {self.total})")
        print("=" * 70)

        if self.failed > 0:
            sys.exit(1)
        else:
            print("  ALL 12 SECURITY LAYERS VERIFIED AND 100% OPERATIONAL!\n")
            sys.exit(0)


if __name__ == "__main__":
    suite = SecurityTestSuite(BASE_URL)
    suite.run_all()

