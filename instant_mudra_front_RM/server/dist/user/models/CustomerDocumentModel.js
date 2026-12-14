"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomerDocumentModel = void 0;
const DocumentModel_1 = require("./DocumentModel");
class CustomerDocumentModel {
    static async saveDocument(data) {
        return DocumentModel_1.DocumentModel.saveDocument({
            customerId: data.userId || data.customerId,
            leadId: data.leadId || data.lead_id,
            applicationId: data.applicationId || null,
            documentType: data.docType || data.documentType || 'OTHER',
            originalFilename: data.originalName || data.fileName || data.file_name,
            storedFilename: data.fileName || data.file_name,
            storagePath: data.filePath || data.url || data.secureUrl,
            filePassword: data.filePassword || data.file_password || data.password,
            mimeType: data.mimeType,
            fileSize: data.fileSize,
            uploadedBy: data.uploadedBy || data.uploaded_by || 'Customer',
            verificationStatus: data.verificationStatus || 'PENDING'
        });
    }
    static async getDocumentsByUserId(userId) {
        return DocumentModel_1.DocumentModel.getDocuments(userId);
    }
    static async updateVerificationStatus(data) {
        return DocumentModel_1.DocumentModel.verifyDocument(data.docId, data.verifiedBy, data.status, data.rejectionReason || data.remarks);
    }
    static async deleteDocument(docId, userId) {
        return DocumentModel_1.DocumentModel.deleteDocument(docId, userId);
    }
}
exports.CustomerDocumentModel = CustomerDocumentModel;
exports.default = CustomerDocumentModel;
