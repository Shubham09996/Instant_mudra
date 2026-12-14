const db = require('../dist/config/db').default;

async function migrate() {
  try {
    console.log('--- Converting unindexed wide VARCHAR columns to TEXT to satisfy InnoDB limit ---');

    await db.query(`
      ALTER TABLE users 
      MODIFY COLUMN employer_name TEXT NULL,
      MODIFY COLUMN aadhaar_name TEXT NULL,
      MODIFY COLUMN care_of TEXT NULL,
      MODIFY COLUMN official_email TEXT NULL,
      MODIFY COLUMN bank_name TEXT NULL,
      MODIFY COLUMN education TEXT NULL,
      MODIFY COLUMN reference3_name TEXT NULL,
      MODIFY COLUMN reference5_relation TEXT NULL,
      MODIFY COLUMN reference5_dob TEXT NULL
    `);
    console.log('✅ Converted wide columns to TEXT successfully.');

    console.log('Adding residence_since column to users table...');
    await db.query(`
      ALTER TABLE users 
      ADD COLUMN residence_since VARCHAR(50) NULL AFTER residence_type
    `);
    console.log('✅ users.residence_since added successfully!');

    // Check leads table
    const [leadCols] = await db.query("SHOW COLUMNS FROM leads LIKE 'residence_since'");
    if (leadCols.length === 0) {
      console.log('Adding residence_since column to leads table...');
      await db.query(`
        ALTER TABLE leads 
        ADD COLUMN residence_since VARCHAR(50) NULL
      `);
      console.log('✅ leads.residence_since added successfully!');
    } else {
      console.log('ℹ️ leads.residence_since already exists.');
    }

    const [verify] = await db.query("SHOW COLUMNS FROM users LIKE 'residence_since'");
    console.log('Verified column in users:', verify[0]);

  } catch (error) {
    console.error('❌ Migration failed:', error);
  } finally {
    process.exit(0);
  }
}

migrate();
