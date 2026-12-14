"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireTlAuth = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = __importDefault(require("../../config/db"));
const ALLOWED_TL_ROLES = [
    'tl',
    'team_leader',
    'teamleader',
    'credit_team_leader',
    'collection_team_leader',
    'admin',
    'superadmin'
];
const isAllowedTlRole = (role) => {
    const r = (role || '').toLowerCase();
    return (ALLOWED_TL_ROLES.includes(r) ||
        r.includes('team_leader') ||
        r.includes('teamleader') ||
        r.endsWith('_tl'));
};
const requireTlAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
        const cookieToken = req.cookies?.tl_token || req.cookies?.token;
        const queryToken = req.query?.token;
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
        let decoded;
        try {
            decoded = jsonwebtoken_1.default.verify(token, secret);
        }
        catch (err) {
            if (err.name === 'TokenExpiredError') {
                try {
                    decoded = jsonwebtoken_1.default.verify(token, secret, { ignoreExpiration: true });
                }
                catch {
                    throw err;
                }
            }
            else {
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
                const [rows] = await db_1.default.query(`SELECT pu.id, pu.name, pu.email, pu.role, pu.branch_id, b.name as branch_name, b.code as branch_code
           FROM panel_users pu
           LEFT JOIN branches b ON b.id = pu.branch_id
           WHERE pu.id = ? LIMIT 1`, [decoded.id]);
                if (rows && rows.length > 0) {
                    decoded.branch_id = rows[0].branch_id ? Number(rows[0].branch_id) : null;
                    decoded.branch_name = rows[0].branch_name || null;
                    decoded.branch_code = rows[0].branch_code || null;
                }
            }
            catch (dbErr) {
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
        req.user = decoded;
        req.telecaller = decoded;
        next();
    }
    catch (error) {
        res.status(401).json({
            status: 'error',
            code: 'INVALID_TOKEN',
            message: error.message || 'Session expired or invalid token'
        });
    }
};
exports.requireTlAuth = requireTlAuth;
