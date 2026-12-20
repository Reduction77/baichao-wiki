"""Resolve preview placeholders and audit the same IDs against a verified release."""
import json
import pathlib

NOTICE = json.loads((pathlib.Path(__file__).parent / 'data/echo-name-notice.json').read_bytes())


def apply_notice(version, zh, en):
    ident = str(zh['id'])
    names = NOTICE['names'].get(ident)
    if not names or not version.startswith(NOTICE['series'] + '.'):
        return
    if zh['name'] != '名称待公开 · ' + ident:
        return
    # A base name may also prefix the name of a different variant.
    description = zh['skill']['desc'].replace('・', '·')
    if not any(verb + names['zh'] + '，' in description for verb in ('召唤', '幻形为')):
        raise ValueError(f'Check Echo {ident} against its updated skill description in {version}')
    zh['name'] = names['zh']
    zh['nameSource'] = NOTICE['source']
    if en['name'] == 'Name pending · ' + ident:
        en['name'] = names['en']


def release_echo_ids(source, phantoms):
    series = tuple(map(int, source['gameVersion'].split('.')[:2]))
    if source['status'] != 'Release' or series < tuple(map(int, NOTICE['series'].split('.'))):
        return []
    available = {row['MonsterId'] for row in phantoms}
    return [int(ident) for ident in NOTICE['names'] if int(ident) in available]


def compare_release_names(catalog):
    changes = {}
    for ident, expected in NOTICE['names'].items():
        row = catalog.get(ident)
        if not row:
            changes[ident] = {'status': 'missing'}
            continue
        actual = {locale: row[locale] for locale in ('zh', 'en')}
        if not actual['zh'] or actual['zh'] in ('Stay tuned', '名称待公开 · ' + ident):
            raise ValueError(f'Official name missing for Echo {ident}')
        if actual != expected:
            changes[ident] = {'notice': expected, 'release': actual}
    return changes
