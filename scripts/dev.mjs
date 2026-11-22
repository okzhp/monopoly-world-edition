import { createServer } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../packages/server/dist/index.js';
const api = await startServer();
const clientRoot = fileURLToPath(new URL('../packages/client/', import.meta.url));
// Tailwind resolves its configuration/content from cwd when Vite is started through its JS API.
process.chdir(clientRoot);
const web = await createServer({ root: clientRoot, configFile: resolve(clientRoot, 'vite.config.ts') });
await web.listen(); web.printUrls();
console.log(`权威房间服务：http://localhost:${api.port}`);
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => {
  if (stopping) return; stopping = true; await web.close(); await api.close(); process.exit(0);
});
