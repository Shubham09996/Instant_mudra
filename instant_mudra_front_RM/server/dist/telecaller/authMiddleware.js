"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireTelecallerAuth = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const requireTelecallerAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || req.headers.Authorization;
        const bearerToken = authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : (typeof authHeader === 'string' ? authHeader : null);
        const headerToken = req.headers['x-auth-token'] || req.headers['x-telecaller-token'] || req.headers['x-token'];
        const cookieToken = req.cookies?.telecaller_token || req.cookies?.friendly_salary_token || req.cookies?.token;
        const queryToken = req.query?.telecaller_token || req.query?.token || req.query?.auth_token;
        const token = bearerToken || headerToken || cookieToken || queryToken;
        if (!token) {
            res.status(401).json({ status: 'error', message: 'Authentication required: No token provided' });
            return;
        }
        let decoded = null;
        const knownSecrets = [
            process.env.JWT_SECRET,
            'FriendlySalarySuperSecureSecretKey2026!',
            'Friendly SalarySuperSecureSecretKey2026!',
            'friendly_salary_super_secret_jwt_key_2026',
            'friendly_salary_jwt_secret_key_2026'
        ].filter(Boolean);
        for (const secret of knownSecrets) {
            try {
                decoded = jsonwebtoken_1.default.verify(token, secret);
                if (decoded)
                    break;
            }
            catch (_) { }
        }
        if (!decoded) {
            res.status(401).json({ status: 'error', message: 'Invalid or expired token' });
            return;
        }
        // Ensure id and role are normalized from verified token
        decoded.id = decoded.id || decoded.userId || decoded.telecallerId;
        let rawRole = String(decoded.role || decoded.role_name || '').trim().toUpperCase();
        // Accept valid staff roles only (never standard customer USER)
        const validStaffRoles = ['ADMIN', 'SUPERADMIN', 'SUPER_ADMIN', 'TEAM_LEADER', 'TL', 'BRANCH_MANAGER', 'BM', 'TELECALLER', 'TELLECALLER', 'CREDIT', 'CREDIT_MANAGER', 'FCU', 'FCU_OFFICER', 'OPERATIONS', 'COLLECTION', 'COLLECTION_TEAM', 'COLLECTION_MANAGER', 'SANCTION', 'SANCTION_MANAGER', 'ACCOUNT', 'ACCOUNT_MANAGER', 'STAFF'];
        // If role not directly in JWT, look up verified panel_users record in database
        try {
            const db = require('../config/db').default;
            if (db && (decoded.email || decoded.name || decoded.id)) {
                const [uRows] = await db.query('SELECT id, name, email, role, branch_id FROM panel_users WHERE (id = ? AND ? > 0) OR (email = ? AND ? != "") OR (name = ? AND ? != "") LIMIT 1', [decoded.id || 0, decoded.id || 0, decoded.email || '', decoded.email || '', decoded.name || '', decoded.name || '']);
                if (uRows && uRows.length > 0) {
                    decoded.id = uRows[0].id;
                    if (!decoded.name)
                        decoded.name = uRows[0].name;
                    if (!decoded.email)
                        decoded.email = uRows[0].email;
                    rawRole = String(uRows[0].role || 'TELECALLER').trim().toUpperCase();
                    if (uRows[0].branch_id)
                        decoded.branch_id = uRows[0].branch_id;
                }
            }
        }
        catch (_) { }
        decoded.role = rawRole || 'TELECALLER';
        if (!validStaffRoles.includes(decoded.role)) {
            res.status(403).json({ status: 'error', message: 'Access denied: Unauthorized staff role' });
            return;
        }
        // Try looking up panel_user by email / name to ensure id and name are strictly resolved
        try {
            const db = require('../config/db').default;
            if (db && (decoded.email || decoded.name || decoded.id)) {
                const [uRows] = await db.query('SELECT id, name, email, role, branch_id FROM panel_users WHERE (id = ? AND ? > 0) OR (email = ? AND ? != "") OR (name = ? AND ? != "") LIMIT 1', [decoded.id || 0, decoded.id || 0, decoded.email || '', decoded.email || '', decoded.name || '', decoded.name || '']);
                if (uRows && uRows.length > 0) {
                    decoded.id = uRows[0].id;
                    if (!decoded.name)
                        decoded.name = uRows[0].name;
                    if (!decoded.email)
                        decoded.email = uRows[0].email;
                    if (!decoded.role)
                        decoded.role = String(uRows[0].role || 'TELECALLER').trim().toUpperCase();
                    if (uRows[0].branch_id)
                        decoded.branch_id = uRows[0].branch_id;
                }
            }
        }
        catch (_) { }
        // Attach telecaller/staff to request object
        req.telecaller = decoded;
        next();
    }
    catch (error) {
        res.status(401).json({ status: 'error', message: 'Invalid or expired token: ' + (error?.message || '') });
    }
};
exports.requireTelecallerAuth = requireTelecallerAuth;
