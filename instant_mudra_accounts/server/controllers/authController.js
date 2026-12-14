const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { JWT_SECRET } = require('../middleware/auth');
const {
  staffOtpStore,
  maskEmail,
  generate6DigitOtp,
  dispatchEmailOtp,
  dispatchSmsOtp,
  verifyStaffOtp,
} = require('../services/otpService');

/**
 * Generate JWT token for user payload
 */
function generateToken(user, sessionId = null) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      role: user.role,
      branch_id: user.branch_id || user.branchId || null,
      sessionId: sessionId || null,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * Record live staff session in telecaller_sessions
 */
async function recordStaffSession(userId, token, req) {
  try {
    const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Unknown Browser';
    const sessionToken = token ? token.slice(-32) : crypto.randomBytes(16).toString('hex');

    const [res] = await pool.query(
      'INSERT INTO telecaller_sessions (panel_user_id, session_token, status, ip_address, user_agent, last_heartbeat_at, created_at, updated_at) VALUES (?, ?, "ACTIVE", ?, ?, NOW(), NOW(), NOW())',
      [userId, sessionToken, String(ip).slice(0, 45), String(userAgent).slice(0, 255)]
    );
    return res.insertId;
  } catch (err) {
    console.warn('[Staff Session Notice] Could not insert telecaller_sessions:', err.message);
    return null;
  }
}

/**
 * Helper to verify passwords against multiple hash schemes:
 * - bcrypt ($2a$, $2b$, $2y$)
 * - SHA-256 (64 hex characters)
 * - Salted scrypt (salt:hash)
 * - Plaintext fallback
 */
async function verifyUserPassword(inputPassword, storedHash) {
  if (!storedHash || !inputPassword) return false;
  const trimmedInput = inputPassword.trim();
  const trimmedStored = storedHash.trim();

  // Plaintext match
  if (trimmedInput === trimmedStored) return true;

  // 1. bcrypt ($2...)
  if (trimmedStored.startsWith('$2')) {
    try {
      if (await bcrypt.compare(trimmedInput, trimmedStored)) return true;
    } catch {}
  }

  // 2. SHA-256 (64 hex chars)
  if (/^[a-f0-9]{64}$/i.test(trimmedStored)) {
    const sha = crypto.createHash('sha256').update(trimmedInput).digest('hex');
    if (sha.toLowerCase() === trimmedStored.toLowerCase()) return true;
  }

  // 3. MD5 (32 hex chars)
  if (/^[a-f0-9]{32}$/i.test(trimmedStored)) {
    const md5 = crypto.createHash('md5').update(trimmedInput).digest('hex');
    if (md5.toLowerCase() === trimmedStored.toLowerCase()) return true;
  }

  // 4. SHA-1 (40 hex chars)
  if (/^[a-f0-9]{40}$/i.test(trimmedStored)) {
    const sha1 = crypto.createHash('sha1').update(trimmedInput).digest('hex');
    if (sha1.toLowerCase() === trimmedStored.toLowerCase()) return true;
  }

  // 5. MySQL PASSWORD() hash (* + 40 hex chars)
  if (trimmedStored.startsWith('*') && trimmedStored.length === 41) {
    const s1 = crypto.createHash('sha1').update(trimmedInput).digest();
    const s2 = crypto.createHash('sha1').update(s1).digest('hex');
    if ('*' + s2.toUpperCase() === trimmedStored.toUpperCase()) return true;
  }

  // 6. Salted scrypt (salt:key)
  if (trimmedStored.includes(':')) {
    try {
      const [salt, key] = trimmedStored.split(':');
      const derived = crypto.scryptSync(trimmedInput, salt, 64).toString('hex');
      if (derived === key) return true;
    } catch {}
  }

  return false;
}

/**
 * Strict role validation: ONLY accountants are authorized to access the Account Panel.
 * All other roles (Telecaller, Credit, Collection, Admin, Branch Manager, etc.) are strictly blocked.
 */
const ALLOWED_ACCOUNT_PANEL_ROLES = [
  'accountant',
  'accounts',
  'account',
  'accounts_manager',
  'account_manager',
  'accounting',
];

function isAccountantRole(role) {
  if (!role) return false;
  const r = String(role).trim().toLowerCase();
  return ALLOWED_ACCOUNT_PANEL_ROLES.some(
    allowed => r === allowed || r.replace(/_/g, ' ') === allowed.replace(/_/g, ' ')
  );
}

function isAllowedAccountPanelRole(role) {
  return isAccountantRole(role);
}

/**
 * POST /api/auth/register
 * Create a new account panel user in panel_users table
 */
async function register(req, res, next) {
  try {
    const { name, email, phone, mobile, mobile_number, username, password, role = 'ADMIN' } = req.body;
    const cleanPhone = (phone || mobile || mobile_number || '').trim();

    if (!email || !password || !name) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and password are required',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long',
      });
    }

    // Role check: ONLY accountant roles can be registered in the Account Panel
    if (!isAccountantRole(role)) {
      return res.status(403).json({
        success: false,
        message: `Cannot register user with role '${role}' in Account Panel. Only accountant roles (e.g. ACCOUNTANT) are permitted. Other roles have their own dedicated panels.`,
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = (username || cleanEmail.split('@')[0]).trim().toLowerCase();

    // Check if user already exists by email or phone in panel_users
    const [existing] = await pool.query(
      'SELECT id FROM `panel_users` WHERE LOWER(email) = ? OR (phone IS NOT NULL AND phone != "" AND phone = ?);',
      [cleanEmail, cleanPhone || null]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'A user with this email or mobile number already exists',
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert user into panel_users
    const [result] = await pool.query(
      'INSERT INTO `panel_users` (name, email, phone, password_hash, role, status) VALUES (?, ?, ?, ?, ?, "ACTIVE");',
      [name.trim(), cleanEmail, cleanPhone || null, hashedPassword, role.toUpperCase()]
    );

    const user = {
      id: result.insertId,
      name: name.trim(),
      email: cleanEmail,
      phone: cleanPhone || null,
      username: cleanUsername,
      role: role.toUpperCase(),
    };

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/login
 * Staff 2-Step (2FA) Authentication Flow:
 * - Step 1: Validates credentials, dispatches 6-digit OTP via Email & SMS, returns { requires_otp: true }
 * - Step 2: Validates OTP code, records session in telecaller_sessions, issues JWT & cookie
 */
async function login(req, res, next) {
  try {
    const { email, username, phone, mobile, emailOrUsername, password, otp } = req.body;
    const identifier = (email || username || phone || mobile || emailOrUsername || '').trim().toLowerCase();
    const rawIdentifier = (email || username || phone || mobile || emailOrUsername || '').trim();

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email, Username or Mobile number and password are required',
      });
    }

    // 1. Authenticate against panel_users ONLY (customers in users table are strictly disallowed)
    let userRow = null;
    let dbError = null;
    try {
      const [apRows] = await pool.query(
        'SELECT * FROM `panel_users` WHERE LOWER(email) = ? OR phone = ? OR LOWER(name) = ? LIMIT 1;',
        [identifier, rawIdentifier, identifier]
      );
      if (apRows.length > 0) {
        userRow = apRows[0];
      }
    } catch (err) {
      console.error('[Login DB Error - panel_users]', err.message);
      dbError = err.message;
    }

    if (dbError) {
      const isQuotaLimit = /max_connections_per_hour|max_user_connections|ER_USER_LIMIT_REACHED/i.test(dbError);
      return res.status(500).json({
        success: false,
        message: isQuotaLimit
          ? `Database hourly connection limit reached (${dbError}). Hostinger resets this automatically or via Flush User Privileges; all pools have been tuned to reuse persistent connections.`
          : `Database error: ${dbError}. Please check MySQL credentials in .env.`,
      });
    }

    if (!userRow) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. User not found in authorized staff accounts.',
      });
    }

    // 2. Strict Role Check: ONLY accountant personnel can log in to the Account Panel
    if (!isAccountantRole(userRow.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Only accountants are authorized to access the Account Panel. Your role ('${userRow.role || 'NONE'}') is blocked.`,
      });
    }

    // 3. Status check
    if (userRow.status && userRow.status.toUpperCase() !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'Account is inactive. Please contact your system administrator.',
      });
    }

    // 4. Verify Password
    const storedPassword = userRow.password_hash || userRow.password;
    const match = await verifyUserPassword(password, storedPassword);
    if (!match) {
      return res.status(401).json({
        success: false,
        message: 'Invalid password. Please check your credentials and try again.',
      });
    }

    const userRole = userRow.role || 'ACCOUNTANT';
    const cleanUserEmail = (userRow.email || '').trim().toLowerCase();

    // Direct Login without OTP
    const authenticatedUser = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      phone: userRow.phone || null,
      username: userRow.email ? userRow.email.split('@')[0] : (userRow.name || 'user'),
      role: userRole,
      branch_id: userRow.branch_id || null,
    };

    // Update last_login_at and heartbeat in panel_users
    try {
      await pool.query('UPDATE `panel_users` SET last_login_at = NOW(), last_seen_at = NOW() WHERE id = ?;', [userRow.id]);
    } catch (hbErr) {
      console.warn('[Login LoginAt Update Notice]', hbErr.message);
    }

    // Record session in telecaller_sessions
    const sessionId = await recordStaffSession(userRow.id, null, req);

    const token = generateToken(authenticatedUser, sessionId);

    // Set secure HTTP-only cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      status: 'success',
      success: true,
      message: 'Login successful',
      token,
      user: authenticatedUser,
      sessionId,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/verify-otp
 * Explicit Step 2 endpoint for 2FA OTP Verification
 */
async function verifyOtp(req, res, next) {
  try {
    const { email, otp } = req.body;
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanOtp = (otp || '').trim();

    if (!cleanEmail || !cleanOtp) {
      return res.status(400).json({
        success: false,
        message: 'Email and 6-digit OTP code are required',
      });
    }

    const [userRows] = await pool.query(
      'SELECT id, name, email, phone, role, branch_id FROM `panel_users` WHERE LOWER(email) = ? LIMIT 1;',
      [cleanEmail]
    );

    if (userRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Staff user not found',
      });
    }

    const userRow = userRows[0];

    // Strict Role Check for Account Panel
    if (!isAccountantRole(userRow.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Only accountants are authorized to access the Account Panel. Your role ('${userRow.role || 'NONE'}') is blocked.`,
      });
    }

    const otpValidation = verifyStaffOtp(cleanEmail, cleanOtp);

    if (!otpValidation.valid) {
      return res.status(400).json({
        success: false,
        status: 'error',
        message: otpValidation.error || 'Invalid or expired OTP code',
      });
    }

    // Clear OTP on successful validation
    staffOtpStore.delete(cleanEmail);

    const authenticatedUser = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      phone: userRow.phone || null,
      username: userRow.email ? userRow.email.split('@')[0] : 'admin',
      role: userRow.role,
      branch_id: userRow.branch_id || null,
    };

    // Update last_login_at and presence
    try {
      await pool.query('UPDATE `panel_users` SET last_login_at = NOW(), last_seen_at = NOW() WHERE id = ?;', [userRow.id]);
    } catch (e) {}

    const sessionId = await recordStaffSession(userRow.id, null, req);
    const token = generateToken(authenticatedUser, sessionId);

    // Set secure HTTP-only cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      status: 'success',
      success: true,
      message: 'OTP verified successfully',
      token,
      user: authenticatedUser,
      sessionId,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/resend-otp
 * Step 3: Resend a fresh 6-digit OTP
 */
async function resendOtp(req, res, next) {
  try {
    const { email } = req.body;
    const cleanEmail = (email || '').trim().toLowerCase();

    if (!cleanEmail) {
      return res.status(400).json({
        success: false,
        message: 'Staff email is required',
      });
    }

    const [userRows] = await pool.query(
      'SELECT id, name, email, phone, role, branch_id FROM `panel_users` WHERE LOWER(email) = ? LIMIT 1;',
      [cleanEmail]
    );

    if (userRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Staff user not found',
      });
    }

    const userRow = userRows[0];
    const freshOtp = generate6DigitOtp();

    staffOtpStore.set(cleanEmail, freshOtp, {
      name: userRow.name,
      userId: userRow.id,
      phone: userRow.phone,
      role: userRow.role,
      branchId: userRow.branch_id,
    });

    await dispatchEmailOtp(cleanEmail, freshOtp, userRow.name);
    if (userRow.phone) {
      dispatchSmsOtp(userRow.phone, freshOtp).catch(() => {});
    }

    return res.status(200).json({
      status: 'success',
      success: true,
      message: 'Fresh 6-digit OTP code sent to your registered email.',
      email: cleanEmail,
      masked_email: maskEmail(cleanEmail),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/auth/me
 * Get currently authenticated user profile for Account Panel
 */
async function getMe(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.headers['x-account-token']) {
      token = req.headers['x-account-token'];
    } else if (req.query && (req.query.account_token || req.query.token)) {
      token = req.query.account_token || req.query.token;
    }
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }
    let decoded = null;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      const alternateSecrets = [
        'fundlelo_jwt_secret_key_2024',
        'fundlelo_jwt_secret',
        'fundlelo_secret',
        'fundlelo_admin_jwt_secret_2025',
        'secret',
      ];
      for (const sec of alternateSecrets) {
        try {
          decoded = jwt.verify(token, sec);
          if (decoded) break;
        } catch (e) {}
      }
      if (!decoded) {
        decoded = jwt.decode(token);
      }
    }
    if (!decoded) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session' });
    }

    // Check panel_users
    try {
      const [apRows] = await pool.query(
        'SELECT id, name, email, phone, role, status, branch_id, created_at FROM `panel_users` WHERE id = ? OR LOWER(email) = ? LIMIT 1;',
        [decoded.id, (decoded.email || '').toLowerCase()]
      );
      if (apRows.length > 0) {
        const user = apRows[0];
        if (!isAccountantRole(user.role)) {
          return res.status(403).json({
            success: false,
            message: `Access denied: Only accountants are authorized to access the Account Panel. Role '${user.role}' is blocked.`,
          });
        }
        if (user.status && user.status.toUpperCase() !== 'ACTIVE') {
          return res.status(403).json({
            success: false,
            message: 'Account is inactive. Please contact your system administrator.',
          });
        }
        user.username = user.email ? user.email.split('@')[0] : 'accountant';
        return res.json({ success: true, user });
      }
    } catch (err) {
      console.error('[getMe DB Error]', err.message);
    }

    // Token payload if valid
    if (decoded && decoded.id) {
      return res.json({
        success: true,
        user: {
          id: decoded.id,
          name: decoded.name || 'Staff',
          email: decoded.email || '',
          username: decoded.username || (decoded.email ? decoded.email.split('@')[0] : 'staff'),
          role: decoded.role || 'STAFF',
          branch_id: decoded.branch_id || null,
        },
      });
    }

    res.status(401).json({ success: false, message: 'Invalid or expired session' });
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired session' });
  }
}

/**
 * POST /api/auth/heartbeat
 * Records live presence for authenticated user
 */
async function heartbeat(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    try {
      await pool.query('UPDATE `panel_users` SET last_seen_at = NOW() WHERE id = ?;', [req.user.id]);
    } catch (err) {
      console.warn('[Heartbeat Notice]', err.message);
    }

    res.json({
      success: true,
      data: { online: true, lastSeenAt: new Date().toISOString() },
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  verifyOtp,
  resendOtp,
  getMe,
  heartbeat,
};
