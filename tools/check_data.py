#!/usr/bin/env python3
"""Validate local snapshot, references, image bytes, and team records."""
import json,pathlib,sys
from sync_data import image_url
ROOT=pathlib.Path(__file__).resolve().parents[1]
web=ROOT/'web'
meta=json.loads((web/'data/index.json').read_text(encoding='utf-8'))
folder=web/'data'/meta['snapshot']
errors=[]
order=json.loads((web/'data/catalog-order.json').read_text(encoding='utf-8'))
if order.get('source',{}).get('commit')!=meta.get('provenance',{}).get('commit'):errors.append('Catalog ordering must match the selected data source')
items=json.loads((folder/'items.json').read_text(encoding='utf-8'))
images=json.loads((folder/'images.json').read_text(encoding='utf-8'))
for extra in ['assets/character-icons.json','assets/pilot/images.json']:
    path=web/extra
    if not path.is_file():errors.append(extra+': missing')
    else:images.update(json.loads(path.read_text(encoding='utf-8')))
for category in ['character','weapon','echo']:
    rows=json.loads((folder/(category+'.json')).read_text(encoding='utf-8'))
    if len(rows)!=meta['counts'][category]: errors.append(category+': count mismatch')
    if set(order.get(category,{}))!=set(rows):errors.append(category+': incomplete catalog order')
    for ident,row in rows.items():
        f=folder/category/(ident+'.json')
        if not f.is_file(): errors.append(str(f)+': missing');continue
        d=json.loads(f.read_text(encoding='utf-8'))
        if str(d.get('id'))!=ident:errors.append(category+'/'+ident+': ID mismatch')
        if meta.get('provenance') and d.get('provenance')!=meta['provenance']:errors.append(category+'/'+ident+': source mismatch')
        for ref in [d.get('icon'),d.get('background')]:
            url=image_url(ref)
            if url and url not in images:errors.append(category+'/'+ident+': missing portrait/icon '+url)
        if category=='character':
            refs=[n.get('skill',{}).get('icon') for n in d.get('skill_trees',{}).values()]
            refs.extend(n.get('icon') for n in d.get('chains',{}).values())
            for ref in refs:
                url=image_url(ref)
                if url and url not in images:errors.append(category+'/'+ident+': missing skill/chain icon '+url)
        for costs in d.get('ascensions',{}).values():
            for c in costs:
                if str(c['key']) not in items:errors.append(category+'/'+ident+': missing material '+str(c['key']))
                if not isinstance(c['value'],(float,int)) or c['value']<0:errors.append(category+'/'+ident+': invalid quantity')
for ident,item in items.items():
    url=image_url(item.get('icon'))
    if url and url not in images:errors.append('Material '+ident+': missing image '+url)
if meta.get('provenance'):
    report=json.loads((folder/'provenance.json').read_text(encoding='utf-8'))
    if report['source']!=meta['provenance'] or report['counts']!=meta['counts']:errors.append('Provenance report mismatch')
    for kind,rows in report.get('comparison',{}).items():
        if isinstance(rows,dict) and rows.get('status')=='new':continue
        for row in rows:
            if not 0<=row['matched']<=row['checked']:errors.append('Invalid comparison report: '+kind+'/'+row['label'])
weapons=json.loads((folder/'weapon.json').read_bytes())
acquisitions=json.loads((web/'data/weapon-acquisition.json').read_bytes())
for ident,info in acquisitions.items():
    if ident not in weapons:errors.append('Unknown weapon acquisition ID: '+ident)
    if not info.get('source','').startswith('https://'):errors.append('Invalid weapon source: '+ident)
    for lang in ('zh','en'):
        fields=info.get(lang,{})
        if not fields.get('method') or set(fields)-{'method','availability','requirements'} or not all(isinstance(v,str) and v.strip() for v in fields.values()):
            errors.append('Invalid weapon acquisition: '+ident+'/'+lang)
    if info['zh'].keys()!=info['en'].keys():errors.append('Incomplete acquisition translation: '+ident)
for url,ref in images.items():
    f=web/ref
    if not f.is_file():errors.append(ref+': image missing');continue
    data=f.read_bytes()
    if len(data)<12 or not data.startswith(b'RIFF') or data[8:12]!=b'WEBP':errors.append(ref+': invalid image')
    elif int.from_bytes(data[4:8],'little')+8!=len(data):errors.append(ref+': incomplete image')
for t in json.loads((web/'data/teams.json').read_text(encoding='utf-8')):
    if len(t.get('characters',[]))!=3:errors.append('Team must contain 3 IDs')
    for v in t.get('videos',[]):
        if not v.get('url','').startswith(('https://www.bilibili.com/','https://bilibili.com/','https://b23.tv/')):errors.append('Invalid team video URL')
if errors:
    print('\n'.join(errors),file=sys.stderr);sys.exit(1)
print('Data checks passed:',meta['counts'],len(items),'material types;',len(images),'local WebP images.')
