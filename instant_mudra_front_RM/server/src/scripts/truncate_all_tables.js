"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));

async function truncateAll() {
    console.log('🔄 Starting full database tables truncation...');
    await db_1.default.query('SET FOREIGN_KEY_CHECKS = 0');
    
    const [tables] = await db_1.default.query('SHOW TABLES');
    let count = 0;
    
    for (const row of tables) {
        const tableName = Object.values(row)[0];
        try {
            await db_1.default.query(`TRUNCATE TABLE \`${tableName}\``);
            count++;
        } catch (err) {
            console.warn(`Truncate notice for ${tableName}:`, err.message);
        }
    }
    
    await db_1.default.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log(`✅ Successfully truncated all ${count} tables in MySQL database!`);

    // Re-seed essential Telecaller & Admin accounts
    const salt = await bcryptjs_1.default.genSalt(10);

    const adminPass = await bcryptjs_1.default.hash('Admin@123', salt);
    const adminPin = await bcryptjs_1.default.hash('123456', salt);
    await db_1.default.query(`
        INSERT INTO telecallers 
        (id, name, email, phone, password_hash, secure_pin, status, account_status, referral_code) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [1, 'Admin Telecaller', 'admin@friendlysalary.com', '9876543210', adminPass, adminPin, 'ACTIVE', 'active', 'FL-ADMIN']);

    const telePass = await bcryptjs_1.default.hash('Telecaller@123', salt);
    const telePin = await bcryptjs_1.default.hash('123456', salt);
    await db_1.default.query(`
        INSERT INTO telecallers 
        (id, name, email, phone, password_hash, secure_pin, status, account_status, referral_code) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [2, 'Telecaller Agent', 'telecaller@friendlysalary.com', '9876543211', telePass, telePin, 'ACTIVE', 'active', 'FL-TELECALLER']);

    console.log('✅ Re-seeded active Telecaller & Admin accounts.');

    const [activeUsers] = await db_1.default.query('SELECT id, name, email, status, referral_code FROM telecallers');
    console.table(activeUsers);
}

truncateAll().then(() => {
    console.log('🎉 Full DB Truncate & Seeding Finished Successfully!');
    process.exit(0);
}).catch(e => {
    console.error('❌ Error during truncate:', e);
    process.exit(1);
});
