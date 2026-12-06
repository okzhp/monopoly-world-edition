import { createServer } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../packages/server/dist/index.js';

const apiPort = Number(process.env.PORT ?? 4001);
const api = await startServer({ port: apiPort });
const clientRoot = fileURLToPath(new URL('../packages/client/', import.meta.url));
// Tailwind resolves its configuration/content from cwd when Vite is started through its JS API.
process.chdir(clientRoot);
let web;
try {
  const clientPort = 4000;
  const target = `http://127.0.0.1:${api.port}`;
  web = await createServer({
    root: clientRoot,
    configFile: resolve(clientRoot, 'vite.config.ts'),
    server: { port: clientPort, strictPort: true, proxy: { '/socket.io': { target, ws: true }, '/api': { target } } },
  });
  await web.listen(); web.printUrls();
} catch (error) {
  await web?.close(); await api.close(); throw error;
}
console.log(`权威房间服务：http://localhost:${api.port}`);
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => {
  if (stopping) return; stopping = true; await web.close(); await api.close(); process.exit(0);
});
