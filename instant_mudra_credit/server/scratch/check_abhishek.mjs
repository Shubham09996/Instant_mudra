import { pool } from "../src/config/db.js";

async function main() {
  try {
    const [leads] = await pool.query("SELECT id, lead_number, name, user_id FROM leads WHERE name LIKE '%Abhishek%' OR name LIKE '%Bera%' LIMIT 5");
    console.log("Leads matching Abhishek:", leads);

    if (leads && leads.length > 0) {
      const uId = leads[0].user_id;
      const lId = leads[0].id;
      const [user] = await pool.query("SELECT id, name, selfie_url, aadhaar_number, LENGTH(aadhaar_data) as a_len, LEFT(aadhaar_data, 100) as a_preview, face_match_details FROM users WHERE id = ?", [uId]);
      console.log("User details:", user);

      const [docs] = await pool.query("SELECT id, lead_id, user_id, doc_type, file_name, original_name, url FROM customer_documents WHERE lead_id = ? OR user_id = ?", [lId, uId]);
      console.log("Docs count:", docs.length);
      console.log("Docs:", docs.map(d => ({ doc_type: d.doc_type, file_name: d.file_name })));

      const [faceDetails] = await pool.query("SELECT * FROM face_match_details WHERE user_id = ? OR lead_id = ?", [uId, lId]).catch(() => [[]]);
      console.log("face_match_details rows:", faceDetails);
    }
  } catch (err) {
    console.error("Error:", err);
  } finally {
    process.exit(0);
  }
}
main();
