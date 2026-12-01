import type { Config } from '@netlify/functions';

const ALLOWED_PREFIX = 'https://script.google.com/macros/s/';

export default async (req: Request) => {
  const reqUrl = new URL(req.url);
  const target = reqUrl.searchParams.get('url') || '';

  if (!target.startsWith(ALLOWED_PREFIX)) {
    return Response.json(
      { error: 'Invalid Apps Script URL (must start with https://script.google.com/macros/s/)' },
      { status: 400 }
    );
  }

  try {
    if (req.method === 'GET') {
      const upstream = await fetch(target, {
        method: 'GET',
        redirect: 'follow',
      });
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    if (req.method === 'POST') {
      const bodyText = await req.text();
      const upstream = await fetch(target, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyText,
        redirect: 'follow',
      });
      const text = await upstream.text();
      return new Response(text || JSON.stringify({ ok: upstream.ok }), {
        status: upstream.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    return Response.json({ error: 'Method Not Allowed' }, { status: 405 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Proxy fetch to Google Apps Script failed' },
      { status: 502 }
    );
  }
};

export const config: Config = {
  path: '/api/gsheet-proxy',
  method: ['GET', 'POST'],
};
