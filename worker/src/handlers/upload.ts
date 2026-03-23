import { R2Bucket } from '@cloudflare/workers-types';
import { jsonResponse, errorResponse } from '../lib/cors';
import { generateId } from '../lib/idempotency';

export interface Env {
    BUCKET: R2Bucket;
}

// POST /api/upload
export async function uploadImage(req: Request, env: Env, cors: Record<string, string>): Promise<Response> {
    const contentType = req.headers.get('content-type') || '';
    if (!contentType.includes('image/')) {
        return errorResponse('Only images allowed', 400, cors);
    }

    const blob = await req.blob();
    const id = generateId('img');
    const ext = contentType.split('/')[1] || 'webp';
    const key = `${id}.${ext}`;

    await env.BUCKET.put(key, blob, {
        httpMetadata: { contentType },
    });

    // We return the relative URL that the worker will proxy
    const url = `/images/${key}`;
    return jsonResponse({ ok: true, url }, 200, cors);
}

// GET /images/:key
export async function serveImage(_req: Request, env: Env, key: string): Promise<Response> {
    const object = await env.BUCKET.get(key);

    if (!object) {
        return new Response('Not Found', { status: 404 });
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('etag', object.httpEtag);
    headers.set('Cache-Control', 'public, max-age=31536000'); // 1 year cache

    return new Response(object.body, { headers });
}
