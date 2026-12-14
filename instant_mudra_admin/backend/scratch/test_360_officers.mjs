import { userModel } from '../src/models/userModel.js';

async function main() {
  try {
    const p1 = await userModel.getCustomer360('LEAD-146129');
    console.log('Customer 360 for LEAD-146129:');
    console.log('tl_name:', p1?.tl_name);
    console.log('rm_name:', p1?.rm_name);
    console.log('credit_officer_name:', p1?.credit_officer_name);
    console.log('officers:', p1?.officers);

    // Let's also check lead 736
    const p2 = await userModel.getCustomer360('LEAD-278104');
    console.log('\nCustomer 360 for LEAD-278104:');
    console.log('tl_name:', p2?.tl_name);
    console.log('rm_name:', p2?.rm_name);
    console.log('credit_officer_name:', p2?.credit_officer_name);
    console.log('officers:', p2?.officers);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
