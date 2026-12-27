"""Shared release cutoff for preview imports, localization and staged cleanup."""
import json
import re
import shutil

SNAPSHOT_VERSION = re.compile(r'(\d+)\.(\d+)\.(\d+)(?:\+(\d+))?')


def series(version):
    if not (re.fullmatch(r'\d+\.\d+', version) or SNAPSHOT_VERSION.fullmatch(version)):
        raise ValueError(f'Invalid game version: {version}')
    return tuple(map(int, version.split('.')[:2]))


def released_version(meta):
    # Resource revisions and preview batch numbers never advance the game series.
    return meta.get('provenance', {}).get('gameVersion') or meta['live']


def eligible_versions(available, live, local=None):
    cutoff = max(series(live), series(local or live))
    return sorted((v for v in available if SNAPSHOT_VERSION.fullmatch(v) and series(v) > cutoff),
                  key=lambda v: tuple(map(int, SNAPSHOT_VERSION.fullmatch(v).groups(default='0'))))


def expired_dirs(folder, release):
    if folder.is_dir():
        for path in folder.iterdir():
            if SNAPSHOT_VERSION.fullmatch(path.name) and series(path.name) <= series(release) and path.is_dir():
                yield path


def prune_staged(root, meta):
    """Only called in the disposable build tree. Never delete paths supplied by the registry."""
    web = root / 'web'
    beta = web / 'data/beta'
    index = beta / 'index.json'
    registry = json.loads(index.read_bytes())
    release = released_version(meta)
    cutoff = series(release)
    if series(registry['releasedGameVersion']) > cutoff:
        raise ValueError('Refusing to move the release cutoff backwards')
    kept = []
    for row in registry['versions']:
        version = row['gameVersion']
        if not SNAPSHOT_VERSION.fullmatch(version) or row['channel'] != 'beta':
            raise ValueError(f'Unexpected preview entry: {version}')
        if series(version) > cutoff:
            kept.append(row)
    registry.update(releasedGameVersion=release, versions=kept)
    source = meta['provenance']
    live = '.'.join(release.split('.')[:2])
    for record in registry['sources']:
        if record.get('status') == 'Release':
            record.update(url=f"https://github.com/{source['repository']}/blob/{source['commit']}/README.md",
                          gameVersion=release, resourceVersion=source['resourceVersion'])
        if 'available' in record:
            record.update(live=live, available=[live, *eligible_versions(record['available'], live)])
    reviewed = root / 'tools/data/reviewed-beta.json'
    approved = json.loads(reviewed.read_bytes())
    approved = {v: ids for v, ids in approved.items() if series(v) > cutoff}
    for file, data in [(reviewed, approved), (index, registry)]:
        if json.loads(file.read_bytes()) != data:
            file.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for folder in expired_dirs(beta, release):
        shutil.rmtree(folder)

    # Snapshot comparisons are computed on demand. Keep shared media while any
    # remaining preview, live image map or training template still references it.
    for row in kept:
        version = row['gameVersion']
        folder = f'data/beta/{version}/'
        if row['directory'] != folder or row.get('languageFile', folder+'en.texts.json') != folder+'en.texts.json':
            raise ValueError(f'Invalid preview path for {version}')
        if row.get('languageFile') and not (web / row['languageFile']).is_file():
            raise ValueError(f'Missing preview language file for {version}')
        for kind, plural in [('character', 'characters'), ('weapon', 'weapons'), ('echo', 'echoes')]:
            ids = set(map(str, row.get(plural, [])))
            index_key = 'index' if kind == 'character' else kind + 'Index'
            entries = row.get('indexes', {}).get(kind, row.get(index_key, {}))
            if set(entries) != ids:
                raise ValueError(f'Preview index mismatch for {version}/{kind}')
            for ident in ids:
                if not ident.isdecimal() or str(json.loads((web / folder / kind / (ident + '.json')).read_bytes())['id']) != ident:
                    raise ValueError(f'Invalid preview ID: {version}/{kind}/{ident}')
    refs = {ref for row in kept for ref in row.get('images', {}).values()}
    refs.update(json.loads((web / 'data' / meta['snapshot'] / 'images.json').read_bytes()).values())
    refs.update(t['src'] for t in json.loads((web / 'data/training-templates.json').read_bytes())['characters'])
    for ref in refs:
        if ref.startswith('data/beta/') and not (web / ref).is_file():
            raise ValueError(f'Missing shared preview image: {ref}')
    for path in (beta / 'media').glob('*.webp'):
        if path.relative_to(web).as_posix() not in refs:
            path.unlink()
    return kept
