import { pool, testConnection } from '../src/config/db.js';

async function main() {
  try {
    await testConnection();
    // Check user 645 or lead 645
    const [u] = await pool.query("SELECT id, name, selfie_url, aadhaar_data FROM users WHERE id = 645");
    if (u.length > 0) {
      console.log("User 645:", {
        id: u[0].id,
        name: u[0].name,
        selfie_url: u[0].selfie_url,
        has_aadhaar_data: !!u[0].aadhaar_data,
        aadhaar_data_snippet: u[0].aadhaar_data?.substring(0, 150)
      });
      if (u[0].aadhaar_data) {
        try {
          const parsed = JSON.parse(u[0].aadhaar_data);
          console.log("u645 parsed keys:", Object.keys(parsed));
          if (parsed.aadhaar_xml_data) console.log("aadhaar_xml_data keys:", Object.keys(parsed.aadhaar_xml_data));
        } catch(e) {
          console.log("Parse err:", e.message);
        }
      }
    } else {
      console.log("User 645 not found");
    }

    const [l] = await pool.query("SELECT id, user_id, lead_number, application_no, name FROM leads WHERE id = 645 OR user_id = 645");
    console.log("Leads for 645:", l);

    // Also check face_match_details for 645
    const [fmd] = await pool.query("SELECT id, user_id, lead_id, selfie_path, SUBSTRING(aadhaar_image_path, 1, 50) as aadh_start, LENGTH(aadhaar_image_path) as aadh_len, match_score, match_status FROM face_match_details WHERE user_id = 645 OR lead_id = 645");
    console.log("FMD 645:", fmd);

    // Also check customer_documents for user 645
    const [docs] = await pool.query("SELECT * FROM customer_documents WHERE user_id = 645 OR lead_id = 645");
    console.log("Docs 645:", docs.map(d => ({ id: d.id, file_name: d.file_name, file_path: d.file_path, doc_type: d.doc_type || d.document_type || d.type })));
  } catch (err) {
    console.error("Error:", err);
  } finally {
    process.exit(0);
  }
}

main();
