// Convertisseur de sauvegarde : renomme chaque Pokémon sans surnom (équipe + boîtes) avec le nom d'espèce d'une langue.
// D'après le « Save File Name Converter » de Kyookey (traducteur allemand). Format Gen 5 (Noire 2) : chaque Pokémon est
// déchiffré, son nom remplacé s'il n'a pas de surnom (ni œuf), rechiffré ; les sommes de contrôle sont recalculées.
// Sauvegarde du hack : 1 Mo, deux copies (0 et 0xC5000), table des sommes de contrôle en 0x36200.
const SAVE = (() => {
  const ORDERS = ['ABCD', 'ABDC', 'ACBD', 'ACDB', 'ADBC', 'ADCB', 'BACD', 'BADC', 'BCAD', 'BCDA', 'BDAC', 'BDCA',
    'CABD', 'CADB', 'CBAD', 'CBDA', 'CDAB', 'CDBA', 'DABC', 'DACB', 'DBAC', 'DBCA', 'DCAB', 'DCBA'];
  const crc16 = (a, o, n) => {
    let c = 0xFFFF;
    for (let i = 0; i < n; i++) { c ^= a[o + i] << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; }
    return c;
  };
  const u16 = (a, o) => a[o] | (a[o + 1] << 8);
  const u32 = (a, o) => (a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0;
  const w16 = (a, o, v) => { a[o] = v & 0xFF; a[o + 1] = (v >> 8) & 0xFF; };
  const xorStream = (a, seed) => {
    const out = a.slice(); let r = seed >>> 0;
    for (let i = 0; i < out.length; i += 2) { r = (Math.imul(r, 0x41C64E6D) + 0x6073) >>> 0; w16(out, i, u16(out, i) ^ (r >>> 16)); }
    return out;
  };
  const checksum = (d) => { let s = 0; for (let i = 8; i < 136; i += 2) s = (s + u16(d, i)) & 0xFFFF; return s; };
  const order = (pid) => ORDERS[((pid >>> 13) & 31) % 24];
  function decrypt(raw) {
    const pid = u32(raw, 0), body = xorStream(raw.slice(8, 136), u16(raw, 6)), o = order(pid), out = new Uint8Array(raw.length);
    out.set(raw.slice(0, 8), 0);
    for (let i = 0; i < 4; i++) out.set(body.slice(i * 32, i * 32 + 32), 8 + 'ABCD'.indexOf(o[i]) * 32);
    if (raw.length > 136) out.set(xorStream(raw.slice(136), pid), 136);
    return out;
  }
  function encrypt(dec) {
    const d = dec.slice(), pid = u32(d, 0), o = order(pid), body = new Uint8Array(128), out = new Uint8Array(d.length);
    w16(d, 6, checksum(d));
    for (let i = 0; i < 4; i++) { const b = 'ABCD'.indexOf(o[i]); body.set(d.slice(8 + b * 32, 8 + b * 32 + 32), i * 32); }
    out.set(d.slice(0, 8), 0); out.set(xorStream(body, u16(d, 6)), 8);
    if (d.length > 136) out.set(xorStream(d.slice(136), pid), 136);
    return out;
  }
  const getName = (d) => { let s = ''; for (let i = 0; i < 11; i++) { const c = u16(d, 0x48 + i * 2); if (c === 0xFFFF) break; s += String.fromCharCode(c); } return s; };
  function setName(d, name) {
    const w = [...name.slice(0, 10)].map((c) => c.charCodeAt(0));
    w.push(0xFFFF); while (w.length < 11) w.push(0); w[10] = 0xFFFF;
    for (let i = 0; i < 11; i++) w16(d, 0x48 + i * 2, w[i]);
  }
  const TABLE = 0x36200, TABLE_LEN = 0xB4, TABLE_CRC = 0x362C2, COPIES = [0, 0xC5000];
  // [n° dans la table, début, longueur, nombre de Pokémon, taille d'un Pokémon, décalage] : 24 boîtes puis l'équipe
  const BLOCKS = [];
  for (let i = 0; i < 24; i++) BLOCKS.push([1 + i, 0x400 + i * 0x1000, 0xFF0, 30, 136, 0]);
  BLOCKS.push([26, 0x18E00, 0x534, 6, 220, 8]);

  // Renvoie { data, log, changed } ; lève Error('E_SAVE_FORMAT') si ce n'est pas une sauvegarde du hack
  function convert(input, names) {
    const s = new Uint8Array(input), log = [];
    let copies = 0;
    for (const base of COPIES) {  // chaque copie valide est convertie, qu'elle soit identique à l'autre ou non
      const tbl = base + TABLE;
      if (s.length < tbl + TABLE_LEN + 4 || u16(s, base + TABLE_CRC) !== crc16(s, tbl, TABLE_LEN)) continue;
      copies++;
      for (const [idx, off, ln, n, size, start] of BLOCKS) {
        const o = base + off, stored = u16(s, o + ln + 2);
        if (stored !== crc16(s, o, ln) || u16(s, tbl + 2 * idx) !== stored) continue;
        for (let k = 0; k < n; k++) {
          const p = o + start + k * size, raw = s.slice(p, p + size);
          if (raw.every((x) => x === 0)) continue;
          const d = decrypt(raw);
          if (checksum(d) !== u16(d, 6)) continue;
          const sp = u16(d, 8), flags = u32(d, 0x38);
          if (sp === 0 || (flags >>> 30) & 1 || flags >>> 31) continue;  // vide, œuf, surnom
          const neu = names[sp], old = getName(d);
          if (!neu || old === neu) continue;  // espèce sans nom dans la liste : on ne touche pas
          if (copies === 1) log.push(old + ' → ' + neu);
          setName(d, neu); s.set(encrypt(d), p);
        }
        const c = crc16(s, o, ln); w16(s, o + ln + 2, c); w16(s, tbl + 2 * idx, c);
      }
      w16(s, base + TABLE_CRC, crc16(s, tbl, TABLE_LEN));
    }
    if (!copies) throw new Error('E_SAVE_FORMAT');
    return { data: s, log, changed: log.length };
  }
  return { convert, decrypt, getName, crc16, u16 };
})();

if (typeof module !== 'undefined') module.exports = SAVE;
