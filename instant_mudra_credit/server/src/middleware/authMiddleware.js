import jwt from "jsonwebtoken";
import { UserModel } from "../models/User.js";

const JWT_SECRET = process.env.JWT_SECRET;

export async function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token =
    (authHeader && authHeader.split(" ")[1]) ||
    req.cookies?.token ||
    req.cookies?.friendlysalary_token ||
    req.cookies?.telecaller_token ||
    (typeof req.query?.token === "string" ? req.query.token.trim() : null) ||
    (typeof req.query?.auth_token === "string" ? req.query.auth_token.trim() : null) ||
    (typeof req.query?.credit_auth_token === "string" ? req.query.credit_auth_token.trim() : null);

  if (!token) {
    return res.status(401).json({
      success: false,
      status: "error",
      code: "UNAUTHORIZED",
      message: "Access token missing or not provided",
    });
  }

  let decoded;
  try {
    if (!JWT_SECRET) throw new Error("JWT_SECRET is not configured");
    decoded = jwt.verify(token, JWT_SECRET);
    req.staffUser = decoded;
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: "Session expired or invalid token",
    });
  }

  try {
    let user = null;
    if (decoded.id) {
      user = await UserModel.findById(decoded.id);
    }

    if (!user) {
      if (decoded && (decoded.id || decoded.userId)) {
        req.user = decoded;
        req.userId = decoded.id || decoded.userId;
        return next();
      }
      return res.status(401).json({
        success: false,
        status: "error",
        code: "UNAUTHORIZED",
        message: "Authenticated user was not found",
      });
    }

    req.user = UserModel.formatUserResponse(user);
    req.userId = req.user.id;

    // Strict role check: Only Credit, Sanction, and Admin roles can access Credit Panel resources
    const userRole = String(req.user.dbRole || req.user.role || "").toUpperCase();
    const ALLOWED_CREDIT_PANEL_ROLES = ["CREDIT", "SANCTION", "ADMIN", "SUPER_ADMIN", "SUPERADMIN"];
    const isAllowedRole = ALLOWED_CREDIT_PANEL_ROLES.some((r) => userRole === r || userRole.includes(r));
    if (!isAllowedRole) {
      return res.status(403).json({
        success: false,
        code: "ROLE_UNAUTHORIZED",
        message: `Forbidden: Your staff role (${req.user.dbRole || req.user.role}) is not authorized for the Credit & Sanction Panel.`,
      });
    }

    next();
  } catch (err) {
    console.error("Database error during token authentication:", err);
    return res.status(503).json({
      success: false,
      message: "Unable to verify authenticated user",
    });
  }
}

// Node.js / Express verification helper alias matching the friendlysalary Panels Authentication Integration Guide
export const requireStaffAuth = authenticateToken;

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const userRole = String(req.user.dbRole || req.user.role || "").toUpperCase();
    const isAllowed = allowedRoles.some((r) => {
      const target = String(r).toUpperCase();
      return userRole === target || userRole.includes(target);
    });

    if (!isAllowed) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Your role (${req.user.role || req.user.dbRole}) is not authorized to perform this operation`,
      });
    }

    next();
  };
}

