import type { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import app, { startServer } from './server.js';

// LAYER 1: Helmet Security Headers & Server Fingerprint Removal (index.ts)
app.use(
  helmet({
    xContentTypeOptions: true, // Enforces nosniff to prevent MIME confusion
    xXssProtection: true,       // Cross-site scripting filter
    hidePoweredBy: true,        // Removes "X-Powered-By: Express" header
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    // Keep these false only if internal dashboards embed PDF/document previews in iframes across allowed subdomains
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
    frameguard: false
  })
);

// LAYER 2: Anti-Caching Header for Sensitive Financial & PII APIs (index.ts)
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

// LAYER 3: Block Direct .json URL Probing (index.ts)
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path.toLowerCase().endsWith('.json')) {
    return res.status(403).json({
      status: 'error',
      code: 'DIRECT_JSON_PROHIBITED',
      message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
    });
  }
  next();
});

export { app, startServer };
export default app;
