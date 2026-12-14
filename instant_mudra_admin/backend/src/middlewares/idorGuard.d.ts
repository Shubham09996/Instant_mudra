import type { Request, Response, NextFunction, RequestHandler } from 'express';

export const enforceUserIdOwnership: RequestHandler;
export function canStaffAccessLead(staffUser: any, internalUserId: number): Promise<boolean>;
export function staffLeadParamGuard(req: Request, res: Response, next: NextFunction, rawUserId: string): Promise<any>;

declare const _default: {
  enforceUserIdOwnership: RequestHandler;
  canStaffAccessLead: (staffUser: any, internalUserId: number) => Promise<boolean>;
  staffLeadParamGuard: (req: Request, res: Response, next: NextFunction, rawUserId: string) => Promise<any>;
};

export default _default;
