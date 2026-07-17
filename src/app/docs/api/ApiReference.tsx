'use client';

import dynamic from 'next/dynamic';
import 'swagger-ui-react/swagger-ui.css';

const SwaggerUI = dynamic(() => import('swagger-ui-react'), { ssr: false });

export function ApiReference() {
  return (
    <SwaggerUI
      url="/api/v1/openapi.json"
      deepLinking
      displayRequestDuration
      docExpansion="list"
      filter
      persistAuthorization
      tryItOutEnabled
      defaultModelsExpandDepth={1}
    />
  );
}
