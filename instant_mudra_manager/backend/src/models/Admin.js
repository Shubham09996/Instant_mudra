import Manager, { ensureManagerTable } from './Manager.js';

export const Admin = {
  findByEmail: Manager.findByEmailOrUsername,
  findByEmailOrUsername: Manager.findByEmailOrUsername,
  findById: Manager.findById,
  create: Manager.create,
  updateLastLogin: Manager.updateLastLogin,
  updatePassword: Manager.updatePassword,
  updateProfile: Manager.updateProfile,
  ensureTable: ensureManagerTable
};

export default Admin;
