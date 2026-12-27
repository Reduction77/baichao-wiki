#!/usr/bin/env python3
"""Build and validate locally. Only install the staged release after all checks pass."""
import argparse
import filecmp
import gzip
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from beta_versions import expired_dirs, prune_staged, released_version
from check_github_updates import config

ROOT = Path(__file__).resolve().parents[1]


def install(root, stage, outputs, expired):
    """Use same-filesystem renames and restore all prior paths on an install error."""
    backups = stage / 'old'
    backups.mkdir()
    replaced = []
    try:
        for i, target in enumerate([*(root / p for p in outputs), *expired]):
            backup = backups / str(i)
            if target.exists():
                target.rename(backup)
            replaced.append((target, backup))
            if i < len(outputs):
                (stage / outputs[i]).rename(target)
    except BaseException:
        for target, backup in reversed(replaced):
            if target.exists():
                target.rename(stage / ('rejected-' + backup.name))
            if backup.exists():
                backup.rename(target)
        raise


def changed(root, stage, name):
    old, new = root / name, stage / name
    if not old.exists():
        return True
    if new.is_dir():
        return ({p.name for p in old.iterdir()} != {p.name for p in new.iterdir()}
                or any(changed(root, stage, p.relative_to(stage)) for p in new.iterdir()))
    return not filecmp.cmp(old, new, shallow=False)


def build(root, stage, refresh=False, candidate=None, import_flags=()):
    def run(name, *args):
        runtime = 'node' if name.endswith('.mjs') else sys.executable
        subprocess.run([runtime, 'tools/' + name, *args], cwd=stage, check=True,
                       env={k: v for k, v in os.environ.items() if k != 'WIKI_TEST_DATA_DIR'})

    # Only numeric detail filenames belong to generated game snapshots.
    def ignored(folder, names):
        path = Path(folder)
        if path.name in ('character', 'weapon', 'echo') and re.fullmatch(r'\d{8}T\d{6}-\d+', path.parent.name):
            return [name for name in names if not re.fullmatch(r'\d+\.json', name)]
        return []

    for directory in ['tools', 'web', 'snapshots/github-data']:
        shutil.copytree(root / directory, stage / directory, ignore=ignored)
    shutil.copyfile(root / 'package.json', stage / 'package.json')
    # Only upstream downloads are shared. All generated files stay in staging.
    if candidate:
        shutil.copyfile(candidate, stage / 'tools/github_source.json')
    source = config(stage / 'tools/github_source.json')
    outputs = ['web/data/catalog-order.json', 'web/data/team-builder.json',
               'web/data/training-templates.json', 'web/data/training-catalog.json',
               'web/data/locales/en.game.json.gz', 'tools/data/reviewed-beta.json', 'web/data/beta']
    data = stage / 'web/data'
    (root / '.cache').mkdir(exist_ok=True)
    (stage / '.cache').symlink_to(root / '.cache', target_is_directory=True)
    importing = refresh or candidate
    if importing:
        run('import_github_archive.py', '--staged', *import_flags)
        run('build_catalog_order.py')
        if candidate:
            # Supplements must be derived from the new unmodified archive.
            run('pack_github_archive.py')
            outputs.extend(['snapshots/github-data', 'tools/github_source.json',
                            'tools/data/character-completions.json'])
    meta = json.loads((data / 'index.json').read_bytes())
    if not re.fullmatch(r'\d{8}T\d{6}-\d+', meta['snapshot']):
        raise ValueError('Invalid live snapshot path')
    if any(source[key] != meta['provenance'][key] for key in ['repository', 'commit', 'gameVersion', 'resourceVersion']):
        raise ValueError('Live archive does not match the selected release')
    run('complete_character_data.py', *(['--build'] if candidate else []))
    run('build_team_profiles.py')
    run('build-training-catalog.py')
    run('check_data.py')
    kept = prune_staged(stage, meta)
    locale = data / 'locales/en.game.json.gz'
    expected = {v['gameVersion'] for v in kept if v.get('languageFile')}
    if not (refresh or candidate):
        current = json.loads(gzip.decompress(locale.read_bytes()))
        actual = {v['version'] for v in current['source']['versionLocales'] if 'version' in v}
        refresh = actual != expected or set(current.get('versionOverrides', {})) != expected
    if refresh or candidate:
        run('build_locales.py')
    for test in sorted((stage / 'tools').glob('test*')):
        if test.suffix in ('.py', '.mjs'):
            run(test.name)
    expired = list(expired_dirs(root / '.cache/nanoka-review', released_version(meta)))
    if importing:
        outputs.extend(['web/data/' + meta['snapshot'], 'web/data/index.json'])
    else:
        # Apply supplements to existing detail files without replacing the whole directory.
        for kind in ('character', 'weapon'):
            outputs.extend(p.relative_to(stage) for p in (data / meta['snapshot'] / kind).glob('*.json'))
    install(root, stage, [p for p in outputs if changed(root, stage, p)], expired)
    print('Validated release', released_version(meta), '· retained previews:', len(kept))


def build_release(refresh=False, candidate=None, import_flags=()):
    with tempfile.TemporaryDirectory(dir=ROOT, prefix='.staging-release-') as tmp:
        build(ROOT, Path(tmp), refresh, candidate, import_flags)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--refresh', action='store_true', help='Rebuild from the pinned source for Pages')
    mode.add_argument('--source-config', type=Path, help='Import and pack a reviewed Release candidate locally')
    args = parser.parse_args()
    build_release(args.refresh, args.source_config)
