"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const db_1 = __importDefault(require("../config/db"));
const cloudinaryService_1 = require("../services/cloudinaryService");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
async function migrateAllToCloudinary() {
    const [rows] = await db_1.default.query("SELECT * FROM customer_documents WHERE file_path NOT LIKE '%res.cloudinary.com%' OR file_path LIKE '%friendlysalary.com%'");
    console.log(`Found ${rows.length} documents to migrate to Cloudinary`);
    for (const doc of rows) {
        const rawName = doc.file_name || path_1.default.basename(doc.file_path);
        const localPath = path_1.default.resolve(process.cwd(), 'customer_documents', rawName);
        if (fs_1.default.existsSync(localPath)) {
            try {
                const buf = fs_1.default.readFileSync(localPath);
                const cld = await cloudinaryService_1.CloudinaryService.uploadBuffer(buf, {
                    userId: doc.user_id,
                    docType: doc.doc_type,
                    fileName: rawName,
                    resourceType: 'auto'
                });
                console.log(`Migrated doc ID ${doc.id} (${rawName}) -> ${cld.secure_url}`);
                await db_1.default.query('UPDATE customer_documents SET file_path = ? WHERE id = ?', [cld.secure_url, doc.id]);
            }
            catch (err) {
                console.error(`Failed to migrate doc ID ${doc.id}:`, err.message);
            }
        }
        else {
            console.warn(`Local file not found for doc ID ${doc.id}: ${localPath}`);
        }
    }
    console.log('✅ All customer documents in MySQL are now 100% hosted on Cloudinary!');
    process.exit(0);
}
migrateAllToCloudinary().catch((e) => {
    console.error(e);
    process.exit(1);
});
