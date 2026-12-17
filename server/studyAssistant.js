import { loadEnv } from 'vite';
import { processStudyTutorRequest, readJsonBody } from './assistantCore.js';

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

function isLocal(request) {
  const host = request.headers.host || '';
  const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
  if (!loopback.test(host) || !/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(request.socket.remoteAddress || '')) return false;
  const origin = request.headers.origin;
  return !origin || origin === 'http://' + host || origin === 'https://' + host;
}

export function studyAssistantPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), 'OPENAI_');
  const apiKey = process.env.OPENAI_API_KEY || env.OPENAI_API_KEY;
  const model = process.env.OPENAI_STUDY_MODEL || env.OPENAI_STUDY_MODEL || 'gpt-5-mini';

  function install(server) {
    server.middlewares.use('/api/study-assistant', async (request, response) => {
      if (!isLocal(request)) return json(response, 403, { error: 'The local assistant is available on localhost.' });
      if (request.method === 'GET') return json(response, 200, { enabled: Boolean(apiKey) });
      if (request.method !== 'POST') return json(response, 405, { error: 'Use POST for study questions.' });
      if (!request.headers['content-type']?.startsWith('application/json')) {
        return json(response, 415, { error: 'Expected a JSON request.' });
      }

      try {
        const body = await readJsonBody(request);
        const result = await processStudyTutorRequest(body, { apiKey, model });
        return json(response, result.status, result.body);
      } catch (error) {
        if (!response.writableEnded) {
          json(response, error.status || (error instanceof SyntaxError ? 400 : 502), {
            error: error.status ? error.message : error instanceof SyntaxError ? 'Invalid JSON request.' : 'The assistant could not complete this request.',
          });
        }
      }
    });
  }

  return { name: 'study-assistant', configureServer: install, configurePreviewServer: install };
}
