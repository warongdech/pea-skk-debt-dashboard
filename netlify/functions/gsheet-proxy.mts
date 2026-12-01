import type { Config } from '@netlify/functions';

const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbwAMniw_G4j2DSTxR8mvw2TALYdi4tPtWxtZ412TzmaUBQZQwXruCRLiVCj3KhgFsQB/exec';

async function followAppsScriptRedirect(res: Response): Promise<Response> {
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('location');
    if (loc) {
      return fetch(loc, { method: 'GET', redirect: 'follow' });
    }
  }
  return res;
}

export default async (req: Request) => {
  const reqUrl = new URL(req.url);
  const rawTarget = (reqUrl.searchParams.get('url') || '').trim();
  const target = rawTarget || DEFAULT_APPS_SCRIPT_URL;

  if (!target.startsWith('https://script.google.com/')) {
    return Response.json(
      { error: 'Invalid Apps Script URL (ต้องขึ้นต้นด้วย https://script.google.com/)' },
      { status: 400 }
    );
  }

  try {
    if (req.method === 'GET') {
      const first = await fetch(target, { method: 'GET', redirect: 'manual' });
      const upstream = await followAppsScriptRedirect(first);
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    if (req.method === 'POST') {
      const bodyText = await req.text();
      const first = await fetch(target, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyText,
        redirect: 'manual',
      });
      const upstream = await followAppsScriptRedirect(first);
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
