import type { Config, Context } from '@netlify/functions';

export default async (_req: Request, context: Context) => {
  context.cookies.delete('pea_skk_session');
  return Response.json({ ok: true });
};

export const config: Config = {
  path: '/api/auth/logout',
  method: ['POST'],
};
