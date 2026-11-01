// Local HTTPS website fixture that runs the real Next route and real signing.
require('../../dashboard/tests/security-fixture.cjs');
const https = require('node:https'), fs = require('node:fs');
const { POST } = require('../../dashboard/app/api/status/lookup/route.ts');
const server = https.createServer({cert: fs.readFileSync(process.env.FIXTURE_CERT), key: fs.readFileSync(process.env.FIXTURE_KEY)}, async (incoming, outgoing) => {
  try {
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const request = new Request(`https://127.0.0.1:${process.env.FIXTURE_PORT}${incoming.url}`, {
      method: incoming.method, headers: incoming.headers, body: Buffer.concat(chunks),
    });
    const result = await POST(request);
    outgoing.writeHead(result.status, Object.fromEntries(result.headers));
    outgoing.end(Buffer.from(await result.arrayBuffer()));
  } catch { outgoing.writeHead(500); outgoing.end('{}'); }
});
server.listen(Number(process.env.FIXTURE_PORT), '127.0.0.1', () => console.log('ready'));
