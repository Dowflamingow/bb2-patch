// Test du moteur du site : node outils/test_bps.mjs <ROM anglaise.nds> <patch.bps> <CRC FR attendu>
import { readFileSync, openSync, readSync, fstatSync } from 'node:fs';
import { createRequire } from 'node:module';
const { crc32, hex, applyBPS, footer } = createRequire(import.meta.url)('../site/bps.js');
const [rom, bps, want] = process.argv.slice(2);
const src = new Uint8Array(readFileSync(rom)), patch = new Uint8Array(readFileSync(bps));
console.log('ROM', hex(crc32(src)), '| patch attend', hex(footer(patch).source));
const t = Date.now();
const { out, expected } = applyBPS(src, patch);
const got = hex(crc32(out));
console.log('FR', got, '| attendu', hex(expected), want ? '| demandé ' + want : '', '|', (Date.now() - t) / 1000, 's');
if (got !== hex(expected) || (want && got !== want)) { console.error('ÉCHEC'); process.exit(1); }
// Même patch avec une source lue par morceaux (comme le site sur téléphone) : résultat identique attendu
const fd = openSync(rom), lazy = { length: fstatSync(fd).size, subarray(a, b) { const u = new Uint8Array(b - a); readSync(fd, u, 0, b - a, a); return u; } };
const t2 = Date.now(), got2 = hex(crc32(applyBPS(lazy, patch).out));
console.log('FR (source par morceaux)', got2, '|', (Date.now() - t2) / 1000, 's');
if (got2 !== got) { console.error('ÉCHEC source par morceaux'); process.exit(1); }
console.log('OK');
