import type { Config, Context } from '@netlify/functions';
import crypto from 'node:crypto';

const PEA_AUTH_URL = 'https://d1-aed.com/v1/auth/verify';

function signSession(payload: Record<string, unknown>, secret: string): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export default async (req: Request, context: Context) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method Not Allowed' }, { status: 405 });
  }

  const clientId = Netlify.env.get('PEA_AUTH_CLIENT_ID');
  const apiKey = Netlify.env.get('PEA_AUTH_API_KEY');
  const sessionSecret =
    Netlify.env.get('PEA_SESSION_SECRET') || apiKey || 'pea-skk-default-session-secret';

  if (!clientId || !apiKey) {
    return Response.json(
      {
        authen: false,
        error: 'ระบบยังไม่ได้ตั้งค่า PEA_AUTH_CLIENT_ID / PEA_AUTH_API_KEY บน Netlify Environment Variables',
      },
      { status: 503 }
    );
  }

  let body: { username?: unknown; password?: unknown; inspect?: unknown };
  try {
    body = (await req.json()) as { username?: unknown; password?: unknown; inspect?: unknown };
  } catch {
    return Response.json({ authen: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const username = String(body.username ?? '').trim();
  const password = String(body.password ?? '');
  const inspectOnly = body.inspect === true;

  if (!username || !password) {
    return Response.json(
      { authen: false, error: 'กรุณากรอกรหัสพนักงานและรหัสผ่าน' },
      { status: 400 }
    );
  }

  try {
    // Do NOT log password or secrets anywhere
    const upstream = await fetch(PEA_AUTH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Id': clientId,
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ username, password }),
    });

    if (upstream.status !== 200) {
      return Response.json(
        { authen: false, error: 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง' },
        { status: 401 }
      );
    }

    const result = (await upstream.json()) as Record<string, unknown>;

    if (result?.authen !== true) {
      return Response.json(
        {
          authen: false,
          error: 'การยืนยันตัวตนไม่ผ่าน (authen=false)',
          ...(inspectOnly ? { raw: result } : {}),
        },
        { status: 401 }
      );
    }

    const employeeId = String(result.employeeId || username).trim();
    const fullname = String(result.fullname || result.full_name || employeeId).trim();
    const peaCode = String(result.pea_code || '').trim();
    const businessArea = String(result.business_area || '').trim();
    const department = String(result.cost_center_name || '').trim();
    const position = String(result.stell_text_short || '').trim();

    if (!inspectOnly) {
      const now = Math.floor(Date.now() / 1000);
      const exp = now + 60 * 60 * 12; // 12 hours

      const token = signSession(
        { employeeId, fullname, peaCode, businessArea, iat: now, exp },
        sessionSecret
      );
      context.cookies.set({
        name: 'pea_skk_session',
        value: token,
        httpOnly: true,
        secure: req.url.startsWith('https://'),
        sameSite: 'Lax',
        path: '/',
        maxAge: 60 * 60 * 12,
      });
    }

    return Response.json({
      authen: true,
      employeeId,
      fullname,
      peaCode,
      businessArea,
      department,
      position,
      raw: result,
    });
  } catch {
    return Response.json(
      { authen: false, error: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ยืนยันตัวตน (d1-aed.com) ได้' },
      { status: 502 }
    );
  }
};

export const config: Config = {
  path: '/api/auth/verify',
  method: ['POST'],
};
