// Persistência simples e sem dependências: um JSON por sala, gravado de forma atômica.
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(process.env.DATA_DIR ?? 'data', 'rooms');
fs.mkdirSync(DIR, { recursive: true });

const timers = new Map<string, NodeJS.Timeout>();

export function saveSoon(code: string, getData: () => unknown) {
  if (timers.has(code)) return;
  timers.set(code, setTimeout(() => {
    timers.delete(code);
    writeNow(code, getData());
  }, 800));
}

export function writeNow(code: string, data: unknown) {
  const file = path.join(DIR, `${code}.json`);
  const tmp = file + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  } catch (e) {
    console.error('[persistência] falha ao salvar', code, e);
  }
}

export function remove(code: string) {
  const t = timers.get(code);
  if (t) { clearTimeout(t); timers.delete(code); }
  try { fs.unlinkSync(path.join(DIR, `${code}.json`)); } catch { /* já removido */ }
}

export function loadAll<T>(): T[] {
  const out: T[] = [];
  for (const f of fs.readdirSync(DIR)) {
    if (!f.endsWith('.json')) continue;
    try { out.push(JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))); } catch { /* arquivo corrompido: ignora */ }
  }
  return out;
}

export async function flushAll(getAll: () => [string, unknown][]) {
  for (const [code, t] of timers) { clearTimeout(t); timers.delete(code); }
  for (const [code, data] of getAll()) writeNow(code, data);
}
