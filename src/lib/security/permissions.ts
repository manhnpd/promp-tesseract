/**
 * Permissions-Policy (deny-by-default).
 *
 * The value is a single string suitable for the Permissions-Policy response
 * header.
 */
export const PERMISSIONS_POLICY = [
  'camera=()',
  'microphone=()',
  'geolocation=()',
  'payment=(self)',
  'usb=()',
  'bluetooth=()',
  'serial=()',
  'magnetometer=()',
  'gyroscope=()',
  'accelerometer=()',
  'interest-cohort=()', // FLoC opt-out
].join(', ');
