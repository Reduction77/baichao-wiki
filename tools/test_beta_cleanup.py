"""Exercise the release boundary, sharing, preservation and rollback without network access."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from beta_versions import eligible_versions, expired_dirs, prune_staged
from build_release import install
import import_reviewed_beta


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value), encoding='utf-8')


old = ['3.8.5', '4.0.0', '4.0.0+2', '4.0.3', '4.0.99']
future = ['4.1.0', '4.1.0+2', '4.1.0+10', '4.10.0', '5.0.1']
assert eligible_versions(old + future[::-1], '3.8', '4.0.0') == future
assert eligible_versions(old + future, '4.1', '4.0.0') == future[-2:]
assert eligible_versions(future, '4.9') == future[-2:]
meta = {'snapshot': 'live', 'provenance': {'gameVersion': '4.0.0', 'resourceVersion': '4.0.8',
        'repository': 'example/test', 'commit': 'a' * 40}}

with TemporaryDirectory() as tmp:
    root = Path(tmp)
    data = root / 'web/data'
    beta = data / 'beta'
    reviewed = root / 'tools/data/reviewed-beta.json'
    write(data / 'index.json', meta)
    write(data / 'live/images.json', {'live': 'data/beta/media/live.webp'})
    write(data / 'training-templates.json', {'characters': []})
    write(reviewed, {v: {} for v in old + future})
    for name in ['live', 'shared', 'expired']:
        write(beta / 'media' / (name + '.webp'), name)
    versions = []
    for version in old + future:
        folder = f'data/beta/{version}/'
        write(beta / version / 'character/1213.json', {'id': 1213})
        write(beta / version / 'en.texts.json', {'version': version})
        images = {'common': 'data/beta/media/shared.webp'}
        if version in old:
            images['old'] = 'data/beta/media/expired.webp'
        versions.append(dict(gameVersion=version, channel='beta', directory=folder, characters=['1213'],
                             index={'1213': {}}, languageFile=folder+'en.texts.json', images=images))
    write(beta / 'index.json', dict(releasedGameVersion='3.8.0', versions=versions,
                                   sources=[dict(live='3.8', available=old+future), dict(status='Release')]))
    write(beta / '3.7.3/unlisted.json', {})
    write(beta / 'notes.txt', 'unrelated')
    with patch.object(import_reviewed_beta, 'ROOT', root), patch('sys.argv', ['import', '--version', '4.0.0+2', '--source-dir', tmp]):
        try:
            import_reviewed_beta.main()
        except ValueError as error:
            assert 'newer' in str(error)
        else:
            raise AssertionError('Manual reimport of a released preview was accepted')
    assert list(expired_dirs(beta, '4.0')) and prune_staged(root, meta) == versions[len(old):]
    assert not list(expired_dirs(beta, '4.0'))
    assert set(json.loads(reviewed.read_bytes())) == set(future)
    index = json.loads((beta / 'index.json').read_bytes())
    assert index['releasedGameVersion'] == '4.0.0' and index['sources'][0]['available'] == ['4.0', *future]
    assert {p.name for p in (beta / 'media').iterdir()} == {'shared.webp', 'live.webp'}
    assert (beta / 'notes.txt').exists()
    assert prune_staged(root, meta) == index['versions']

    # Fail after switching one output. Restore both files and the preview tree.
    stage = root / 'stage'
    write(stage / 'web/data/beta/index.json', {})
    try:
        install(root, stage, ['web/data/beta', 'web/data/index.json'], [])
    except FileNotFoundError:
        pass
    else:
        raise AssertionError('Incomplete build was installed')
    assert json.loads((data / 'index.json').read_bytes()) == meta
    assert json.loads((beta / 'index.json').read_bytes()) == index
    assert all((beta / v / 'en.texts.json').exists() for v in future)
print('Beta cleanup passed: release cutoff, direct import guard, shared images, future revisions and rollback.')
