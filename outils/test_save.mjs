// Test du convertisseur de sauvegarde : node outils/test_save.mjs <sauvegarde.sav> <code langue>
// Ne modifie jamais le fichier donné. Vérifie : sommes de contrôle valides après conversion, 2e passage sans effet.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SAVE = require('../site/save.js');
const [file, code] = process.argv.slice(2);
const names = JSON.parse(readFileSync(new URL('../noms/' + code + '.json', import.meta.url), 'utf8'));
const orig = new Uint8Array(readFileSync(file));
const r = SAVE.convert(orig, names);
console.log(r.changed, 'Pokémon renommés ; ex.', r.log.slice(0, 5).join(' | '));
// toutes les copies et tous les blocs doivent rester valides
const { crc16, u16 } = SAVE;
for (const base of [0, 0xC5000]) {
  const tbl = base + 0x36200;
  if (u16(r.data, base + 0x362C2) !== crc16(r.data, tbl, 0xB4)) throw new Error('table invalide, copie 0x' + base.toString(16));
  const blocks = [...Array(24)].map((_, i) => [1 + i, 0x400 + i * 0x1000, 0xFF0]).concat([[26, 0x18E00, 0x534]]);
  for (const [idx, off, ln] of blocks) {
    const o = base + off, c = u16(r.data, o + ln + 2);
    if (c !== crc16(r.data, o, ln) || c !== u16(r.data, tbl + 2 * idx)) throw new Error('bloc ' + idx + ' invalide');
  }
}
if (SAVE.convert(r.data, names).changed !== 0) throw new Error('le 2e passage change encore des noms');
console.log('OK : sommes de contrôle valides dans les 2 copies, 2e passage sans effet');
