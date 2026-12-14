import { Request, Response, NextFunction } from 'express';
/**
 * Bulletproof Insecure Direct Object Reference (IDOR) Protection.
 * Ensures customers cannot view, query, or mutate another applicant's record.
 */
export declare const enforceUserIdOwnership: (req: Request, res: Response, next: NextFunction) => void;
/**
 * Staff / Lead Access Validator
 * Ensures staff members have active authorization before accessing leads.
 */
export declare const staffLeadAccessGuard: (req: Request, res: Response, next: NextFunction) => void;
