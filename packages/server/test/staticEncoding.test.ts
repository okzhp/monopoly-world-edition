import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { selectStaticEncoding } from '../dist/staticEncoding.js';

const parent = realpathSync(tmpdir()), directory = mkdtempSync(join(parent, 'monopoly-encoding-'));
try {
  const file = join(directory, 'app.js');
  writeFileSync(file, 'export const ok = true;'); writeFileSync(`${file}.br`, 'br'); writeFileSync(`${file}.gz`, 'gz');
  assert.equal(selectStaticEncoding(file).encoding, null);
  assert.equal(selectStaticEncoding(file, 'gzip, br').encoding, 'br');
  assert.equal(selectStaticEncoding(file, 'br;q=0, gzip;q=0.6').encoding, 'gzip');
  assert.equal(selectStaticEncoding(file, 'br;q=0.5, gzip;q=1').encoding, 'gzip');
  assert.equal(selectStaticEncoding(file, '*;q=0.7, br;q=0').encoding, 'gzip');
  assert.equal(selectStaticEncoding(file, 'br;q=0,gzip;q=0').file, file);
  assert.equal(selectStaticEncoding(join(directory, 'missing.js'), 'br,gzip').encoding, null);
} finally {
  const target = realpathSync(directory);
  if (dirname(target) !== parent || !basename(target).startsWith('monopoly-encoding-')) throw new Error('临时目录校验失败');
  rmSync(target, { recursive: true });
}
console.log('✅ Static encoding: browser preferences, q=0 exclusions and identity fallback');
