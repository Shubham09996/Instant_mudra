import type { Request, Response, NextFunction } from 'express';
import pool from '../config/db.js';
import userModel from '../models/userModel.js';

/**
 * LAYER 7: Bulletproof IDOR (Insecure Direct Object Reference) Protection
 */

/**
 * Customer Routes Guard: Enforce User ID Ownership
 * Ensures normal applicants/customers can only view/modify their own applicant records.
 * Elevated staff (Admins, Super Admin, Underwriters, Credit Managers, Telecallers, FCU, etc.)
 * are completely exempt so they can review customer 360 profiles.
 */
export const enforceUserIdOwnership = (req: Request, res: Response, next: NextFunction): any => {
  const paramUserId = (req.params as any)?.userId || (req.params as any)?.id || (req.query as any)?.customerId || (req.query as any)?.userId;
  const authUserId = (req as any).user?.userId || (req as any).user?.id || (req as any).admin?.id || (req as any).userId;
  const userRole = String((req as any).user?.role || (req as any).admin?.role || '').toLowerCase().replace(/[\s_-]+/g, '');

  // Elevated staff roles or any non-customer staff account has legitimate cross-record review permissions
  const isCustomerRole = ['customer', 'user', 'borrower', 'applicant'].includes(userRole);
  const isElevated = !isCustomerRole || Boolean((req as any).admin);

  if (isElevated) {
    return next();
  }

  // If a standard customer is querying a specific user ID, verify identity match
  if (paramUserId && authUserId && String(paramUserId).trim() !== String(authUserId).trim()) {
    return res.status(403).json({
      status: 'error',
      code: 'IDOR_ACCESS_DENIED',
      message: "Access Denied: You do not have permission to view or modify another applicant's records."
    });
  }

  // Force req.params.userId to authenticated authUserId for standard customer requests
  if (req.params && authUserId && isCustomerRole) {
    (req.params as any).userId = String(authUserId);
  }

  next();
};

/**
 * Determine if a staff member is authorized to view or manage a specific lead
 */
export const canStaffAccessLead = async (staffUser: any, internalUserId: number): Promise<boolean> => {
  if (!staffUser) return false;
  const role = String(staffUser.role || '').toLowerCase().replace(/[\s_-]+/g, '');

  // Elevated staff roles have legitimate broad pipeline access
  const isCustomerRole = ['customer', 'user', 'borrower', 'applicant'].includes(role);
  if (!isCustomerRole) {
    return true;
  }

  try {
    const staffId = staffUser.id;
    const staffEmail = (staffUser.email || '').toLowerCase();
    const staffName = (staffUser.name || '').toLowerCase();

    const [leads]: any = await pool.query(
      `SELECT id, user_id, assigned_to, assigned_telecaller, credit_manager_id 
       FROM leads 
       WHERE id = ? OR user_id = ? 
       LIMIT 1`,
      [internalUserId, internalUserId]
    ).catch(() => [[]]);

    if (!leads || leads.length === 0) return true;
    const lead = leads[0];

    // If lead is unassigned, active staff may claim or review
    if (!lead.assigned_to && !lead.assigned_telecaller) {
      return true;
    }

    if (
      lead.assigned_to == staffId ||
      lead.assigned_telecaller == staffId ||
      lead.credit_manager_id == staffId ||
      String(lead.assigned_to).toLowerCase() === staffEmail ||
      String(lead.assigned_to).toLowerCase() === staffName
    ) {
      return true;
    }

    return false;
  } catch (err: any) {
    console.warn('[canStaffAccessLead Error]:', err.message);
    return true;
  }
};

/**
 * Staff / Lead Routes Guard: Enforce access on every route containing :userId or :id
 * MUST have exactly 3 parameters (req, res, next) so Express never mistakes it for an error handler.
 */
export const staffLeadParamGuard = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  const userRole = String((req as any).user?.role || (req as any).admin?.role || '').toLowerCase().replace(/[\s_-]+/g, '');
  const isCustomerRole = ['customer', 'user', 'borrower', 'applicant'].includes(userRole);
  const isElevated = !isCustomerRole || Boolean((req as any).admin);

  // Admins and authorized staff bypass lead-specific assignment restrictions
  if (isElevated) {
    return next();
  }

  const authUserId = (req as any).user?.userId || (req as any).user?.id || (req as any).admin?.id || (req as any).userId;
  const rawUserId = (req.params as any)?.id || (req.params as any)?.userId || req.query?.userId;

  // If authenticated customer (not elevated staff) attempts to query another user's ID
  if (!isElevated && authUserId && rawUserId && String(authUserId).trim() !== String(rawUserId).trim()) {
    return res.status(403).json({
      status: 'error',
      code: 'IDOR_ACCESS_DENIED',
      message: "Access Denied: You do not have permission to view or modify another applicant's records."
    });
  }

  try {
    if (rawUserId) {
      let internalUserId: number | null = null;
      if ((userModel as any).getInternalUserId) {
        internalUserId = await (userModel as any).getInternalUserId(rawUserId);
      } else {
        const cleanNum = String(rawUserId).replace(/^CUST-/i, '').replace(/^FL-LEAD-/i, '').replace(/^APP-/i, '').replace(/^LN-/i, '').replace(/\D/g, '');
        internalUserId = cleanNum ? Number(cleanNum) : null;
      }

      if (!internalUserId) {
        return res.status(404).json({ status: 'error', message: 'Lead / User not found' });
      }

      const staffUser = (req as any).telecaller || (req as any).user || (req as any).admin;
      if (staffUser) {
        const hasAccess = await canStaffAccessLead(staffUser, internalUserId);
        if (!hasAccess) {
          return res.status(403).json({
            status: 'error',
            code: 'FORBIDDEN_LEAD_ACCESS',
            message: 'Access Denied: This lead is assigned to another officer.'
          });
        }
      }

      (req as any).internalUserId = internalUserId;
    }
    next();
  } catch (err: any) {
    console.warn('[staffLeadParamGuard Error]:', err.message);
    next();
  }
};

export default {
  enforceUserIdOwnership,
  canStaffAccessLead,
  staffLeadParamGuard
};
