"""Construit _site/ : les pages de site/ + tous les patchs de patchs/ + patchs.json (la liste que lit le patcheur).

Nom attendu d'un patch : « Boundless Black 2 v1.0.9 - Traduction FR (RC3).bps »
  -> version du hack v1.0.9, version du patch RC3. Les empreintes (CRC32) sont lues dans le patch lui-même.
Lancé automatiquement par GitHub à chaque envoi ; en local : python outils/generer_site.py"""
import hashlib, json, re, shutil, struct, sys, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAME = re.compile(r'v(\d+(?:\.\d+)+).*\((.+)\)\.bps$', re.I)


def rank(label):
    """Ordre des versions : bêta < RC < finale ; puis le numéro."""
    s = label.lower().replace('ê', 'e')
    n = [int(x) for x in re.findall(r'\d+', s)] or [0]
    kind = 0 if 'beta' in s else 1 if re.search(r'\brc', s) else 2
    return (kind, n)


def main():
    out = ROOT / '_site'
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(ROOT / 'site', out)
    (out / 'patchs').mkdir()
    patches, bad = [], []
    for f in sorted((ROOT / 'patchs').glob('*.bps')):
        m = NAME.search(f.name)
        b = f.read_bytes()
        if not m or b[:4] != b'BPS1' or zlib.crc32(b[:-4]) != struct.unpack('<I', b[-4:])[0]:
            bad.append(f.name); continue
        src, tgt = struct.unpack('<II', b[-12:-4])
        patches.append({'fichier': f.name, 'hack': 'v' + m.group(1), 'version': m.group(2).strip(),
                        'crc_rom_anglaise': '%08X' % src, 'crc_rom_fr': '%08X' % tgt,
                        'taille': len(b), 'sha256': hashlib.sha256(b).hexdigest()})
        shutil.copy2(f, out / 'patchs' / f.name)
    if bad:
        sys.exit('Patchs ignorés (nom ou fichier invalide) : ' + ', '.join(bad) +
                 '\nNom attendu : « Boundless Black 2 v1.0.9 - Traduction FR (RC3).bps »')
    hack_key = lambda p: [int(x) for x in p['hack'][1:].split('.')]
    patches.sort(key=lambda p: (hack_key(p), rank(p['version'])), reverse=True)
    for p in patches:  # la plus récente de chaque version du hack est recommandée
        p['recommande'] = p is next(q for q in patches if q['crc_rom_anglaise'] == p['crc_rom_anglaise'])
    (out / 'patchs' / 'patchs.json').write_text(json.dumps(patches, ensure_ascii=False, indent=1), encoding='utf-8')
    (out / '.nojekyll').write_text('')
    for p in patches:
        print('%-8s %-8s ROM %s -> FR %s%s' % (p['hack'], p['version'], p['crc_rom_anglaise'], p['crc_rom_fr'],
                                              '  (recommandé)' if p['recommande'] else ''))
    assert patches, 'aucun patch dans patchs/'


if __name__ == '__main__':
    main()
