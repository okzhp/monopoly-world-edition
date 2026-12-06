import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Bundle TypeScript imports the same way as the client and DOM tests: Node's
// type stripping alone cannot resolve a source .ts module imported with .js.
for (const name of ['LocalAI.test.ts', 'UI_Review_Fixes.test.ts', 'reverify_phase3.ts', 'Phase4_Client.test.ts', 'reverify_phase4.ts']) {
  const output = new URL(`./.generated-${name}.mjs`, import.meta.url);
  try {
    await build({
      entryPoints: [fileURLToPath(new URL(name, import.meta.url))], outfile: fileURLToPath(output),
      bundle: true, packages: 'external', platform: 'node', format: 'esm', logLevel: 'silent',
    });
    const result = spawnSync(process.execPath, [fileURLToPath(output)], { stdio: 'inherit', windowsHide: true });
    if (result.error) throw result.error;
    if (result.status !== 0) { process.exitCode = result.status ?? 1; break; }
  } finally { await unlink(output).catch(() => {}); }
}
