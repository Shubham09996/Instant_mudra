import pool from '../src/config/db';
import bcrypt from 'bcryptjs';

async function createTeamLeader() {
  const args = process.argv.slice(2);
  const getArg = (name: string, defaultVal: string): string => {
    const idx = args.indexOf(`--${name}`);
    return idx !== -1 && args[idx + 1] ? args[idx + 1] : defaultVal;
  };

  const name = getArg('name', 'Vikas Kumar');
  const email = getArg('email', 'vikas.tl@friendlysalary.com');
  const password = getArg('password', 'FriendlySalary@2026');
  const phone = getArg('phone', '9811002233');
  const branchId = Number(getArg('branch', '1'));

  console.log(`\n===========================================`);
  console.log(`🚀 Friendly Salary Team Leader (TL) Provisioning`);
  console.log(`===========================================`);
  console.log(`Name:      ${name}`);
  console.log(`Email:     ${email}`);
  console.log(`Password:  ${password}`);
  console.log(`Phone:     ${phone}`);
  console.log(`Branch ID: ${branchId}`);
  console.log(`Role:      TEAM_LEADER`);
  console.log(`-------------------------------------------`);

  try {
    const [existing]: any = await pool.query('SELECT id, name, role FROM panel_users WHERE email = ?', [email]);
    const hashedPassword = await bcrypt.hash(password, 10);

    if (existing.length > 0) {
      console.log(`⚠️ User with email ${email} already exists (ID: ${existing[0].id}). Updating credentials & branch...`);
      await pool.query(
        `UPDATE panel_users 
         SET name = ?, password_hash = ?, phone = ?, role = 'TEAM_LEADER', branch_id = ?, status = 'ACTIVE', updated_at = NOW()
         WHERE email = ?`,
        [name, hashedPassword, phone, branchId, email]
      );
      console.log(`✅ Successfully updated TL account for ${email}!`);
    } else {
      console.log(`Creating new TL account in panel_users table...`);
      const [res]: any = await pool.query(
        `INSERT INTO panel_users (name, email, phone, role, password_hash, branch_id, status, created_at, updated_at)
         VALUES (?, ?, ?, 'TEAM_LEADER', ?, ?, 'ACTIVE', NOW(), NOW())`,
        [name, email, phone, hashedPassword, branchId]
      );
      console.log(`✅ Successfully created Team Leader ${name} (ID: ${res.insertId})!`);
    }

    console.log(`\n🔑 You can now log in to the TL Portal with:`);
    console.log(`   Email:    ${email}`);
    console.log(`   Password: ${password}\n`);
  } catch (err: any) {
    console.error(`\n❌ Error provisioning TL:`, err.message);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

createTeamLeader();
