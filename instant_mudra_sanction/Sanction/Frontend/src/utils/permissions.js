/**
 * Checks whether the given staff user object represents the Sanction Head (Joti Jaipal).
 */
export function isSanctionHead(user) {
  if (!user || typeof user !== 'object') return false;
  if (user.isSanctionHead === true || user.is_sanction_head === true || user.is_sanction_head === 1) {
    return true;
  }
  const role = String(user.role || '').trim().toUpperCase();
  if (role === 'SANCTION_HEAD') return true;
  const email = String(user.email || '').trim().toLowerCase();
  if (email === 'joti.jaipal@friendlysalary.com') return true;
  const id = Number(user.managerId || user.id || user.userId || 0);
  if (id === 221) return true;
  const name = String(user.name || '').trim().toLowerCase();
  if (name === 'joti jaipal') return true;
  return false;
}

/**
 * Checks whether an officer name/id/email/role refers to the Sanction Head.
 */
export function isSanctionHeadOfficer(name, id = null, role = null) {
  const normRole = String(role || '').trim().toUpperCase();
  if (normRole === 'SANCTION_HEAD') return true;
  if (Number(id || 0) === 221) return true;
  const normName = String(name || '').trim().toLowerCase();
  return normName === 'joti jaipal' || normName === 'joti';
}

export function getSanctionRoleLabel(user) {
  if (isSanctionHead(user)) return 'Sanction Head';
  return user?.designation || user?.role || 'SANCTION';
}
