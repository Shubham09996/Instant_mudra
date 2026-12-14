"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const multer_1 = __importDefault(require("multer"));
const bankStatementController_1 = require("../controllers/bankStatementController");
const router = express_1.default.Router();
const db_1 = __importDefault(require("../../config/db"));
const fileUtils_1 = require("../../utils/fileUtils");
const extractedLeads_1 = require("../controllers/extractedLeads");
const { guardDisbursedLeadImmutable } = require("../middleware/disbursedLockMiddleware");
const storage = multer_1.default.diskStorage({
    destination: async (req, file, cb) => {
        cb(null, (0, fileUtils_1.getUploadsBaseDir)());
    },
    filename: async (req, file, cb) => {
        try {
            const rawLeadId = String(req.params.leadId || '').trim();
            let userId = null;
            if (rawLeadId) {
                const context = await (0, extractedLeads_1.resolveAllLeadIdentifiers)(rawLeadId);
                userId = context.primaryUserId || (context.userIds && context.userIds[0]);
            }
            if (!userId) {
                const match = rawLeadId.match(/\d+/);
                userId = match ? parseInt(match[0], 10) : 1;
            }
            req.resolvedUserId = userId;
            const uniqueFileName = (0, fileUtils_1.generateUnifiedFilename)(userId, 'bankstatement', file.originalname);
            cb(null, uniqueFileName);
        }
        catch (err) {
            cb(err);
        }
    }
});
const upload = (0, multer_1.default)({
    storage: storage,
    limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf' ||
            file.originalname.toLowerCase().endsWith('.pdf')) {
            cb(null, true);
        }
        else {
            cb(new Error("Only PDF files are allowed"));
        }
    }
});
router.get('/source/:leadId', bankStatementController_1.getBankStatementSource);
router.get('/latest/:leadId', bankStatementController_1.getLatestBankStatementAnalysis);
router.post('/upload/:leadId', guardDisbursedLeadImmutable, upload.single('file'), bankStatementController_1.uploadBankStatement);
router.post('/analyze/:leadId', guardDisbursedLeadImmutable, bankStatementController_1.analyzeBankStatement);
router.get('/status/:requestId', bankStatementController_1.checkBankStatementStatus);
router.post('/cancel/:requestId', bankStatementController_1.cancelBankStatementRequest);
exports.default = router;
