import { Request, Response, NextFunction } from 'express';
export declare const COOKIE_OPTIONS: {
    httpOnly: boolean;
    secure: boolean;
    sameSite: 'strict';
    path: string;
};
/**
 * CSRF Validation Middleware:
 * For state-changing methods carrying a session cookie, enforce strict Origin/Referer matching
 * or presence of verified client headers (x-client-signature or x-csrf-token).
 */
export declare const csrfProtection: (req: Request, res: Response, next: NextFunction) => void;
