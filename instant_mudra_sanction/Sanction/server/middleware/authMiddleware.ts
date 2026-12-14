import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRETS = [
  process.env.JWT_SECRET,
  'FriendlySalarySuperSecureSecretKey2026!',
  'friendlysalary_super_secret_jwt_key_2026',
  'your_long_random_secret'
].filter(Boolean) as string[];

export const authMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const reqCookies = req.cookies || {};
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const token = reqCookies.token || reqCookies.credit_token || reqCookies.telecaller_token || bearerToken;

    if (!token) {
      res.status(401).json({ status: 'error', message: 'Unauthorized - No token provided' });
      return;
    }

    let decoded: any = null;
    for (const secret of JWT_SECRETS) {
      try {
        decoded = jwt.verify(token, secret);
        if (decoded) break;
      } catch {
        // try next secret
      }
    }

    if (!decoded) {
      res.status(401).json({ status: 'error', message: 'Unauthorized - Invalid or expired token' });
      return;
    }

    (req as any).user = decoded;
    const effectiveUserId = decoded.userId || decoded.id || decoded.managerId;
    if (effectiveUserId) {
      if (!req.body) req.body = {};
      if (!req.body.userId) req.body.userId = effectiveUserId;
      if (!req.params) req.params = {};
      if (!req.params.userId && !decoded.role) req.params.userId = String(effectiveUserId);
    }
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ status: 'error', message: 'Unauthorized - Invalid or expired token' });
  }
};
