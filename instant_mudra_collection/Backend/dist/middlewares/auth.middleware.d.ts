import { Request, Response, NextFunction } from 'express';
export declare const JWT_SECRET: string;
export declare const fallbackSecrets: string[];
/**
 * Cryptographic Token Verifier
 */
export declare const verifyJwtToken: (token: string) => any;
/**
 * Layer 8: Browser Sessions, Cookie Hardening & CSRF Defense
 * Secure Cookie Helpers
 */
export declare const setAuthCookie: (res: Response, token: string, cookieName?: string) => void;
export declare const clearAuthCookie: (res: Response, cookieName?: string) => void;
/**
 * 1. ZERO-TRUST BACKEND AUTHENTICATION GATE
 * - Verifies JWT from req.headers.authorization (Bearer <token>) or session cookie
 * - If missing, expired, or invalid: immediately terminates with HTTP 401 UNAUTHORIZED_ACCESS
 */
export declare const authenticateToken: (req: Request, res: Response, next: NextFunction) => any;
/**
 * Optional Token Extractor (for public pages that want to identify active user if token present)
 */
export declare const optionalAuthenticateToken: (req: Request, _res: Response, next: NextFunction) => any;
/**
 * Role-Based Access Control
 */
export declare const requireRole: (...allowedRoles: string[]) => (req: Request, res: Response, next: NextFunction) => any;
declare const _default: {
    authenticateToken: typeof authenticateToken;
    optionalAuthenticateToken: typeof optionalAuthenticateToken;
    requireRole: typeof requireRole;
    setAuthCookie: typeof setAuthCookie;
    clearAuthCookie: typeof clearAuthCookie;
    verifyJwtToken: typeof verifyJwtToken;
    fallbackSecrets: string[];
    JWT_SECRET: string;
};
export default _default;
