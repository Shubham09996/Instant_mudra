import { testConnection } from '../src/config/db.js';
import { getCustomerDocuments } from '../src/services/customerDocumentService.js';

(async () => {
  await testConnection();
  const docs = await getCustomerDocuments(573, { id: 573, lead_id: 'LEAD-620444' });
  console.log('Docs count:', docs.length);
  console.log('First 4 docs:');
  docs.slice(0, 4).forEach(d => {
    console.log({
      id: d.id,
      name: d.name,
      docType: d.docType,
      fileName: d.fileName
    });
  });
  process.exit(0);
})();
