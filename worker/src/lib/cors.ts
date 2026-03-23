import type { Env } from '../index';

// Origens sempre permitidas (adicione mais conforme necessário)
const ALWAYS_ALLOWED = [
  'https://gabs-app.pages.dev',
];

function resolveOrigin(env: Env, request: Request): string {
  const origin = request.headers.get('Origin') || '';
  const frontUrl = (env.FRONT_BASE_URL || '').replace(/\/$/, '');
  const isDev = (env as any).ENVIRONMENT === 'development';

  // Origem configurada via variável de ambiente
  if (frontUrl && origin === frontUrl) return origin;

  // Origens fixas permitidas
  if (ALWAYS_ALLOWED.includes(origin)) return origin;

  // Qualquer subdomínio de pages.dev (previews de PR)
  if (origin.endsWith('.pages.dev')) return origin;

  // Em development: localhost de qualquer porta
  if (isDev && (
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:')
  )) return origin;

  // Fallback: retorna a frontUrl configurada ou a primeira da lista
  return frontUrl || ALWAYS_ALLOWED[0];
}

export function corsHeaders(env: Env, _pathname: string, request: Request): Record<string, string> {
  // Nunca usar wildcard '*' junto com Allow-Credentials: true
  // O navegador bloqueia essa combinação — é inválida pela spec CORS.
  const allowedOrigin = resolveOrigin(env, request);

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Secret, X-Idempotency-Key',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Allow-Credentials': 'true',
    'Vary': 'Origin',
  };
}

export function handleCors(request: Request, env: Env): Response | null {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(env, new URL(request.url).pathname, request),
    });
  }
  return null;
}

export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export function errorResponse(message: string, status = 400, headers: Record<string, string> = {}): Response {
  return jsonResponse({ error: message }, status, headers);
}