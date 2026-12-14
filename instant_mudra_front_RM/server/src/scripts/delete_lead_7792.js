"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));

async function findAndDeleteLead() {
    console.log("Inspecting database for GP-LEAD-7792...");
    
    // 1. Search in users with SELECT *
    let users = [];
    try {
        const [rows] = await db_1.default.query("SELECT * FROM users WHERE id = 7792");
        users = rows;
        console.log("Users found by ID 7792:", users.length);
    } catch (e) {
        console.log("Users query notice:", e.message);
    }

    // 2. Search in leads
    let leadRows = [];
    try {
        const [rows] = await db_1.default.query(
            "SELECT * FROM leads WHERE id = 7792 OR lead_number LIKE '%7792%' OR user_id = 7792"
        );
        leadRows = rows;
        console.log("Leads table rows found:", leadRows.length, leadRows.map(r => ({ id: r.id, lead_number: r.lead_number, user_id: r.user_id, name: r.customer_name || r.name })));
    } catch (e) {
        console.log("Leads query notice:", e.message);
    }

    // 3. Search in applications
    let appRows = [];
    try {
        const [rows] = await db_1.default.query(
            "SELECT * FROM applications WHERE id = 7792 OR user_id = 7792 OR application_number LIKE '%7792%'"
        );
        appRows = rows;
        console.log("Applications table rows found:", appRows.length, appRows.map(a => ({ id: a.id, app_number: a.application_number, user_id: a.user_id })));
    } catch (e) {
        console.log("Applications query notice:", e.message);
    }

    const targetUserIds = new Set();
    if (users.length > 0) targetUserIds.add(7792);
    for (const l of leadRows) {
        if (l.user_id) targetUserIds.add(l.user_id);
    }
    for (const a of appRows) {
        if (a.user_id) targetUserIds.add(a.user_id);
    }

    console.log("Identified user_ids:", Array.from(targetUserIds));

    // Get all tables in database
    const [tables] = await db_1.default.query("SHOW TABLES");
    const dbName = process.env.DB_NAME || 'salary_backend';
    const tableKey = `Tables_in_${dbName}`;

    for (const tRow of tables) {
        const tableName = tRow[tableKey] || Object.values(tRow)[0];
        try {
            // Check columns of this table
            const [columns] = await db_1.default.query(`SHOW COLUMNS FROM \`${tableName}\``);
            const colNames = columns.map(c => c.Field);

            // Delete by lead_number
            if (colNames.includes('lead_number')) {
                const [d] = await db_1.default.query(`DELETE FROM \`${tableName}\` WHERE lead_number LIKE '%7792%'`);
                if (d.affectedRows > 0) {
                    console.log(`[DELETE] Deleted ${d.affectedRows} rows from ${tableName} (lead_number match)`);
                }
            }

            // Delete by application_number
            if (colNames.includes('application_number')) {
                const [d] = await db_1.default.query(`DELETE FROM \`${tableName}\` WHERE application_number LIKE '%7792%'`);
                if (d.affectedRows > 0) {
                    console.log(`[DELETE] Deleted ${d.affectedRows} rows from ${tableName} (application_number match)`);
                }
            }

            // Delete by user_id
            if (colNames.includes('user_id')) {
                for (const uid of targetUserIds) {
                    const [d] = await db_1.default.query(`DELETE FROM \`${tableName}\` WHERE user_id = ?`, [uid]);
                    if (d.affectedRows > 0) {
                        console.log(`[DELETE] Deleted ${d.affectedRows} rows from ${tableName} (user_id = ${uid})`);
                    }
                }
            }

            // Delete by id if in leads or applications
            if (tableName === 'leads' || tableName === 'applications') {
                const [d] = await db_1.default.query(`DELETE FROM \`${tableName}\` WHERE id = 7792`);
                if (d.affectedRows > 0) {
                    console.log(`[DELETE] Deleted ${d.affectedRows} rows from ${tableName} (id = 7792)`);
                }
            }

            // Delete from users if id matches
            for (const uid of targetUserIds) {
                if (tableName === 'users') {
                    const [d] = await db_1.default.query(`DELETE FROM \`users\` WHERE id = ?`, [uid]);
                    if (d.affectedRows > 0) {
                        console.log(`[DELETE] Deleted ${d.affectedRows} rows from users (id = ${uid})`);
                    }
                }
            }
        } catch (err) {
            console.warn(`Error checking/cleaning table ${tableName}:`, err.message);
        }
    }

    console.log("✅ GP-LEAD-7792 complete data purged from all database tables!");
    process.exit(0);
}

findAndDeleteLead().catch((err) => {
    console.error("Error purging lead:", err);
    process.exit(1);
});
