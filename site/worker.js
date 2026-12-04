// Travail lourd hors de la page : identification de la ROM (CRC32) puis application du patch.
importScripts('bps.js');
let rom = null;

onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'identify') {
      rom = new Uint8Array(m.buffer);
      const crc = crc32(rom, (f) => postMessage({ type: 'progress', step: 'identify', f }));
      postMessage({ type: 'identified', crc: hex(crc), size: rom.length });
    } else if (m.type === 'patch') {
      const patch = new Uint8Array(m.patch);
      if (hex(footer(patch).source) !== m.romCrc) throw new Error("Ce patch ne correspond pas à ta ROM.");
      const { out, expected } = applyBPS(rom, patch, (f) => postMessage({ type: 'progress', step: 'apply', f: f * 0.8 }));
      const crc = crc32(out, (f) => postMessage({ type: 'progress', step: 'verify', f: 0.8 + f * 0.2 }));
      if (crc !== expected) throw new Error('La ROM française obtenue est incorrecte (' + hex(crc) + ' au lieu de ' + hex(expected) + ').');
      postMessage({ type: 'done', buffer: out.buffer, crc: hex(crc) }, [out.buffer]);
    }
  } catch (err) {
    const mem = err instanceof RangeError || /memory|allocation/i.test(String(err && err.message));
    postMessage({ type: 'error', message: mem ? "Ton appareil n'a pas assez de mémoire pour une ROM de 512 Mo. Essaie sur un ordinateur." : err.message });
  }
};
