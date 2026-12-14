"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
async function checkTables() {
    const [tables] = await db_1.default.query('SHOW TABLES');
    console.log('Tables:', tables);
    try {
        const [dsaUsersDesc] = await db_1.default.query('DESCRIBE dsa_users');
        console.log('dsa_users schema:', dsaUsersDesc);
    }
    catch (e) {
        console.log('dsa_users does not exist yet:', e.message);
    }
    try {
        const [dsaPartnersDesc] = await db_1.default.query('DESCRIBE dsa_partners');
        console.log('dsa_partners schema:', dsaPartnersDesc);
        const [rows] = await db_1.default.query('SELECT * FROM dsa_partners');
        console.log('dsa_partners rows:', rows);
    }
    catch (e) {
        console.log('dsa_partners error:', e.message);
    }
}
checkTables().then(() => process.exit(0));
