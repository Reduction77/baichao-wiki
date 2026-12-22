#!/usr/bin/env python3
"""Release gates and read-only update checks, using in-memory upstream fixtures."""
import json,pathlib,tempfile
import check_github_updates as u
from build_catalog_order import merge_commit_history
from import_github_archive import new_echo_ids
from echo_names import NOTICE, apply_notice, compare_release_names, release_echo_ids

echo={'id':6000226,'name':'名称待公开 · 6000226','skill':{'desc':'幻形为深掘者，冲向敌人'}}
en={'name':'Name pending · 6000226'}
apply_notice('4.0.5',echo,en)
assert echo['name']=='深掘者' and en['name']=='Deep Digger'
assert echo['nameSource']==NOTICE['source']
official={'status':'Release','gameVersion':'4.0.0'}
rows=[{'MonsterId':6000226},{'MonsterId':6000227}]
assert release_echo_ids(official,rows)==[6000226]
scope={'echo':[6000226],'excludedEchoIds':[6010051]}
assert new_echo_ids(rows+rows+[{'MonsterId':6010051},{'MonsterId':6010236}],scope)==[6000227,6010236]
assert not release_echo_ids({**official,'status':'Beta'},rows)
assert not release_echo_ids({**official,'gameVersion':'3.8.0'},rows)
renamed={'zh':'正式名称','en':'Release Name'}
review=compare_release_names({**NOTICE['names'],'6000226':renamed})
assert list(review)==['6000226'] and review['6000226']['release']==renamed
fresh=[{'sha':'new','commit':{'message':'new'}}];cached=[{'sha':'old','commit':{'message':'old'}},{'sha':'new','commit':{'message':'stale'}}]
merged=merge_commit_history(fresh,cached);assert [row['sha'] for row in merged]==['new','old'];assert merged[0]['commit']['message']=='new'
def readme(game='3.7.0',resource='3.7.8',status='Release'):
 return f'> Status: {status}</br>\n> Game Version: {game}</br>\n> Resource Version: {resource}</br>'
source={'repository':'Arikatsu/WutheringWaves_Data','commit':'a'*40,'gameVersion':'3.7.0','resourceVersion':'3.7.8','status':'Release'}
bodies={'a'*40:readme(),'b'*40:readme('3.8.0','3.8.2','Beta'),'c'*40:readme('3.7.0','3.7.9')}
u.readme=lambda repo,sha:bodies[sha]
assert u.metadata(readme())['resourceVersion']=='3.7.8'
u.verify(source)
rows=[{'sha':'b'*40,'commit':{'message':'Game 3.8 | Beta'}},{'sha':'a'*40,'commit':{'message':'Game 3.7 | Release'}}]
result=u.check(source,rows);assert not result['updateAvailable'];assert result['latestRelease']['commit']=='a'*40
rows.insert(1,{'sha':'c'*40,'commit':{'message':'Game 3.7 | Release'}})
result=u.check(source,rows);assert result['updateAvailable'];assert result['latestRelease']['resourceVersion']=='3.7.9';assert source['commit']=='a'*40
for invalid in [{**source,'resourceVersion':'3.7.9'},{**source,'commit':'b'*40}]:
 try:u.verify(invalid)
 except ValueError:pass
 else:raise AssertionError('Unverified source accepted')
with tempfile.TemporaryDirectory() as folder:
 p=pathlib.Path(folder)/'source.json'
 for invalid in [{**source,'commit':'main'},{**source,'status':'Beta'},{**source,'repository':'../../invalid'},{**source,'gameVersion':'3.7'}]:
  p.write_text(json.dumps(invalid),encoding='utf-8')
  try:u.config(p)
  except ValueError:pass
  else:raise AssertionError('Unsafe config accepted')
print('GitHub update checks passed: beta exclusion, immutable source, resource revisions and metadata mismatch rejection.')
