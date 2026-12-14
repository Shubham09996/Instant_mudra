import pool, { safeQuery } from '../config/db.js';
import bcrypt from 'bcryptjs';

export const Admin = {
  /**
   * Find admin / staff in the live panel_users table
   */
  async findByEmail(identifier, { allowedRoles = null } = {}) {
    if (!identifier || typeof identifier !== 'string') return null;
    const clean = identifier.toLowerCase().trim();
    if (!clean) return null;
    const isEmailInput = clean.includes('@');
    const normalizedAllowed = Array.isArray(allowedRoles) && allowedRoles.length > 0
      ? allowedRoles.map(r => String(r).toUpperCase().trim())
      : null;

    // 1. Primary check: panel_users table (strictly match exact email or exact email-prefix username; never name, phone, or numeric id)
    try {
      const [rows] = await pool.query(
        `SELECT id, name, email, phone, password_hash, role, status, last_login_at, created_at
         FROM panel_users
         WHERE LOWER(email) = ?
            OR (? = 0 AND LOWER(SUBSTRING_INDEX(email, '@', 1)) = ?)
         ORDER BY (LOWER(email) = ?) DESC, id ASC`,
        [clean, isEmailInput ? 1 : 0, clean, clean]
      );

      if (rows && rows.length > 0) {
        const matched = (normalizedAllowed
          ? rows.find(r => normalizedAllowed.includes(String(r.role || '').toUpperCase().trim()))
          : null) || rows[0];
        return {
          id: matched.id,
          name: matched.name || 'Friendly Salary Officer',
          email: matched.email,
          phone: matched.phone,
          username: matched.email ? matched.email.split('@')[0] : clean,
          password: matched.password_hash,
          role: matched.role || '',
          status: matched.status || 'ACTIVE',
          created_at: matched.created_at
        };
      }
    } catch (err) {
      console.warn('[Admin Model] panel_users lookup query note:', err.message);
    }

    // 2. Fallback check: admin_users table if exists
    try {
      const [rows] = await pool.query(
        `SELECT id, name, email, phone, username, password, role, status, created_at
         FROM admin_users
         WHERE LOWER(email) = ? OR (? = 0 AND LOWER(username) = ?)
         ORDER BY (LOWER(email) = ?) DESC, id ASC`,
        [clean, isEmailInput ? 1 : 0, clean, clean]
      );

      if (rows && rows.length > 0) {
        const matched = (normalizedAllowed
          ? rows.find(r => normalizedAllowed.includes(String(r.role || '').toUpperCase().trim()))
          : null) || rows[0];
        return {
          id: matched.id,
          name: matched.name || 'Friendly Salary Admin',
          email: matched.email,
          phone: matched.phone,
          username: matched.username || (matched.email ? matched.email.split('@')[0] : clean),
          password: matched.password,
          role: matched.role || '',
          status: matched.status || 'ACTIVE',
          created_at: matched.created_at
        };
      }
    } catch { }

    return null;
  },

  /**
   * Find admin by ID in panel_users
   */
  async findById(id) {
    if (!id) return null;

    try {
      const [rows] = await pool.query(
        'SELECT id, name, email, phone, password_hash, role, status, last_login_at, created_at FROM panel_users WHERE id = ? LIMIT 1',
        [id]
      );

      if (rows && rows.length > 0) {
        const u = rows[0];
        return {
          id: u.id,
          name: u.name || 'Friendly Salary Officer',
          email: u.email,
          phone: u.phone,
          username: u.email ? u.email.split('@')[0] : `user${u.id}`,
          role: u.role || 'ADMIN',
          status: u.status || 'ACTIVE',
          created_at: u.created_at
        };
      }
    } catch (err) {
      console.warn('[Admin Model] findById panel_users query note:', err.message);
    }

    try {
      const [rows] = await pool.query(
        'SELECT id, name, email, phone, username, role, status, created_at FROM admin_users WHERE id = ? LIMIT 1',
        [id]
      );

      if (rows && rows.length > 0) {
        const u = rows[0];
        return {
          id: u.id,
          name: u.name || 'Friendly Salary Admin',
          email: u.email,
          phone: u.phone,
          username: u.username || u.email.split('@')[0],
          role: u.role || 'ADMIN',
          status: u.status || 'ACTIVE',
          created_at: u.created_at
        };
      }
    } catch { }

    return null;
  },

  /**
   * Create / Register a new staff member in panel_users
   */
  async create({ name, email, username, password, role = 'ADMIN', phone = null }) {
    const cleanEmail = email.toLowerCase().trim();

    // Check if already exists in panel_users
    const [existing] = await pool.query(
      'SELECT id FROM panel_users WHERE LOWER(email) = ? LIMIT 1',
      [cleanEmail]
    );

    if (existing && existing.length > 0) {
      throw new Error('A user with this email already exists in panel_users.');
    }

    // Hash password with bcrypt
    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      'INSERT INTO panel_users (name, email, phone, password_hash, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, "ACTIVE", NOW(), NOW())',
      [name || 'Staff User', cleanEmail, phone, hashedPassword, role.toUpperCase()]
    );

    return {
      id: result.insertId,
      name: name || 'Staff User',
      email: cleanEmail,
      username: username || cleanEmail.split('@')[0],
      role: role.toUpperCase(),
      created_at: new Date()
    };
  },

  /**
   * Update last login timestamp in panel_users
   */
  async updateLastLogin(id) {
    try {
      await pool.query('UPDATE panel_users SET last_login_at = NOW(), updated_at = NOW() WHERE id = ?', [id]);
    } catch (e) {
      try {
        await pool.query('UPDATE admin_users SET last_login = NOW(), updated_at = NOW() WHERE id = ?', [id]);
      } catch { }
    }
  },

  /**
   * Update Admin Password in panel_users
   */
  async updatePassword(id, newPassword) {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    try {
      const [res] = await pool.query('UPDATE panel_users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, id]);
      if (res.affectedRows > 0) return true;
    } catch { }
    
    try {
      const [res2] = await pool.query('UPDATE admin_users SET password = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, id]);
      return res2.affectedRows > 0;
    } catch { }

    return false;
  },

  /**
   * Update Admin Profile Info in panel_users
   */
  async updateProfile(id, { name, phone }) {
    try {
      const [res] = await pool.query(
        'UPDATE panel_users SET name = COALESCE(?, name), phone = COALESCE(?, phone), updated_at = NOW() WHERE id = ?',
        [name, phone, id]
      );
      if (res.affectedRows > 0) return true;
    } catch { }

    try {
      const [res2] = await pool.query(
        'UPDATE admin_users SET name = COALESCE(?, name), phone = COALESCE(?, phone), updated_at = NOW() WHERE id = ?',
        [name, phone, id]
      );
      return res2.affectedRows > 0;
    } catch { }

    return false;
  }
};

export default Admin;
