"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPublicCustomerDto = exports.sanitizeUserRecord = void 0;

/**
 * LAYER 11: Response Data Minimization (DTO Sanitization)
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

function sanitizeUserRecord(record) {
    if (!record || typeof record !== 'object') return record;

    const sanitized = { ...record };

    for (const field of SENSITIVE_FIELDS) {
        delete sanitized[field];
    }

    return sanitized;
}
exports.sanitizeUserRecord = sanitizeUserRecord;

function toPublicCustomerDto(customer) {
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
exports.toPublicCustomerDto = toPublicCustomerDto;
