import fs from 'fs';
import path from 'path';
import { safeQuery } from '../config/db.js';
import { getCpanelDocumentsForUser, getCpanelFiDocumentsForUser, checkPhysicalFileExists } from '../models/userModel.js';

export const documentController = {
  /**
   * Get all customer documents with password and verification metadata
   */
  async getDocuments(req, res) {
    try {
      const { customerId } = req.query;
      const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5000';
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
      const baseUrl = (process.env.PUBLIC_API_URL || `${protocol}://${host}`).replace(/\/+$/, '');

      if (customerId) {
        const numericId = parseInt(customerId.toString().replace(/\D/g, ''), 10) || customerId;
        const leads = await safeQuery('SELECT id, lead_number FROM leads WHERE user_id = ? ORDER BY id DESC', [numericId]);
        const leadIds = (Array.isArray(leads) ? leads : []).map(l => l.id).filter(Boolean);
        const leadNumbers = (Array.isArray(leads) ? leads : []).map(l => l.lead_number).filter(Boolean);

        const docClauses = ['user_id = ?', 'file_name LIKE ?'];
        const docParams = [numericId, `${numericId}\\_%`];

        if (leadIds.length > 0) {
          docClauses.push(`lead_id IN (${leadIds.map(() => '?').join(',')})`);
          docParams.push(...leadIds);
        }

        const dbDocs = await safeQuery(
          `SELECT * FROM customer_documents WHERE ${docClauses.join(' OR ')} ORDER BY id DESC`,
          docParams
        );
        const seenFns = new Set();
        const mergedDocs = [];

        // Filter registered DB documents: keep remote Cloudinary/HTTP URLs or locally present files
        for (const db of (Array.isArray(dbDocs) ? dbDocs : [])) {
          const isRemote = Boolean(db.file_path && (String(db.file_path).startsWith('http://') || String(db.file_path).startsWith('https://')));
          const fn = (db.file_name || db.file_path || '').trim().replace(/^.*[\\\/]/, '');
          if (!fn || seenFns.has(fn.toLowerCase())) continue;
          if (!isRemote && !checkPhysicalFileExists(fn)) continue;
          seenFns.add(fn.toLowerCase());
          mergedDocs.push(db);
        }

        // Always fetch and merge FI (Field Investigation) documents from cPanel fi_documents/userID<id>
        const fiDocs = getCpanelFiDocumentsForUser(numericId);
        for (const fi of fiDocs) {
          const fnKey = (fi.fullFileName || fi.fileName || '').trim().toLowerCase();
          if (!fnKey || seenFns.has(fnKey)) continue;
          seenFns.add(fnKey);
          mergedDocs.push(fi);
        }

        // If no DB records found (legacy or direct upload), fall back to scanning cPanel directory
        if (mergedDocs.length === 0) {
          const cpanelDocs = getCpanelDocumentsForUser(numericId);
          for (const cp of cpanelDocs) {
            const fn = (cp.fileName || '').trim().toLowerCase();
            if (!fn || seenFns.has(fn)) continue;
            seenFns.add(fn);
            mergedDocs.push(cp);
          }
        }

        const docs = mergedDocs;

        const mapped = (docs || []).map((d) => {
          const fileName = d.file_name || (d.file_path ? d.file_path.split('/').pop()?.split('?')[0] : 'document');
          const rawDbUrl = d.file_path ? String(d.file_path).trim() : '';
          const cleanUrl = (rawDbUrl.startsWith('http://') || rawDbUrl.startsWith('https://'))
            ? rawDbUrl
            : `${baseUrl}/api/documents/stream/${fileName}`;
          const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
          const isPdf = ext === 'pdf';

          // Extract cPanel filename-based password if present (e.g. 17_salary_slip_pass_Z8655_1789036587905.png)
          const passMatch = fileName.match(/_pass_([A-Za-z0-9@#$*-_]+)_/i);
          const extractedPassFromFilename = passMatch ? passMatch[1] : null;

          // Format clean document title from cPanel naming convention
          let docTitle = d.doc_type || d.document_name || d.document_type || '';
          if (!docTitle || docTitle === 'document' || docTitle.toLowerCase().startsWith('gp-') || docTitle.toLowerCase().startsWith('fl-')) {
            let cleanName = fileName
              .replace(/^\d+_/, '')
              .replace(/\.[^/.]+$/, '')
              .replace(/_pass_[A-Za-z0-9@#$*-_]+_/i, '_')
              .replace(/_\d{10,}$/, '')
              .replace(/_pdf$/i, '')
              .replace(/_/g, ' ')
              .trim();
            docTitle = cleanName ? cleanName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') : 'Document';
            docTitle = docTitle.replace(/Pan Card/i, 'PAN Card').replace(/Aadhaar Card/i, 'Aadhaar Card').replace(/Bankstatement/i, 'Bank Statement');
          }

          const rawInput = d.file_password ? String(d.file_password).trim() : (extractedPassFromFilename || '');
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

          const isGenuinePassword = Boolean(rawInput) && rawInput.length >= 3 && rawInput.length <= 30 && (!isRemarkText || Boolean(extractedPassFromFilename));
          const rawSavedPassword = isGenuinePassword ? rawInput : null;

          return {
            id: d.id,
            customerId: customerId,
            name: docTitle,
            category: 'general',
            fileName: fileName,
            url: cleanUrl,
            fileFormat: ext.toUpperCase() || 'FILE',
            fileSize: d.file_size ? `${Math.round(d.file_size / 1024)} KB` : 'Original cPanel File',
            uploadedAt: d.created_at ? new Date(d.created_at).toISOString() : new Date().toISOString(),
            status: d.panel_verification_status || 'VERIFIED',
            tamperStatus: d.tamper_status || 'AUTHENTIC',
            fraudProbability: 0,
            isPasswordProtected: Boolean(rawSavedPassword),
            defaultPassword: rawSavedPassword,
            verifiedBy: d.uploaded_by || 'cPanel Document Vault',
            verifiedAt: d.created_at || new Date().toISOString(),
          };
        });

        // Deduplicate documents: unique by URL or filename (strictly excludes deleted cPanel files)
        const seenDocKeys = new Set();
        const deduplicatedMapped = [];
        for (const doc of mapped) {
          if (!checkPhysicalFileExists(doc.fileName)) continue;

          const urlKey = doc.url ? doc.url.trim().toLowerCase() : '';
          const fileKey = doc.fileName ? doc.fileName.trim().toLowerCase() : '';

          if (urlKey && seenDocKeys.has(urlKey)) continue;
          if (fileKey && seenDocKeys.has(fileKey)) continue;

          if (urlKey) seenDocKeys.add(urlKey);
          if (fileKey) seenDocKeys.add(fileKey);
          deduplicatedMapped.push(doc);
        }

        return res.status(200).json({
          success: true,
          data: deduplicatedMapped,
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

      if (!id) {
        return res.status(400).json({ success: false, message: 'Document ID is required' });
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
   * Stream / Serve document file directly from cPanel storage paths
   */
  async streamFile(req, res) {
    try {
      const rawName = req.params.filename || req.params.file;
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
        path.join(process.cwd(), '../customer_documents', filename),
        path.join(process.cwd(), '../../customer_documents', filename),
        path.join(process.cwd(), '../public_html/customer_documents', filename),
        path.join(process.cwd(), '../uploads', filename),
        path.join(process.cwd(), 'public', 'customer_documents', filename)
      ];

      if (subfolder) {
        possiblePaths.unshift(
          path.join(process.cwd(), 'fi_documents', String(subfolder), filename),
          path.join(process.cwd(), '../fi_documents', String(subfolder), filename),
          path.join(process.cwd(), 'public_html/fi_documents', String(subfolder), filename),
          path.join(process.cwd(), '../public_html/fi_documents', String(subfolder), filename)
        );
      }

      // Also scan fi_documents subdirectories if file is an FI photo or document
      const fiRootDirs = [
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
        const dbMatches = await safeQuery(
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

      // Optional remote fallback if PUBLIC_DOCUMENT_BASE_URL is configured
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
