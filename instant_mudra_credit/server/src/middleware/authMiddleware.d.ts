export declare function authenticateToken(req: any, res: any, next: any): Promise<any>;
export declare const requireStaffAuth: typeof authenticateToken;
export declare function authorizeRoles(...allowedRoles: any[]): (req: any, res: any, next: any) => any;
