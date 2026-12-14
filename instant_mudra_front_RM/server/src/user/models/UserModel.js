"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const crypto_1 = __importDefault(require("crypto"));
const CustomerModel_1 = require("./CustomerModel");

class UserModel {
    /**
     * Get internal staff user by Email from panel_users
     */
    static async getUserByEmail(email) {
        const cleanEmail = String(email).trim().toLowerCase();
        const [rows] = await db_1.default.query(
            `SELECT id, name, email, phone, role as role_name, role, status 
             FROM panel_users
             WHERE LOWER(TRIM(email)) = ?
             LIMIT 1`,
            [cleanEmail]
        );
        return rows.length > 0 ? rows[0] : null;
    }

    /**
     * Get staff user by ID from panel_users
     */
    static async getUserById(userId) {
        const [rows] = await db_1.default.query(
            `SELECT id, name, email, phone, role as role_name, role, status 
             FROM panel_users
             WHERE id = ?
             LIMIT 1`,
            [userId]
        );
        return rows.length > 0 ? rows[0] : null;
    }

    /**
     * Get staff user by Identifier (ID or email) from panel_users
     */
    static async getUserByIdentifier(identifier) {
        const clean = String(identifier).trim();
        const [rows] = await db_1.default.query(
            `SELECT id, name, email, phone, role as role_name, role, status 
             FROM panel_users
             WHERE id = ? OR email = ?
             LIMIT 1`,
            [clean, clean]
        );
        return rows.length > 0 ? rows[0] : null;
    }

    /**
     * Create a staff user record in panel_users
     */
    static async createStaffUser(data) {
        const validRoles = ['ADMIN', 'TELECALLER', 'FCU', 'CREDIT', 'COLLECTION', 'OPERATIONS'];
        const inputRole = String(data.roleName || data.role || 'TELECALLER').toUpperCase();
        const role = validRoles.includes(inputRole) ? inputRole : 'TELECALLER';

        const [result] = await db_1.default.query(
            `INSERT INTO panel_users (
                name, email, phone, password_hash, role, status
            ) VALUES (?, ?, ?, ?, ?, ?)`,
            [
                data.name,
                data.email ? data.email.toLowerCase().trim() : null,
                data.phone || null,
                data.passwordHash || '',
                role,
                data.status || 'ACTIVE'
            ]
        );

        return { id: result.insertId, name: data.name, email: data.email, role };
    }

    /**
     * Update last login timestamp in panel_users
     */
    static async updateLastLogin(userId) {
        await db_1.default.query('UPDATE panel_users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [userId]);
    }

    /**
     * Get all active staff users with specific role from panel_users
     */
    static async getStaffByRole(roleName) {
        const isTelecaller = ['TELECALLER', 'TELLECALLER'].includes(String(roleName || '').toUpperCase());
        const [rows] = await db_1.default.query(
            isTelecaller
                ? `SELECT id, name, email, phone, role as role_name, role, status
                   FROM panel_users
                   WHERE UPPER(role) IN ('TELECALLER', 'TELLECALLER') AND status = 'ACTIVE'
                   ORDER BY name ASC`
                : `SELECT id, name, email, phone, role as role_name, role, status
                   FROM panel_users
                   WHERE UPPER(role) = UPPER(?) AND status = 'ACTIVE'
                   ORDER BY name ASC`,
            isTelecaller ? [] : [roleName]
        );
        return rows;
    }

    /**
     * Customer lookups in users table
     */
    static async getUserByMobile(mobile) {
        return CustomerModel_1.CustomerModel.getByMobile(mobile);
    }

    static async getProfileByUserId(customerId) {
        const customer = await CustomerModel_1.CustomerModel.getById(customerId);
        if (!customer) return null;
        const profile = {
            ...customer,
            personal_email: customer.email,
            full_name: customer.name || '',
            dob: customer.dob || null,
            gender: customer.gender || null
        };
        delete profile.mobile_prefill_data;
        delete profile.mobilePrefillData;
        return profile;
    }

    /**
     * Resolve raw identifier (numeric id, mobile number, LEAD-xxx, APP-xxx) to canonical user_id
     */
    static async getInternalUserId(rawUserId) {
        if (!rawUserId) return null;
        const clean = String(rawUserId).trim();
        const cleanDigits = clean.replace(/\D/g, '');

        // 1. Direct query on users table
        try {
            const [uRows] = await db_1.default.query(
                'SELECT id FROM users WHERE id = ? OR mobile_number = ? OR phone = ? LIMIT 1',
                [clean, cleanDigits || clean, cleanDigits || clean]
            );
            if (uRows && uRows.length > 0) {
                return uRows[0].id;
            }
        } catch (_) {}

        // 2. Query leads table by id, user_id, lead_number, loan_id, application_no
        try {
            const altLead1 = cleanDigits ? `LEAD-${cleanDigits}` : clean;
            const altLead2 = cleanDigits ? `GP-LEAD-${cleanDigits}` : clean;
            const altApp = cleanDigits ? `APP-${cleanDigits}` : clean;
            const [lRows] = await db_1.default.query(
                `SELECT id, user_id FROM leads 
                 WHERE id = ? OR user_id = ? OR lead_number = ? OR lead_number = ? OR lead_number = ? OR application_no = ? OR loan_id = ? 
                 LIMIT 1`,
                [clean, clean, clean, altLead1, altLead2, altApp, clean]
            );
            if (lRows && lRows.length > 0) {
                return lRows[0].user_id || lRows[0].id;
            }
        } catch (_) {}

        // If numeric, return clean
        if (/^\d+$/.test(clean)) {
            return clean;
        }

        return null;
    }
}

exports.UserModel = UserModel;


