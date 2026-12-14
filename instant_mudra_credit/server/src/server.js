import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoutes.js";
import { AuthController } from "./controllers/authController.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import leadRoutes from "./routes/leadRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import otpRoutes from "./routes/otpRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import breakRoutes from "./routes/breakRoutes.js";
import { testConnection, dbConnectionInfo } from "./config/db.js";
import { UserModel } from "./models/User.js";
import { LeadModel } from "./models/Lead.js";
import { ClickLogModel } from "./models/ClickLog.js";
import { ApiLogModel } from "./models/ApiLog.js";
import { LeadController } from "./controllers/leadController.js";
import { protectStaticDocs } from "./middleware/documentProtection.js";
import {
  authLimiter,
  customerOnboardingLimiter,
  telecallerLeadLimiter,
  documentDownloadLimiter,
  globalLimiter,
} from "./middleware/rateLimiters.js";
import { antiScraperMiddleware } from "./middleware/antiScraperMiddleware.js";
import { csrfProtection } from "./middleware/csrfMiddleware.js";
import compression from "./middleware/compressionMiddleware.js";
import { invalidateCacheMiddleware } from "./middleware/cacheMiddleware.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../env") });
dotenv.config({ path: path.resolve(__dirname, "../env") });
dotenv.config();

const app = express();
const rawPort = process.env.PORT;
const PORT = rawPort && !isNaN(Number(rawPort)) ? Number(rawPort) : (rawPort || 5000);

// ── 1. TRUST PROXY (Required for cPanel / Apache / LiteSpeed / Passenger) ──
app.set("trust proxy", 1);

// ── LAYER 1: HELMET SECURITY HEADERS & SERVER FINGERPRINT REMOVAL ──
app.disable("x-powered-by");
app.use(
  helmet({
    xContentTypeOptions: true, // Enforces nosniff to prevent MIME confusion
    xXssProtection: true,       // Cross-site scripting filter
    hidePoweredBy: true,        // Removes "X-Powered-By: Express" header
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    // Keep these false only if internal dashboards embed PDF/document previews in iframes across allowed subdomains
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
    frameguard: false,
  })
);

// ── 2. BULLETPROOF UNIVERSAL CORS MIDDLEWARE ──
// Explicitly handles allowed origins, credentials, custom headers, and preflight OPTIONS
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With, Accept, Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Cache-Control, Pragma, X-CSRF-Token, X-Client-Signature, X-Geetpay-Client-Key"
  );
  res.setHeader("Access-Control-Expose-Headers", "Content-Range, X-Content-Range, Content-Disposition");
  res.setHeader("Access-Control-Max-Age", "86400"); // 24 hours preflight cache

  // Immediate response for browser preflight OPTIONS requests
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

// Also bind standard express cors as backup
app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
);
app.options("*", cors());

// ── SECTION 3: GZIP / DEFLATE COMPRESSION MIDDLEWARE (Mounted before body parsers) ──
app.use(compression({ threshold: 1024, level: 6 }));

// ── COOKIE PARSER (Required for cookie sessions and document security) ──
app.use(cookieParser());

// ── 3. BODY PARSERS ──
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// ── SECTION 3: IN-MEMORY CACHE MUTATION INVALIDATION ──
app.use(invalidateCacheMiddleware(["/dashboard", "/staff", "/leads", "/loans"]));

// ── LAYER 2: ANTI-CACHING HEADER FOR SENSITIVE FINANCIAL & PII APIS ──
app.use(["/api", "/credit.friendlysalary.site/api", "/allfiles/api", "/allfiles"], (req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  next();
});

// ── LAYER 3: BLOCK DIRECT .JSON URL PROBING ──
app.use((req, res, next) => {
  if (req.path.toLowerCase().endsWith(".json")) {
    return res.status(403).json({
      status: "error",
      code: "DIRECT_JSON_PROHIBITED",
      message: "Direct .json extension endpoint access is prohibited. Please use standard REST API routes.",
    });
  }
  next();
});

// ── LAYER 5: GLOBAL RATE LIMITER (1500 req/15m) ──
app.use(globalLimiter);

// ── LAYER 6: ANTI-SCRAPING HONEYPOT / RAPID ID ENUMERATION GUARD ──
// Note: IP blocking logic applies only to logged-out users; logged-in users are fully exempt
app.use(antiScraperMiddleware);

// ── LAYER 8: CSRF DEFENSE (Validates Origin/Referer for cookie state-changing requests) ──
app.use(csrfProtection);

// ── LAYER 4: LOCKDOWN STATIC DOCUMENT FOLDERS (express.static & streaming) ──
const ensureStorageDirs = () => {
  const dirs = [
    path.join(process.cwd(), "customer_documents"),
    path.join(process.cwd(), "uploads"),
    path.join(process.cwd(), "fi_documents"),
    path.resolve("./customer_documents"),
    "/home/salary/public_html/credit.friendlysalary.site/customer_documents",
    "/home/salary/customer_documents",
  ];
  for (const d of dirs) {
    try {
      if (!fs.existsSync(d)) {
        fs.mkdirSync(d, { recursive: true });
      }
    } catch {}
  }
};
ensureStorageDirs();

const docsDir = process.env.DOCUMENT_STORAGE_PATH || "./customer_documents";
app.use(
  ["/customer_documents", "/api/customer_documents", "/credit.friendlysalary.site/customer_documents", "/allfiles/customer_documents", "/allfiles/api/customer_documents"],
  protectStaticDocs,
  documentDownloadLimiter,
  express.static(docsDir)
);
app.use(
  ["/uploads", "/api/uploads", "/credit.friendlysalary.site/uploads", "/allfiles/uploads", "/allfiles/api/uploads"],
  protectStaticDocs,
  documentDownloadLimiter,
  express.static(docsDir)
);

// ── 4. HEALTH CHECK HANDLER (CPANEL CLOUDLINUX COMPLIANT) ──
const rootHealthHandler = (req, res) => {
  const acceptsJson = req.headers.accept && req.headers.accept.includes("application/json");

  if (acceptsJson) {
    return res.status(200).json({
      status: "healthy",
      service: "Instant Mudra Credit API Server",
      version: "2.0.0",
      frontendOrigin: process.env.CLIENT_URL || "",
      database: `MySQL (${process.env.DB_NAME || "instant_mudra_db"} on ${process.env.DB_HOST || "127.0.0.1"})`,
      timestamp: new Date().toISOString(),
    });
  }

  // CloudLinux cPanel pre/post install validator expects text/html; charset=UTF-8
  res.setHeader("Content-Type", "text/html; charset=UTF-8");
  return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Friendly Salary Credit Panel API Server</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #F0FDFA; color: #042F2E; text-align: center; padding: 60px 20px; margin: 0; }
    .card { background: #FFFFFF; border: 1px solid #CCFBF1; border-radius: 24px; padding: 40px; max-width: 480px; margin: 0 auto; box-shadow: 0 10px 25px rgba(4,47,46,0.06); }
    .badge { display: inline-block; background: #CCFBF1; color: #0D9488; border: 1px solid #99F6E4; padding: 4px 12px; border-radius: 9999px; font-weight: 800; font-size: 12px; }
    h1 { font-size: 20px; font-weight: 900; margin: 16px 0 8px; color: #042F2E; }
    p { font-size: 13px; color: #0F766E; margin: 6px 0; }
    code { background: #F0FDFA; padding: 2px 6px; border-radius: 6px; font-size: 12px; color: #0D9488; font-weight: bold; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">● 200 OK &bull; Healthy</span>
    <h1>Friendly Salary Credit Panel API Server</h1>
    <p>Credit Operations &amp; Underwriting Engine v2.0</p>
    <p style="margin-top: 20px; font-size: 11px; color: #64748B;">Endpoints ready at <code>/api</code> &bull; <code>http://localhost:5000/api</code></p>
  </div>
</body>
</html>`);
};

const apiJsonHealthHandler = (req, res) => {
  res.status(200).json({
    status: "healthy",
    service: "Instant Mudra Credit Panel API Server",
    version: "2.0.0",
    frontendOrigin: process.env.CLIENT_URL || "",
    database: dbConnectionInfo.connected
      ? `MySQL (${dbConnectionInfo.database} on ${dbConnectionInfo.host} as ${dbConnectionInfo.user} - LIVE CONNECTED)`
      : `OFFLINE (${dbConnectionInfo.error || 'Connection Failed'})`,
    db_connected: dbConnectionInfo.connected,
    db_user: dbConnectionInfo.user || process.env.DB_USER || "root",
    timestamp: new Date().toISOString(),
  });
};

// Root routes for cPanel passenger sanity check
app.get("/", rootHealthHandler);
app.get("/health", rootHealthHandler);
app.get("/allfiles", rootHealthHandler);
app.get("/allfiles/health", rootHealthHandler);

// Direct document file streaming routes
app.get("/uploads/:fileName", protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
app.get("/customer_documents/:fileName", protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
app.get("/fi_documents/:fileName", protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
app.get("/fi_documents/:subDir/:fileName", protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
app.get("/fi_documents/:userId/:fileName", protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);

// Static FI documents folder serving
const fiDocsDir = process.env.FI_DOCUMENT_STORAGE_PATH || (fs.existsSync("./fi_documents") ? "./fi_documents" : "/home/salary/public_html/credit.friendlysalary.site/fi_documents");
app.use(
  ["/fi_documents", "/api/fi_documents", "/credit.friendlysalary.site/fi_documents", "/allfiles/fi_documents", "/allfiles/api/fi_documents"],
  protectStaticDocs,
  documentDownloadLimiter,
  express.static(fiDocsDir)
);

// ── SERVE CLIENT STATIC FRONTEND (Localhost Convenience) ──
const clientDir = path.resolve(__dirname, "../../client");
const clientDistDir = path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(clientDistDir)) {
  app.use("/panel", express.static(clientDistDir));
  app.use("/CREDITPANEL", express.static(clientDistDir));
  app.use("/creditpanel", express.static(clientDistDir));
  app.use(express.static(clientDistDir));
} else if (fs.existsSync(clientDir)) {
  app.use("/panel", express.static(clientDir));
  app.use("/CREDITPANEL", express.static(clientDir));
  app.use("/creditpanel", express.static(clientDir));
}

// Direct Webhook / Central Auth compatibility endpoints
app.post(["/AUTH/api/webhook/login", "/auth/api/webhook/login", "/api/webhook/login"], authLimiter, AuthController.login);

// ── 5. MOUNT ROUTES (Seamless support for /api, /uploads, and prefixes) ──
const routePrefixes = [
  "/api",
  "/credit.friendlysalary.site/api",
  "/credit.friendlysalary.site",
  "/allfiles/api",
  "/allfiles",
  ""
];

routePrefixes.forEach((prefix) => {
  app.get(`${prefix}`, apiJsonHealthHandler);
  app.get(`${prefix}/`, apiJsonHealthHandler);
  app.get(`${prefix}/health`, apiJsonHealthHandler);
  app.get(`${prefix}/uploads/:fileName`, protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
  app.get(`${prefix}/customer_documents/:fileName`, protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
  app.get(`${prefix}/fi_documents/:fileName`, protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
  app.get(`${prefix}/fi_documents/:subDir/:fileName`, protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
  app.get(`${prefix}/fi_documents/:userId/:fileName`, protectStaticDocs, documentDownloadLimiter, LeadController.serveDocumentFile);
  app.use(`${prefix}/auth/login`, authLimiter);
  app.use(`${prefix}/auth`, authRoutes);
  app.use(`${prefix}/audit`, auditRoutes);
  app.use(`${prefix}/dashboard`, customerOnboardingLimiter, dashboardRoutes);
  app.use(`${prefix}/leads`, telecallerLeadLimiter, leadRoutes);
  app.use(`${prefix}/credit/leads`, telecallerLeadLimiter, leadRoutes);
  app.use(`${prefix}/credit/lead`, telecallerLeadLimiter, leadRoutes);
  app.use(`${prefix}/credit/case`, telecallerLeadLimiter, leadRoutes);
  app.use(`${prefix}/credit`, telecallerLeadLimiter, leadRoutes);
  app.use(`${prefix}/otp`, authLimiter, otpRoutes);
  app.use(`${prefix}/payments`, paymentRoutes);
  app.use(`${prefix}/break`, breakRoutes);
  app.use(`${prefix}/breaks`, breakRoutes);
  app.use(`${prefix}/telecaller/break`, breakRoutes);
  app.use(`${prefix}/credit/break`, breakRoutes);
});

// ── 6. 404 CATCH-ALL HANDLER ──
app.use((req, res) => {
  res.status(404).json({
    success: false,
    status: "error",
    code: "NOT_FOUND",
    message: `API Route not found: ${req.method} ${req.originalUrl}`,
    hint: "If deployed on cPanel, check that routes start with /api or /credit.friendlysalary.site/api",
  });
});

// ── 7. GLOBAL ERROR HANDLER ──
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }
  const statusCode = err.status || err.statusCode || 500;
  if (statusCode >= 500) {
    console.error("Unhandled Server Error:", err);
  }
  res.status(statusCode).json({
    success: false,
    status: "error",
    message: err.message || "Internal server error",
  });
});

// Process-level unhandled exception safety
process.on("unhandledRejection", (reason, promise) => {
  console.warn("⚠️ Unhandled Rejection at:", promise, "reason:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("⚠️ Uncaught Exception thrown:", err);
});

// ── 8. START SERVER ──
const server = app.listen(PORT, async () => {
  console.log(`====================================================`);
  console.log(` Friendly Salary Credit Panel Server running on port ${PORT}`);
  console.log(` Frontend: http://localhost:5173`);
  console.log(` Backend:  http://localhost:${PORT}/api`);
  console.log(`====================================================`);

  const connected = await testConnection();
  if (connected) {
    try {
      await ClickLogModel.ensureTable();
      await ApiLogModel.ensureTable();
    } catch (e) {
      console.warn("Table ensure warning:", e.message);
    }
  }
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`❌ Port ${PORT} is already in use. Please terminate the process holding port ${PORT} or configure a different PORT in .env.`);
    process.exit(1);
  } else {
    console.error("HTTP Server Error:", err);
  }
});

// Keep process active
setInterval(() => {}, 1000 * 60 * 60);

export default app;
