import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const web=path.resolve(import.meta.dirname,'../web'),events={},win={};
class Element{constructor(){this.innerHTML='';this.textContent='';this.value='';this.classList={toggle(){},contains(){return false;}};}setAttribute(){}}
const nodes=new Map(['main','#results','#result-count','#sort','#group','#side-version','#detail-content'].map(k=>[k,new Element()]));
const storage=new Map();
globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
globalThis.document={querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f};globalThis.location={hash:'#home'};globalThis.window={addEventListener:(n,f)=>win[n]=f,scrollTo(){},scrollY:0};
globalThis.fetch=async uri=>{assert(!/^https?:/.test(uri),'All runtime data stays local');return {ok:true,json:async()=>JSON.parse(await fs.readFile(path.join(web,uri),'utf8'))};};
await import('../web/assets/app.js');
assert(nodes.get('main').innerHTML.indexOf('莉莉')<nodes.get('main').innerHTML.indexOf('锁暝'));
async function open(route){location.hash=route;await win.hashchange();const html=nodes.get('main').innerHTML;assert(!html.includes('暂时无法打开资料'),route);return html;}
let html=await open('#beta');assert(!html.includes('#beta/1512'));assert(!html.includes('#beta-weapon/21030076'));
const archives=JSON.parse(await fs.readFile(path.join(web,'data/beta/index.json'),'utf8')).versions;
const notice=JSON.parse(await fs.readFile(path.join(web,'../tools/data/echo-name-notice.json'),'utf8'));
assert.equal(Object.keys(notice.names).length,15);
for(const {zh} of Object.values(notice.names))assert(html.includes('>'+zh+'</strong>'));
for(const [id,{zh,en}] of Object.entries(notice.names)){
 for(const q of [zh,en,id]){
  await open('#echo?q='+encodeURIComponent(q));
  assert(nodes.get('#results').innerHTML.includes('#beta-echo/'+id+'?'),q);
 }
}
const latestFor=(kind,id)=>{
 const versions=archives.filter(v=>v[kind]?.includes(id)).map(v=>v.gameVersion);
 return encodeURIComponent(versions.sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1));
};
assert(html.includes('#beta/1213?version='+latestFor('characters','1213')+'"'));
for(const version of ['4.0.0','4.0.0+2','4.0.3']){
 const archive=archives.find(v=>v.gameVersion===version),query='?version='+encodeURIComponent(version);
 assert.deepEqual([archive.characters.length,archive.weapons.length,archive.echoes.length],[2,4,23]);
 assert.equal(archive.echoes.filter(id=>archive.echoIndex[id].zh.startsWith('名称待公开')).length,7);
 for(const [id,{zh,en}] of Object.entries(notice.names)){
  assert.equal(archive.echoIndex[id].zh,zh);
  assert.equal(archive.echoIndex[id].en,en);
  const echo=await open('#beta-echo/'+id+query);
  assert(echo.includes('<h1>'+zh+'</h1>')&&echo.includes(notice.source.zh)&&echo.includes('预览'));
 }
 for(const [kind,ids,index] of [['character',archive.characters,archive.index],['weapon',archive.weapons,archive.weaponIndex],['echo',archive.echoes,archive.echoIndex]]){
  const prefix=kind==='character'?'beta':'beta-'+kind;
  for(const id of ids){
   const detail=await open('#'+prefix+'/'+id+query);
   assert(detail.includes(index[id].name)&&detail.includes('版本资料 '+version),id);
   if(kind==='echo')assert(detail.includes('COST ')&&detail.includes('声骸技能'),id);
  }
 }
 const revised=version!=='4.0.0';
 for(const [id,oldValue,newValue] of [['1213','14秒','16秒'],['1513','720%','1450%']]){
  await open('#beta/'+id+query);
  events.click({target:{closest:()=>({dataset:{tab:'chains'},hasAttribute:()=>false})}});
  const chains=nodes.get('main').innerHTML.split('id="version-compare"')[0];
  assert(chains.includes(revised?newValue:oldValue));
  if(id==='1513')assert(chains.includes(version==='4.0.3'?'治疗量提升50%':'治疗量提升30%'));
  if(id==='1213')assert.equal(chains.includes('最多额外提升60点，持续30秒'),version==='4.0.3');
 }
 const digger=await open('#beta-echo/6000226'+query);
 assert.equal(digger.includes('期间可调整方向'),version==='4.0.3');
 for(const [id,oldValue,newValue] of [['6000236','七段','八段'],['6000237','七段','八段'],['6000238','四段','三段']]){
  assert((await open('#beta-echo/'+id+query)).includes(revised?newValue:oldValue));
 }
}
html=await open('#beta/1513?version=4.0.3');
assert.match(html,/data-beta-version="from"[^>]*>[^]*?value="4\.0\.0\+2" selected/);
assert(html.includes('<del>30%</del>')&&html.includes('<ins>50%</ins>'));
html=await open('#beta/1513?version=4.0.3&from=4.0.0');
assert(html.includes('旧 · 4.0.0</small>')&&html.includes('新 · 4.0.3</small>'));
html=await open('#beta-weapon/21010114?version=4.0.3');
assert(html.includes('?version=4.0.0%2B2"')&&html.includes('?version=4.0.0"'));
html=await open('#echo/6000197');assert(html.includes('#beta-echo/6000197?version=4.0.0'));
html=await open('#beta-echo/6000197?version=4.0.0');assert(html.includes('<h2>异相</h2>'));
html=await open('#echo?q=6000197');assert.equal(nodes.get('#results').innerHTML.match(/<article/g)?.length,1);
html=await open('#echo?group=40');assert(html.includes('心怀明日之誓'));assert(nodes.get('#results').innerHTML.includes('#beta-echo/6000226?version='+latestFor('echoes','6000226')+'"'));
for(const [kind,id,query] of [['character','1213','安娜'],['character','1513','Lucielle'],['weapon','21030086','喵呜'],['echo','6000252','6000252']]){
 await open('#'+kind+'?q='+encodeURIComponent(query));
 assert(nodes.get('#results').innerHTML.includes('/'+id+'?version='+latestFor(kind==='echo'?'echoes':kind+'s',id)+'"'),query);
}
html=await open('#beta-weapon/80080010?version=4.0.0');assert(html.includes('武器投影，仅改变武器外观。'));
assert(!html.includes('data-tab="materials"'));
html=await open('#character');assert(html.includes('正式服 3.8 · 预览 4.0.0'));
html=await open('#beta/1213?version=4.0.0');assert(html.includes('data-fav="character:1213"'));
assert(!html.includes('#team-builder?character=1213'));
events.click({target:{closest:()=>({dataset:{fav:'character:1213'}})}});
assert.deepEqual(JSON.parse(storage.get('baichao-favorites')),['character:1213']);
html=await open('#favorites');assert(html.includes('#beta/1213?version='+latestFor('characters','1213')+'"'));
html=await open('#character/1512');assert(html.includes('莉莉'));assert(html.includes('熏香绽放'));assert(html.includes('63.62%'));assert(!html.includes('版本资料 3.8.'));
assert(html.includes('assets/github-media/4d8fe3c344ada484937b56b3.webp'));assert(html.includes('联邦城'));assert(html.includes('克洛瑞德医师联盟'));assert(!html.includes('<s>'));assert(!html.includes('</s>'));
html=await open('#character/1211');assert(html.includes('残星会'));assert(!html.includes('<s>'));assert(!html.includes('</s>'));
html=await open('#character/1512');events.click({target:{closest:()=>({dataset:{tab:'materials'},hasAttribute:()=>false})}});assert(nodes.get('main').innerHTML.includes('绮梦百合'));assert(nodes.get('main').innerHTML.includes('技能材料合计'));
html=await open('#weapon/21030076');assert(html.includes('安魂'));assert(html.includes('重击造成治疗时'));assert(html.includes('落梦归魂'));assert(html.includes('30秒'));assert(!html.includes('Stay tuned'));assert(!html.includes('资料尚未完善'));assert(!html.includes('{7}'));
events.change({target:{dataset:{control:'refine'},value:'5'}});assert(nodes.get('#detail-content').innerHTML.includes('48%'));assert(!nodes.get('#detail-content').innerHTML.includes('{7}'));
for(const ident of ['6000145','6010052','390180010','391070105','391077024','391080003'])await open('#echo/'+ident);
html=await open('#character/1312');assert(html.includes('下落攻击耐力消耗'));assert(!html.includes('普攻·解伞形·旋雷破第二段伤害'));assert(!html.includes('#beta/1312'));
html=await open('#weapon/21020107');assert(html.includes('未拥有并获得同奏'));assert(html.includes('100点'));assert(!html.includes('#beta-weapon/21020107'));
events.change({target:{dataset:{control:'skillLevel'},value:'10'}});html=await open('#character/1508');assert(html.includes('17.45%*8'));events.change({target:{dataset:{control:'skillLevel'},value:'1'}});assert(nodes.get('main').innerHTML.includes('8.78%*8'));
console.log('Reviewed content passed: released Lily/Lullaby routes and text, local materials, five refinements, six new Echoes, hidden released beta cards, corrected Suoming and merged weapon effects.');
