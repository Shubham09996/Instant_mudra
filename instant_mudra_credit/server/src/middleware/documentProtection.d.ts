import { Request, Response, NextFunction } from 'express';
export declare function getAllowedOrigins(): string[];
export declare function isAllowedOrigin(origin?: string): boolean;
export declare function isAllowedReferer(referer?: string): boolean;
/**
 * Protects static document folders and streaming endpoints against unauthenticated access and scrapers.
 */
export declare const protectStaticDocs: (req: Request, res: Response, next: NextFunction) => void;
