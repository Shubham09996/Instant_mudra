/**
 * LAYER 11: Response Data Minimization (DTO Sanitization)
 * Never dumps raw database rows, sensitive credentials, internal secrets, or raw auth tokens.
 */

const SENSITIVE_FIELDS = [
  'password',
  'password_hash',
  'salt',
  'otp_hash',
  'otp',
  'token',
  'secret',
  'secret_key',
  'api_key',
  'encryption_key',
  'webhook_secret'
];

/**
 * Strips confidential credentials and returns a minimal safe public DTO
 */
export function sanitizeUserRecord<T extends Record<string, any>>(record: T): Partial<T> {
  if (!record || typeof record !== 'object') return record;

  const sanitized: Record<string, any> = { ...record };

  for (const field of SENSITIVE_FIELDS) {
    delete sanitized[field];
  }

  return sanitized as Partial<T>;
}

/**
 * Public Customer DTO projection
 */
export function toPublicCustomerDto(customer: any) {
  if (!customer) return null;

  return {
    customerId: customer.id || customer.user_id,
    leadNumber: customer.lead_number,
    name: customer.name || [customer.first_name, customer.last_name].filter(Boolean).join(' ') || 'Customer',
    email: customer.email,
    mobile: customer.mobile_number || customer.mobile,
    applicationStatus: customer.status || customer.application_status,
    creditStatus: customer.credit_status,
    appliedAmount: customer.requested_amount || customer.approved_amount,
    createdAt: customer.created_at
  };
}
