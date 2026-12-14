import { Request } from 'express';
export interface UserPayload {
    id?: number | string;
    userId?: number | string;
    email?: string;
    name?: string;
    role?: string;
    dbRole?: string;
    number?: string;
    [key: string]: any;
}
export interface AuthenticatedRequest extends Request {
    user?: UserPayload;
    staffUser?: UserPayload;
    userId?: string | number;
    cookies: {
        token?: string;
        friendlysalary_token?: string;
        telecaller_token?: string;
        [key: string]: string | undefined;
    };
}
export interface SecurityErrorResponse {
    status: 'error';
    code: string;
    message: string;
    details?: any;
}
