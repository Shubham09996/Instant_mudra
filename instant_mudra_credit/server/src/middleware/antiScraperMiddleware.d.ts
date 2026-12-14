import { Request, Response, NextFunction } from 'express';
export declare function getClientIp(req: Request): string;
/**
 * Checks if the request comes from an authenticated / logged-in user.
 * Verified via req.user or valid JWT in cookie/header.
 */
export declare function isUserLoggedIn(req: Request): boolean;
/**
 * Anti-Scraping Honeypot / Rapid ID Enumeration Guard.
 * NOTE: As explicitly required, IP blocking logic ONLY applies to logged-out users, NOT logged-in users.
 */
export declare function antiScraperMiddleware(req: Request, res: Response, next: NextFunction): void;
export declare function isIpBlacklisted(ip: string): boolean;
export declare function blacklistIp(ip: string, durationMs?: number, reason?: string): void;
export declare function clearBlacklist(ip?: string): void;
