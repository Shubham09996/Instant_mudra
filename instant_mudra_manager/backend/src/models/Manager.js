import pool from '../config/db.js';
import bcrypt from 'bcryptjs';

export const Manager = {
  /**
   * Find manager / branch manager in panel_users (or admin_users fallback)
   * Supports role = 'BRANCH_MANAGER', 'MANAGER', 'ADMIN', 'SUPERADMIN'
   */
  async findByEmailOrUsername(identifier) {
    if (!identifier) return null;
    const clean = String(identifier).toLowerCase().trim();
    const cleanNum = clean.replace(/\D/g, '');

    // 1. Primary check: panel_users table
    try {
      const [rows] = await pool.query(
        `SELECT 
          pu.id, 
          pu.name, 
          pu.email, 
          pu.phone, 
          pu.password_hash as password, 
          pu.role, 
          pu.status, 
          pu.branch_id,
          pu.branch_manager_id,
          pu.team_leader_id,
          pu.last_login_at, 
          pu.created_at,
          b.name as branch_name,
          b.code as branch_code,
          b.city as branch_city,
          b.state as branch_state,
          b.lead_percentage as branch_lead_percentage,
          b.auto_distribution_enabled as branch_auto_distribution
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE (
          LOWER(pu.email) = ? 
          OR LOWER(SUBSTRING_INDEX(pu.email, '@', 1)) = ? 
          OR LOWER(pu.name) = ?
          OR LOWER(pu.phone) = ? 
          OR (pu.id = ? AND ? != '')
        )
        LIMIT 1`,
        [clean, clean, clean, clean, cleanNum, cleanNum]
      );

      if (rows && rows.length > 0) {
        const u = rows[0];

        // If user has no branch_id on their record, check if branches table assigns them as manager_id
        let branchInfo = null;
        if (u.branch_id) {
          branchInfo = {
            id: u.branch_id,
            name: u.branch_name,
            code: u.branch_code,
            city: u.branch_city,
            state: u.branch_state,
            lead_percentage: Number(u.branch_lead_percentage || 0),
            auto_distribution_enabled: Boolean(u.branch_auto_distribution)
          };
        } else {
          const [bRows] = await pool.query('SELECT * FROM branches WHERE manager_id = ? LIMIT 1', [u.id]);
          if (bRows && bRows.length > 0) {
            const b = bRows[0];
            branchInfo = {
              id: b.id,
              name: b.name,
              code: b.code,
              city: b.city,
              state: b.state,
              lead_percentage: Number(b.lead_percentage || 0),
              auto_distribution_enabled: Boolean(b.auto_distribution_enabled)
            };
          }
        }

        return {
          id: u.id,
          name: u.name || 'Branch Manager',
          email: u.email,
          phone: u.phone,
          username: u.email ? u.email.split('@')[0] : clean,
          password: u.password,
          role: u.role || 'BRANCH_MANAGER',
          status: u.status || 'ACTIVE',
          branch_id: branchInfo?.id || u.branch_id || null,
          branch_name: branchInfo?.name || null,
          branch_code: branchInfo?.code || null,
          branch: branchInfo,
          last_login: u.last_login_at,
          created_at: u.created_at,
          sourceTable: 'panel_users'
        };
      }
    } catch (err) {
      console.warn('[Manager Model] panel_users query note:', err.message);
    }

    // 2. Secondary check: admin_users table if exists
    try {
      const [adminRows] = await pool.query(
        'SELECT id, name, email, phone, username, password, role, status, last_login, created_at FROM admin_users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1',
        [clean, clean]
      );

      if (adminRows && adminRows.length > 0) {
        const u = adminRows[0];
        return {
          id: u.id,
          name: u.name || 'Staff Member',
          email: u.email,
          phone: u.phone,
          username: u.username || u.email?.split('@')[0],
          password: u.password,
          role: u.role || 'ADMIN',
          status: u.status || 'ACTIVE',
          branch_id: null,
          branch_name: null,
          branch_code: null,
          branch: null,
          last_login: u.last_login,
          created_at: u.created_at,
          sourceTable: 'admin_users'
        };
      }
    } catch {}

    return null;
  },

  /**
   * Find manager by ID with branch details
   */
  async findById(id) {
    if (!id) return null;

    try {
      const [rows] = await pool.query(
        `SELECT 
          pu.id, 
          pu.name, 
          pu.email, 
          pu.phone, 
          pu.password_hash as password, 
          pu.role, 
          pu.status, 
          pu.branch_id,
          pu.branch_manager_id,
          pu.team_leader_id,
          pu.last_login_at, 
          pu.created_at,
          b.name as branch_name,
          b.code as branch_code,
          b.city as branch_city,
          b.state as branch_state,
          b.lead_percentage as branch_lead_percentage,
          b.auto_distribution_enabled as branch_auto_distribution
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE pu.id = ? 
        LIMIT 1`,
        [id]
      );

      if (rows && rows.length > 0) {
        const u = rows[0];

        let branchInfo = null;
        if (u.branch_id) {
          branchInfo = {
            id: u.branch_id,
            name: u.branch_name,
            code: u.branch_code,
            city: u.branch_city,
            state: u.branch_state,
            lead_percentage: Number(u.branch_lead_percentage || 0),
            auto_distribution_enabled: Boolean(u.branch_auto_distribution)
          };
        } else {
          const [bRows] = await pool.query('SELECT * FROM branches WHERE manager_id = ? LIMIT 1', [u.id]);
          if (bRows && bRows.length > 0) {
            const b = bRows[0];
            branchInfo = {
              id: b.id,
              name: b.name,
              code: b.code,
              city: b.city,
              state: b.state,
              lead_percentage: Number(b.lead_percentage || 0),
              auto_distribution_enabled: Boolean(b.auto_distribution_enabled)
            };
          }
        }

        return {
          id: u.id,
          name: u.name || 'Branch Manager',
          email: u.email,
          phone: u.phone,
          username: u.email ? u.email.split('@')[0] : `user${u.id}`,
          role: u.role || 'BRANCH_MANAGER',
          status: u.status || 'ACTIVE',
          branch_id: branchInfo?.id || u.branch_id || null,
          branch_name: branchInfo?.name || null,
          branch_code: branchInfo?.code || null,
          branch: branchInfo,
          last_login: u.last_login_at,
          created_at: u.created_at,
          sourceTable: 'panel_users'
        };
      }
    } catch (err) {
      console.warn('[Manager Model] findById query note:', err.message);
    }

    try {
      const [adminRows] = await pool.query(
        'SELECT id, name, email, phone, username, password, role, status, last_login, created_at FROM admin_users WHERE id = ? LIMIT 1',
        [id]
      );

      if (adminRows && adminRows.length > 0) {
        const u = adminRows[0];
        return {
          id: u.id,
          name: u.name || 'Branch Manager',
          email: u.email,
          phone: u.phone,
          username: u.username || u.email?.split('@')[0],
          role: u.role || 'MANAGER',
          status: u.status || 'ACTIVE',
          branch_id: null,
          branch_name: null,
          branch_code: null,
          branch: null,
          last_login: u.last_login,
          created_at: u.created_at,
          sourceTable: 'admin_users'
        };
      }
    } catch {}

    return null;
  },

  /**
   * Update last login timestamp in panel_users
   */
  async updateLastLogin(id) {
    try {
      await pool.query('UPDATE panel_users SET last_login_at = NOW(), updated_at = NOW() WHERE id = ?', [id]);
    } catch (e) {
      try {
        await pool.query('UPDATE admin_users SET last_login = NOW() WHERE id = ?', [id]);
      } catch {}
    }
  },

  /**
   * Update manager password
   */
  async updatePassword(id, newPassword) {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    try {
      const [res] = await pool.query('UPDATE panel_users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, id]);
      if (res.affectedRows > 0) return true;
    } catch {}

    try {
      const [res2] = await pool.query('UPDATE admin_users SET password = ? WHERE id = ?', [hashedPassword, id]);
      return res2.affectedRows > 0;
    } catch {}

    return false;
  },

  /**
   * Update manager profile
   */
  async updateProfile(id, { name, phone }) {
    try {
      const [res] = await pool.query(
        'UPDATE panel_users SET name = COALESCE(?, name), phone = COALESCE(?, phone), updated_at = NOW() WHERE id = ?',
        [name, phone, id]
      );
      if (res.affectedRows > 0) return true;
    } catch {}

    return false;
  },

  /**
   * List all manager users with branch hierarchy
   */
  async listManagers() {
    try {
      const [rows] = await pool.query(`
        SELECT 
          pu.id, 
          pu.name, 
          pu.email, 
          pu.phone, 
          pu.role, 
          pu.status, 
          pu.branch_id,
          b.name as branch_name,
          b.code as branch_code,
          pu.last_login_at, 
          pu.created_at 
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE pu.role IN ('BRANCH_MANAGER', 'MANAGER', 'ADMIN', 'SUPERADMIN')
        ORDER BY pu.id ASC
      `);
      return rows;
    } catch {
      return [];
    }
  }
};

export const ensureManagerTable = async () => {};
export default Manager;
