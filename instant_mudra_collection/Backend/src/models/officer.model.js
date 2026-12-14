const { pool } = require('../config/db');

const OfficerModel = {
  /**
   * Find active collection officer/manager by email from panel_users table
   */
  async findByEmail(email) {
    if (!email) return null;
    const normalizedInput = email.trim().toLowerCase();
    const cleanPhone = normalizedInput.replace(/[^0-9]/g, '');
    try {
      const [rows] = await pool.query(
        `SELECT 
           id, 
           name, 
           email, 
           phone, 
           password_hash AS password, 
           role AS raw_role, 
           branch_id,
           status, 
           created_at, 
           updated_at 
         FROM panel_users 
         WHERE (
           LOWER(email) = ? 
           OR LOWER(name) = ? 
           OR REPLACE(LOWER(name), ' ', '') = REPLACE(?, ' ', '')
           OR (phone IS NOT NULL AND phone != '' AND (phone = ? OR REPLACE(phone, ' ', '') = ?))
         )
         AND (status = 'ACTIVE' OR status = 'active' OR status IS NULL)
         LIMIT 1`,
        [normalizedInput, normalizedInput, normalizedInput, normalizedInput, cleanPhone || normalizedInput]
      );

      if (rows && rows.length > 0) {
        const u = rows[0];
        const rawRole = String(u.raw_role || '').toUpperCase();
        const userEmail = String(u.email || normalizedInput).trim().toLowerCase();
        const isManager = rawRole === 'COLLECTION_MANAGEMENT' || rawRole === 'CLNMANAGEMENT' || rawRole === 'ADMIN' || userEmail === 'manager@friendlysalary.com' || userEmail === 'rajeev.choudhary@friendlysalary.com';
        const isTL = rawRole === 'COLLECTION_TEAM_LEADER' || rawRole === 'COLLECTION_TL' || rawRole === 'COLLECTION TEAM LEADER' || String(u.raw_role || '').toLowerCase().includes('collection team leader') || userEmail === 'collectiontl@friendlysalary.com';
        const initials = (u.name || 'CO')
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();

        return {
          id: u.id,
          team_member_id: `OFF-${u.id}`,
          name: u.name,
          email: u.email,
          phone: u.phone,
          password: u.password,
          branch_id: u.branch_id || null,
          role: isManager ? 'Collection Manager' : (isTL ? 'Collection Team Leader' : 'Collection Executive'),
          rawRole: rawRole,
          status: 'active',
          avatar_initials: initials,
          created_at: u.created_at,
          updated_at: u.updated_at,
        };
      }
    } catch (err) {
      console.warn('DB OfficerModel.findByEmail warning:', err.message);
      if (err.code && (err.code.startsWith('ER_ACCESS_DENIED') || err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND')) {
        throw err;
      }
    }
    return null;
  },

  /**
   * Find officer by ID from panel_users table
   */
  async findById(id) {
    if (!id) return null;
    try {
      const [rows] = await pool.query(
        `SELECT 
           id, 
           name, 
           email, 
           phone, 
           role AS raw_role, 
           branch_id,
           status, 
           created_at, 
           updated_at 
         FROM panel_users 
         WHERE id = ? 
         LIMIT 1`,
        [id]
      );

      if (rows && rows.length > 0) {
        const u = rows[0];
        const rawRole = String(u.raw_role || '').toUpperCase();
        const userEmail = String(u.email || '').trim().toLowerCase();
        const isManager = rawRole === 'COLLECTION_MANAGEMENT' || rawRole === 'CLNMANAGEMENT' || rawRole === 'ADMIN' || userEmail === 'manager@friendlysalary.com' || userEmail === 'rajeev.choudhary@friendlysalary.com';
        const isTL = rawRole === 'COLLECTION_TEAM_LEADER' || rawRole === 'COLLECTION_TL' || rawRole === 'COLLECTION TEAM LEADER' || String(u.raw_role || '').toLowerCase().includes('collection team leader') || userEmail === 'collectiontl@friendlysalary.com';
        const initials = (u.name || 'CO')
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();

        return {
          id: u.id,
          team_member_id: `OFF-${u.id}`,
          name: u.name,
          email: u.email,
          phone: u.phone,
          branch_id: u.branch_id || null,
          role: isManager ? 'Collection Manager' : (isTL ? 'Collection Team Leader' : 'Collection Executive'),
          rawRole: rawRole,
          status: 'active',
          avatar_initials: initials,
          created_at: u.created_at,
          updated_at: u.updated_at,
        };
      }
    } catch (err) {
      console.warn('DB OfficerModel.findById warning:', err.message);
    }
    return null;
  },

  /**
   * Get all active collection officers / team members from panel_users
   */
  async getActiveOfficers() {
    try {
      const [rows] = await pool.query(
        `SELECT 
           id, 
           CONCAT('OFF-', id) AS team_member_id, 
           name, 
           email, 
           phone, 
           'Collection Executive' AS role, 
           'SMA-0, SMA-1 & Delinquent Queues' AS assigned_bucket, 
           60 AS daily_calling_target, 
           0 AS monthly_target_amount, 
           'active' AS status 
         FROM panel_users 
         WHERE role IN ('COLLECTION_TEAM', 'CLNTEAM', 'COLLECTION') AND status = 'ACTIVE' 
         ORDER BY id ASC`
      );

      if (rows && rows.length > 0) {
        return rows.map(r => ({
          ...r,
          avatar_initials: (r.name || 'CO').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
        }));
      }
    } catch (err) {
      console.warn('DB OfficerModel.getActiveOfficers warning:', err.message);
    }
    return [];
  },
};

module.exports = OfficerModel;
