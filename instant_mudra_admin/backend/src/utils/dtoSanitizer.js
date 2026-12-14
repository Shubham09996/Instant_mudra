/**
 * LAYER 11: Response Data Minimization (DTO Sanitization)
 * Ensures zero data leakage of password hashes, internal secret tokens, or sensitive credentials.
 */

const SENSITIVE_KEYS = new Set([
  'password',
  'password_hash',
  'db_password',
  'secret_key',
  'client_secret',
  'jwt_secret',
  'api_secret',
  'internal_hash'
]);

/**
 * Deep sanitization function to strip sensitive keys from any response payload
 */
export function sanitizeData(data) {
  if (!data || typeof data !== 'object') {
    return data;
  }

  if (data instanceof Date || Buffer.isBuffer(data)) {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map(item => sanitizeData(item));
  }

  const clean = {};
  for (const [key, value] of Object.entries(data)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      continue;
    }
    clean[key] = typeof value === 'object' && value !== null ? sanitizeData(value) : value;
  }
  return clean;
}

/**
 * Public User DTO Mapper
 */
export function sanitizeUserDTO(customer) {
  if (!customer) return null;
  return {
    customerId: customer.id || customer.customerId,
    name: customer.full_name || customer.name,
    mobile: customer.mobile_number || customer.mobile,
    email: customer.email,
    applicationStatus: customer.application_status || customer.status,
    createdAt: customer.created_at
  };
}

/**
 * Admin / Staff DTO Mapper
 */
export function sanitizeAdminDTO(admin) {
  if (!admin) return null;
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    username: admin.username,
    role: admin.role,
    status: admin.status || 'ACTIVE',
    lastLogin: admin.last_login || admin.last_login_at
  };
}

/**
 * Global Response Minimization Middleware
 * Intercepts res.json to guarantee no sensitive database fields leak to the client
 */
export const responseMinimizerMiddleware = (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    return originalJson(sanitizeData(body));
  };
  next();
};

export default {
  sanitizeData,
  sanitizeUserDTO,
  sanitizeAdminDTO,
  responseMinimizerMiddleware
};
