import os
import re

base_dir = r"d:\friendly_salary\friendly_salary_front_RM"

# 1. Update router-BWZpS8FB.js
print("--- Updating router-BWZpS8FB.js ---")
router_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\router-BWZpS8FB.js")
with open(router_path, "r", encoding="utf-8") as f:
    router_content = f.read()

# Replace Route$19 root route head
old_root_pattern = r'var Route\$19 = createRootRouteWithContext\(\)\(\{\s*head: \(\) => \(\{\s*meta: \[[\s\S]*?\],\s*links: \[[\s\S]*?\]\s*\}\)'

new_root_head = '''var Route$19 = createRootRouteWithContext()({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1, maximum-scale=5"
			},
			{ title: "Friendly Salary — Short Term Personal Loans in India from ₹10,000" },
			{
				name: "description",
				content: "Instant short term personal loans for Indian salaried professionals: ₹10,000 to ₹2,00,000 with 100% digital Aadhaar e-KYC and fast bank disbursal in 10 minutes."
			},
			{
				name: "keywords",
				content: "friendly salary, salary advance loan, instant personal loan online, short term loans india, emergency loan app, quick cash loan, bad cibil personal loan, same day disbursal loan, payday advance"
			},
			{
				name: "author",
				content: "Friendly Salary"
			},
			{
				name: "robots",
				content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
			},
			{
				name: "theme-color",
				content: "#042f2e"
			},
			{
				name: "apple-mobile-web-app-capable",
				content: "yes"
			},
			{
				name: "apple-mobile-web-app-status-bar-style",
				content: "black-translucent"
			},
			{
				name: "apple-mobile-web-app-title",
				content: "Friendly Salary"
			},
			{
				name: "application-name",
				content: "Friendly Salary"
			},
			{
				name: "format-detection",
				content: "telephone=no"
			},
			{
				property: "og:site_name",
				content: "Friendly Salary"
			},
			{
				property: "og:type",
				content: "website"
			},
			{
				property: "og:url",
				content: "https://friendlysalary.com/"
			},
			{
				property: "og:title",
				content: "Friendly Salary — Short Term Personal Loans in India from ₹10,000"
			},
			{
				property: "og:description",
				content: "Get instant salary advances & personal loans from ₹10,000 to ₹2,00,000. 100% digital e-KYC, direct bank disbursal within 10 minutes by RBI-registered NBFC partners."
			},
			{
				property: "og:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:secure_url",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:type",
				content: "image/png"
			},
			{
				property: "og:image:width",
				content: "1200"
			},
			{
				property: "og:image:height",
				content: "630"
			},
			{
				property: "og:image:alt",
				content: "Friendly Salary — Instant Short Term Personal Loans"
			},
			{
				property: "og:locale",
				content: "en_IN"
			},
			{
				name: "twitter:card",
				content: "summary_large_image"
			},
			{
				name: "twitter:site",
				content: "@friendlysalary"
			},
			{
				name: "twitter:title",
				content: "Friendly Salary — Short Term Personal Loans in India"
			},
			{
				name: "twitter:description",
				content: "Instant short term personal loans & salary advance from ₹10,000 to ₹2,00,000 with 100% digital e-KYC and 10-minute disbursal."
			},
			{
				name: "twitter:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				name: "twitter:image:alt",
				content: "Friendly Salary Instant Personal Loans"
			}
		],
		links: [
			{
				rel: "canonical",
				href: "https://friendlysalary.com/"
			},
			{
				rel: "stylesheet",
				href: styles_default
			},
			{
				rel: "preconnect",
				href: "https://fonts.googleapis.com"
			},
			{
				rel: "preconnect",
				href: "https://fonts.gstatic.com",
				crossOrigin: "anonymous"
			},
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
			},
			{
				rel: "icon",
				href: "/favicon.svg",
				type: "image/svg+xml"
			},
			{
				rel: "icon",
				href: "/favicon.ico",
				type: "image/x-icon",
				sizes: "any"
			},
			{
				rel: "icon",
				href: "/favicon-32x32.png",
				type: "image/png",
				sizes: "32x32"
			},
			{
				rel: "icon",
				href: "/favicon-16x16.png",
				type: "image/png",
				sizes: "16x16"
			},
			{
				rel: "apple-touch-icon",
				href: "/apple-touch-icon.png",
				sizes: "180x180"
			},
			{
				rel: "manifest",
				href: "/site.webmanifest"
			}
		]
	})'''

router_content, count = re.subn(old_root_pattern, new_root_head, router_content, count=1)
print(f"Replaced Root Route Head: {count == 1}")

# In Route$18 (index route), add og:image specifically
old_index_meta = '''		meta: [
			{ title: title$6 },
			{
				name: "description",
				content: description$6
			},
			{
				property: "og:title",
				content: title$6
			},
			{
				property: "og:description",
				content: description$6
			}
		],'''

new_index_meta = '''		meta: [
			{ title: title$6 },
			{
				name: "description",
				content: description$6
			},
			{
				property: "og:title",
				content: title$6
			},
			{
				property: "og:description",
				content: description$6
			},
			{
				property: "og:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:secure_url",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:type",
				content: "image/png"
			},
			{
				property: "og:image:width",
				content: "1200"
			},
			{
				property: "og:image:height",
				content: "630"
			},
			{
				property: "og:image:alt",
				content: "Friendly Salary — Short Term Personal Loans in India"
			},
			{
				name: "twitter:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				name: "twitter:image:alt",
				content: "Friendly Salary — Short Term Personal Loans in India"
			}
		],'''

if old_index_meta in router_content:
    router_content = router_content.replace(old_index_meta, new_index_meta)
    print("Replaced Index Route meta with full OG tags!")

with open(router_path, "w", encoding="utf-8") as f:
    f.write(router_content)
print("Updated router-BWZpS8FB.js")

# 2. Update frontend/server.mjs
print("--- Updating frontend/server.mjs ---")
server_mjs_path = os.path.join(base_dir, r"frontend\server.mjs")
with open(server_mjs_path, "r", encoding="utf-8") as f:
    s_mjs = f.read()

# Add .webmanifest to MIME_TYPES
if "'.webmanifest'" not in s_mjs:
    s_mjs = s_mjs.replace("'.json': 'application/json; charset=utf-8',", "'.json': 'application/json; charset=utf-8',\n  '.webmanifest': 'application/manifest+json; charset=utf-8',")

# Update <head> in user-portal routes HTML template
old_portal_head = '''<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Friendly Salary | Customer Portal & Repayment</title>
  <link rel="icon" type="image/x-icon" href="/favicon.ico?v=3">
  <link rel="icon" type="image/png" href="/favicon.png?v=3">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3">'''

new_portal_head = '''<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5">
  <title>Friendly Salary | Customer Portal & Instant Loans</title>
  <meta name="description" content="Friendly Salary Customer Portal: Apply online, complete digital e-KYC, check loan approval status and make instant repayments.">
  <meta name="keywords" content="friendly salary, loan dashboard, apply loan, instant personal loan, salary advance login, loan repayment">
  <meta name="author" content="Friendly Salary">
  <meta name="robots" content="index, follow">
  <meta name="theme-color" content="#042f2e">
  <link rel="canonical" href="https://friendlysalary.com${cleanPath}">

  <!-- Favicons -->
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="icon" type="image/x-icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">

  <!-- Open Graph / Facebook -->
  <meta property="og:site_name" content="Friendly Salary">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Friendly Salary | Customer Portal & Instant Loans">
  <meta property="og:description" content="Instant short term personal loans & salary advance from ₹10,000 to ₹2,00,000. 100% digital e-KYC and 10-minute disbursal.">
  <meta property="og:url" content="https://friendlysalary.com${cleanPath}">
  <meta property="og:image" content="https://friendlysalary.com/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Friendly Salary — Instant Short Term Personal Loans">

  <!-- Twitter -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@friendlysalary">
  <meta name="twitter:title" content="Friendly Salary | Customer Portal & Instant Loans">
  <meta name="twitter:description" content="Instant short term personal loans & salary advance from ₹10,000 to ₹2,00,000. 100% digital e-KYC and 10-minute disbursal.">
  <meta name="twitter:image" content="https://friendlysalary.com/og-image.png">'''

if old_portal_head in s_mjs:
    s_mjs = s_mjs.replace(old_portal_head, new_portal_head)
    print("Updated <head> in user-portal template in server.mjs")

with open(server_mjs_path, "w", encoding="utf-8") as f:
    f.write(s_mjs)
print("Updated server.mjs")

# 3. Update loan-dashboard.html
print("--- Updating loan-dashboard.html ---")
ld_path = os.path.join(base_dir, r"frontend\build\dist\client\loan-dashboard.html")
if os.path.exists(ld_path):
    with open(ld_path, "r", encoding="utf-8") as f:
        ld_content = f.read()
    
    old_ld_head = '''<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Loan Tracking Dashboard | Friendly Salary</title>
  <link rel="icon" type="image/x-icon" href="/favicon.ico?v=3">
  <link rel="icon" type="image/png" href="/favicon.png?v=3">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3">'''

    new_ld_head = '''<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Loan Tracking Dashboard | Friendly Salary</title>
  <meta name="description" content="Track your Friendly Salary loan application status, sanction letter and live repayment schedule.">
  <meta name="theme-color" content="#042f2e">
  <link rel="canonical" href="https://friendlysalary.com/loan-dashboard">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="icon" type="image/x-icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta property="og:site_name" content="Friendly Salary">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Loan Tracking Dashboard | Friendly Salary">
  <meta property="og:description" content="Track your Friendly Salary loan application status, sanction letter and live repayment schedule.">
  <meta property="og:image" content="https://friendlysalary.com/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="https://friendlysalary.com/og-image.png">'''

    if old_ld_head in ld_content:
        ld_content = ld_content.replace(old_ld_head, new_ld_head)
        with open(ld_path, "w", encoding="utf-8") as f:
            f.write(ld_content)
        print("Updated loan-dashboard.html")

# 4. Update robots.txt to point to sitemap.xml
robots_path = os.path.join(base_dir, r"frontend\build\dist\client\robots.txt")
with open(robots_path, "r", encoding="utf-8") as f:
    r_text = f.read()
if "sitemap.xml" not in r_text:
    r_text += "\n\nSitemap: https://friendlysalary.com/sitemap.xml\n"
    with open(robots_path, "w", encoding="utf-8") as f:
        f.write(r_text)
    print("Updated robots.txt with Sitemap reference.")

# 5. Create sitemap.xml
sitemap_path = os.path.join(base_dir, r"frontend\build\dist\client\sitemap.xml")
sitemap_xml = '''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://friendlysalary.com/</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/apply</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/about</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/contact</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/loans</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/calculator</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/rates-terms</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/coverage</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/reviews</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/faq</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/blog</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/privacy</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/terms</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/fair-practice-code</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/grievance-redressal</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/responsible-lending</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/refund-policy</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/disclaimer</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://friendlysalary.com/repay</loc>
    <lastmod>2026-11-14</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>
'''

with open(sitemap_path, "w", encoding="utf-8") as f:
    f.write(sitemap_xml)
print("Created sitemap.xml")

print("--- All SEO, Meta Tags, OG Tags, and Favicons applied! ---")

