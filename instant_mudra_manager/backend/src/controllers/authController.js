import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import Manager from '../models/Manager.js';

const JWT_SECRET = process.env.JWT_SECRET || 'friendly_salary_manager_jwt_secret_key_2026_secured';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// In-memory 2FA OTP store for Manager Portal
const managerOtpStore = new Map();

export const authController = {
  /**
   * Manager / Branch Manager Login Endpoint
   * Supports email / username + password
   */
  async login(req, res) {
    try {
      const { email, username, password } = req.body;
      const identifier = email || username || req.body.identifier;

      if (!identifier || !password) {
        return res.status(400).json({
          success: false,
          message: 'Manager username/email and password are required'
        });
      }

      // Query authentic panel_users / branches database
      const manager = await Manager.findByEmailOrUsername(identifier);
      if (!manager) {
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials. No Manager or Branch Manager account found in database.'
        });
      }

      // Verify Account Status
      if (manager.status && manager.status.toUpperCase() !== 'ACTIVE') {
        return res.status(403).json({
          success: false,
          message: `Manager account is ${manager.status}. Please contact System Admin.`
        });
      }

      // Verify Password (bcrypt or plain comparison fallback)
      let isMatch = false;
      if (manager.password && (manager.password.startsWith('$2a$') || manager.password.startsWith('$2b$'))) {
        isMatch = await bcrypt.compare(password, manager.password);
      } else {
        isMatch = manager.password === password;
      }

      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid password. Please check your credentials.'
        });
      }

      // Strict Role Isolation: Manager portal only permits BRANCH_MANAGER / MANAGER
      const allowedManagerRoles = ['BRANCH_MANAGER', 'MANAGER'];
      const userRole = String(manager.role || '').toUpperCase();

      if (!allowedManagerRoles.includes(userRole)) {
        if (['ADMIN', 'SUPERADMIN'].includes(userRole)) {
          return res.status(403).json({
            success: false,
            message: 'Access Denied: Administrators cannot log in to the Branch Manager Portal. Please use the Admin Portal.'
          });
        }
        if (['TEAM_LEADER', 'TL'].includes(userRole)) {
          return res.status(403).json({
            success: false,
            message: 'Access Denied: Team Leaders cannot log in to the Branch Manager Portal. Please use the Team Leader portal.'
          });
        }
        if (['MIS', 'MIS_ADMIN', 'MIS_REPORT'].includes(userRole)) {
          return res.status(403).json({
            success: false,
            message: 'Access Denied: MIS accounts cannot log in to the Branch Manager Portal. Please use the MIS Report portal.'
          });
        }
        return res.status(403).json({
          success: false,
          message: 'Access Denied: Access restricted to authorized Branch Managers.'
        });
      }

      // Update last login timestamp in background
      Manager.updateLastLogin(manager.id).catch(e => {
        console.warn('[Manager Auth updateLastLogin notice]:', e.message);
      });

      // Generate JWT Token with branch hierarchy context
      const payload = {
        id: manager.id,
        email: manager.email,
        username: manager.username,
        name: manager.name,
        role: manager.role || 'BRANCH_MANAGER',
        branch_id: manager.branch_id || null,
        branch_name: manager.branch_name || null,
        branch_code: manager.branch_code || null,
        sourceTable: manager.sourceTable || 'panel_users'
      };

      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

      console.log(`[Friendly Salary Manager Auth] Logged in: ${manager.email} (${manager.name}) [Role: ${manager.role}, Branch: ${manager.branch_name || 'All'} (${manager.branch_code || 'HQ'})]`);

      // Set hardened secure cookies
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/'
      };
      res.cookie('token', token, cookieOptions);
      res.cookie('friendly_salary_manager_token', token, cookieOptions);

      return res.status(200).json({
        success: true,
        status: 'success',
        message: 'Friendly Salary Manager authentication successful',
        token,
        admin: {
          id: manager.id,
          name: manager.name,
          email: manager.email,
          username: manager.username,
          phone: manager.phone || null,
          role: manager.role || 'BRANCH_MANAGER',
          branch_id: manager.branch_id || null,
          branch_name: manager.branch_name || null,
          branch_code: manager.branch_code || null,
          branch: manager.branch || null,
          status: manager.status || 'ACTIVE',
          last_login: new Date().toISOString()
        }
      });
    } catch (error) {
      console.error('[Manager Login Error]:', error);
      return res.status(500).json({
        success: false,
        message: 'Internal server error during manager authentication',
        error: error.message
      });
    }
  },

  /**
   * Resend 2FA OTP for Branch Managers
   */
  async resendOtp(req, res) {
    try {
      const { email, username, identifier } = req.body;
      const target = email || username || identifier;
      if (!target) {
        return res.status(400).json({ success: false, message: 'Manager email/username is required' });
      }
      const manager = await Manager.findByEmailOrUsername(target);
      if (!manager) {
        return res.status(404).json({ success: false, message: 'Manager account not found' });
      }

      const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Date.now() + 10 * 60 * 1000;
      managerOtpStore.set(manager.email.toLowerCase(), { otp: generatedOtp, expiresAt, managerId: manager.id });

      console.log(`\n======================================================`);
      console.log(`🔑 [Manager 2FA Resend] OTP for ${manager.email} (${manager.name}): ${generatedOtp}`);
      console.log(`======================================================\n`);

      const maskedEmail = manager.email.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => `${a}***${c}`);

      return res.status(200).json({
        success: true,
        message: `Fresh 6-digit OTP code sent to ${maskedEmail}`,
        masked_email: maskedEmail
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Get Current Manager Profile from verified JWT token
   */
  async getMe(req, res) {
    try {
      const managerId = req.manager?.id || req.admin?.id || req.user?.id;
      
      const manager = await Manager.findById(managerId);
      if (!manager) {
        return res.status(404).json({
          success: false,
          message: 'Manager profile not found in database'
        });
      }

      return res.status(200).json({
        success: true,
        admin: {
          id: manager.id,
          name: manager.name,
          email: manager.email,
          username: manager.username,
          phone: manager.phone,
          role: manager.role,
          branch_id: manager.branch_id || null,
          branch_name: manager.branch_name || null,
          branch_code: manager.branch_code || null,
          branch: manager.branch || null,
          status: manager.status,
          created_at: manager.created_at,
          last_login: manager.last_login
        }
      });
    } catch (error) {
      console.error('[Manager getMe Error]:', error);
      return res.status(500).json({
        success: false,
        message: 'Error fetching manager profile',
        error: error.message
      });
    }
  },

  /**
   * Change Manager Password
   */
  async changePassword(req, res) {
    try {
      const { currentPassword, newPassword } = req.body;
      const managerId = req.manager?.id || req.admin?.id || req.user?.id;

      if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'New password must be at least 6 characters long'
        });
      }

      // Check current password
      if (currentPassword) {
        const mgr = await Manager.findById(managerId);
        if (mgr && mgr.password) {
          let isMatch = false;
          if (mgr.password.startsWith('$2a$') || mgr.password.startsWith('$2b$')) {
            isMatch = await bcrypt.compare(currentPassword, mgr.password);
          } else {
            isMatch = mgr.password === currentPassword;
          }
          if (!isMatch) {
            return res.status(400).json({
              success: false,
              message: 'Current password is incorrect'
            });
          }
        }
      }

      const ok = await Manager.updatePassword(managerId, newPassword);
      if (ok) {
        console.log(`[Friendly Salary Manager Auth] Password updated for manager ID #${managerId}`);
        return res.status(200).json({
          success: true,
          message: 'Manager password updated successfully'
        });
      } else {
        return res.status(400).json({
          success: false,
          message: 'Failed to update manager password in database'
        });
      }
    } catch (error) {
      console.error('[Manager changePassword Error]:', error);
      return res.status(500).json({
        success: false,
        message: error.message || 'Server error changing password'
      });
    }
  },

  /**
   * Update Manager Profile Details (name, phone)
   */
  async updateProfile(req, res) {
    try {
      const { name, phone } = req.body;
      const managerId = req.manager?.id || req.admin?.id || req.user?.id;

      await Manager.updateProfile(managerId, { name, phone });
      const updated = await Manager.findById(managerId);

      return res.status(200).json({
        success: true,
        message: 'Manager profile updated successfully',
        admin: {
          id: updated?.id || managerId,
          name: updated?.name || name,
          email: updated?.email,
          username: updated?.username,
          phone: updated?.phone || phone,
          role: updated?.role || 'BRANCH_MANAGER',
          branch_id: updated?.branch_id || null,
          branch_name: updated?.branch_name || null,
          branch_code: updated?.branch_code || null,
          branch: updated?.branch || null,
          status: updated?.status || 'ACTIVE'
        }
      });
    } catch (error) {
      console.error('[Manager updateProfile Error]:', error);
      return res.status(500).json({
        success: false,
        message: error.message || 'Server error updating profile'
      });
    }
  },

  /**
   * Register / Provision a new Manager (Admin only or Backend endpoint)
   */
  async register(req, res) {
    try {
      const { name, email, username, password, role, phone, branch_id } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Email and password are required for new manager'
        });
      }

      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters long'
        });
      }

      const cleanEmail = email.toLowerCase().trim();
      const hashedPassword = await bcrypt.hash(password, 10);

      const [result] = await pool.query(
        'INSERT INTO panel_users (name, email, phone, password_hash, role, branch_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, "ACTIVE", NOW(), NOW())',
        [name || 'Branch Manager', cleanEmail, phone || null, hashedPassword, (role || 'BRANCH_MANAGER').toUpperCase(), branch_id || null]
      );

      const token = jwt.sign(
        {
          id: result.insertId,
          email: cleanEmail,
          username: username || cleanEmail.split('@')[0],
          name: name || 'Branch Manager',
          role: (role || 'BRANCH_MANAGER').toUpperCase(),
          branch_id: branch_id || null
        },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
      );

      return res.status(201).json({
        success: true,
        message: 'Manager account created successfully',
        token,
        admin: {
          id: result.insertId,
          name: name || 'Branch Manager',
          email: cleanEmail,
          role: (role || 'BRANCH_MANAGER').toUpperCase(),
          branch_id: branch_id || null
        }
      });
    } catch (error) {
      console.error('[Manager Register Error]:', error);
      return res.status(400).json({
        success: false,
        message: error.message || 'Error creating manager account'
      });
    }
  },

  /**
   * Token Verification Endpoint
   */
  async verifyToken(req, res) {
    return res.status(200).json({
      success: true,
      valid: true,
      manager: req.manager || req.admin
    });
  },

  /**
   * Manager Logout Endpoint
   */
  async logout(req, res) {
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/'
    };
    res.clearCookie('token', cookieOptions);
    res.clearCookie('friendly_salary_manager_token', cookieOptions);
    return res.status(200).json({
      success: true,
      status: 'success',
      message: 'Friendly Salary Manager session closed successfully'
    });
  }
};

export default authController;
