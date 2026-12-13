"""Construit _site/ : une page par langue à partir d'un seul modèle, tous les patchs et la liste patchs.json.

- site/patcheur.html et site/guide.html sont les modèles communs à toutes les langues : {{cle}} y est remplacé par le
  texte de langues/<code>.json (le français sert de base : une clé absente d'une langue reprend le texte français).
  Un bloc <!--si:cle--> ... <!--fin:cle--> disparaît quand le texte de cette clé est vide.
- patchs/<code>/ contient les patchs de chaque langue, nommés « Boundless Black 2 v1.0.9 - <Langue> (RC3).bps »
  -> version du hack v1.0.9, version du patch RC3. Les empreintes (CRC32) sont lues dans le patch lui-même.
Lancé automatiquement par GitHub à chaque envoi ; en local : python outils/generer_site.py"""
import hashlib, html, json, re, shutil, struct, sys, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAME = re.compile(r'v(\d+(?:\.\d+)+).*\((.+)\)\.bps$', re.I)
ASSETS = ['bps.js', 'worker.js', 'save.js', 'logo.gif']
CONVERTISSEUR_ACTIF = False  # True pour réafficher « Convertir ma sauvegarde » sur les pages de langue


def rank(label):
    """Ordre des versions : bêta < RC < finale ; puis le numéro."""
    s = label.lower().replace('ê', 'e')
    n = [int(x) for x in re.findall(r'\d+', s)] or [0]
    kind = 0 if 'beta' in s else 1 if re.search(r'\brc', s) else 2
    return (kind, n)


def read_patches(code, nom, out):
    patches, bad = [], []
    (out / 'patchs' / code).mkdir(parents=True)
    files = {}  # nom -> octets ; « x.bps.part01, part02… » (gros patchs envoyés en morceaux par l'admin) sont recollés
    for f in sorted((ROOT / 'patchs' / code).glob('*.bps*')):
        name = re.sub(r'\.part\d+$', '', f.name)
        if name.endswith('.bps'): files[name] = files.get(name, b'') + f.read_bytes()
    for name, b in files.items():
        f = Path(name)
        m = NAME.search(f.name)
        if not m or b[:4] != b'BPS1' or zlib.crc32(b[:-4]) != struct.unpack('<I', b[-4:])[0]:
            bad.append(code + '/' + f.name); continue
        src, tgt = struct.unpack('<II', b[-12:-4])
        patches.append({'langue': code, 'langue_nom': nom, 'fichier': code + '/' + f.name, 'hack': 'v' + m.group(1),
                        'version': m.group(2).strip(), 'crc_rom_anglaise': '%08X' % src, 'crc_rom_traduite': '%08X' % tgt,
                        'taille': len(b), 'sha256': hashlib.sha256(b).hexdigest()})
        (out / 'patchs' / code / f.name).write_bytes(b)
    hack_key = lambda p: [int(x) for x in p['hack'][1:].split('.')]
    patches.sort(key=lambda p: (hack_key(p), rank(p['version'])), reverse=True)
    for p in patches:  # la plus récente de chaque version du hack est recommandée
        p['recommande'] = p is next(q for q in patches if q['crc_rom_anglaise'] == p['crc_rom_anglaise'])
    return patches, bad


def render(template, t, variables):
    """Remplit un modèle : blocs conditionnels, {{cle}} (HTML), {{cle|js}} (chaîne JSON), puis {variable}."""
    def block(m):
        return m.group(2) if t.get(m.group(1)) else ''
    s = re.sub(r'<!--si:(\w+)-->(.*?)<!--fin:\1-->', block, template, flags=re.S)

    def key(m):
        if m.group(1) not in t:
            sys.exit('Clé de traduction inconnue : ' + m.group(1))
        v = t[m.group(1)]
        return json.dumps(v, ensure_ascii=False).replace('</', '<\\/') if m.group(2) else str(v)
    s = re.sub(r'\{\{(\w+)(\|js)?\}\}', key, s)
    return re.sub(r'\{(\w+)\}', lambda m: str(variables.get(m.group(1), m.group(0))), s)


def main():
    out = ROOT / '_site'
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    for a in ASSETS:
        shutil.copy2(ROOT / 'site' / a, out / a)
    shutil.copytree(ROOT / 'noms', out / 'noms')  # noms d'espèces par langue, pour le convertisseur de sauvegarde
    base = json.loads((ROOT / 'langues' / 'fr.json').read_text(encoding='utf-8'))
    tpl = {n: (ROOT / 'site' / n).read_text(encoding='utf-8') for n in ('patcheur.html', 'guide.html')}
    langs, all_patches, bad = [], [], []
    codes = ['fr'] + sorted(p.stem for p in (ROOT / 'langues').glob('*.json') if p.stem != 'fr')
    for code in codes:
        own = json.loads((ROOT / 'langues' / (code + '.json')).read_text(encoding='utf-8'))
        missing = [k for k in base if k not in own]
        if missing and code != 'fr':
            print('[%s] textes repris du français : %s' % (code, ', '.join(missing)))
        t = {**base, **own, 'js': {**base['js'], **own.get('js', {})}, 'err': {**base['err'], **own.get('err', {})}}
        patches, b = read_patches(code, t['nom'], out)
        bad += b
        all_patches += patches
        langs.append({'code': code, 'nom': t['nom']})
        if not patches:
            print('[%s] aucun patch : page non publiée' % code); continue
        last = patches[0]
        # convertisseur si la liste de noms existe ; coupé tant que Kyookey signale des sauvegardes abîmées (2026-12-04)
        t['conv'] = 'oui' if CONVERTISSEUR_ACTIF and (ROOT / 'noms' / (code + '.json')).exists() else ''
        # onglet Versions et onglet Vérifier : générés depuis la liste des patchs
        # (une version peut avoir plusieurs patchs, un par ROM de départ : « … from JP Black 2 (v0.14).bps »)
        seen = set()
        t['versions_liste'] = ''.join('<div><b>%s</b><span>%s</span></div>' % (
            html.escape(p['version']), t['journal'].get(p['version']) or t['version_defaut'].replace('{hack}', p['hack']))
            for p in patches if not ((p['hack'], p['version']) in seen or seen.add((p['hack'], p['version']))))
        group = [p for p in patches if (p['hack'], p['version']) == (last['hack'], last['version'])]
        src_name = lambda p: (re.search(r' from (.+?) \(', p['fichier']) or [None, None])[1]
        row = lambda label, v: '<div class="hash"><span>%s</span><code>%s</code><button type="button" data-c="%s">%s</button></div>' % (
            label, v, v, t['c_copier'])
        t['verifier_liste'] = ''.join(
            [row(t['c_src'].replace('{rom}', html.escape(src_name(p))) if src_name(p) else t['c_en'], p['crc_rom_anglaise']) for p in group]
            + [row(t['c_tr'], c) for c in dict.fromkeys(p['crc_rom_traduite'] for p in group)]
            + [row(t['c_sha'] + (' · ' + html.escape(src_name(p)) if src_name(p) else ''), p['sha256']) for p in group])
        t['js'] = json.dumps({**t['js'], 'err': t['err']}, ensure_ascii=False).replace('</', '<\\/')
        variables = {'code': code, 'CODE': code.upper(), 'latest': last['version'], 'hack': last['hack'],
                     'crc_en': last['crc_rom_anglaise'], 'crc_tr': last['crc_rom_traduite'], 'sha': last['sha256'],
                     'discord': t['discord'], 'salon': t['salon']}
        d = out / code
        d.mkdir()
        (d / 'index.html').write_text(render(tpl['patcheur.html'], t, variables), encoding='utf-8')
        (d / 'guide.html').write_text(render(tpl['guide.html'], t, variables), encoding='utf-8')
        for p in patches:
            print('%-3s %-8s %-8s ROM %s -> %s%s' % (code, p['hack'], p['version'], p['crc_rom_anglaise'],
                                                    p['crc_rom_traduite'], '  (recommandé)' if p['recommande'] else ''))
    if bad:
        sys.exit('Patchs refusés (nom ou fichier invalide) : ' + ', '.join(bad) +
                 '\nNom attendu : « Boundless Black 2 v1.0.9 - Deutsch (v0.15).bps »')
    assert all_patches, 'aucun patch dans patchs/'
    published = [l for l in langs if any(p['langue'] == l['code'] for p in all_patches)]
    (out / 'patchs' / 'patchs.json').write_text(json.dumps(all_patches, ensure_ascii=False, indent=1), encoding='utf-8')
    (out / 'langues.json').write_text(json.dumps(langs, ensure_ascii=False), encoding='utf-8')
    (out / 'index.html').write_text((ROOT / 'site' / 'accueil.html').read_text(encoding='utf-8')
                                    .replace('{{langues|js}}', json.dumps(published, ensure_ascii=False)), encoding='utf-8')
    (out / 'admin').mkdir()
    shutil.copy2(ROOT / 'site' / 'admin.html', out / 'admin' / 'index.html')
    if (ROOT / 'admin' / 'cle.json').exists():
        shutil.copy2(ROOT / 'admin' / 'cle.json', out / 'admin' / 'cle.json')
    (out / '.nojekyll').write_text('')


if __name__ == '__main__':
    main()
