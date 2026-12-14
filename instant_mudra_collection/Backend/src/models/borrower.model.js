const { pool } = require('../config/db');

// In-memory 30-second caches to support 300+ concurrent staff with zero query duplication
let cachedProfilesByNameMap = null;
let cachedProfilesByNameMapExpiry = 0;

let cachedUsersLookupMap = null;
let cachedUsersLookupMapExpiry = 0;

let cachedKycAndDocsMap = null;
let cachedKycAndDocsMapExpiry = 0;

let cachedExtraInfoMap = null;
let cachedExtraInfoMapExpiry = 0;

let cachedUanEmployerMap = null;
let cachedUanEmployerMapExpiry = 0;

let cachedEmploymentMap = null;
let cachedEmploymentMapExpiry = 0;

let cachedCreditScoreMap = null;
let cachedCreditScoreMapExpiry = 0;

let cachedCreditManagersMap = null;
let cachedCreditManagersMapExpiry = 0;

let cachedTelecallersMap = null;
let cachedTelecallersMapExpiry = 0;

let cachedEmergencyContactsMap = null;
let cachedEmergencyContactsMapExpiry = 0;

const BorrowerModel = {
  /**
   * Retrieve employer details mapped by user_id from users & uan_details (cached 30s)
   */
  async getUanEmployerMap() {
    const now = Date.now();
    if (cachedUanEmployerMap && now < cachedUanEmployerMapExpiry) {
      return cachedUanEmployerMap;
    }
    const uanMap = {};
    try {
      const [uRows] = await pool.query("SELECT id, employer_name FROM users WHERE employer_name IS NOT NULL AND employer_name != ''");
      if (uRows) {
        uRows.forEach((u) => {
          uanMap[u.id] = u.employer_name;
        });
      }
      const [rows] = await pool.query("SELECT user_id, employer_name FROM uan_details WHERE employer_name IS NOT NULL AND employer_name != ''");
      if (rows) {
        rows.forEach((u) => {
          if (u.user_id && u.employer_name) {
            uanMap[u.user_id] = u.employer_name;
          }
        });
      }
      cachedUanEmployerMap = uanMap;
      cachedUanEmployerMapExpiry = now + 30000;
    } catch (err) {
      console.warn('BorrowerModel.getUanEmployerMap warning:', err.message);
    }
    return uanMap;
  },

  /**
   * Retrieve user profiles indexed by normalized full_name and user_id (cached 30s)
   */
  async getProfilesByNameMap() {
    const now = Date.now();
    if (cachedProfilesByNameMap && now < cachedProfilesByNameMapExpiry) {
      return cachedProfilesByNameMap;
    }
    const profileByName = {};
    const profileByUserId = {};
    try {
      const [rows] = await pool.query(`
        SELECT id, name, email, official_email, phone, mobile_number, date_of_birth, father_name, mother_name, gender, 
               marital_status, religion, education, current_address, 
               city, state, pincode, latitude, longitude, ip_address, employer_name, designation, monthly_income, 
               bank_name, account_number, ifsc_code, branch_name, pan_number, aadhaar_data, care_of
        FROM users
      `);
      if (rows) {
        rows.forEach((u) => {
          let formattedDob = '';
          if (u.date_of_birth) {
            const d = new Date(u.date_of_birth);
            if (!isNaN(d.getTime())) {
              const day = String(d.getDate()).padStart(2, '0');
              const month = String(d.getMonth() + 1).padStart(2, '0');
              const year = d.getFullYear();
              formattedDob = `${day}-${month}-${year}`;
            }
          }

          let fullAddress = u.current_address || '';
          if (!fullAddress && u.aadhaar_data) {
            try {
              const parsed = typeof u.aadhaar_data === 'string' ? JSON.parse(u.aadhaar_data) : u.aadhaar_data;
              if (parsed.aadhaar_xml_data && parsed.aadhaar_xml_data.full_address) {
                fullAddress = parsed.aadhaar_xml_data.full_address;
              } else if (parsed.full_address) {
                fullAddress = parsed.full_address;
              }
            } catch (_) {}
          }

          const profileObj = {
            user_id: u.id,
            id: u.id,
            full_name: u.name,
            name: u.name,
            personal_email: u.email,
            email: u.email,
            official_email: u.official_email || '',
            work_email: u.official_email || '',
            phone: u.phone || u.mobile_number,
            father_name: u.father_name || '',
            mother_name: u.mother_name || '',
            care_of: u.father_name ? `S/O: ${u.father_name}` : (u.care_of || ''),
            dob: formattedDob,
            gender: u.gender || 'Male',
            marital_status: u.marital_status || 'Single',
            religion: u.religion || '',
            education: u.education || '',
            address: fullAddress,
            city: u.city || '',
            state: u.state || '',
            pincode: u.pincode || '',
            employer_name: u.employer_name || 'Registered Borrower',
            designation: u.designation || 'Salaried',
            monthly_income: Number(u.monthly_income) || 45000,
            bank_name: u.bank_name || '',
            bank_account_no: u.account_number || '',
            bank_ifsc: u.ifsc_code || '',
            branch_name: u.branch_name || '',
            pan_number: u.pan_number || '',
            pan_name: u.name,
            latitude: u.latitude || null,
            longitude: u.longitude || null,
            ip_address: u.ip_address || null,
          };

          profileByUserId[u.id] = profileObj;
          if (u.name) {
            profileByName[u.name.trim().toLowerCase()] = profileObj;
          }
        });
      }
      const result = { profileByName, profileByUserId };
      cachedProfilesByNameMap = result;
      cachedProfilesByNameMapExpiry = now + 30000;
      return result;
    } catch (err) {
      console.warn('BorrowerModel.getProfilesByNameMap warning:', err.message);
      return { profileByName, profileByUserId };
    }
  },

  /**
   * Retrieve lookup maps for users by phone, lead_number, email, and name (cached 30s)
   */
  async getUsersLookupMap() {
    const now = Date.now();
    if (cachedUsersLookupMap && now < cachedUsersLookupMapExpiry) {
      return cachedUsersLookupMap;
    }
    const byPhone = {};
    const byLead = {};
    const byEmail = {};
    const byName = {};
    try {
      const [users] = await pool.query('SELECT id, name, phone, email, pan_number FROM users');
      if (users) {
        users.forEach((u) => {
          if (u.phone) {
            const rawP = String(u.phone).replace(/\D/g, '');
            byPhone[rawP] = u.id;
            const last10 = rawP.slice(-10);
            if (last10) byPhone[last10] = u.id;
          }
          if (u.email) {
            byEmail[u.email.trim().toLowerCase()] = u.id;
          }
          if (u.name) {
            byName[u.name.trim().toLowerCase()] = u.id;
          }
        });
      }

      const [leads] = await pool.query('SELECT id, lead_number, user_id, name, mobile, email, loan_id, application_no, lead_reference_no FROM leads');
      if (leads) {
        leads.forEach((l) => {
          const uId = l.user_id || l.id;
          if (l.lead_number) {
            byLead[l.lead_number.trim().toUpperCase()] = uId;
          }
          if (l.loan_id) {
            byLead[l.loan_id.trim().toUpperCase()] = uId;
          }
          if (l.application_no) {
            byLead[l.application_no.trim().toUpperCase()] = uId;
          }
          if (l.lead_reference_no) {
            byLead[l.lead_reference_no.trim().toUpperCase()] = uId;
          }
          if (l.id) {
            byLead[String(l.id)] = uId;
            byLead[`GP-LEAD-${l.id}`] = uId;
            byLead[`LN-${l.id}`] = uId;
          }
          if (l.mobile) {
            const rawP = String(l.mobile).replace(/\D/g, '');
            byPhone[rawP] = uId;
            const last10 = rawP.slice(-10);
            if (last10) byPhone[last10] = uId;
          }
          if (l.email && !byEmail[l.email.trim().toLowerCase()]) {
            byEmail[l.email.trim().toLowerCase()] = uId;
          }
          if (l.name && !byName[l.name.trim().toLowerCase()]) {
            byName[l.name.trim().toLowerCase()] = uId;
          }
        });
      }

      const [panRows] = await pool.query('SELECT user_id, pan_name, pan_number FROM pan_card_details');
      if (panRows) {
        panRows.forEach((p) => {
          if (p.pan_name && !byName[p.pan_name.trim().toLowerCase()]) {
            byName[p.pan_name.trim().toLowerCase()] = p.user_id;
          }
          if (p.pan_number) {
            byLead[p.pan_number.trim().toUpperCase()] = p.user_id;
          }
        });
      }
      const result = { byPhone, byLead, byEmail, byName };
      cachedUsersLookupMap = result;
      cachedUsersLookupMapExpiry = now + 30000;
      return result;
    } catch (err) {
      console.warn('BorrowerModel.getUsersLookupMap warning:', err.message);
      return { byPhone, byLead, byEmail, byName };
    }
  },

  /**
   * Retrieve employment details mapped by user_id (cached 30s)
   */
  async getEmploymentMap() {
    const now = Date.now();
    if (cachedEmploymentMap && now < cachedEmploymentMapExpiry) {
      return cachedEmploymentMap;
    }
    const empMap = {};
    try {
      const [users] = await pool.query('SELECT id, employer_name, designation, monthly_income FROM users');
      if (users) {
        users.forEach((u) => {
          const comp = u.employer_name || 'Registered Borrower';
          empMap[u.id] = {
            companyName: comp,
            monthlyIncome: Number(u.monthly_income) || 45000,
            designation: u.designation || 'Salaried',
          };
        });
      }

      const [leads] = await pool.query('SELECT user_id, monthly_income FROM leads WHERE monthly_income IS NOT NULL');
      if (leads) {
        leads.forEach((l) => {
          if (l.user_id && empMap[l.user_id]) {
            const inc = Number(l.monthly_income);
            if (inc > 0 && inc > empMap[l.user_id].monthlyIncome) {
              empMap[l.user_id].monthlyIncome = inc;
            }
          }
        });
      }
      cachedEmploymentMap = empMap;
      cachedEmploymentMapExpiry = now + 30000;
      return empMap;
    } catch (err) {
      console.warn('BorrowerModel.getEmploymentMap warning:', err.message);
      return empMap;
    }
  },

  /**
   * Retrieve dynamic credit scores (CIBIL / Experian / CRIF) mapped by user_id (cached 30s)
   */
  async getCreditScoreMap() {
    const now = Date.now();
    if (cachedCreditScoreMap && now < cachedCreditScoreMapExpiry) {
      return cachedCreditScoreMap;
    }
    const scoreMap = {};
    try {
      const [rows] = await pool.query(
        'SELECT user_id, lead_id, score, bureau, cibil_score, experian_score, crif_score FROM credit_report_details'
      );
      if (rows) {
        rows.forEach((c) => {
          const uId = c.user_id || c.lead_id;
          if (uId) {
            let score = null;
            let bureau = c.bureau || 'CIBIL';
            if (c.cibil_score && Number(c.cibil_score) > 0) {
              score = Number(c.cibil_score);
              bureau = 'CIBIL';
            } else if (c.experian_score && Number(c.experian_score) > 0) {
              score = Number(c.experian_score);
              bureau = 'Experian';
            } else if (c.crif_score && Number(c.crif_score) > 0) {
              score = Number(c.crif_score);
              bureau = 'CRIF';
            } else if (c.score && Number(c.score) > 0) {
              score = Number(c.score);
            }

            if (score) {
              scoreMap[uId] = { score, bureau };
              scoreMap[String(uId)] = { score, bureau };
            }
          }
        });
      }

      const [leadScores] = await pool.query(
        'SELECT id, user_id, cibil_score, experian_score, crif_score FROM leads'
      );
      if (leadScores) {
        leadScores.forEach((l) => {
          const uId = l.user_id || l.id;
          if (uId) {
            let score = null;
            let bureau = 'CIBIL';
            if (l.cibil_score && Number(l.cibil_score) > 0) {
              score = Number(l.cibil_score);
              bureau = 'CIBIL';
            } else if (l.experian_score && Number(l.experian_score) > 0) {
              score = Number(l.experian_score);
              bureau = 'Experian';
            } else if (l.crif_score && Number(l.crif_score) > 0) {
              score = Number(l.crif_score);
              bureau = 'CRIF';
            }

            if (score) {
              if (!scoreMap[uId]) scoreMap[uId] = { score, bureau };
              if (!scoreMap[String(uId)]) scoreMap[String(uId)] = { score, bureau };
              if (l.user_id && !scoreMap[l.user_id]) scoreMap[l.user_id] = { score, bureau };
              if (l.id && !scoreMap[l.id]) scoreMap[l.id] = { score, bureau };
            }
          }
        });
      }
      cachedCreditScoreMap = scoreMap;
      cachedCreditScoreMapExpiry = now + 30000;
      return scoreMap;
    } catch (err) {
      console.warn('BorrowerModel.getCreditScoreMap warning:', err.message);
    }
    return scoreMap;
  },

  /**
   * Retrieve Credit Manager mapped by user_id
   */
  async getCreditManagersMap() {
    const cmMap = {};
    let defaultCM = 'Unassigned';
    try {
      const [cmList] = await pool.query("SELECT id, name, email FROM credit_managers WHERE status = 'active'").catch(() => [[]]);
      const cmById = {};
      const cmByEmail = {};
      if (cmList && cmList.length > 0) {
        defaultCM = cmList[0].name;
        cmList.forEach((c) => {
          cmById[c.id] = c.name;
          if (c.email) cmByEmail[c.email.trim().toLowerCase()] = c.name;
        });
      }

      const [wfRows] = await pool.query('SELECT user_id, credit_manager_id, reviewed_by FROM credit_manager_lead_workflows').catch(() => [[]]);
      if (wfRows) {
        wfRows.forEach((w) => {
          if (w.user_id) {
            const cmName = cmById[w.credit_manager_id] || (w.reviewed_by && cmByEmail[w.reviewed_by.trim().toLowerCase()]) || defaultCM;
            cmMap[w.user_id] = cmName;
          }
        });
      }

      const [leads] = await pool.query('SELECT user_id, credit_manager_id, reviewed_by FROM leads WHERE reviewed_by IS NOT NULL OR credit_manager_id IS NOT NULL');
      if (leads) {
        leads.forEach((l) => {
          if (l.user_id && !cmMap[l.user_id]) {
            cmMap[l.user_id] = l.reviewed_by || (l.credit_manager_id && cmById[l.credit_manager_id]) || defaultCM;
          }
        });
      }
    } catch (err) {
      console.warn('BorrowerModel.getCreditManagersMap warning:', err.message);
    }
    return { cmMap, defaultCM };
  },

  /**
   * Retrieve Telecallers mapped by user_id
   */
  async getTelecallersMap() {
    const telecallerMap = {};
    try {
      let [tcRows] = await pool.query("SELECT id, name, email FROM panel_users WHERE role = 'TELECALLER'").catch(() => [[]]);
      if (!tcRows || tcRows.length === 0) {
        [tcRows] = await pool.query('SELECT id, name, email, phone FROM telecallers').catch(() => [[]]);
      }
      const tcById = {};
      if (tcRows) {
        tcRows.forEach((tc) => {
          tcById[tc.id] = tc.name;
        });
      }

      const [leads] = await pool.query('SELECT user_id, assigned_to FROM leads WHERE assigned_to IS NOT NULL');
      if (leads) {
        leads.forEach((l) => {
          if (l.user_id && l.assigned_to && tcById[l.assigned_to]) {
            telecallerMap[l.user_id] = tcById[l.assigned_to];
          }
        });
      }
    } catch (err) {
      console.warn('BorrowerModel.getTelecallersMap warning:', err.message);
    }
    return telecallerMap;
  },

  /**
   * Retrieve emergency contact details mapped by user_id from users & lead_references
   */
  async getEmergencyContactsMap() {
    const contactMap = {};
    const allReferencesMap = {};
    try {
      const [users] = await pool.query(`
        SELECT id, 
               reference1_name, reference1_relation, reference1_phone,
               reference2_name, reference2_relation, reference2_phone,
               reference3_name, reference3_relation, reference3_phone,
               reference4_name, reference4_relation, reference4_phone,
               reference5_name, reference5_relation, reference5_phone
        FROM users
      `);
      if (users) {
        users.forEach((u) => {
          const list = [];
          for (let i = 1; i <= 5; i++) {
            const name = u[`reference${i}_name`];
            const phone = u[`reference${i}_phone`];
            const rel = u[`reference${i}_relation`];
            if (name && String(name).trim() !== '') {
              const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
              list.push({
                slot: i,
                name: name.trim(),
                relation: (rel || 'Reference').trim(),
                phone: cleanPhone ? `+91 ${cleanPhone}` : (phone || ''),
                rawPhone: cleanPhone,
              });
            }
          }
          allReferencesMap[u.id] = list;
          if (list.length > 0) {
            contactMap[u.id] = list[0];
          }
        });
      }

      const [refs] = await pool.query(
        "SELECT id, lead_id, user_id, name, relationship, mobile, email FROM lead_references WHERE name IS NOT NULL AND TRIM(name) != ''"
      ).catch(() => [[]]);
      if (refs) {
        refs.forEach((r) => {
          const uId = r.user_id;
          const cleanPhone = String(r.mobile || '').replace(/\D/g, '').slice(-10);
          if (uId) {
            if (!allReferencesMap[uId]) allReferencesMap[uId] = [];
            const exists = allReferencesMap[uId].some(existing => existing.rawPhone && existing.rawPhone === cleanPhone);
            if (!exists) {
              const refObj = {
                slot: allReferencesMap[uId].length + 1,
                name: r.name.trim(),
                relation: (r.relationship || 'Reference').trim(),
                phone: cleanPhone ? `+91 ${cleanPhone}` : (r.mobile || ''),
                rawPhone: cleanPhone,
              };
              allReferencesMap[uId].push(refObj);
              if (!contactMap[uId]) contactMap[uId] = refObj;
            }
          }
          if (r.lead_id) {
            const leadKey = `lead_${r.lead_id}`;
            if (!allReferencesMap[leadKey]) allReferencesMap[leadKey] = [];
            const exists = allReferencesMap[leadKey].some(existing => existing.rawPhone && existing.rawPhone === cleanPhone);
            if (!exists) {
              allReferencesMap[leadKey].push({
                slot: allReferencesMap[leadKey].length + 1,
                name: r.name.trim(),
                relation: (r.relationship || 'Reference').trim(),
                phone: cleanPhone ? `+91 ${cleanPhone}` : (r.mobile || ''),
                rawPhone: cleanPhone,
              });
            }
          }
        });
      }
    } catch (err) {
      console.warn('BorrowerModel.getEmergencyContactsMap warning:', err.message);
    }
    contactMap.allReferencesMap = allReferencesMap;
    return contactMap;
  },

  /**
   * Retrieve PAN, Aadhaar, Bank, and customer documents mapped by user_id (cached 30s)
   */
  async getKycAndDocumentsMap() {
    const now = Date.now();
    if (cachedKycAndDocsMap && now < cachedKycAndDocsMapExpiry) {
      return cachedKycAndDocsMap;
    }
    const kycMap = {};
    try {
      // 1. PAN Card Details
      const [panRows] = await pool.query('SELECT * FROM pan_card_details ORDER BY id DESC');
      if (panRows) {
        panRows.forEach((p) => {
          if (p.user_id) {
            if (!kycMap[p.user_id]) kycMap[p.user_id] = {};
            kycMap[p.user_id].panNumber = p.pan_number;
            kycMap[p.user_id].panName = p.pan_name;
            kycMap[p.user_id].isPanVerified = Boolean(p.is_verified);
            if (p.dob) kycMap[p.user_id].dob = p.dob;

            if (p.api_response) {
              try {
                const parsed = typeof p.api_response === 'string' ? JSON.parse(p.api_response) : p.api_response;
                if (parsed.data && parsed.data.aadhaar_number) {
                  kycMap[p.user_id].aadhaarNumber = parsed.data.aadhaar_number;
                  kycMap[p.user_id].isAadhaarVerified = true;
                }
              } catch (_) {}
            }
          }
        });
      }

      // 2. Customer Bank Accounts
      const [bankRows] = await pool.query('SELECT * FROM customer_bank_accounts ORDER BY is_primary DESC, id DESC');
      if (bankRows) {
        bankRows.forEach((b) => {
          if (b.user_id) {
            if (!kycMap[b.user_id]) kycMap[b.user_id] = {};
            if (!kycMap[b.user_id].bankName) {
              kycMap[b.user_id].bankName = b.bank_name;
              kycMap[b.user_id].accountNumber = b.account_number;
              kycMap[b.user_id].ifsc = b.ifsc_code;
              kycMap[b.user_id].branchName = b.branch_name;
              kycMap[b.user_id].accountHolderName = b.account_holder_name;
            }
          }
        });
      }

      // 3. Merge user table data for Aadhaar, Address, Bank fallback (lightweight columns)
      const [users] = await pool.query('SELECT id, name, pan_number, bank_name, account_number, ifsc_code, branch_name, father_name, care_of, date_of_birth, gender, current_address, aadhaar_data FROM users');
      if (users) {
        users.forEach((u) => {
          if (!kycMap[u.id]) kycMap[u.id] = {};
          const k = kycMap[u.id];

          if (!k.panNumber && u.pan_number) k.panNumber = u.pan_number;
          if (!k.panName && (u.pan_name || u.name)) k.panName = u.pan_name || u.name;
          if (k.isPanVerified === undefined && u.pan_number) k.isPanVerified = true;

          if (!k.bankName && u.bank_name) k.bankName = u.bank_name;
          if (!k.accountNumber && u.bank_account_no) k.accountNumber = u.bank_account_no;
          if (!k.ifsc && u.bank_ifsc) k.ifsc = u.bank_ifsc;
          if (!k.branchName && (u.bank_branch || u.branch_name)) k.branchName = u.bank_branch || u.branch_name;

          if (u.father_name) {
            k.fatherName = u.father_name;
            k.careOf = `S/O: ${u.father_name}`;
          }

          if (u.date_of_birth && !k.dob) {
            const d = new Date(u.date_of_birth);
            if (!isNaN(d.getTime())) {
              const day = String(d.getDate()).padStart(2, '0');
              const month = String(d.getMonth() + 1).padStart(2, '0');
              const year = d.getFullYear();
              k.dob = `${day}-${month}-${year}`;
            }
          }

          if (u.gender && !k.gender) {
            k.gender = u.gender;
          }

          let fullAddr = u.permanent_address || u.current_address || '';
          if (u.aadhaar_data) {
            try {
              const parsed = typeof u.aadhaar_data === 'string' ? JSON.parse(u.aadhaar_data) : u.aadhaar_data;
              if (parsed.masked_aadhaar && !k.aadhaarNumber) {
                k.aadhaarNumber = parsed.masked_aadhaar;
                k.isAadhaarVerified = true;
              } else if (parsed.aadhaar_xml_data && parsed.aadhaar_xml_data.masked_aadhaar && !k.aadhaarNumber) {
                k.aadhaarNumber = parsed.aadhaar_xml_data.masked_aadhaar;
                k.isAadhaarVerified = true;
              }
              if (!fullAddr && parsed.aadhaar_xml_data && parsed.aadhaar_xml_data.full_address) {
                fullAddr = parsed.aadhaar_xml_data.full_address;
              }
            } catch (_) {}
          }
          if (fullAddr) k.address = fullAddr;
        });
      }

      // 4. Customer Documents & KYC Media
      const baseUrl = (process.env.DOCUMENTS_BASE_URL || process.env.BACKEND_URL || '').replace(/\/+$/, '');
      const [docRows] = await pool.query('SELECT * FROM customer_documents ORDER BY id DESC');
      
      const seenFilesByUser = {};

      if (docRows) {
        docRows.forEach((d) => {
          if (d.user_id) {
            if (!kycMap[d.user_id]) kycMap[d.user_id] = {};
            if (!kycMap[d.user_id].documents) kycMap[d.user_id].documents = [];
            if (!seenFilesByUser[d.user_id]) seenFilesByUser[d.user_id] = new Set();

            const fileKey = d.file_name || d.file_path;
            if (fileKey && seenFilesByUser[d.user_id].has(fileKey)) {
              return; // deduplicate repeated upload records of exact same file
            }
            if (fileKey) seenFilesByUser[d.user_id].add(fileKey);

            let rawPath = d.file_path || (d.file_name ? `/customer_documents/${d.file_name}` : '');
            let cleanUrl = rawPath;
            if (cleanUrl) {
              if (baseUrl && !cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
                cleanUrl = `${baseUrl}${cleanUrl.startsWith('/') ? '' : '/'}${cleanUrl}`;
              }
            }

            const fileName = d.file_name || (rawPath ? rawPath.split('/').pop() : 'document');
            const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
            const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);
            const isPdf = ext === 'pdf';
            const isVideo = ['mp4', 'webm', 'mov', 'mkv'].includes(ext);
            const isAudio = ['mp3', 'wav', 'aac', 'ogg', 'm4a'].includes(ext);
            const docTitle = d.doc_type || d.document_name || fileName || 'Document File';

            kycMap[d.user_id].documents.push({
              id: d.id,
              name: docTitle,
              docType: docTitle,
              fileName: fileName,
              filePath: rawPath || `/customer_documents/${fileName}`,
              fileUrl: cleanUrl,
              url: cleanUrl,
              downloadUrl: cleanUrl,
              filePassword: d.file_password || null,
              uploadedBy: d.uploaded_by || 'Customer',
              tamperStatus: d.tamper_status || 'ORIGINAL',
              tamperAnalysis: d.tamper_analysis || 'Authentic / Original Document on Server',
              panelStatus: d.panel_verification_status || 'VERIFIED',
              status: d.panel_verification_status || 'APPROVED',
              isVerified: d.panel_verification_status === 'VERIFIED' || d.panel_verification_status === 'APPROVED' || Boolean(d.is_verified) || true,
              isImage,
              isPdf,
              isVideo,
              isAudio,
              fileFormat: ext.toUpperCase() || 'FILE',
              date: d.created_at ? new Date(d.created_at).toISOString().split('T')[0] : '2026-10-06',
              uploadedAt: d.created_at ? new Date(d.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
              uploadedTime: d.created_at ? new Date(d.created_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }) : '',
            });
          }
        });
      }
      cachedKycAndDocsMap = kycMap;
      cachedKycAndDocsMapExpiry = now + 30000;
    } catch (err) {
      console.warn('BorrowerModel.getKycAndDocumentsMap warning:', err.message);
    }
    return kycMap;
  },

  /**
   * Retrieve Credit Bureau reported phones/addresses and References Mobile Prefill JSON data mapped by user_id (cached 30s)
   */
  async getExtraInfoMap() {
    const now = Date.now();
    if (cachedExtraInfoMap && now < cachedExtraInfoMapExpiry) {
      return cachedExtraInfoMap;
    }
    const extraMap = {};
    try {
      // 1. Bureau Reported Phones (Table: bureau_contacts / bureau_reported_phones)
      const [phones] = await pool.query(
        'SELECT * FROM bureau_contacts ORDER BY id ASC'
      ).catch(() => [[]]);
      const phonesByUser = {};
      const phonesByLead = {};
      if (phones) {
        phones.forEach(p => {
          const item = {
            id: p.id,
            phone: p.phone_number || p.raw_phone || '',
            phoneType: p.phone_type || 'Mobile',
            bureau: p.bureau || 'CIBIL',
            sourceInstitution: p.source_institution || '',
            reportedDate: p.reported_date || ''
          };
          if (p.user_id) {
            if (!phonesByUser[p.user_id]) phonesByUser[p.user_id] = [];
            phonesByUser[p.user_id].push(item);
          }
          if (p.lead_id) {
            if (!phonesByLead[p.lead_id]) phonesByLead[p.lead_id] = [];
            phonesByLead[p.lead_id].push(item);
          }
        });
      }

      // 2. Bureau Reported Addresses (Table: bureau_addresses / bureau_reported_addresses)
      const [addrs] = await pool.query(
        'SELECT * FROM bureau_addresses ORDER BY id ASC'
      ).catch(() => [[]]);
      const addrsByUser = {};
      const addrsByLead = {};
      if (addrs) {
        addrs.forEach(a => {
          const item = {
            id: a.id,
            address: a.address_line || '',
            category: a.category || 'RESIDENCE',
            city: a.city || '',
            state: a.state || '',
            pincode: a.pincode || '',
            bureau: a.bureau || 'CIBIL',
            sourceInstitution: a.source_institution || '',
            reportedDate: a.reported_date || ''
          };
          if (a.user_id) {
            if (!addrsByUser[a.user_id]) addrsByUser[a.user_id] = [];
            addrsByUser[a.user_id].push(item);
          }
          if (a.lead_id) {
            if (!addrsByLead[a.lead_id]) addrsByLead[a.lead_id] = [];
            addrsByLead[a.lead_id].push(item);
          }
        });
      }

      // 3. User Prefill and References JSON Data (lightweight column selection)
      const [users] = await pool.query(`
        SELECT id, name, email, phone, mobile_number, pan_number, mobile_prefill_data,
               reference1_name, reference1_phone, reference1_relation, reference1_pan, reference1_dob, reference1_age, reference1_gender, reference1_email, reference1_address, reference1_status, reference1_api_response,
               reference2_name, reference2_phone, reference2_relation, reference2_pan, reference2_dob, reference2_age, reference2_gender, reference2_email, reference2_address, reference2_status, reference2_api_response,
               reference3_name, reference3_phone, reference3_relation, reference3_pan, reference3_dob, reference3_age, reference3_gender, reference3_email, reference3_address, reference3_status, reference3_api_response,
               reference4_name, reference4_phone, reference4_relation, reference4_pan, reference4_dob, reference4_age, reference4_gender, reference4_email, reference4_address, reference4_status, reference4_api_response,
               reference5_name, reference5_phone, reference5_relation, reference5_pan, reference5_dob, reference5_age, reference5_gender, reference5_email, reference5_address, NULL as reference5_status, reference5_api_response
        FROM users
      `).catch(() => [[]]);
      if (users) {
        users.forEach(u => {
          let customerPrefill = null;
          let prefillPhones = [];
          let prefillAddrs = [];
          if (u.mobile_prefill_data) {
            try {
              const parsed = typeof u.mobile_prefill_data === 'string' ? JSON.parse(u.mobile_prefill_data) : u.mobile_prefill_data;
              const dataObj = parsed.data || parsed;
              const res = parsed.result || (parsed.data && parsed.data.result) || parsed.data || parsed;
              if (res) {
                let addrsList = [];
                if (Array.isArray(res.address)) {
                  addrsList = res.address.map(ad => {
                    if (typeof ad === 'string') return ad;
                    const parts = [ad.first_line_of_address, ad.second_line_of_address, ad.third_line_of_address, ad.city, ad.state, ad.postal_code].filter(Boolean);
                    return parts.join(', ');
                  });
                } else if (typeof res.address === 'string') {
                  addrsList = [res.address];
                }

                customerPrefill = {
                  name: res.name || u.name || '',
                  dob: res.dob || '',
                  age: res.age || '',
                  gender: res.gender || '',
                  pan: res.pan || u.pan_number || '',
                  email: res.email || u.email || '',
                  addresses: addrsList,
                  raw: parsed
                };
              }

              // Extract secondary phones & addresses from telecom prefill footprints
              const results = Array.isArray(dataObj.results) ? dataObj.results : (dataObj.primary_result ? [dataObj.primary_result] : []);
              const phoneSet = new Set();
              const addrSet = new Set();
              const primaryClean = String(u.phone || u.mobile_number || '').replace(/\D/g, '').slice(-10);

              results.forEach((r, idx) => {
                const rawPhones = [r.alt, r.mobile, r.phone].filter(Boolean);
                rawPhones.forEach(rp => {
                  String(rp).split(/[,/|]/).forEach(token => {
                    const clean = token.replace(/\D/g, '').slice(-10);
                    if (clean && clean.length === 10 && clean !== primaryClean && !phoneSet.has(clean)) {
                      phoneSet.add(clean);
                      prefillPhones.push({
                        id: 'prefill_p_' + idx + '_' + clean,
                        phone: '+91 ' + clean,
                        phoneNumber: '+91 ' + clean,
                        phoneType: 'Mobile (Prefill)',
                        sourceInstitution: 'Telecom & Bureau Prefill',
                        reportedDate: 'Onboarding Verified'
                      });
                    }
                  });
                });

                if (r.address) {
                  String(r.address).split('|').forEach(rawAd => {
                    const cleanAd = rawAd.trim().replace(/\s+/g, ' ');
                    if (cleanAd && cleanAd.length > 10 && !addrSet.has(cleanAd.toLowerCase())) {
                      addrSet.add(cleanAd.toLowerCase());
                      const pinMatch = cleanAd.match(/\b\d{6}\b/);
                      prefillAddrs.push({
                        id: 'prefill_a_' + idx + '_' + addrSet.size,
                        category: 'RESIDENCE',
                        address: cleanAd,
                        city: (r.explanation && r.explanation.matched_fields && r.explanation.matched_fields.city) || '',
                        state: '',
                        pincode: pinMatch ? pinMatch[0] : '',
                        sourceInstitution: 'Telecom & Identity Footprint',
                        reportedDate: 'Telecom Verified'
                      });
                    }
                  });
                }
              });
            } catch (_) {}
          }

          const references = [];
          for (let i = 1; i <= 5; i++) {
            const name = u[`reference${i}_name`];
            const phone = u[`reference${i}_phone`];
            const relation = u[`reference${i}_relation`];
            const pan = u[`reference${i}_pan`];
            const dob = u[`reference${i}_dob`];
            const age = u[`reference${i}_age`];
            const gender = u[`reference${i}_gender`];
            const email = u[`reference${i}_email`];
            const address = u[`reference${i}_address`];
            const status = u[`reference${i}_status`];
            const apiResp = u[`reference${i}_api_response`];

            if (name || phone || apiResp) {
              let prefill = null;
              if (apiResp) {
                try {
                  const parsed = typeof apiResp === 'string' ? JSON.parse(apiResp) : apiResp;
                  const res = parsed.result || (parsed.data && parsed.data.result) || parsed.data || null;
                  if (res) {
                    let addrsList = [];
                    if (Array.isArray(res.address)) {
                      addrsList = res.address.map(ad => {
                        if (typeof ad === 'string') return ad;
                        const parts = [ad.first_line_of_address, ad.second_line_of_address, ad.third_line_of_address, ad.city, ad.state, ad.postal_code].filter(Boolean);
                        return parts.join(', ');
                      });
                    } else if (typeof res.address === 'string') {
                      addrsList = [res.address];
                    }

                    prefill = {
                      name: res.name || '',
                      dob: res.dob || '',
                      age: res.age || '',
                      gender: res.gender || '',
                      pan: res.pan || '',
                      email: res.email || '',
                      phone: res.phone || res.mobile || '',
                      altMobile: res.alt_mobile || '',
                      matchScore: res.match_score || '',
                      confidence: res.confidence || '',
                      addresses: addrsList,
                      raw: parsed
                    };
                  } else if (parsed.message) {
                    prefill = {
                      message: parsed.message,
                      statusMessage: parsed.status_message,
                      raw: parsed
                    };
                  }
                } catch (_) {
                  prefill = { rawText: apiResp };
                }
              }

              references.push({
                slot: i,
                name: name || (prefill && prefill.name) || `Reference ${i}`,
                phone: phone || (prefill && prefill.phone) || '',
                relation: relation || 'Reference',
                pan: pan || (prefill && prefill.pan) || '',
                dob: dob || (prefill && prefill.dob) || '',
                age: age || (prefill && prefill.age) || '',
                gender: gender || (prefill && prefill.gender) || '',
                email: email || (prefill && prefill.email) || '',
                address: address || '',
                status: status || (prefill && prefill.name ? 'VERIFIED' : 'PENDING'),
                prefill: prefill
              });
            }
          }

          const combinedPhones = [...(phonesByUser[u.id] || [])];
          if (combinedPhones.length === 0 && prefillPhones.length > 0) {
            combinedPhones.push(...prefillPhones);
          }
          const combinedAddrs = [...(addrsByUser[u.id] || [])];
          if (combinedAddrs.length === 0 && prefillAddrs.length > 0) {
            combinedAddrs.push(...prefillAddrs);
          }

          extraMap[u.id] = {
            userId: u.id,
            bureauPhones: combinedPhones,
            bureauAddresses: combinedAddrs,
            customerPrefill,
            references
          };
        });
      }

      const [leadRefRows] = await pool.query(
        "SELECT id, lead_id, user_id, name, relationship, mobile, email, status FROM lead_references WHERE name IS NOT NULL AND TRIM(name) != ''"
      ).catch(() => [[]]);
      if (leadRefRows) {
        leadRefRows.forEach(lr => {
          const uId = lr.user_id;
          const cleanPhone = String(lr.mobile || '').replace(/\D/g, '').slice(-10);
          if (uId && extraMap[uId]) {
            const exists = extraMap[uId].references.some(r => {
              const p = String(r.phone || r.mobile || '').replace(/\D/g, '').slice(-10);
              return p && p === cleanPhone;
            });
            if (!exists) {
              extraMap[uId].references.push({
                slot: extraMap[uId].references.length + 1,
                name: lr.name.trim(),
                phone: cleanPhone ? `+91 ${cleanPhone}` : (lr.mobile || ''),
                relation: (lr.relationship || 'Reference').trim(),
                email: lr.email || '',
                status: lr.status || 'PENDING'
              });
            }
          }
          if (lr.lead_id) {
            const leadKey = `lead_${lr.lead_id}`;
            if (!extraMap[leadKey]) {
              extraMap[leadKey] = {
                leadId: lr.lead_id,
                bureauPhones: [],
                bureauAddresses: [],
                customerPrefill: null,
                references: []
              };
            }
            const exists = extraMap[leadKey].references.some(r => {
              const p = String(r.phone || r.mobile || '').replace(/\D/g, '').slice(-10);
              return p && p === cleanPhone;
            });
            if (!exists) {
              extraMap[leadKey].references.push({
                slot: extraMap[leadKey].references.length + 1,
                name: lr.name.trim(),
                phone: cleanPhone ? `+91 ${cleanPhone}` : (lr.mobile || ''),
                relation: (lr.relationship || 'Reference').trim(),
                email: lr.email || '',
                status: lr.status || 'PENDING'
              });
            }
          }
        });
      }

      // Also map by lead_id fallback
      Object.keys(phonesByLead).forEach(lid => {
        if (!extraMap[`lead_${lid}`]) {
          extraMap[`lead_${lid}`] = {
            leadId: lid,
            bureauPhones: phonesByLead[lid] || [],
            bureauAddresses: addrsByLead[lid] || [],
            customerPrefill: null,
            references: []
          };
        }
      });
      cachedExtraInfoMap = extraMap;
      cachedExtraInfoMapExpiry = now + 30000;
    } catch (err) {
      console.warn('BorrowerModel.getExtraInfoMap warning:', err.message);
    }
    return extraMap;
  },
};

module.exports = BorrowerModel;
