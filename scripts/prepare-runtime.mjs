import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';

const project = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(process.argv[2] ?? join(project, 'runtime'));
const report = { files: 0, runtimeBytes: 0, compressedBytes: 0 };
async function copyTree(source, destination, accept, compress = false) {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const sourceFile = join(source, entry.name), target = join(destination, entry.name);
    if (entry.isDirectory()) await copyTree(sourceFile, target, accept, compress);
    else if (accept(entry.name)) {
      await mkdir(dirname(target), { recursive: true }); await copyFile(sourceFile, target);
      const bytes = await readFile(target); report.files++; report.runtimeBytes += bytes.length;
      if (compress && /\.(?:html|js|css|svg)$/.test(entry.name)) {
        for (const [extension, compressed] of [['br', brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } })], ['gz', gzipSync(bytes, { level: 9 })]]) {
          if (compressed.length < bytes.length) { await writeFile(`${target}.${extension}`, compressed); report.compressedBytes += compressed.length; }
        }
      }
    }
  }
}
await mkdir(output, { recursive: true });
// Output is deliberately append-free: refuse a reused directory instead of deleting user files.
if ((await readdir(output)).length) throw new Error('运行目录必须为空，请指定新的输出目录');
for (const name of ['core', 'protocol', 'server']) {
  const destination = join(output, 'packages', name);
  await mkdir(destination, { recursive: true });
  await copyFile(join(project, 'packages', name, 'package.json'), join(destination, 'package.json'));
  await copyTree(join(project, 'packages', name, 'dist'), join(destination, 'dist'), file => file.endsWith('.js'));
}
await copyTree(join(project, 'packages/client/dist'), join(output, 'packages/client/dist'), file => !/\.(?:map|br|gz|md)$/.test(file), true);
console.log(JSON.stringify({ output: relative(project, output), ...report }));
