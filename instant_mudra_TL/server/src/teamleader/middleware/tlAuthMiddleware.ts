import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import pool from '../../config/db';

const ALLOWED_TL_ROLES = [
  'tl',
  'team_leader',
  'teamleader',
  'credit_team_leader',
  'collection_team_leader',
  'admin',
  'superadmin'
];

const isAllowedTlRole = (role: string): boolean => {
  const r = (role || '').toLowerCase();
  return (
    ALLOWED_TL_ROLES.includes(r) ||
    r.includes('team_leader') ||
    r.includes('teamleader') ||
    r.endsWith('_tl')
  );
};

export interface AuthenticatedUser {
  id: number;
  email: string;
  name: string;
  role: string;
  branch_id: number | null;
  branch_name?: string | null;
  branch_code?: string | null;
  sessionId?: string;
  iat?: number;
  exp?: number;
}

export const requireTlAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    const cookieToken = req.cookies?.tl_token || req.cookies?.token;
    const queryToken = req.query?.token as string | undefined;

    const token = bearerToken || cookieToken || queryToken;

    if (!token) {
      res.status(401).json({
        status: 'error',
        code: 'AUTH_REQUIRED',
        message: 'Authentication required. Please provide a valid Friendly Salary Team Leader JWT token.'
      });
      return;
    }

    const secret = process.env.JWT_SECRET || 'FriendlySalarySuperSecureSecretKey2026!';
    let decoded: AuthenticatedUser;

    try {
      decoded = jwt.verify(token, secret) as AuthenticatedUser;
    } catch (err: any) {
      if (err.name === 'TokenExpiredError') {
        try {
          decoded = jwt.verify(token, secret, { ignoreExpiration: true }) as AuthenticatedUser;
        } catch {
          throw err;
        }
      } else {
        throw err;
      }
    }

    const userRole = (decoded.role || '').toUpperCase();

    // Verify authorized roles
    if (!isAllowedTlRole(userRole)) {
      res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN_ROLE',
        message: 'Access denied: Team Leader (TL) or Admin role required.'
      });
      return;
    }

    // Ensure branch_id and branch_name are loaded from panel_users & branches
    if (!decoded.branch_id && userRole !== 'ADMIN' && userRole !== 'SUPERADMIN') {
      try {
        const [rows]: any = await pool.query(
          `SELECT pu.id, pu.name, pu.email, pu.role, pu.branch_id, b.name as branch_name, b.code as branch_code
           FROM panel_users pu
           LEFT JOIN branches b ON b.id = pu.branch_id
           WHERE pu.id = ? LIMIT 1`,
          [decoded.id]
        );
        if (rows && rows.length > 0) {
          decoded.branch_id = rows[0].branch_id ? Number(rows[0].branch_id) : null;
          decoded.branch_name = rows[0].branch_name || null;
          decoded.branch_code = rows[0].branch_code || null;
        }
      } catch (dbErr: any) {
        console.warn('[TL Auth DB Hydrate Notice]:', dbErr.message);
      }
    }

    // Strict Scoping Constraint: TL must have an assigned branch
    if (userRole !== 'ADMIN' && userRole !== 'SUPERADMIN' && !decoded.branch_id) {
      res.status(403).json({
        status: 'error',
        code: 'BRANCH_UNASSIGNED',
        message: 'Access denied: Team Leader is not assigned to any branch.'
      });
      return;
    }

    (req as any).user = decoded;
    (req as any).telecaller = decoded;

    next();
  } catch (error: any) {
    res.status(401).json({
      status: 'error',
      code: 'INVALID_TOKEN',
      message: error.message || 'Session expired or invalid token'
    });
  }
};
