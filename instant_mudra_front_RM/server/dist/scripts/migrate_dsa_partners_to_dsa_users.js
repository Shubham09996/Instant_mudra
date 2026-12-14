"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
async function migrateDsaPartnersToDsaUsers() {
    console.log('[Migration] Starting migration from dsa_partners to dsa_users...');
    // 1. Fetch all rows from dsa_partners
    const [partnerRows] = await db_1.default.query('SELECT * FROM dsa_partners');
    console.log(`[Migration] Found ${partnerRows.length} rows in dsa_partners.`);
    for (const partner of partnerRows) {
        const dsaCode = partner.referral_code || `DSA-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
        const statusMap = {
            'PENDING_APPROVAL': 'PENDING',
            'APPROVED': 'ACTIVE',
            'REJECTED': 'REJECTED',
            'SUSPENDED': 'SUSPENDED'
        };
        const status = statusMap[partner.status] || 'PENDING';
        // Check if phone or email already in dsa_users
        const [existing] = await db_1.default.query('SELECT id FROM dsa_users WHERE phone = ? OR email = ? LIMIT 1', [partner.mobile, partner.email]);
        if (existing.length > 0) {
            console.log(`[Migration] dsa_users already has partner id ${existing[0].id}, updating...`);
            await db_1.default.query(`
        UPDATE dsa_users SET
          dsa_code = COALESCE(dsa_code, ?),
          agent_code = COALESCE(agent_code, ?),
          name = ?,
          bank_account_number = ?,
          bank_ifsc = ?,
          bank_name = ?,
          bank_branch = ?,
          bank_account_holder = ?,
          city = ?,
          status = ?
        WHERE id = ?
      `, [
                dsaCode,
                dsaCode,
                partner.full_name,
                partner.account_number,
                partner.ifsc_code,
                partner.bank_name,
                partner.bank_branch,
                partner.account_holder,
                partner.city,
                status,
                existing[0].id
            ]);
        }
        else {
            console.log(`[Migration] Inserting ${partner.full_name} (${partner.mobile}) into dsa_users...`);
            await db_1.default.query(`
        INSERT INTO dsa_users (
          dsa_code,
          agent_code,
          name,
          email,
          password,
          phone,
          role,
          status,
          city,
          bank_account_number,
          bank_ifsc,
          bank_name,
          bank_branch,
          bank_account_holder,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
                dsaCode,
                dsaCode,
                partner.full_name,
                partner.email,
                'OTP_AUTH_DSA',
                partner.mobile,
                'DSA Partner',
                status,
                partner.city,
                partner.account_number,
                partner.ifsc_code,
                partner.bank_name,
                partner.bank_branch,
                partner.account_holder,
                partner.created_at
            ]);
        }
    }
    // 2. Drop dsa_partners table
    await db_1.default.query('DROP TABLE IF EXISTS dsa_partners');
    console.log('[Migration] Dropped table dsa_partners successfully.');
    // 3. Verify dsa_users rows
    const [dsaUsers] = await db_1.default.query('SELECT id, dsa_code, agent_code, name, email, phone, status, city, bank_account_number, bank_ifsc, bank_name, bank_branch FROM dsa_users');
    console.log('[Migration] Current dsa_users:', dsaUsers);
}
migrateDsaPartnersToDsaUsers()
    .then(() => {
    console.log('[Migration] Completed successfully.');
    process.exit(0);
})
    .catch((err) => {
    console.error('[Migration] Error:', err);
    process.exit(1);
});
