"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const customerUploadController_1 = require("../controllers/customerUploadController");
const multer_1 = __importDefault(require("multer"));
const router = (0, express_1.Router)();
// In-memory multer storage for direct streaming/upload to Cloudinary
const storage = multer_1.default.memoryStorage();
const upload = (0, multer_1.default)({
    storage,
    limits: {
        fileSize: 50 * 1024 * 1024 // 50 MB max limit
    }
});
router.get('/doc/:docId/download', customerUploadController_1.downloadDocument);
router.get('/:leadId/:linkId', customerUploadController_1.getShareLinkDetails);
router.post('/:leadId/:linkId/upload', upload.single('file'), customerUploadController_1.uploadCustomerDocument);
router.post('/:leadId/:linkId/complete', customerUploadController_1.completeShareLink);
exports.default = router;
