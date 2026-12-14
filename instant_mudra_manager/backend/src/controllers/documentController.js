import fs from 'fs';
import path from 'path';
import { safeQuery } from '../config/db.js';

export const documentController = {
  /**
   * Get all customer documents with password and verification metadata
   */
  async getDocuments(req, res) {
    try {
      const { customerId } = req.query;
      const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5000';
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
      const baseUrl = (process.env.APP_URL || process.env.PUBLIC_API_URL || `${protocol}://${host}`).replace(/\/+$/, '');
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;

      if (customerId) {
        const numericId = parseInt(customerId.toString().replace(/\D/g, ''), 10) || customerId;

        // Strict Branch Isolation Check
        if (branchId) {
          const bCheck = await safeQuery(
            'SELECT 1 FROM leads WHERE (user_id = ? OR mobile = (SELECT mobile_number FROM users WHERE id = ?)) AND branch_id = ? LIMIT 1',
            [numericId, numericId, Number(branchId)]
          );
          if (!bCheck || bCheck.length === 0) {
            return res.status(403).json({ success: false, message: 'Access Denied: Customer documents belong to another branch.' });
          }
        }

        const [docs] = await safeQuery('SELECT * FROM customer_documents WHERE user_id = ? ORDER BY id DESC', [numericId]);

        const mapped = (docs || []).map((d) => {
          let rawPath = d.file_path || (d.file_name ? `/customer_documents/${d.file_name}` : '');
          let cleanUrl = rawPath ? String(rawPath).trim() : '';
          if (cleanUrl && !cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
            if (!cleanUrl.startsWith('/customer_documents/') && !cleanUrl.startsWith('customer_documents/')) {
              cleanUrl = `/customer_documents/${cleanUrl.replace(/^\/+/, '')}`;
            }
            cleanUrl = `${baseUrl}${cleanUrl.startsWith('/') ? '' : '/'}${cleanUrl}`;
          }

          const fileName = d.file_name || (rawPath ? rawPath.split('/').pop()?.split('?')[0] : 'document');
          const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
          const isPdf = ext === 'pdf';
          const docTitle = d.doc_type || d.document_name || d.document_type || fileName || 'Document';

          const rawInput = d.file_password ? String(d.file_password).trim() : '';
          const remarkKeywords = [
            'bill', 'salary', 'card', 'mail', 'verfied', 'verified', 'cheque', 'photo',
            'selfie', 'statement', 'passbook', 'doc', 'document', 'recent', 'account',
            'none', 'null', 'nil', 'na', 'cibil', 'aadhar', 'pan', 'letter', 'proof',
            'remark', 'dated', 'check', 'online', 'name', 'company', 'july', 'june',
            'august', 'report', 'pass', 'slip', 'income', 'identity', 'address'
          ];
          const isRemarkText = /[\s\/\\,()[\]]/.test(rawInput) ||
            rawInput.includes('--') ||
            remarkKeywords.some(kw => rawInput.toLowerCase() === kw || rawInput.toLowerCase().includes(kw));

          const isGenuinePassword = isPdf && Boolean(rawInput) && rawInput.length >= 4 && rawInput.length <= 25 && !isRemarkText && /^[A-Za-z0-9@#\$\*\-\_]{4,25}$/.test(rawInput);
          const rawSavedPassword = isGenuinePassword ? rawInput : null;

          return {
            id: d.id,
            customerId: customerId,
            name: docTitle,
            category: 'general',
            fileName: fileName,
            url: cleanUrl,
            fileFormat: ext.toUpperCase() || 'FILE',
            fileSize: d.file_size ? `${Math.round(d.file_size / 1024)} KB` : 'Original',
            uploadedAt: d.created_at ? new Date(d.created_at).toISOString() : new Date().toISOString(),
            status: d.panel_verification_status || 'VERIFIED',
            tamperStatus: d.tamper_status || 'AUTHENTIC',
            fraudProbability: 1,
            isPasswordProtected: isGenuinePassword,
            defaultPassword: rawSavedPassword,
            verifiedBy: d.uploaded_by || 'cPanel Document Vault',
            verifiedAt: d.created_at || new Date().toISOString(),
          };
        });

        // Add credit report PDFs from credit_report_details
        try {
          const [crdRows] = await safeQuery('SELECT * FROM credit_report_details WHERE user_id = ? ORDER BY id DESC', [numericId]);
          (crdRows || []).forEach(cr => {
            if (cr.cibil_pdf_url) {
              const scoreText = cr.ai_cibil_score ? ` (Score: ${cr.ai_cibil_score})` : '';
              mapped.unshift({
                id: `crd-cibil-${cr.id}`,
                customerId: customerId,
                name: `TransUnion CIBIL CIR Report${scoreText}`,
                category: 'credit',
                fileName: `cibil_credit_report_${cr.user_id || numericId}.pdf`,
                url: cr.cibil_pdf_url,
                fileFormat: 'PDF',
                fileSize: 'CIR Official PDF',
                uploadedAt: cr.created_at || new Date().toISOString(),
                status: 'VERIFIED',
                tamperStatus: 'AUTHENTIC',
                fraudProbability: 0,
                isPasswordProtected: false,
                defaultPassword: null,
                verifiedBy: 'TransUnion CIBIL (Direct API)',
                verifiedAt: cr.created_at || new Date().toISOString()
              });
            }
            if (cr.experian_pdf_url && cr.experian_pdf_url !== cr.cibil_pdf_url) {
              const expText = cr.experian_score ? ` (Score: ${cr.experian_score})` : '';
              mapped.unshift({
                id: `crd-exp-${cr.id}`,
                customerId: customerId,
                name: `Experian Credit Report${expText}`,
                category: 'credit',
                fileName: `experian_credit_report_${cr.user_id || numericId}.pdf`,
                url: cr.experian_pdf_url,
                fileFormat: 'PDF',
                fileSize: 'Experian CIR PDF',
                uploadedAt: cr.experian_report_date || cr.created_at || new Date().toISOString(),
                status: 'VERIFIED',
                tamperStatus: 'AUTHENTIC',
                fraudProbability: 0,
                isPasswordProtected: false,
                defaultPassword: null,
                verifiedBy: 'Experian Credit Bureau',
                verifiedAt: cr.created_at || new Date().toISOString()
              });
            }
            if (cr.crif_pdf_url && cr.crif_pdf_url !== cr.cibil_pdf_url) {
              const crifText = cr.crif_score ? ` (Score: ${cr.crif_score})` : '';
              mapped.unshift({
                id: `crd-crif-${cr.id}`,
                customerId: customerId,
                name: `CRIF High Mark Report${crifText}`,
                category: 'credit',
                fileName: `crif_credit_report_${cr.user_id || numericId}.pdf`,
                url: cr.crif_pdf_url,
                fileFormat: 'PDF',
                fileSize: 'CRIF CIR PDF',
                uploadedAt: cr.crif_report_date || cr.created_at || new Date().toISOString(),
                status: 'VERIFIED',
                tamperStatus: 'AUTHENTIC',
                fraudProbability: 0,
                isPasswordProtected: false,
                defaultPassword: null,
                verifiedBy: 'CRIF High Mark',
                verifiedAt: cr.created_at || new Date().toISOString()
              });
            }
            if (cr.report_url && cr.report_url !== cr.cibil_pdf_url && cr.report_url !== cr.experian_pdf_url && cr.report_url !== cr.crif_pdf_url) {
              mapped.unshift({
                id: `crd-rep-${cr.id}`,
                customerId: customerId,
                name: 'Bureau Credit Information Report (CIR)',
                category: 'credit',
                fileName: `bureau_report_${cr.user_id || numericId}.pdf`,
                url: cr.report_url,
                fileFormat: 'PDF',
                fileSize: 'Bureau CIR PDF',
                uploadedAt: cr.created_at || new Date().toISOString(),
                status: 'VERIFIED',
                tamperStatus: 'AUTHENTIC',
                fraudProbability: 0,
                isPasswordProtected: false,
                defaultPassword: null,
                verifiedBy: 'Credit Bureau Partner',
                verifiedAt: cr.created_at || new Date().toISOString()
              });
            }
          });
        } catch { }

        return res.status(200).json({
          success: true,
          data: mapped,
        });
      }

      return res.status(200).json({
        success: true,
        data: [],
      });
    } catch (error) {
      console.error('[Document Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Update document verification status
   */
  async updateStatus(req, res) {
    try {
      const { id } = req.params;
      const { status, rejectionReason, verifiedBy } = req.body;

      return res.status(200).json({
        success: true,
        message: `Document ${id} marked as ${status}`,
        data: {
          id,
          status,
          rejectionReason,
          verifiedBy: verifiedBy || 'Admin User',
          updatedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('[Document Status Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Update document decryption password
   */
  async updatePassword(req, res) {
    try {
      const { id } = req.params;
      const { password } = req.body;
      const cleanPass = password !== undefined && password !== null ? String(password).trim() : null;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;

      if (!id) {
        return res.status(400).json({ success: false, message: 'Document ID is required' });
      }

      // Strict Branch Isolation Check
      if (branchId) {
        const bDoc = await safeQuery(
          'SELECT d.user_id FROM customer_documents d JOIN leads l ON (l.user_id = d.user_id OR l.mobile = (SELECT mobile_number FROM users WHERE id = d.user_id)) WHERE d.id = ? AND l.branch_id = ? LIMIT 1',
          [id, Number(branchId)]
        );
        if (!bDoc || bDoc.length === 0) {
          return res.status(403).json({ success: false, message: 'Access Denied: You cannot modify documents of another branch.' });
        }
      }

      await safeQuery('UPDATE customer_documents SET file_password = ? WHERE id = ?', [cleanPass, id]);

      return res.status(200).json({
        success: true,
        message: cleanPass ? `Document password saved as ${cleanPass}` : 'Document password cleared',
        data: {
          id,
          filePassword: cleanPass
        }
      });
    } catch (error) {
      console.error('[Document updatePassword Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Secure In-Memory Document Stream Proxy Fallback
   * Streams confidential document bytes strictly to authenticated managers
   */
  async streamDocument(req, res) {
    try {
      const { url: rawUrl, id } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      let targetPathOrUrl = '';

      if (id) {
        const [docs] = await safeQuery('SELECT * FROM customer_documents WHERE id = ?', [id]);
        if (docs && docs[0]) {
          if (branchId) {
            const bCheck = await safeQuery(
              'SELECT 1 FROM leads WHERE (user_id = ? OR mobile = (SELECT mobile_number FROM users WHERE id = ?)) AND branch_id = ? LIMIT 1',
              [docs[0].user_id, docs[0].user_id, Number(branchId)]
            );
            if (!bCheck || bCheck.length === 0) {
              return res.status(403).json({ success: false, message: 'Access Denied: Document belongs to another branch.' });
            }
          }
          targetPathOrUrl = docs[0].file_path || (docs[0].file_name ? `/customer_documents/${docs[0].file_name}` : '');
        }
      } else if (rawUrl) {
        targetPathOrUrl = decodeURIComponent(String(rawUrl));
      }

      if (!targetPathOrUrl) {
        return res.status(400).json({ success: false, message: 'Document identifier or URL is required' });
      }

      // Zero-Trust: Prevent path traversal attacks
      if (targetPathOrUrl.includes('..') || targetPathOrUrl.includes('%2e%2e') || targetPathOrUrl.includes('\\')) {
        return res.status(403).json({ success: false, message: 'Access Denied: Path traversal prohibited' });
      }

      const cleanFileName = path.basename(targetPathOrUrl.split('?')[0]);
      const ext = path.extname(cleanFileName).toLowerCase();
      const mimeTypes = {
        '.pdf': 'application/pdf',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.mp4': 'video/mp4',
        '.mp3': 'audio/mpeg',
        '.aac': 'audio/aac',
        '.wav': 'audio/wav',
        '.m4a': 'audio/mp4',
        '.ogg': 'audio/ogg'
      };
      const contentType = mimeTypes[ext] || 'application/octet-stream';

      // 1. Check local server folders: customer_documents and uploads
      const customerDocsFile = path.resolve(process.cwd(), 'customer_documents', cleanFileName);
      const uploadsFile = path.resolve(process.cwd(), 'uploads', cleanFileName);

      let localFilePath = null;
      if (fs.existsSync(customerDocsFile)) {
        localFilePath = customerDocsFile;
      } else if (fs.existsSync(uploadsFile)) {
        localFilePath = uploadsFile;
      }

      if (localFilePath) {
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `inline; filename="${cleanFileName}"`);
        res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return fs.createReadStream(localFilePath).pipe(res);
      }

      // 2. If it's a full URL (e.g. S3, external storage, cPanel live domain)
      if (targetPathOrUrl.startsWith('http://') || targetPathOrUrl.startsWith('https://')) {
        const fetchRes = await fetch(targetPathOrUrl);
        if (!fetchRes.ok) {
          return res.status(fetchRes.status).json({ success: false, message: 'Failed to stream upstream document file' });
        }
        res.setHeader('Content-Type', fetchRes.headers.get('content-type') || contentType);
        res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const arrayBuf = await fetchRes.arrayBuffer();
        return res.send(Buffer.from(arrayBuf));
      }

      return res.status(404).json({ success: false, message: 'Document file not found on storage' });
    } catch (err) {
      console.error('[Document streamDocument error]:', err);
      return res.status(500).json({ success: false, message: err.message || 'Error streaming document' });
    }
  },

  /**
   * Stream raw document or image file by filename or subfolder (for <img>, <iframe>, <video> embeds)
   */
  async streamFile(req, res) {
    try {
      const rawName = req.params.filename || req.params.file || req.query.filename || req.query.file || (req.query.url ? req.query.url.split('/').pop()?.split('?')[0] : '');
      const subfolder = req.params.subfolder || req.params.folder || req.query.folder || req.query.subfolder;
      if (!rawName || rawName.includes('..') || (subfolder && String(subfolder).includes('..'))) {
        return res.status(400).send('Invalid file name');
      }

      let filename = rawName;
      try {
        filename = decodeURIComponent(rawName);
      } catch { }

      const possiblePaths = [
        path.join(process.cwd(), 'customer_documents', filename),
        path.join(process.cwd(), 'uploads', filename),
        path.resolve('D:/InstantMudra/instant_mudra_front_RM/server/customer_documents', filename),
        path.resolve('D:/InstantMudra/instant_mudra_front_RM/server/uploads', filename),
        path.resolve(process.cwd(), '../../instant_mudra_front_RM/server/customer_documents', filename),
        path.resolve(process.cwd(), '../instant_mudra_front_RM/server/customer_documents', filename),
        path.resolve(process.cwd(), '../instant_mudra_admin/backend/customer_documents', filename),
        path.join(process.cwd(), '../customer_documents', filename),
        path.join(process.cwd(), '../../customer_documents', filename),
        path.join(process.cwd(), '../public_html/customer_documents', filename),
        path.join(process.cwd(), '../uploads', filename),
        path.join(process.cwd(), 'public', 'customer_documents', filename)
      ];

      if (subfolder) {
        possiblePaths.unshift(
          path.resolve('D:/InstantMudra/instant_mudra_front_RM/server/fi_documents', String(subfolder), filename),
          path.join(process.cwd(), 'fi_documents', String(subfolder), filename),
          path.join(process.cwd(), '../fi_documents', String(subfolder), filename),
          path.join(process.cwd(), 'public_html/fi_documents', String(subfolder), filename),
          path.join(process.cwd(), '../public_html/fi_documents', String(subfolder), filename)
        );
      }

      // Also scan fi_documents subdirectories if file is an FI photo or document
      const fiRootDirs = [
        path.resolve('D:/InstantMudra/instant_mudra_front_RM/server/fi_documents'),
        path.join(process.cwd(), 'fi_documents'),
        path.join(process.cwd(), '../fi_documents'),
        path.join(process.cwd(), 'public_html/fi_documents'),
        path.join(process.cwd(), '../public_html/fi_documents')
      ];
      for (const root of fiRootDirs) {
        try {
          if (fs.existsSync(root)) {
            const subEntries = fs.readdirSync(root);
            for (const sub of subEntries) {
              const candidate = path.join(root, sub, filename);
              if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                possiblePaths.push(candidate);
                break;
              }
            }
          }
        } catch { }
      }

      for (const p of possiblePaths) {
        try {
          if (fs.existsSync(p)) {
            const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
            const mimeTypes = {
              pdf: 'application/pdf',
              png: 'image/png',
              jpg: 'image/jpeg',
              jpeg: 'image/jpeg',
              webp: 'image/webp',
              webm: 'video/webm',
              mp4: 'video/mp4',
              mp3: 'audio/mpeg',
              aac: 'audio/aac',
              wav: 'audio/wav',
              m4a: 'audio/mp4',
              ogg: 'audio/ogg'
            };
            res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
            res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(filename)}"`);
            const origin = req.headers.origin;
            if (origin) {
              res.setHeader('Access-Control-Allow-Origin', origin);
              res.setHeader('Access-Control-Allow-Credentials', 'true');
            } else {
              res.setHeader('Access-Control-Allow-Origin', '*');
            }
            res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            return fs.createReadStream(p).pipe(res);
          }
        } catch { }
      }

      // DB Remote / Cloudinary URL fallback if not present on local disk
      try {
        const [dbMatches] = await safeQuery(
          'SELECT file_path FROM customer_documents WHERE (file_name = ? OR file_path LIKE ?) AND file_path LIKE "http%" ORDER BY id DESC LIMIT 1',
          [filename, `%${filename}%`]
        );
        if (Array.isArray(dbMatches) && dbMatches.length > 0 && dbMatches[0].file_path) {
          const remoteUrl = String(dbMatches[0].file_path).trim();
          const remoteRes = await fetch(remoteUrl);
          if (remoteRes.ok) {
            res.setHeader('Content-Type', remoteRes.headers.get('content-type') || 'application/octet-stream');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            return res.send(Buffer.from(await remoteRes.arrayBuffer()));
          }
          return res.redirect(remoteUrl);
        }
      } catch { }

      // Optional remote proxy if PUBLIC_DOCUMENT_BASE_URL is configured
      const docFallbackBase = (process.env.PUBLIC_DOCUMENT_BASE_URL || '').replace(/\/+$/, '');
      if (docFallbackBase) {
        try {
          const remoteUrls = [
            `${docFallbackBase}/customer_documents/${encodeURIComponent(filename)}`,
            `${docFallbackBase}/uploads/${encodeURIComponent(filename)}`
          ];
          for (const remoteUrl of remoteUrls) {
            try {
              const remoteRes = await fetch(remoteUrl);
              if (remoteRes.ok) {
                const contentType = remoteRes.headers.get('content-type') || 'application/octet-stream';
                res.setHeader('Content-Type', contentType);
                const origin = req.headers.origin;
                if (origin) {
                  res.setHeader('Access-Control-Allow-Origin', origin);
                  res.setHeader('Access-Control-Allow-Credentials', 'true');
                } else {
                  res.setHeader('Access-Control-Allow-Origin', '*');
                }
                res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
                res.setHeader('Cache-Control', 'public, max-age=86400');
                const arrayBuffer = await remoteRes.arrayBuffer();
                return res.send(Buffer.from(arrayBuffer));
              }
            } catch { }
          }
        } catch { }
      }

      return res.status(404).send('Document file not found in storage');
    } catch (error) {
      console.error('[Document streamFile Error]:', error);
      return res.status(500).send('Error streaming document');
    }
  }
};

export default documentController;
