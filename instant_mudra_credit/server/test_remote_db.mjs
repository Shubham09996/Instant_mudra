import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

import { testConnection } from './src/config/db.js';
import { getCustomerDocuments } from './src/services/customerDocumentService.js';
import { LeadModel } from './src/models/Lead.js';

try {
  await testConnection();
  const detail = await LeadModel.getLeadDetailById(719);
  const docs = await getCustomerDocuments(detail.lead?.user_id, detail.lead);
  console.log('Sample doc 0:', docs[0]);
  console.log('Sample doc 1:', docs[1]);
  console.log('Sample doc 2:', docs[2]);
  console.log('Sample doc direct:', docs[docs.length - 1]);
  process.exit(0);
} catch (e) {
  console.error('Error:', e);
  process.exit(1);
}
