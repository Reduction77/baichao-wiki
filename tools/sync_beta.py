#!/usr/bin/env python3
"""Download and import reviewed entries from future Nanoka game snapshots."""
import argparse
import concurrent.futures
import json
import re
import subprocess
import sys

from import_reviewed_beta import ROOT, SNAPSHOT_VERSION, reviewed_entries
from sync_data import BASE, fetch


def series(version):
    if not (re.fullmatch(r'\d+\.\d+', version) or SNAPSHOT_VERSION.fullmatch(version)):
        raise ValueError(f'Invalid game version: {version}')
    return tuple(map(int, version.split('.')[:2]))


def eligible_versions(available, live):
    return sorted((v for v in available if SNAPSHOT_VERSION.fullmatch(v) and series(v) > series(live)),
                  key=lambda v: tuple(map(int, SNAPSHOT_VERSION.fullmatch(v).groups(default='0'))))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workers', type=int, default=4, choices=range(1, 7))
    parser.add_argument('--version', help='Import or refresh a specific snapshot. By default only new versions are added.')
    args = parser.parse_args()
    manifest = fetch(BASE + '/manifest.json')
    game = manifest['ww']
    versions = eligible_versions(game['available'], game['live'])
    if args.version and args.version not in versions:
        parser.error('Requested version is not an available preview')
    if args.version:
        versions = [args.version]
    else:
        registry = json.loads((ROOT / 'web/data/beta/index.json').read_text(encoding='utf-8'))
        archived = {entry['gameVersion'] for entry in registry['versions']}
        versions = [version for version in versions if version not in archived]
    for version in versions:
        # Resolve the reviewed IDs before writing anything for a new version.
        entries = reviewed_entries(version)
        cache = ROOT / '.cache/nanoka-review' / version
        cache.mkdir(parents=True, exist_ok=True)
        manifest_file = cache / 'manifest.json'
        manifest_file.write_text(json.dumps(manifest), encoding='utf-8')
        paths = ['item'] + [f'{kind}/{ident}' for kind, ids in entries.items() for ident in ids]

        def download(path):
            url = f'{BASE}/ww/{version}/{path}.json'
            body = fetch(url, binary=True)
            json.loads(body)
            (cache / f'ww__{version}__{path.replace("/", "__")}.json').write_bytes(body)

        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            list(pool.map(download, (f'{locale}/{p}' for locale in ('zh', 'en') for p in paths)))
        subprocess.run([sys.executable, str(ROOT / 'tools/import_reviewed_beta.py'), '--version', version,
                        '--source-dir', str(cache), '--manifest', str(manifest_file), '--retry-missing-images'], check=True)
    if versions:
        subprocess.run([sys.executable, str(ROOT / 'tools/build_locales.py')], check=True)


if __name__ == '__main__':
    main()
