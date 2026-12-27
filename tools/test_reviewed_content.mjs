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
const read=async file=>JSON.parse(await fs.readFile(path.join(web,'data',file),'utf8'));
const meta=await read('index.json'),registry=await read('beta/index.json');
assert.equal(registry.releasedGameVersion,meta.provenance.gameVersion);
const {eligibleBetaVersions}=await import('../web/assets/versions.js');
assert.equal(eligibleBetaVersions(registry).length,registry.versions.length,'Invalid or released preview in the published index');
const notice=await read('../../tools/data/echo-name-notice.json');
const echoes=await read(meta.snapshot+'/echo.json');
const newEchoes=[...Array.from({length:21},(_,i)=>String(6000226+i)),'6000252','6010197','6010234','6010236'];
for(const id of newEchoes){
 const {zh,en}=echoes[id];
 assert(zh&&en&&!zh.includes('名称待公开')&&en!=='Stay tuned',id);
 if(notice.names[id])assert.deepEqual({zh,en},notice.names[id]);
 for(const q of [zh,en,id]){
  await open('#echo?q='+encodeURIComponent(q));
  assert(nodes.get('#results').innerHTML.includes('#echo/'+id+'"'),q);
 }
 const page=await open('#echo/'+id);
 assert(page.includes(zh)&&page.includes('声骸技能')&&page.includes('COST '),id);
 assert(!page.includes('版本资料 4.0.'));
}
for(const id of ['6000236','6000237','6010236'])assert((await open('#echo/'+id)).includes('24.06%'));
let html=await open('#echo?group=40');
assert(html.includes('心怀明日之誓')&&html.includes('血棘权欲之路'));
assert(nodes.get('#results').innerHTML.includes('#echo/6000226"'));
for(const [kind,id,query] of [['character','1213','安娜'],['character','1513','Lucielle'],['weapon','21030086','喵呜'],['weapon','21050126','魇欲'],['weapon','21010114','旧齿']]){
 await open('#'+kind+'?q='+encodeURIComponent(query));
 assert(nodes.get('#results').innerHTML.includes('#'+kind+'/'+id+'"'),query);
}
html=await open('#weapon/80080010');
assert(html.includes('投影·不复往昔')&&html.includes('武器投影，仅改变武器外观。'));
assert(!html.includes('data-tab="materials"'));
assert((await open('#weapon/21030086')).includes('10%生命上限'));
for(const [id,value] of [['1513','1450%'],['1213','16秒']]){
 html=await open('#character/'+id);
 assert(html.includes('#team-builder?character='+id)&&html.includes('data-fav="character:'+id+'"'));
 events.click({target:{closest:()=>({dataset:{tab:'chains'},hasAttribute:()=>false})}});
 assert(nodes.get('main').innerHTML.includes(value));
}
events.click({target:{closest:()=>({dataset:{fav:'character:1213'}})}});
assert.deepEqual(JSON.parse(storage.get('baichao-favorites')),['character:1213']);
html=await open('#favorites');assert(html.includes('#character/1213"'));
html=await open('#character/1512');assert(html.includes('莉莉'));assert(html.includes('熏香绽放'));assert(html.includes('63.62%'));assert(!html.includes('版本资料 3.8.'));
assert(html.includes('assets/github-media/4d8fe3c344ada484937b56b3.webp'));assert(html.includes('联邦城'));assert(html.includes('克洛瑞德医师联盟'));assert(!html.includes('<s>'));assert(!html.includes('</s>'));
html=await open('#character/1211');assert(html.includes('残星会'));assert(!html.includes('<s>'));assert(!html.includes('</s>'));
html=await open('#character/1512');events.click({target:{closest:()=>({dataset:{tab:'materials'},hasAttribute:()=>false})}});assert(nodes.get('main').innerHTML.includes('绮梦百合'));assert(nodes.get('main').innerHTML.includes('技能材料合计'));
html=await open('#weapon/21030076');assert(html.includes('安魂'));assert(html.includes('重击造成治疗时'));assert(html.includes('落梦归魂'));assert(html.includes('30秒'));assert(!html.includes('Stay tuned'));assert(!html.includes('资料尚未完善'));assert(!html.includes('{7}'));
events.change({target:{dataset:{control:'refine'},value:'5'}});assert(nodes.get('#detail-content').innerHTML.includes('48%'));assert(!nodes.get('#detail-content').innerHTML.includes('{7}'));
for(const ident of ['6000145','6010052','390180010','391070105','391077024','391080003'])await open('#echo/'+ident);
html=await open('#character/1312');assert(html.includes('下落攻击耐力消耗'));assert(!html.includes('普攻·解伞形·旋雷破第二段伤害'));assert(!html.includes('#beta/1312?version=4.0.'));
html=await open('#weapon/21020107');assert(html.includes('未拥有并获得同奏'));assert(html.includes('100点'));assert(!html.includes('#beta-weapon/21020107?version=4.0.'));
events.change({target:{dataset:{control:'skillLevel'},value:'10'}});html=await open('#character/1508');assert(html.includes('17.45%*8'));events.change({target:{dataset:{control:'skillLevel'},value:'1'}});assert(nodes.get('main').innerHTML.includes('8.78%*8'));
console.log('Reviewed content passed: released Lily/Lullaby routes and text, local materials, five refinements, 4.0 release details and all 25 new Echoes, hidden released beta cards, corrected Suoming and merged weapon effects.');
