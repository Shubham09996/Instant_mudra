import { DocumentModel } from './DocumentModel';

export class CustomerDocumentModel {
  static async saveDocument(data: any): Promise<any> {
    return DocumentModel.saveDocument({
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

  static async getDocumentsByUserId(userId: string | number): Promise<any[]> {
    return DocumentModel.getDocuments(userId);
  }

  static async updateVerificationStatus(data: any): Promise<void> {
    return DocumentModel.verifyDocument(
      data.docId,
      data.verifiedBy,
      data.status,
      data.rejectionReason || data.remarks
    );
  }

  static async deleteDocument(docId: string | number, userId?: string | number): Promise<void> {
    return DocumentModel.deleteDocument(docId, userId);
  }
}

export default CustomerDocumentModel;
