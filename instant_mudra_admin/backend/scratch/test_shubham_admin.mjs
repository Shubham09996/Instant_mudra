import { staffModel } from '../src/models/staffModel.js';

async function testShubham() {
  try {
    const res = await staffModel.createEmployee({
      name: "shubham",
      email: "shubham123@gmail.com",
      phone: "9650843196",
      role: "ADMIN",
      panel: "admin",
      password: "Shubham@123",
      branch_id: null,
      team_leader_id: null,
      branch_manager_id: null
    });
    console.log("Successfully created shubham admin in DB:", res);
    process.exit(0);
  } catch (err) {
    console.error("Failed to create shubham admin:", err);
    process.exit(1);
  }
}
testShubham();
