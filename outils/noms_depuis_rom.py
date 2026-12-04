"""Extrait les noms d'espèces d'une ROM du hack (anglaise ou traduite) pour le convertisseur de sauvegarde.

usage : python outils/noms_depuis_rom.py "<ROM.nds>" <code langue>     -> écrit noms/<code>.json
Les noms sont lus dans a/0/0/2 n° 90 (ceux que le jeu donne à la capture), en codes bruts du jeu (♂/♀ compris).
Il faut ndspy (pip install ndspy)."""
import json, struct, sys
from pathlib import Path
import ndspy.narc, ndspy.rom


def gen5_lines(data):
    """Textes d'un fichier de texte Gen 5 (déchiffrés, sans le 0xFFFF final)."""
    nsec, nent = struct.unpack_from('<HH', data, 0)
    soff = struct.unpack_from('<I', data, 12)[0]
    out = []
    for e in range(nent):
        off, ln, _ = struct.unpack_from('<IHH', data, soff + 4 + 8 * e)
        enc = struct.unpack_from('<%dH' % ln, data, soff + off)
        key, dec = enc[-1] ^ 0xFFFF, [0] * ln
        for i in range(ln - 1, -1, -1):
            dec[i] = enc[i] ^ key
            key = ((key >> 3) | (key << 13)) & 0xFFFF
        out.append(''.join(chr(c) for c in dec if c != 0xFFFF))
    return out


def main():
    rom, code = sys.argv[1], sys.argv[2]
    r = ndspy.rom.NintendoDSRom.fromFile(rom)
    names = gen5_lines(ndspy.narc.NARC(r.getFileByName('a/0/0/2')).files[90])
    assert len(names) > 649 and names[25] == 'Pikachu', 'liste de noms inattendue (ce n\'est pas une ROM du hack ?)'
    out = Path(__file__).resolve().parent.parent / 'noms' / (code + '.json')
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(names, ensure_ascii=False), encoding='utf-8')
    print('%s : %d noms (%s, %s, %s…)' % (out.name, len(names), names[1], names[4], names[7]))


if __name__ == '__main__':
    main()
