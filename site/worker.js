// Travail lourd hors de la page : identification de la ROM (CRC32) puis application du patch.
// Économe en mémoire (iPhone) : la ROM anglaise est lue par morceaux, jamais en entier,
// et la ROM traduite est écrite dans le stockage du site (OPFS) au lieu d'être recopiée en mémoire.
// Pendant l'identification, la ROM anglaise est aussi recopiée dans l'OPFS : sur téléphone (Chrome Android surtout),
// relire le fichier choisi à des endroits épars est très lent, alors qu'un patch comme l'italien (Flips) en a besoin.
importScripts('bps.js');
let rom = null, copy = null;  // copy : accès direct à la copie OPFS de la ROM anglaise, ou null
const reader = new FileReaderSync();
const read = (file, a, b) => new Uint8Array(reader.readAsArrayBuffer(file.slice(a, b)));

// Source « paresseuse » pour applyBPS : blocs de 16 Ko, les 1024 plus récemment utilisés gardés en cache (16 Mo).
// Petits blocs + LRU : un patch qui recopie des morceaux de partout dans la ROM (patch italien, fait avec Flips)
// lisait 16 Go avec des blocs de 1 Mo, contre 0,6 Go ainsi ; les longues lectures d'un bloc à l'autre vont direct au fichier.
function lazySource(size, readAt) {
  const BLK = 1 << 14, MAX = 1024, cache = new Map();
  return {
    length: size,
    subarray(a, b) {
      const k = Math.floor(a / BLK);
      if (Math.floor((b - 1) / BLK) !== k) return readAt(a, b);
      let blk = cache.get(k);
      if (blk) cache.delete(k);  // remis en dernier : la Map garde l'ordre d'utilisation
      else {
        blk = readAt(k * BLK, Math.min(size, (k + 1) * BLK));
        if (cache.size >= MAX) cache.delete(cache.keys().next().value);
      }
      cache.set(k, blk);
      return blk.subarray(a - k * BLK, b - k * BLK);
    },
  };
}

const SRC = 'rom-anglaise.tmp', FULL = 1 << 29;  // 512 Mo : taille des ROM de Boundless Black 2 et de Noir 2
async function openCopy() {
  try {
    const root = await navigator.storage.getDirectory();
    const h = await (await root.getFileHandle(SRC, { create: true })).createSyncAccessHandle();
    h.truncate(0);
    return h;
  } catch (e) { return null; }  // pas d'OPFS (navigation privée, navigateur ancien) : on lira le fichier choisi
}
async function dropCopy() {
  if (!copy) return;
  try { copy.close(); } catch (e) {}
  copy = null;
  try { await (await navigator.storage.getDirectory()).removeEntry(SRC); } catch (e) {}
}

// Écrit la ROM traduite sur le disque du site et renvoie un File adossé au disque ; sinon (navigation privée,
// navigateur ancien) un File en mémoire.
async function save(out, name) {
  try {
    const root = await navigator.storage.getDirectory();
    try { const old = []; for await (const k of root.keys()) old.push(k); for (const k of old) await root.removeEntry(k); } catch (e) {}
    const fh = await root.getFileHandle(name, { create: true }), h = await fh.createSyncAccessHandle();
    try {
      h.truncate(0);
      for (let s = 0; s < out.length; s += 1 << 24) {
        const part = out.subarray(s, s + (1 << 24));
        if (h.write(part, { at: s }) !== part.length) throw new Error('écriture incomplète');
      }
      h.flush();
    } finally { h.close(); }
    const f = await fh.getFile();
    if (f.size === out.length) return f;
  } catch (e) {}
  return new File([out], name, { type: 'application/octet-stream' });
}

onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'identify') {
      await dropCopy();
      rom = m.file;
      copy = await openCopy();
      // ROM « trimmée » (fin de remplissage 0xFF coupée) : on calcule aussi l'empreinte de la ROM complétée à 512 Mo.
      const total = Math.max(rom.size, FULL), ff = rom.size < FULL ? new Uint8Array(1 << 23).fill(0xFF) : null;
      let c = 0xFFFFFFFF, raw = null;
      for (let s = 0, part; s < total; s += part.length) {
        if (s >= rom.size && raw === null) raw = c;
        part = s < rom.size ? read(rom, s, Math.min(s + (1 << 23), rom.size)) : ff.subarray(0, Math.min(1 << 23, total - s));
        c = crcUpdate(c, part);
        try { if (copy && copy.write(part, { at: s }) !== part.length) throw 0; } catch (e) { await dropCopy(); }  // disque plein…
        postMessage({ type: 'progress', step: 'identify', f: Math.min(1, (s + (1 << 23)) / total) });
      }
      const fin = (x) => hex((x ^ 0xFFFFFFFF) >>> 0);
      postMessage({ type: 'identified', crc: fin(raw === null ? c : raw), crcPad: raw === null ? null : fin(c), size: rom.size });
    } else if (m.type === 'patch') {
      const patch = new Uint8Array(m.patch);
      if (hex(footer(patch).source) !== m.romCrc) throw new Error('E_WRONG_ROM');
      const size = m.padded ? FULL : rom.size;
      const src = copy ? lazySource(size, (a, b) => { const u = new Uint8Array(b - a); if (copy.read(u, { at: a }) !== u.length) throw new Error('E_BAD_RESULT'); return u; })
                       : lazySource(size, (a, b) => { const u = new Uint8Array(b - a).fill(0xFF); if (a < rom.size) u.set(read(rom, a, Math.min(b, rom.size))); return u; });
      let { out, expected } = applyBPS(src, patch, (f) => postMessage({ type: 'progress', step: 'apply', f: f * 0.75 }));
      const crc = crc32(out, (f) => postMessage({ type: 'progress', step: 'verify', f: 0.75 + f * 0.15 }));
      if (crc !== expected) throw Object.assign(new Error('E_BAD_RESULT'), { detail: hex(crc) + ' ≠ ' + hex(expected) });
      postMessage({ type: 'progress', step: 'save', f: 0.95 });
      await dropCopy();  // libère la place avant d'écrire la ROM traduite
      const file = await save(out, m.name);
      out = null;
      postMessage({ type: 'done', file, crc: hex(crc) });
    }
  } catch (err) {
    await dropCopy();
    const mem = err instanceof RangeError || /memory|allocation/i.test(String(err && err.message));
    postMessage({ type: 'error', code: mem ? 'E_MEMORY' : err.message, detail: err.detail || '' });
  }
};
