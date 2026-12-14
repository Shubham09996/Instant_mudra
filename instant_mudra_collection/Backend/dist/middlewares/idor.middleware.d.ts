import { Request, Response, NextFunction } from 'express';
/**
 * Layer 7: Bulletproof IDOR (Insecure Direct Object Reference) Protection
 * Customer Routes Guard: Prevents customer from accessing/tampering with another applicant's records.
 */
export declare const enforceUserIdOwnership: (req: Request, res: Response, next: NextFunction) => any;
/**
 * Staff / Lead Access Verification
 */
export declare const canStaffAccessLead: (staffUser: any, _leadOrUserId: string | number) => Promise<boolean>;
declare const _default: {
    enforceUserIdOwnership: typeof enforceUserIdOwnership;
    canStaffAccessLead: typeof canStaffAccessLead;
};
export default _default;
