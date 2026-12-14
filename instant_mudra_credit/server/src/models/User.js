import bcrypt from "bcryptjs";
import crypto from "crypto";
import { pool } from "../config/db.js";

function mapDbRole(roleInput) {
  if (!roleInput) return "Credit Analyst";
  const r = roleInput.toString().trim().toUpperCase();
  if (r === "CREDIT" || /credit/i.test(r)) return "Credit Analyst";
  if (r === "ADMIN" || /admin/i.test(r)) return "Underwriting Director";
  if (r === "CREDIT" || /credit/i.test(r)) return "Credit & Risk Analyst";
  if (r === "SANCTION" || /sanct/i.test(r)) return "Sanction Officer";
  if (r === "TELECALLER" || /tele/i.test(r)) return "Telecaller";
  if (r === "COLLECTION" || /collec/i.test(r)) return "Collection Officer";
  if (r === "OPERATIONS" || /oper/i.test(r)) return "Operations Manager";
  return r;
}

function formatUserResponse(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    number: row.phone || "",
    phone: row.phone || "",
    role: mapDbRole(row.role),
    dbRole: row.role,
    status: (row.status || "ACTIVE").toUpperCase(),
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at,
  };
}

export const UserModel = {
  // Verify passwords supporting bcrypt, salt:hash (pbkdf2/sha512), and plain text
  verifyPassword(candidatePassword, storedPassword) {
    if (!storedPassword || !candidatePassword) return false;

    // 1. Bcrypt Hash
    if (storedPassword.startsWith("$2a$") || storedPassword.startsWith("$2b$") || storedPassword.startsWith("$2y$")) {
      return bcrypt.compareSync(candidatePassword, storedPassword);
    }

    // 2. Salt:Hash format (32 hex salt : 128 hex sha512 / pbkdf2)
    if (storedPassword.includes(":")) {
      const [salt, hash] = storedPassword.split(":");
      // sha512(salt + candidate)
      if (crypto.createHash("sha512").update(salt + candidatePassword).digest("hex") === hash) {
        return true;
      }
      // sha512(candidate + salt)
      if (crypto.createHash("sha512").update(candidatePassword + salt).digest("hex") === hash) {
        return true;
      }
      // pbkdf2 common iteration counts
      for (const iter of [10000, 1000, 20000, 50000, 100000]) {
        if (crypto.pbkdf2Sync(candidatePassword, salt, iter, 64, "sha512").toString("hex") === hash) {
          return true;
        }
      }
    }

    // 3. Plain text match
    return candidatePassword === storedPassword;
  },

  // Find user by email in panel_users (using direct indexed B-Tree seek on email)
  async findByEmail(email) {
    if (!email) return null;
    const cleanEmail = email.trim().toLowerCase();

    let [rows] = await pool.query(
      "SELECT id, name, email, phone, password_hash, password_hash AS password, role, status, last_login_at, created_at FROM panel_users WHERE email = ? LIMIT 1",
      [cleanEmail]
    );

    if ((!rows || rows.length === 0)) {
      // Common role aliases mapping
      const aliasMap = {
        "credit@friendlysalary.com": ["rahul.credit@friendlysalary.com", "officer@friendlysalary.com"],
        "sanction@friendlysalary.com": ["rahul.credit@friendlysalary.com"],
      };

      const targetAliases = aliasMap[cleanEmail];
      if (targetAliases && targetAliases.length > 0) {
        const placeholders = targetAliases.map(() => "?").join(",");
        [rows] = await pool.query(
          `SELECT id, name, email, phone, password_hash, password_hash AS password, role, status, last_login_at, created_at FROM panel_users WHERE email IN (${placeholders}) LIMIT 1`,
          targetAliases
        );
      }
    }

    return rows && rows.length > 0 ? rows[0] : null;
  },

  // Find user by ID in panel_users
  async findById(id) {
    if (!id) return null;

    const [rows] = await pool.query(
      "SELECT id, name, email, phone, password_hash, password_hash AS password, role, status, last_login_at, created_at FROM panel_users WHERE id = ? LIMIT 1",
      [id]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  },

  // Create new user in panel_users
  async create({ email, name, role, password }) {
    const cleanEmail = email.trim().toLowerCase();
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const [result] = await pool.query(
      `INSERT INTO panel_users (name, email, password_hash, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'ACTIVE', NOW(), NOW())`,
      [name.trim(), cleanEmail, hashedPassword, role || "CREDIT"]
    );
    return this.findById(result.insertId);
  },

  // Update last login timestamp in panel_users
  async updateLastLogin(id) {
    try {
      await pool.query("UPDATE panel_users SET last_login_at = NOW() WHERE id = ?", [id]);
    } catch (err) {
      console.error("Error updating last_login_at in panel_users:", err.message);
    }
  },

  // List all users from panel_users
  async getAll() {
    try {
      const [rows] = await pool.query(
        "SELECT id, name, email, phone, role, status, last_login_at, created_at FROM panel_users ORDER BY id ASC"
      );
      return rows.map(formatUserResponse);
    } catch (err) {
      console.error("Error fetching panel_users:", err.message);
      return [];
    }
  },

  formatUserResponse,
};
