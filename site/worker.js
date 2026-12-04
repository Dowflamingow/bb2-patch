// Travail lourd hors de la page : identification de la ROM (CRC32) puis application du patch.
// Économe en mémoire (iPhone) : la ROM anglaise est lue par morceaux depuis le fichier, jamais en entier,
// et la ROM française est écrite dans le stockage du site (OPFS) au lieu d'être recopiée en mémoire.
importScripts('bps.js');
let rom = null;
const reader = new FileReaderSync();
const read = (file, a, b) => new Uint8Array(reader.readAsArrayBuffer(file.slice(a, b)));

// Source « paresseuse » pour applyBPS : blocs de 1 Mo, les 16 derniers gardés en cache
function fileSource(file) {
  const BLK = 1 << 20, cache = new Map();
  return {
    length: file.size,
    subarray(a, b) {
      const k = Math.floor(a / BLK);
      if (Math.floor((b - 1) / BLK) !== k) return read(file, a, b);
      let blk = cache.get(k);
      if (!blk) {
        blk = read(file, k * BLK, Math.min(file.size, (k + 1) * BLK));
        if (cache.size >= 16) cache.delete(cache.keys().next().value);
        cache.set(k, blk);
      }
      return blk.subarray(a - k * BLK, b - k * BLK);
    },
  };
}

// Écrit la ROM française sur le disque du site et renvoie un File adossé au disque ; sinon (navigation privée,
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
      rom = m.file;
      let c = 0xFFFFFFFF;
      for (let s = 0; s < rom.size; s += 1 << 23) {
        c = crcUpdate(c, read(rom, s, s + (1 << 23)));
        postMessage({ type: 'progress', step: 'identify', f: Math.min(1, (s + (1 << 23)) / rom.size) });
      }
      postMessage({ type: 'identified', crc: hex((c ^ 0xFFFFFFFF) >>> 0), size: rom.size });
    } else if (m.type === 'patch') {
      const patch = new Uint8Array(m.patch);
      if (hex(footer(patch).source) !== m.romCrc) throw new Error("Ce patch ne correspond pas à ta ROM.");
      let { out, expected } = applyBPS(fileSource(rom), patch, (f) => postMessage({ type: 'progress', step: 'apply', f: f * 0.75 }));
      const crc = crc32(out, (f) => postMessage({ type: 'progress', step: 'verify', f: 0.75 + f * 0.15 }));
      if (crc !== expected) throw new Error('La ROM française obtenue est incorrecte (' + hex(crc) + ' au lieu de ' + hex(expected) + ').');
      postMessage({ type: 'progress', step: 'save', f: 0.95 });
      const file = await save(out, m.name);
      out = null;
      postMessage({ type: 'done', file, crc: hex(crc) });
    }
  } catch (err) {
    const mem = err instanceof RangeError || /memory|allocation/i.test(String(err && err.message));
    postMessage({ type: 'error', message: mem ? "Ton appareil n'a pas assez de mémoire pour une ROM de 512 Mo. Essaie sur un ordinateur." : err.message });
  }
};
