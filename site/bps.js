// Moteur BPS (format beat) : CRC32 et application d'un patch. Utilisé par worker.js et par outils/test_bps.mjs.
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();

// crc32 par morceaux : renvoie l'état, à finir avec crcEnd ; onStep(fraction) toutes les 16 Mo
function crc32(u8, onStep) {
  let c = 0xFFFFFFFF;
  const STEP = 1 << 24;
  for (let s = 0; s < u8.length; s += STEP) {
    const e = Math.min(u8.length, s + STEP);
    for (let i = s; i < e; i++) c = TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8);
    if (onStep) onStep(e / u8.length);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function footer(patch) {
  const v = new DataView(patch.buffer, patch.byteOffset, patch.byteLength), n = patch.length;
  return { source: v.getUint32(n - 12, true), target: v.getUint32(n - 8, true), patch: v.getUint32(n - 4, true) };
}

function hex(n) { return n.toString(16).toUpperCase().padStart(8, '0'); }

// Applique le patch ; lève une Error en français si quelque chose ne va pas
function applyBPS(src, patch, onStep) {
  if (patch.length < 19 || String.fromCharCode(patch[0], patch[1], patch[2], patch[3]) !== 'BPS1') throw new Error("Ce fichier n'est pas un patch BPS.");
  const f = footer(patch);
  if (crc32(patch.subarray(0, patch.length - 4)) !== f.patch) throw new Error('Le patch est abîmé (téléchargement incomplet ?). Recharge la page et réessaie.');
  let p = 4;
  const rd = () => { let d = 0, s = 1; for (;;) { const x = patch[p++]; d += (x & 0x7f) * s; if (x & 0x80) return d; s *= 128; d += s; } };
  const srcSize = rd(), tgtSize = rd(), meta = rd();
  p += meta;
  if (src.length !== srcSize) throw new Error('Cette ROM n\'a pas la taille attendue par ce patch.');
  const out = new Uint8Array(tgtSize), end = patch.length - 12;
  let o = 0, so = 0, to = 0, next = 0;
  while (p < end) {
    const d = rd(), cmd = d % 4, len = Math.floor(d / 4) + 1;
    if (cmd === 0) { out.set(src.subarray(o, o + len), o); o += len; }
    else if (cmd === 1) { out.set(patch.subarray(p, p + len), o); p += len; o += len; }
    else if (cmd === 2) { const v = rd(); so += (v & 1 ? -1 : 1) * Math.floor(v / 2); out.set(src.subarray(so, so + len), o); so += len; o += len; }
    else { const v = rd(); to += (v & 1 ? -1 : 1) * Math.floor(v / 2); for (let i = 0; i < len; i++) out[o++] = out[to++]; }
    if (onStep && o >= next) { onStep(o / tgtSize); next = o + (1 << 23); }
  }
  if (o !== tgtSize) throw new Error('Le patch est incomplet.');
  return { out, expected: f.target };
}

if (typeof module !== 'undefined') module.exports = { crc32, footer, hex, applyBPS };
