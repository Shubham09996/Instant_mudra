"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelecallerModel = void 0;
const db_1 = __importDefault(require("../../config/db"));
const crypto_1 = __importDefault(require("crypto"));

class TelecallerModel {
    /**
     * Get user for login by email (checks panel_users table directly)
     */
    static async getTelecallerForLogin(email) {
        const cleanEmail = String(email).trim().toLowerCase();
        const [rows] = await db_1.default.query(
            `SELECT id, name, email, phone, password_hash, role as role_name, role, status 
             FROM panel_users
             WHERE LOWER(TRIM(email)) = ? AND (status = 'ACTIVE' OR status = 'APPROVED' OR status IS NULL OR LOWER(status) = 'active')
             LIMIT 1`,
            [cleanEmail]
        );
        if (rows.length === 0) return null;
        return rows[0];
    }

    /**
     * Get user by ID
     */
    static async getTelecallerById(id) {
        const [rows] = await db_1.default.query(
            `SELECT id, name, email, phone, role as role_name, role, status 
             FROM panel_users
             WHERE id = ?
             LIMIT 1`,
            [id]
        );
        if (rows.length === 0) return null;
        return rows[0];
    }

    /**
     * Update user last login timestamp
     */
    static async updateLastLogin(id) {
        await db_1.default.query('UPDATE panel_users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    }

    /**
     * Create a telecaller user
     */
    static async createTelecaller(email, hashedPassword, hashedPin, name, phone) {
        const cleanEmail = String(email).trim().toLowerCase();
        const [result] = await db_1.default.query(
            `INSERT INTO panel_users (
                name, email, phone, password_hash, role, status
            ) VALUES (?, ?, ?, ?, 'TELECALLER', 'ACTIVE')`,
            [name, cleanEmail, phone || null, hashedPassword]
        );
        return result.insertId;
    }

    /**
     * Get list of active telecallers
     */
    static async getActiveTelecallers() {
        const [rows] = await db_1.default.query(
            `SELECT id, name, email, phone, role as role_name, role, status
             FROM panel_users
             WHERE (role = 'TELECALLER' OR role = 'ADMIN') AND status = 'ACTIVE'`
        );
        return rows;
    }

    /**
     * Seed default admin and telecaller staff if panel_users table is empty
     */
    static async seedDefaultTelecallerIfNeeded() {
        try {
            const [users] = await db_1.default.query('SELECT id FROM panel_users LIMIT 1');
            if (users.length > 0) return;

            const bcrypt = require('bcryptjs');
            const salt = await bcrypt.genSalt(10);
            const adminPass = await bcrypt.hash('Admin@123', salt);
            const telecallerPass = await bcrypt.hash('Telecaller@123', salt);

            await db_1.default.query(
                `INSERT INTO panel_users (id, name, email, phone, password_hash, role, status)
                 VALUES 
                 (1, 'Super Admin', 'admin@friendlysalary.com', '9876543210', ?, 'ADMIN', 'ACTIVE'),
                 (2, 'Primary Telecaller', 'telecaller@friendlysalary.com', '9876543211', ?, 'TELECALLER', 'ACTIVE')
                 ON DUPLICATE KEY UPDATE name=VALUES(name)`,
                [adminPass, telecallerPass]
            );
            console.log('✅ Default Admin & Telecaller verified in panel_users table.');
        } catch (err) {
            console.warn('[TelecallerModel] Seed notice:', err.message);
        }
    }
}

exports.TelecallerModel = TelecallerModel;

