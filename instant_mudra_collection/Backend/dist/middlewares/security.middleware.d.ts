import { Request, Response, NextFunction } from 'express';
export declare const allowedOrigins: string[];
export declare const isAllowedOrigin: (origin?: string) => boolean;
export declare const isAllowedReferer: (referer?: string) => boolean;
export declare const hasValidClientKey: (req: Request) => boolean;
/**
 * 4. WEB APPLICATION FIREWALL (WAF) & PROBING PROTECTION
 */
export declare const wafMiddleware: (req: Request, res: Response, next: NextFunction) => any;
/**
 * Layer 3: Block Direct .json URL Probing
 */
export declare const blockDirectJson: (req: Request, res: Response, next: NextFunction) => any;
/**
 * 5. SENSITIVE DATA ANTI-CACHING HEADERS
 */
export declare const antiCachingMiddleware: (_req: Request, res: Response, next: NextFunction) => void;
/**
 * 3. SECURE STATIC UPLOADS & DOCUMENTS
 */
export declare const protectStaticDocs: (req: Request, res: Response, next: NextFunction) => any;
/**
 * Cross-Site Request Forgery (CSRF) Defense
 */
export declare const csrfDefenseMiddleware: (req: Request, res: Response, next: NextFunction) => any;
/**
 * Client Verification Middleware: Blocks spoofed browser User-Agents without token or client signature.
 */
export declare const clientVerificationMiddleware: (req: Request, res: Response, next: NextFunction) => any;
declare const _default: {
    wafMiddleware: typeof wafMiddleware;
    blockDirectJson: typeof blockDirectJson;
    antiCachingMiddleware: typeof antiCachingMiddleware;
    protectStaticDocs: typeof protectStaticDocs;
    csrfDefenseMiddleware: typeof csrfDefenseMiddleware;
    clientVerificationMiddleware: typeof clientVerificationMiddleware;
    isAllowedOrigin: typeof isAllowedOrigin;
    isAllowedReferer: typeof isAllowedReferer;
    hasValidClientKey: typeof hasValidClientKey;
    allowedOrigins: string[];
};
export default _default;
