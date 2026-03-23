import { jsonResponse, errorResponse } from '../lib/cors';
import { Env } from '../index';

export async function uploadImage(req: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  try {
    const data = await req.formData();
    const file = data.get('file') as unknown as File;

    if (!file) {
      return errorResponse('Missing file', 400, cors);
    }

    // Generate a unique filename using UUID
    const id = crypto.randomUUID().replace(/-/g, '');
    const extension = file.type.split('/')[1] || 'jpeg';
    const filename = `${id}.${extension}`;

    // Read the file as an ArrayBuffer
    const buffer = await file.arrayBuffer();

    // Max 10MB safety check
    if (buffer.byteLength > 10 * 1024 * 1024) {
      return errorResponse('File too large', 400, cors);
    }

    // Save directly to the R2 bucket
    await env.gabs_images.put(filename, buffer, {
      httpMetadata: { contentType: file.type }
    });

    // Public URL endpoint directly from R2.dev
    const url = `https://pub-c49cddc104bf41a196a0196bbe2842aa.r2.dev/${filename}`;

    return jsonResponse({ ok: true, id: filename, url }, 200, cors);
  } catch (err: any) {
    console.error('Upload Error:', err);
    return errorResponse(`Failed to upload image: ${err.message}`, 500, cors);
  }
}

export async function getImage(req: Request, env: Env, cors: Record<string, string>, filename: string): Promise<Response> {
  try {
    // Attempt to fetch the object from R2
    const obj = await env.gabs_images.get(filename);

    if (obj === null) {
      return errorResponse('Image not found', 404, cors);
    }

    // The Content-Type we saved in httpMetadata is returned automatically by R2
    const headers = new Headers({
      'Access-Control-Allow-Origin': cors['Access-Control-Allow-Origin'] || '*',
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    obj.writeHttpMetadata(headers);

    // Return the stream directly from R2
    return new Response(obj.body, {
      status: 200,
      headers,
    });
  } catch (err: any) {
    return errorResponse(`Failed to retrieve image: ${err.message}`, 500, cors);
  }
}
