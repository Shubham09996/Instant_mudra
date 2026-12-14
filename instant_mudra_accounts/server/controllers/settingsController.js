const { pool } = require('../config/db');

/**
 * GET /api/settings
 * Fetch officer profile, bank account, and system preferences for Instant Mudra Account Panel
 */
async function getSettings(req, res, next) {
  try {
    const officerId = req.user?.id || 1;

    // 1. Fetch current logged-in panel user from panel_users
    const [panelUsers] = await pool.query(`
      SELECT id, name, email, phone, role, status, last_login_at
      FROM panel_users
      WHERE id = ? OR role = 'ADMIN'
      ORDER BY id ASC
      LIMIT 1;
    `, [officerId]);

    const officer = panelUsers[0] || {
      id: 1,
      name: 'Account Officer',
      email: 'admin@instantmudra.net',
      phone: '9971222197',
      role: 'ADMIN',
    };

    // 2. Fetch primary bank profile from customer_bank_accounts
    const [bankRows] = await pool.query(`
      SELECT bank_name, account_number, ifsc_code, is_primary, verification_status
      FROM customer_bank_accounts
      ORDER BY is_primary DESC, id DESC
      LIMIT 1;
    `);

    const bank = bankRows[0] || {
      bank_name: 'State Bank of India',
      account_number: '39896886667',
      ifsc_code: 'SBIN0031841',
      is_primary: 1,
      verification_status: 'VERIFIED',
    };

    const maskedAccount = bank.account_number && bank.account_number.length > 4
      ? `****${bank.account_number.slice(-4)}`
      : (bank.account_number || '—');

    res.json({
      success: true,
      profile: {
        borrower: officer.name || 'Account Officer',
        name: officer.name,
        loanId: `PANEL-ACC-${officer.id}`,
        phone: officer.phone || '—',
        email: officer.email || 'admin@instantmudra.net',
        role: officer.role || 'ADMIN',
      },
      bank: {
        name: bank.bank_name || 'Bank',
        accountNo: maskedAccount,
        rawAccountNo: bank.account_number,
        ifsc: bank.ifsc_code || '—',
        status: bank.verification_status || 'Active',
      },
      notifications: {
        sms: true,
        email: true,
        push: false,
      },
      company: {
        name: 'Instant Mudra',
        lender: 'Instant Mudra',
        supportEmail: 'support@instantmudra.net',
        website: (process.env.FRONTEND_URL || 'https://instantmudra-client.vercel.app'),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/settings
 * Update officer profile and notification preferences in panel_users
 */
async function updateSettings(req, res, next) {
  try {
    const { profile } = req.body;
    const targetUserId = req.user?.id || req.body.userId || 1;

    if (profile) {
      const updates = [];
      const params = [];

      if (profile.name || profile.borrower) {
        updates.push('name = ?');
        params.push(profile.name || profile.borrower);
      }

      if (profile.email) {
        updates.push('email = ?');
        params.push(profile.email);
      }

      if (profile.phone) {
        updates.push('phone = ?');
        params.push(profile.phone);
      }

      if (updates.length > 0) {
        params.push(targetUserId);
        await pool.query(`
          UPDATE panel_users
          SET ${updates.join(', ')}
          WHERE id = ?;
        `, params);
      }
    }

    res.json({
      success: true,
      message: 'Settings and officer profile updated successfully',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSettings,
  updateSettings,
};
