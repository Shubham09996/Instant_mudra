import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
dotenv.config();

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'friendly_salary'
  });

  console.log('Connected to database.');

  // 1. Add is_universal column if not exists
  const [cols] = await conn.query('DESCRIBE panel_users');
  const colNames = cols.map(c => c.Field);
  if (!colNames.includes('is_universal')) {
    await conn.query('ALTER TABLE panel_users ADD COLUMN is_universal TINYINT(1) DEFAULT 0');
    console.log('Added is_universal column to panel_users.');
  }

  // 2. Hubli branch check
  const [branches] = await conn.query('SELECT * FROM branches WHERE code = "HUB-01" OR id = 6');
  if (branches.length === 0) {
    throw new Error('Hubli branch not found!');
  }
  const hubli = branches[0];
  console.log('Hubli Branch:', hubli.id, hubli.name, hubli.code, 'Manager ID:', hubli.manager_id);
  const managerId = hubli.manager_id || 206;

  const defaultPassword = 'FriendlySalary@2026';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  // 3. Insert or Update Team Leader: Sushmita Malagimani
  const tlData = {
    name: 'Sushmita Malagimani',
    email: 'sushmita.malagimani@friendlysalary.com',
    phone: '9663101548',
    role: 'TEAM_LEADER',
    branch_id: hubli.id,
    branch_manager_id: managerId,
    member_code: '2002011-CC',
    status: 'ACTIVE'
  };

  let tlId = null;
  const [existingTL] = await conn.query('SELECT id FROM panel_users WHERE email = ?', [tlData.email]);
  if (existingTL.length > 0) {
    tlId = existingTL[0].id;
    await conn.query(
      `UPDATE panel_users SET 
        name = ?, phone = ?, role = ?, branch_id = ?, branch_manager_id = ?, member_code = ?, status = ?, password_hash = ?
      WHERE id = ?`,
      [tlData.name, tlData.phone, tlData.role, tlData.branch_id, tlData.branch_manager_id, tlData.member_code, tlData.status, passwordHash, tlId]
    );
    console.log(`Updated existing Team Leader: ${tlData.name} (id: ${tlId})`);
  } else {
    const [res] = await conn.query(
      `INSERT INTO panel_users (name, email, phone, role, branch_id, branch_manager_id, member_code, status, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [tlData.name, tlData.email, tlData.phone, tlData.role, tlData.branch_id, tlData.branch_manager_id, tlData.member_code, tlData.status, passwordHash]
    );
    tlId = res.insertId;
    console.log(`Inserted new Team Leader: ${tlData.name} (id: ${tlId})`);
  }

  // 4. Insert or Update 13 Telecallers
  const telecallers = [
    { code: '2401191-MNH', name: 'Alfiya mujawar', email: 'alfiya.mujawar@friendlysalary.com', phone: '8150058912' },
    { code: '2401192-MNH', name: 'Shraddha Deepak battulaka', email: 'shraddha.deepak.battulaka@friendlysalary.com', phone: '8422818231' },
    { code: '2401193-MNH', name: 'VINOD KUMAR', email: 'vinod.kumar@friendlysalary.com', phone: '9353317458' },
    { code: '2401194-MNH', name: 'SANIYA BEPARE', email: 'saniya.bepare@friendlysalary.com', phone: '7411662511' },
    { code: '2401195-MNH', name: 'SHAMIKA UTTARKAR', email: 'shamika.uttarkar@friendlysalary.com', phone: '8970403789' },
    { code: '2401196-MNH', name: 'MUBASHIRIN DHALAYAT', email: 'mubashirin.dhalayat@friendlysalary.com', phone: '9886477997' },
    { code: '2401197-MNH', name: 'ROSHANBANU HARIHAR', email: 'roshanbanu.harihar@friendlysalary.com', phone: '6362586658' },
    { code: '2401198-MNH', name: 'SANIYA CHABBI', email: 'saniya.chabbi@friendlysalary.com', phone: '9180202164' },
    { code: '2401199-MNH', name: 'TASBIYA SHIRAHATTI', email: 'tasbiya.shirahatti@friendlysalary.com', phone: '7338669698' },
    { code: '2401200-MNH', name: 'BIBI AYESHA KUDARI', email: 'bibi.ayesha.kudari@friendlysalary.com', phone: '8904568774' },
    { code: '2401201-MNH', name: 'TAYYABA BANDUWALE', email: 'tayyaba.banduwale@friendlysalary.com', phone: '8050226308' },
    { code: '2401202-MNH', name: 'RAFIYA PEERZADE', email: 'rafiya.peerzade@friendlysalary.com', phone: '9844024388' },
    { code: '2401203-MNH', name: 'PAVITRA KALLUR', email: 'pavitra.kallur@friendlysalary.com', phone: '8548974764' }
  ];

  for (const tc of telecallers) {
    const [existing] = await conn.query('SELECT id FROM panel_users WHERE email = ?', [tc.email]);
    if (existing.length > 0) {
      await conn.query(
        `UPDATE panel_users SET 
          name = ?, phone = ?, role = 'TELECALLER', branch_id = ?, branch_manager_id = ?, team_leader_id = ?, member_code = ?, status = 'ACTIVE', password_hash = ?
        WHERE id = ?`,
        [tc.name, tc.phone, hubli.id, managerId, tlId, tc.code, passwordHash, existing[0].id]
      );
      console.log(`Updated Telecaller: ${tc.name} (${tc.email})`);
    } else {
      await conn.query(
        `INSERT INTO panel_users (name, email, phone, role, branch_id, branch_manager_id, team_leader_id, member_code, status, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, 'TELECALLER', ?, ?, ?, ?, 'ACTIVE', ?, NOW(), NOW())`,
        [tc.name, tc.email, tc.phone, hubli.id, managerId, tlId, tc.code, passwordHash]
      );
      console.log(`Inserted Telecaller: ${tc.name} (${tc.email})`);
    }
  }

  // 5. Insert or Update 4 Universal Staff (branch_id = null, is_universal = 1)
  const universalStaff = [
    {
      code: 'FRNDSAL008',
      name: 'Joti Jaipal',
      email: 'joti.jaipal@friendlysalary.com',
      phone: '9996522239',
      role: 'CREDIT' // Sanction
    },
    {
      code: 'FRNDSAL009',
      name: 'Rajesh Mishra',
      email: 'rajesh.mishra@friendlysalary.com',
      phone: '8882306187',
      role: 'CREDIT' // Sanction
    },
    {
      code: 'FRNDSAL010',
      name: 'Rajeev Chaudhary',
      email: 'rajeev.choudhary@friendlysalary.com',
      phone: '8810233055',
      role: 'COLLECTION_MANAGEMENT'
    },
    {
      code: 'FRNDSAL011',
      name: 'Jivanshu Magon',
      email: 'jivanshu.accounts@friendlysalary.com',
      phone: '8178140724',
      role: 'ACCOUNTANT'
    }
  ];

  for (const us of universalStaff) {
    const [existing] = await conn.query('SELECT id FROM panel_users WHERE email = ?', [us.email]);
    if (existing.length > 0) {
      await conn.query(
        `UPDATE panel_users SET 
          name = ?, phone = ?, role = ?, branch_id = NULL, branch_manager_id = NULL, team_leader_id = NULL, member_code = ?, status = 'ACTIVE', is_universal = 1, password_hash = ?
        WHERE id = ?`,
        [us.name, us.phone, us.role, us.code, passwordHash, existing[0].id]
      );
      console.log(`Updated Universal Staff: ${us.name} (${us.role}, is_universal=1)`);
    } else {
      await conn.query(
        `INSERT INTO panel_users (name, email, phone, role, branch_id, branch_manager_id, team_leader_id, member_code, status, is_universal, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?, 'ACTIVE', 1, ?, NOW(), NOW())`,
        [us.name, us.email, us.phone, us.role, us.code, passwordHash]
      );
      console.log(`Inserted Universal Staff: ${us.name} (${us.role}, is_universal=1)`);
    }
  }

  // Summary
  const [hubliCount] = await conn.query('SELECT count(*) as count FROM panel_users WHERE branch_id = ?', [hubli.id]);
  console.log(`\nDONE! Total staff in Hubli branch (id ${hubli.id}):`, hubliCount[0].count);

  const [univCount] = await conn.query('SELECT id, name, email, role, is_universal FROM panel_users WHERE is_universal = 1');
  console.log('\nUniversal staff members:', univCount);

  await conn.end();
}

main().catch(console.error);
