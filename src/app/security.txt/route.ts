/**
 * Alias for /.well-known/security.txt — some tools probe both paths.
 * 301 redirect to the canonical well-known URL.
 */
export function GET() {
  return Response.redirect(
    new URL('/.well-known/security.txt', 'https://promp-tesseract.app'),
    301,
  );
}
