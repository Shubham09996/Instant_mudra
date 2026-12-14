import { pool } from "../config/db.js";

let tableEnsured = false;
const ensureBreakTables = async () => {
  if (tableEnsured) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS telecaller_breaks (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        telecaller_id VARCHAR(100) NOT NULL,
        user_name VARCHAR(150),
        role VARCHAR(50) DEFAULT 'CREDIT',
        break_type VARCHAR(50) NOT NULL DEFAULT 'TEA',
        reason TEXT,
        start_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        end_time DATETIME NULL,
        duration_seconds INT UNSIGNED DEFAULT 0,
        status ENUM('ACTIVE', 'COMPLETED') DEFAULT 'ACTIVE',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_tc_breaks_user (telecaller_id, status),
        KEY idx_tc_breaks_date (start_time)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Ensure role column exists if table was created earlier without it
    try {
      await pool.query("ALTER TABLE telecaller_breaks ADD COLUMN role VARCHAR(50) DEFAULT 'CREDIT'");
    } catch {}

    // Ensure telecaller_panel_logs exists for TL monitoring
    await pool.query(`
      CREATE TABLE IF NOT EXISTS telecaller_panel_logs (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        panel_user_id VARCHAR(100) DEFAULT NULL,
        user_name VARCHAR(150) DEFAULT NULL,
        action VARCHAR(100) DEFAULT NULL,
        new_status VARCHAR(100) DEFAULT NULL,
        remarks TEXT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        KEY idx_tpl_action (action),
        KEY idx_tpl_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    tableEnsured = true;
  } catch (err) {
    console.warn("[BreakController] Table auto-provision notice:", err.message);
  }
};

/**
 * Helper to extract staff identity from request
 */
function getStaffInfo(req) {
  const staff = req.user || req.staffUser || req.telecaller || {};
  const staffId =
    staff.id ||
    staff.userId ||
    staff.panel_user_id ||
    req.body?.telecallerId ||
    req.query?.telecallerId ||
    req.body?.userId ||
    "CREDIT-1";

  const staffName =
    staff.name ||
    staff.fullName ||
    staff.user_name ||
    staff.email ||
    req.body?.userName ||
    "Credit Officer";

  const staffRole = staff.role || "CREDIT";

  return { staffId: String(staffId), staffName: String(staffName), staffRole: String(staffRole) };
}

/**
 * 1. Start a Break
 * POST /break/start (or /telecaller/break/start)
 * Body: { break_type, reason }
 */
export const startBreak = async (req, res) => {
  try {
    await ensureBreakTables();
    const { staffId, staffName, staffRole } = getStaffInfo(req);

    const breakType = String(req.body.break_type || req.body.breakType || "TEA").toUpperCase();
    const reason = String(req.body.reason || req.body.remarks || "").trim();

    // 1. Close any currently active break for this officer
    try {
      const [existing] = await pool.query(
        "SELECT id, start_time FROM telecaller_breaks WHERE telecaller_id = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1",
        [staffId]
      );

      if (existing && existing.length > 0) {
        await pool.query(
          "UPDATE telecaller_breaks SET end_time = NOW(), duration_seconds = TIMESTAMPDIFF(SECOND, start_time, NOW()), status = 'COMPLETED' WHERE id = ?",
          [existing[0].id]
        );
      }
    } catch (e) {
      console.warn("[BreakController] Notice closing existing break:", e.message);
    }

    // 2. Insert new active break
    const [result] = await pool.query(
      `INSERT INTO telecaller_breaks (telecaller_id, user_name, role, break_type, reason, start_time, status)
       VALUES (?, ?, ?, ?, ?, NOW(), 'ACTIVE')`,
      [staffId, staffName, staffRole, breakType, reason]
    );

    const newBreakId = result.insertId;

    // 3. Log to telecaller_panel_logs (visible to TL panel)
    try {
      await pool.query(
        `INSERT INTO telecaller_panel_logs (panel_user_id, user_name, action, new_status, remarks, created_at)
         VALUES (?, ?, 'BREAK_START', 'ON_BREAK', ?, NOW())`,
        [staffId, staffName, `Credit Officer started ${breakType} Break${reason ? `: ${reason}` : ""}`]
      );
    } catch (_) {}

    // 4. Log to central panel_logs (visible across Credit, Admin, Operations)
    try {
      await pool.query(
        `INSERT INTO panel_logs (panel_user_id, panel_name, user_name, action, new_status, remarks, created_at)
         VALUES (?, 'CREDIT', ?, 'BREAK_START', 'ON_BREAK', ?, NOW())`,
        [staffId, staffName, `Officer started ${breakType} Break${reason ? `: ${reason}` : ""}`]
      );
    } catch (_) {}

    // 5. Query created break details
    const [rows] = await pool.query(
      `SELECT *, 
              TIMESTAMPDIFF(SECOND, start_time, NOW()) as elapsed_seconds,
              DATE_FORMAT(start_time, '%h:%i:%s %p') as start_time_formatted
       FROM telecaller_breaks WHERE id = ?`,
      [newBreakId]
    );

    return res.status(200).json({
      success: true,
      status: "success",
      message: `Break started: ${breakType}`,
      data: rows[0],
      currentBreak: rows[0],
      onBreak: true,
    });
  } catch (error) {
    console.error("[startBreak] error:", error);
    return res.status(500).json({
      success: false,
      status: "error",
      message: error.message || "Failed to start break",
    });
  }
};

/**
 * 2. End Active Break
 * POST /break/end (or /telecaller/break/end)
 */
export const endBreak = async (req, res) => {
  try {
    await ensureBreakTables();
    const { staffId, staffName } = getStaffInfo(req);

    // 1. Find active break
    const [existing] = await pool.query(
      "SELECT * FROM telecaller_breaks WHERE telecaller_id = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1",
      [staffId]
    );

    if (!existing || existing.length === 0) {
      return res.status(200).json({
        success: true,
        status: "success",
        message: "No active break found",
        onBreak: false,
      });
    }

    const activeBreak = existing[0];

    // 2. Mark break completed
    await pool.query(
      "UPDATE telecaller_breaks SET end_time = NOW(), duration_seconds = TIMESTAMPDIFF(SECOND, start_time, NOW()), status = 'COMPLETED' WHERE id = ?",
      [activeBreak.id]
    );

    const [updatedRows] = await pool.query("SELECT * FROM telecaller_breaks WHERE id = ?", [activeBreak.id]);
    const updatedBreak = updatedRows[0] || {};
    const durationMins = Math.max(1, Math.ceil((updatedBreak.duration_seconds || 0) / 60));

    // 3. Log to telecaller_panel_logs (TL sees officer is back available)
    try {
      await pool.query(
        `INSERT INTO telecaller_panel_logs (panel_user_id, user_name, action, new_status, remarks, created_at)
         VALUES (?, ?, 'BREAK_END', 'AVAILABLE', ?, NOW())`,
        [staffId, staffName, `Credit Officer ended ${activeBreak.break_type} Break (Duration: ${durationMins} mins)`]
      );
    } catch (_) {}

    // 4. Log to central panel_logs
    try {
      await pool.query(
        `INSERT INTO panel_logs (panel_user_id, panel_name, user_name, action, new_status, remarks, created_at)
         VALUES (?, 'CREDIT', ?, 'BREAK_END', 'AVAILABLE', ?, NOW())`,
        [staffId, staffName, `Officer ended ${activeBreak.break_type} Break (Duration: ${durationMins} mins)`]
      );
    } catch (_) {}

    return res.status(200).json({
      success: true,
      status: "success",
      message: "Break ended successfully. Welcome back to appraisal desk!",
      onBreak: false,
      data: updatedBreak,
    });
  } catch (error) {
    console.error("[endBreak] error:", error);
    return res.status(500).json({
      success: false,
      status: "error",
      message: error.message || "Failed to end break",
    });
  }
};

/**
 * 3. Get Current Break Status
 * GET /break/status (or /telecaller/break/status)
 */
export const getBreakStatus = async (req, res) => {
  try {
    await ensureBreakTables();
    const { staffId } = getStaffInfo(req);

    // Active break lookup
    let [activeRows] = await pool.query(
      `SELECT *, 
              TIMESTAMPDIFF(SECOND, start_time, NOW()) as elapsed_seconds,
              DATE_FORMAT(start_time, '%h:%i:%s %p') as start_time_formatted
       FROM telecaller_breaks 
       WHERE telecaller_id = ? AND status = 'ACTIVE' 
       ORDER BY id DESC LIMIT 1`,
      [staffId]
    );

    // Auto-close stale active breaks older than 8 hours (28,800s)
    if (activeRows && activeRows.length > 0 && Number(activeRows[0].elapsed_seconds || 0) > 28800) {
      await pool.query(
        "UPDATE telecaller_breaks SET end_time = NOW(), duration_seconds = 3600, status = 'COMPLETED' WHERE id = ?",
        [activeRows[0].id]
      );
      activeRows = [];
    }

    // Today's total breaks and duration (Indexed range seek on start_time)
    const [statsRows] = await pool.query(
      `SELECT COUNT(*) as total_count, COALESCE(SUM(duration_seconds), 0) as total_seconds 
       FROM telecaller_breaks 
       WHERE telecaller_id = ? AND start_time >= CURDATE() AND start_time < CURDATE() + INTERVAL 1 DAY`,
      [staffId]
    );

    const onBreak = Boolean(activeRows && activeRows.length > 0);
    const currentBreak = onBreak ? activeRows[0] : null;
    const stats = statsRows[0] || { total_count: 0, total_seconds: 0 };

    return res.status(200).json({
      success: true,
      status: "success",
      onBreak,
      currentBreak,
      todayStats: {
        totalCount: Number(stats.total_count || 0),
        totalSeconds: Number(stats.total_seconds || 0),
        totalMinutes: Math.round(Number(stats.total_seconds || 0) / 60),
      },
    });
  } catch (error) {
    console.error("[getBreakStatus] error:", error);
    return res.status(500).json({
      success: false,
      status: "error",
      message: error.message || "Failed to get break status",
    });
  }
};

/**
 * 4. Get Break History
 * GET /break/history (or /telecaller/break/history)
 */
export const getBreakHistory = async (req, res) => {
  try {
    await ensureBreakTables();
    const { staffId } = getStaffInfo(req);

    const [rows] = await pool.query(
      `SELECT id, break_type, reason, start_time, end_time, duration_seconds, status, created_at,
              DATE_FORMAT(start_time, '%h:%i:%s %p') as start_formatted,
              DATE_FORMAT(end_time, '%h:%i:%s %p') as end_formatted
       FROM telecaller_breaks 
       WHERE telecaller_id = ? 
       ORDER BY id DESC LIMIT 30`,
      [staffId]
    );

    return res.status(200).json({
      success: true,
      status: "success",
      data: rows || [],
    });
  } catch (error) {
    console.error("[getBreakHistory] error:", error);
    return res.status(500).json({
      success: false,
      status: "error",
      message: error.message || "Failed to fetch break history",
    });
  }
};
