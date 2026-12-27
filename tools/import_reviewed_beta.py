#!/usr/bin/env python3
"""Build reviewed character, weapon and Echo entries from locally downloaded Nanoka JSON.

Use --source-dir with a directory containing ww__VERSION__zh/en__*.json.
All published content is local; input digests are retained in the registry.
"""
import argparse, copy, concurrent.futures, datetime, hashlib, json, pathlib, re, subprocess
from sync_data import image_url
from echo_names import apply_notice
from beta_versions import SNAPSHOT_VERSION, eligible_versions, released_version

ROOT=pathlib.Path(__file__).resolve().parents[1]
VERSION=None
CHAR_FIELDS=['id','rarity','weapon','element','tag','name','desc','icon','background','chara_info','stats','skill_trees','skill_branches','chains','ascensions']
WEAPON_FIELDS=['id','rarity','type','name','desc','icon','stats','effect','effect_name','param','ascensions','skin']
ECHO_FIELDS=['id','rarity','name','icon','code','type','intensity','intensity_code','place','skill','group','phantom']
FIELDS={'character':CHAR_FIELDS,'weapon':WEAPON_FIELDS,'echo':ECHO_FIELDS}
def reviewed_entries(version):
 return json.loads((ROOT/'tools/data/reviewed-beta.json').read_text(encoding='utf-8'))[version]
INFO=['birth','sex','country','influence','cv_name_cn','cv_name_jp','cv_name_en','cv_name_ko']
DISPLAY_SKILL=['name','desc','param','simple_desc','simple_param','icon','type','level','consume']

def write(path,data):
 path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def main():
 global VERSION
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--source-dir',type=pathlib.Path,required=True);ap.add_argument('--retry-missing-images',action='store_true');ap.add_argument('--version',required=True);ap.add_argument('--manifest',type=pathlib.Path);args=ap.parse_args()
 if not SNAPSHOT_VERSION.fullmatch(args.version):raise ValueError('Expected a three-part game version with an optional numeric revision')
 VERSION=args.version
 manifest=json.loads(args.manifest.read_text(encoding='utf-8-sig'))['ww'] if args.manifest else None
 if manifest and VERSION not in manifest['available']:raise ValueError('Requested version not available in source manifest')
 web=ROOT/'web';meta=json.loads((web/'data/index.json').read_text(encoding='utf-8'));folder=web/'data'/meta['snapshot'];digests={}
 local=released_version(meta)
 if not eligible_versions([VERSION],manifest['live'] if manifest else local,local):
  raise ValueError('Preview must be newer than both the local and upstream release')
 def read(kind,ident=None,locale='zh'):
  tail=f'{kind}__{ident}' if ident else kind;path=args.source_dir/f'ww__{VERSION}__{locale}__{tail}.json';body=path.read_bytes()
  url=f'https://static.nanoka.cc/ww/{VERSION}/{locale}/{kind}'+(f'/{ident}' if ident else '')+'.json'
  digests[url]=hashlib.sha256(body).hexdigest();return json.loads(body)
 live={kind:json.loads((folder/(kind+'.json')).read_text(encoding='utf-8')) for kind in FIELDS}
 item_languages={locale:read('item',locale=locale) for locale in ['zh','en']}
 records={};texts={};names={};inline={}
 def prepare(kind,ident,locale):
  raw=read(kind,ident,locale);d={key:copy.deepcopy(raw[key]) for key in FIELDS[kind] if key in raw}
  if str(raw.get('id'))!=ident:raise ValueError('Version entry ID mismatch')
  if kind=='character':
   d['chara_info']={key:raw.get('chara_info',{}).get(key,'') for key in INFO}
   for node in d['skill_trees'].values():
    node['skill']={k:v for k,v in node['skill'].items() if k in DISPLAY_SKILL};node['skill'].setdefault('level',{})
   if ident=='1512':
    # Some source revisions still use Ciaccona's portrait for Lily.
    if 'xiakong' in d.get('background','').lower():d['background']='';d['artworkPending']=True
  elif kind=='echo':
   d['skill']={key:value for key,value in d['skill'].items() if key in ('desc','simple_desc','param','icon')}
   if d['name']=='Stay tuned':d['name']=('名称待公开 · ' if locale=='zh' else 'Name pending · ')+ident
  else:
   # Lullaby's supplied icon is Mirage, a different weapon.
   if ident=='21030076' and '21030056' in d.get('icon',''):d['icon']='';d['artworkPending']=True
   missing=sorted({int(i) for i in re.findall(r'\{(\d+)\}',d.get('effect','')) if int(i)>=len(d.get('param',[]))})
   if missing:
    for i in missing:
     d['effect']=d['effect'].replace('持续{'+str(i)+'}秒','持续时间待完善').replace('for {'+str(i)+'}s','for an unspecified duration')
    d['effect']=re.sub(r'\{(\d+)\}',lambda m:('待完善' if locale=='zh' else 'Pending') if int(m[1]) in missing else m[0],d['effect'])
    d['incompleteParameters']=missing
  costs=list(d.get('ascensions',{}).values())
  for node in d.get('skill_trees',{}).values():costs.append(node.get('consume',[]));costs.extend(node['skill'].get('consume',{}).values())
  material_ids={str(c['key']) for row in costs for c in row}
  d['source_items']={i:copy.deepcopy(item_languages[locale][i]) for i in sorted(material_ids)}
  if locale=='en':
   for i,item in d['source_items'].items():
    if not item.get('name'):item['name']='Ascension Material #'+i
  return d
 def pairs(zh,en):
  if isinstance(zh,str) and isinstance(en,str) and zh and en and zh!=en and re.search('[\u3400-\u9fff]',zh):texts.setdefault(zh,en)
  elif isinstance(zh,dict) and isinstance(en,dict):
   for key in zh.keys()&en.keys():pairs(zh[key],en[key])
  elif isinstance(zh,list) and isinstance(en,list):
   for a,b in zip(zh,en):pairs(a,b)
 for kind,ids in reviewed_entries(VERSION).items():
  records[kind]={}
  for ident in ids:
   # Pair original row keys before selected live rows are merged/reordered.
   zh=prepare(kind,ident,'zh');en=prepare(kind,ident,'en')
   if kind=='echo':apply_notice(VERSION,zh,en)
   pairs(zh,en);names[zh['name']]=en['name']
   for value in zh.get('chara_info',{}).values():
    if value in texts:inline[value]=texts[value]
   records[kind][ident]=zh
 known_images={}
 for path in [folder/'images.json',web/'assets/character-icons.json',web/'assets/pilot/images.json',web/'assets/github-images.json']:
  if path.exists():known_images.update(json.loads(path.read_text(encoding='utf-8')))
 refs=set()
 for entries in records.values():
  for d in entries.values():
   refs.update([d.get('icon'),d.get('background')]);refs.update(n['skill'].get('icon') for n in d.get('skill_trees',{}).values());refs.update(c.get('icon') for c in d.get('chains',{}).values());refs.update(c.get('icon') for c in d['source_items'].values())
   if isinstance(d.get('phantom'),dict):refs.add(d['phantom'].get('icon'))
 registry=json.loads((web/'data/beta/index.json').read_text(encoding='utf-8'))
 unavailable={url for v in registry.get('versions',[]) if v['gameVersion']==VERSION for url in v.get('missingImages',[])}
 images={};missing=[]
 def asset(ref):
  url=image_url(ref)
  if not url:return
  if url in known_images:images[url]=known_images[url];return
  name=hashlib.sha256(url.encode()).hexdigest()[:24]+'.webp';path=web/'data/beta/media'/name
  if not path.exists():
   if url in unavailable and not args.retry_missing_images:missing.append(url);return
   proc=subprocess.run(['curl','--fail','--location','--silent','--show-error','--connect-timeout','8','--max-time','20','--retry','2',url],capture_output=True)
   if proc.returncode or proc.stdout[:4]!=b'RIFF' or b'WEBP' not in proc.stdout[:16]:missing.append(url);return
   path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(proc.stdout)
  images[url]='data/beta/media/'+name
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:list(pool.map(asset,sorted(x for x in refs if x)))
 # A corrected asset path can still be unavailable upstream. Keep the visible
 # pending notice even though the reference itself is no longer a known mismatch.
 unavailable_now=set(missing)
 for entries in records.values():
  for d in entries.values():
   if any(image_url(d.get(key)) in unavailable_now for key in ['icon','background']):d['artworkPending']=True
 for kind,entries in records.items():
  for ident,d in entries.items():
   d['versionSource']={'name':'nanoka','version':VERSION,'url':f'https://ww.nanoka.cc/{kind}/{ident}'}
   write(web/f'data/beta/{VERSION}/{kind}/{ident}.json',d)
 indexes={}
 for kind,entries in records.items():
  indexes[kind]={}
  for ident,d in entries.items():
   item={**live[kind].get(ident,{}),'zh':d['name'],'en':names[d['name']],'name':d['name'],'icon':d.get('icon',''),'rank':d['rarity']}
   for key in ['element','weapon','type']:
    if key in d:item[key]=d[key]
   if kind=='echo':item.update(intensity=d['intensity_code'],group=list(d['group']))
   indexes[kind][ident]=item
 language_file=f'data/beta/{VERSION}/en.texts.json';write(web/language_file,{'texts':texts,'names':names,'inline':inline,'source':'nanoka','version':VERSION})
 info={'gameVersion':VERSION,'channel':'beta','directory':f'data/beta/{VERSION}/','source':f'https://static.nanoka.cc/ww/{VERSION}/','characters':list(records['character']),'weapons':list(records['weapon']),'echoes':list(records.get('echo',{})),'index':indexes['character'],'weaponIndex':indexes['weapon'],'echoIndex':indexes.get('echo',{}),'images':images,'missingImages':sorted(missing),'languageFile':language_file,'inputSha256':digests}
 info['echoGroups']={key:g['name'] for d in records.get('echo',{}).values() for key,g in d['group'].items()}
 registry['checkedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();registry['versions']=[x for x in registry['versions'] if x['gameVersion']!=VERSION]+[info]
 record=registry['sources'][0]
 available=manifest['available'] if manifest else list(dict.fromkeys([*record['available'],VERSION]))
 live=manifest['live'] if manifest else record['live']
 record['available']=[record['live'],*eligible_versions(available,live,local)]
 write(web/'data/beta/index.json',registry)
 print('Reviewed '+VERSION+' archive:',len(records['character']),'characters,',len(records['weapon']),'weapons;',len(images),'local images;',len(missing),'unavailable images;',len(texts),'English strings')

if __name__=='__main__':main()
