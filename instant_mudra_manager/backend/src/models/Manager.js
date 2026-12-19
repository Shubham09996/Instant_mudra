import pool from '../config/db.js';
import bcrypt from 'bcryptjs';

async function getBranchInfo(manager) {
  let rows = [];
  try {
    if (manager.branch_id) {
      [rows] = await pool.query('SELECT * FROM branches WHERE id = ? LIMIT 1', [manager.branch_id]);
    } else {
      [rows] = await pool.query('SELECT * FROM branches WHERE manager_id = ? LIMIT 1', [manager.id]);
    }
  } catch (error) {
    // Branch metadata is optional; it must never prevent account authentication.
    console.warn('[Manager Model] branch metadata note:', error.message);
  }
  const branch = rows?.[0];
  if (!branch) return null;
  return {
    id: branch.id,
    name: branch.name || null,
    code: branch.code || null,
    city: branch.city || null,
    state: branch.state || null,
    lead_percentage: Number(branch.lead_percentage || 0),
    auto_distribution_enabled: Boolean(branch.auto_distribution_enabled),
  };
}

export const Manager = {
  /**
   * Find manager / branch manager in panel_users (or admin_users fallback)
   * Supports role = 'BRANCH_MANAGER', 'MANAGER', 'ADMIN', 'SUPERADMIN'
   */
  async findByEmailOrUsername(identifier) {
    if (!identifier) return null;
    const clean = String(identifier).toLowerCase().trim();
    const cleanNum = clean.replace(/\D/g, '');

    // Keep account authentication independent from optional branch hierarchy
    // columns. A LEFT JOIN on newer branch columns used to make valid users
    // look nonexistent on databases that had not received those migrations.
    let rows = [];
    try {
      [rows] = await pool.query(
        `SELECT * FROM panel_users
         WHERE LOWER(email) = ?
            OR LOWER(SUBSTRING_INDEX(email, '@', 1)) = ?
            OR LOWER(name) = ?
         LIMIT 1`,
        [clean, clean, clean]
      );
    } catch (err) {
      console.warn('[Manager Model] panel_users identity lookup note:', err.message);
    }

    // Phone and numeric ID are secondary identifiers because these columns
    // vary between older panel_users schemas.
    if ((!rows || rows.length === 0) && cleanNum) {
      try {
        [rows] = await pool.query(
          'SELECT * FROM panel_users WHERE phone = ? OR id = ? LIMIT 1',
          [cleanNum, cleanNum]
        );
      } catch (err) {
        console.warn('[Manager Model] panel_users phone lookup note:', err.message);
      }
    }

    if (rows && rows.length > 0) {
      const u = rows[0];
      const branchInfo = await getBranchInfo(u);
      return {
        id: u.id,
        name: u.name || 'Branch Manager',
        email: u.email,
        phone: u.phone || null,
        username: u.username || (u.email ? u.email.split('@')[0] : clean),
        password: u.password_hash || u.password,
        role: u.role || 'BRANCH_MANAGER',
        status: u.status || 'ACTIVE',
        branch_id: branchInfo?.id || u.branch_id || null,
        branch_name: branchInfo?.name || null,
        branch_code: branchInfo?.code || null,
        branch: branchInfo,
        last_login: u.last_login_at || u.last_login || null,
        created_at: u.created_at || null,
        sourceTable: 'panel_users',
      };
    }

    // 2. Secondary check: admin_users table if present in this database.
    try {
      const [adminRows] = await pool.query(
        'SELECT * FROM admin_users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1',
        [clean, clean]
      );
      if (adminRows && adminRows.length > 0) {
        const u = adminRows[0];
        return {
          id: u.id,
          name: u.name || 'Staff Member',
          email: u.email,
          phone: u.phone || null,
          username: u.username || u.email?.split('@')[0],
          password: u.password || u.password_hash,
          role: u.role || 'ADMIN',
          status: u.status || 'ACTIVE',
          branch_id: null,
          branch_name: null,
          branch_code: null,
          branch: null,
          last_login: u.last_login || null,
          created_at: u.created_at || null,
          sourceTable: 'admin_users',
        };
      }
    } catch (err) {
      console.warn('[Manager Model] admin_users fallback note:', err.message);
    }

    return null;
  },

  /**
   * Find manager by ID with branch details
   */
  async findById(id) {
    if (!id) return null;

    try {
      const [rows] = await pool.query('SELECT * FROM panel_users WHERE id = ? LIMIT 1', [id]);
      if (rows && rows.length > 0) {
        const u = rows[0];
        const branchInfo = await getBranchInfo(u);
        return {
          id: u.id,
          name: u.name || 'Branch Manager',
          email: u.email,
          phone: u.phone || null,
          username: u.username || (u.email ? u.email.split('@')[0] : `user${u.id}`),
          role: u.role || 'BRANCH_MANAGER',
          status: u.status || 'ACTIVE',
          branch_id: branchInfo?.id || u.branch_id || null,
          branch_name: branchInfo?.name || null,
          branch_code: branchInfo?.code || null,
          branch: branchInfo,
          last_login: u.last_login_at || u.last_login || null,
          created_at: u.created_at || null,
          sourceTable: 'panel_users',
        };
      }
    } catch (err) {
      console.warn('[Manager Model] findById panel_users note:', err.message);
    }

    try {
      const [adminRows] = await pool.query('SELECT * FROM admin_users WHERE id = ? LIMIT 1', [id]);
      if (adminRows && adminRows.length > 0) {
        const u = adminRows[0];
        return {
          id: u.id,
          name: u.name || 'Branch Manager',
          email: u.email,
          phone: u.phone || null,
          username: u.username || u.email?.split('@')[0],
          role: u.role || 'MANAGER',
          status: u.status || 'ACTIVE',
          branch_id: null,
          branch_name: null,
          branch_code: null,
          branch: null,
          last_login: u.last_login || null,
          created_at: u.created_at || null,
          sourceTable: 'admin_users',
        };
      }
    } catch (err) {
      console.warn('[Manager Model] findById admin_users note:', err.message);
    }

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
