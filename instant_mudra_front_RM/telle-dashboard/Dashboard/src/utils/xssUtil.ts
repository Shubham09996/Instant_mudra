import DOMPurify from 'dompurify';

/**
 * Sanitizes user input to prevent XSS (Cross-Site Scripting) attacks.
 * @param dirty The potentially unsafe HTML string.
 * @returns A sanitized HTML string safe to render.
 */
export const sanitizeHtml = (dirty: string): string => {
  return DOMPurify.sanitize(dirty);
};
