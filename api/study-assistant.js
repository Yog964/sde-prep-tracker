import { processStudyTutorRequest, readJsonBody } from '../server/assistantCore.js';

function sendJson(response, status, data) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(data));
}

async function verifyAuthenticatedUser(request) {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return { required: false, ok: true };
  }

  const authHeader = request.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) {
    return { required: true, ok: false };
  }

  try {
    const verifyRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${match[1]}`,
      },
      signal: AbortSignal.timeout(10000),
    });
    return { required: true, ok: verifyRes.ok };
  } catch {
    return { required: true, ok: false };
  }
}

export default async function handler(request, response) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_STUDY_MODEL || 'gpt-5-mini';

  if (request.method === 'GET') {
    return sendJson(response, 200, { enabled: Boolean(apiKey) });
  }

  if (request.method !== 'POST') {
    return sendJson(response, 405, { error: 'Use POST for study questions.' });
  }

  const authCheck = await verifyAuthenticatedUser(request);
  if (!authCheck.ok) {
    return sendJson(response, 401, { error: 'Sign in to use the AI Study Assistant.' });
  }

  try {
    const body = request.body && typeof request.body === 'object'
      ? request.body
      : await readJsonBody(request);
    const result = await processStudyTutorRequest(body, { apiKey, model });
    return sendJson(response, result.status, result.body);
  } catch (error) {
    return sendJson(response, error.status || (error instanceof SyntaxError ? 400 : 502), {
      error: error.status ? error.message : error instanceof SyntaxError ? 'Invalid JSON request.' : 'The assistant could not complete this request.',
    });
  }
}
