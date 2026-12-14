/**
 * Checks whether the given staff user object represents the Sanction Head.
 */
export function isSanctionHead(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.isSanctionHead === true || user.is_sanction_head === true || user.is_sanction_head === 1) {
    return true;
  }
  const role = String(user.role || '').trim().toUpperCase();
  if (role === 'SANCTION_HEAD') return true;
  const email = String(user.email || '').trim().toLowerCase();
  if (email === 'sanctionhead@instantmudra.net') return true;
  return false;
}

/**
 * Checks whether an officer name/id/email/role refers to the Sanction Head.
 */
export function isSanctionHeadOfficer(name, id = null, role = null) {
  const normRole = String(role || '').trim().toUpperCase();
  if (normRole === 'SANCTION_HEAD') return true;
  const normName = String(name || '').trim().toLowerCase();
  return normName === 'sanction head';
}

export function getSanctionRoleLabel(user) {
  if (isSanctionHead(user)) return 'Sanction Head';
  return user?.designation || user?.role || 'SANCTION';
}
