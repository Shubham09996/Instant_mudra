import type { RequestHandler } from 'express';

export function sanitizeData<T = any>(data: T): T;
export function sanitizeUserDTO(customer: any): Record<string, any> | null;
export function sanitizeAdminDTO(admin: any): Record<string, any> | null;
export const responseMinimizerMiddleware: RequestHandler;

declare const _default: {
  sanitizeData: typeof sanitizeData;
  sanitizeUserDTO: typeof sanitizeUserDTO;
  sanitizeAdminDTO: typeof sanitizeAdminDTO;
  responseMinimizerMiddleware: RequestHandler;
};

export default _default;
