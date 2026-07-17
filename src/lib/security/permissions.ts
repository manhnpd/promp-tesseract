/**
 * Permissions-Policy (deny-by-default).
 *
 * Blocks all sensors + locks payment to a small Stripe-only
 * allowlist. See spec §7.
 *
 * The value is a single string suitable for the
 * Permissions-Policy response header.
 */
export const PERMISSIONS_POLICY = [
  'camera=()',
  'microphone=()',
  'geolocation=()',
  'payment=(self "https://js.stripe.com")',
  'usb=()',
  'bluetooth=()',
  'serial=()',
  'magnetometer=()',
  'gyroscope=()',
  'accelerometer=()',
  'interest-cohort=()', // FLoC opt-out
].join(', ');
