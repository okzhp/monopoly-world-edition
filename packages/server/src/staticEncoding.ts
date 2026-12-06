import { existsSync } from 'node:fs';

export function selectStaticEncoding(file: string, acceptEncoding = '') {
  const qualities = new Map<string, number>();
  for (const token of acceptEncoding.split(',')) {
    const [name, ...params] = token.trim().toLowerCase().split(';');
    const raw = params.map(p => p.trim()).find(p => p.startsWith('q='));
    const quality = raw ? Number(raw.slice(2)) : 1;
    if (name) qualities.set(name, Number.isFinite(quality) && quality >= 0 && quality <= 1 ? quality : 0);
  }
  const candidates = ['br', 'gzip'].map(encoding => ({ encoding, quality: qualities.get(encoding) ?? qualities.get('*') ?? 0 }));
  candidates.sort((a, b) => b.quality - a.quality);
  for (const option of candidates) {
    const candidate = `${file}.${option.encoding === 'br' ? 'br' : 'gz'}`;
    if (option.quality > 0 && existsSync(candidate)) return { file: candidate, encoding: option.encoding };
  }
  return { file, encoding: null };
}
