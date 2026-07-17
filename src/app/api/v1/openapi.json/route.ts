import { NextResponse } from 'next/server';
import openApiDocument from './openapi.json';

export const dynamic = 'force-static';

/** Static OpenAPI document. This handler intentionally imports no database code. */
export function GET() {
  return NextResponse.json(openApiDocument, {
    headers: {
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  });
}
