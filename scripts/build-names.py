#!/usr/bin/env python3
# ─────────────────────────────────────────────────────────────────────────────
# Build data/names.json: the English names this package gives to what the
# world save (world0.ksd) holds. The save names things by
# guid; the names live in the GAME CLIENT's data (the dedicated server ships
# no English), so this reads the client install with kfc-parser.
#
#   templates   entity template guid → [the item's English name, group]
#               for everything a player can place (ItemInfo.placedEntity)
#   villagers   template guid → a villager's role (or name, where the game
#               has one), for the NPC_Workshop_* templates
#   materials   voxel material guid → [English name of the block item, kind]
#               (kind: "block" for building blocks, "terrain" otherwise)
#
# Re-run after a game update that adds items, on a machine with the game
# client installed. Needs kfc-parser built from source, with this example:
#
#   git clone https://github.com/Brabb3l/kfc-parser
#   # add crates/cli-legacy/examples/dump_content.rs (see DUMP_CONTENT below)
#   cargo build --release -p cli-legacy --example dump_content
#   cargo build --release -p cli-legacy
#
# USAGE
#   scripts/build-names.py --client DIR --kfc-parser DIR [--out FILE]
#
#   --client      the game's install folder (holds enshrouded.exe and its .kfc)
#   --kfc-parser  kfc-parser's target/release folder
#
# Writes only --out and a temporary folder it removes again.
# ─────────────────────────────────────────────────────────────────────────────
import argparse, json, os, re, shutil, struct, subprocess, sys, tempfile, uuid

HOME = os.path.expanduser('~')
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DUMP_CONTENT = '''// dump_content <game-dir> <file-name> <size> <hash0> <hash1> <hash2> <out>
use kfc::container::KFCReader;
use kfc::guid::ContentHash;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let p = |i: usize| a[i].parse::<u32>().unwrap();
    let reader = KFCReader::new(&a[1], &a[2]).unwrap();
    let mut cur = reader.new_cursor().unwrap();
    let data = cur.read_content(&ContentHash::new(p(3), p(4), p(5), p(6))).unwrap().expect("no such content");
    std::fs::write(&a[7], data).unwrap();
}'''

# A placed thing's group, by its template's name: the first that matches.
GROUPS = [
    ('crafting', r'^Craftingstation_|_Workbench|Furnace|Kiln|Loom|Anvil|Spinning|Tanning|Grinder|Alchemist'),
    ('storage', r'Storage|Chest|Wardrobe|Cupboard|Shelf'),
    ('bed', r'Bed(?!_Table)|Mattress|Hammock'),
    ('light', r'Lantern|Candle|Torch|Light|Brazier|Lamp|Chandelier|Fire_?[Pp]it|Campfire'),
    ('plant', r'Seedling|Plant_Growth|Sapling|Flower_?[Bb]ed|Seedbed'),
    ('animal', r'Animal|Feeder|Pet_'),
]


def fnv(data: bytes) -> int:
    h = 0x811C9DC5
    for b in data:
        h = ((h ^ b) * 0x1000193) & 0xFFFFFFFF
    return h


def run(*cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--client', required=True)
    ap.add_argument('--kfc-parser', required=True)
    ap.add_argument('--out', default=os.path.join(REPO, 'data/names.json'))
    args = ap.parse_args()

    parser = os.path.join(args.kfc_parser, 'kfc-parser')
    dumper = os.path.join(args.kfc_parser, 'examples/dump_content')
    for tool in (parser, dumper):
        if not os.access(tool, os.X_OK):
            sys.exit(f'missing {tool}: build kfc-parser as this script\'s header says')

    work = tempfile.mkdtemp(prefix='enshrouded-names-')
    try:
        # kfc-parser keeps reflection_data.json beside its binary: give it its own copy.
        tool = os.path.join(work, 'kfc-parser')
        shutil.copy(parser, tool)
        run(tool, 'extract-types', '-g', args.client)
        res = os.path.join(work, 'res')
        run(tool, '-t', '16', 'unpack', '-g', args.client, '-o', res, '-f',
            'tkeen::LocaTagCollectionResource,tkeen::ItemInfo,tkeen::ecs::TemplateResource')

        # English strings: a content blob of 24-byte rows (id, relative text offset, length, ...).
        loca_desc = json.load(open(os.path.join(res, 'LocaTagCollectionResource', os.listdir(os.path.join(res, 'LocaTagCollectionResource'))[0])))
        en = next(l['data']['hash'] for l in loca_desc['languages'] if l['language'] == 'En_Us')
        blob_path = os.path.join(work, 'loca.bin')
        run(dumper, args.client, 'enshrouded', str(en['size']), str(en['hash0']), str(en['hash1']), str(en['hash2']), blob_path)
        blob = open(blob_path, 'rb').read()
        rel, count = struct.unpack_from('<II', blob, 0)
        loca = {}
        for i in range(count):
            p = rel + i * 24
            tid, off, ln = struct.unpack_from('<III', blob, p)
            loca[tid] = blob[p + 4 + off:p + 4 + off + ln].decode('utf-8', 'replace')
        text = lambda guid: guid and loca.get(fnv(uuid.UUID(guid).bytes_le))
        plain = lambda s: re.sub(r'<[^>]+>', '', s).strip() if s else s

        template_names = {}
        npc_names = {}
        tdir = os.path.join(res, 'TemplateResource')
        for f in os.listdir(tdir):
            body = open(os.path.join(tdir, f), encoding='utf-8').read()
            m = re.search(r'"name":\s*"([^"]*)"', body[:600])
            guid = f.split('_')[0]
            template_names[guid] = m.group(1) if m else ''
            if template_names[guid].startswith('NPC_Workshop_'):
                tag = re.search(r'"locaTag":\s*"([0-9a-f-]{36})"', body)
                npc_names[guid] = plain(text(tag.group(1))) if tag else None

        templates, materials = {}, {}
        idir = os.path.join(res, 'ItemInfo')
        for f in os.listdir(idir):
            item = json.load(open(os.path.join(idir, f), encoding='utf-8'))
            name = plain(text(item.get('name')))
            if not name:
                continue
            body = json.dumps(item)
            for g in re.findall(r'"placedEntity": "([0-9a-f-]{36})"', body):
                tname = template_names.get(g, '')
                group = next((k for k, rx in GROUPS if re.search(rx, tname)), 'decoration')
                templates.setdefault(g, [name, group])
            for g in re.findall(r'"placeVoxelMaterial": "([0-9a-f-]{36})"', body):
                materials.setdefault(g, [name, 'block' if item.get('category') == 'BuildTools' and 'Block' in name else 'terrain'])

        villagers = {}
        for g, n in npc_names.items():
            role = template_names[g].removeprefix('NPC_Workshop_')
            role = re.sub(r'_?(0?1|8k_?Version\d+)$', '', role)
            role = re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', role).replace('_', ' ')
            role = re.sub(r'\bAssistant\b', 'assistant', role).strip()
            role = re.sub(r'(\w) assistant$', r"\1's assistant", role[0].upper() + role[1:])
            villagers[g] = f'{n}, {role.lower() if n else role}' if n and n not in role else role
    finally:
        shutil.rmtree(work, ignore_errors=True)

    out = {'templates': dict(sorted(templates.items())), 'villagers': dict(sorted(villagers.items())), 'materials': dict(sorted(materials.items()))}
    with open(args.out, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
        fh.write('\n')
    print(f'{args.out}: {len(templates)} placeables, {len(villagers)} villagers, {len(materials)} materials')


if __name__ == '__main__':
    main()
