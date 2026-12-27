// Data and render smoke check in Node; does not replace a real browser layout test.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const web=process.env.WIKI_TEST_DATA_DIR||path.resolve(import.meta.dirname,'../web');
class Element {constructor(){this.innerHTML='';this.textContent='';this.value='';this.dataset={};this.classList={toggle(){},contains(){return false;}};}setAttribute(){} remove(){} addEventListener(){} removeEventListener(){} querySelector(s){return nodes.get(s)||null;} }
const nodes=new Map(['main','#results','#result-count','#sort','#group','#side-version','#detail-content','#team-builder-root','#tb-roster-list','#tb-message'].map(k=>[k,new Element()]));
const events={},winEvents={};
globalThis.document={querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f,createElement:()=>new Element(),body:{append(){}}};
globalThis.location={hash:'#home'};
globalThis.history={replaceState:(_a,_b,url)=>location.hash=url};
globalThis.window={addEventListener:(n,f)=>winEvents[n]=f,scrollY:0,scrollTo(x,y){this.scrollY=y;}};
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
globalThis.fetch=async uri=>{assert(!/^https?:/.test(uri),'Site must use local data');try{if(uri.endsWith('.gz'))return new Response(await fs.readFile(path.join(web,uri)));return {ok:true,status:200,json:async()=>JSON.parse(await fs.readFile(path.join(web,uri),'utf8'))};}catch{return {ok:false,status:404};}};
await import('../web/assets/app.js');
const meta=JSON.parse(await fs.readFile(path.join(web,'data/index.json'),'utf8'));
const registry=JSON.parse(await fs.readFile(path.join(web,'data/beta/index.json'),'utf8'));
const {catalogEntries,betaVersionsForKind}=await import('../web/assets/catalog-order.js');
assert(nodes.get('main').innerHTML.includes('探索每一段旅程'));
const acquisitions=JSON.parse(await fs.readFile(path.join(web,'data/weapon-acquisition.json')));
let count=0;
for(const kind of ['character','weapon','echo']){
 const list=JSON.parse(await fs.readFile(path.join(web,'data',meta.snapshot,kind+'.json'),'utf8'));
 location.hash='#'+kind;await winEvents.hashchange();const total=catalogEntries(kind,Object.entries(list).map(([id,d])=>({...d,id})),registry).length;assert.equal(nodes.get('#result-count').textContent,`共 ${total} 条 / ${total} 条资料`);
 for(const [id,entry] of Object.entries(list)){
  location.hash='#'+kind+'/'+id;await winEvents.hashchange();
  const html=nodes.get('main').innerHTML;
  assert(!html.includes('暂时无法打开资料'),kind+'/'+id+' failed');
  assert(html.includes(kind==='character'?'pilot-top':'detail-hero'),kind+'/'+id+' hero missing');
  if(kind==='weapon'){
   assert.equal(html.includes('class="panel weapon-acquisition"'),!!acquisitions[id]);
   if(id==='21010114'){
    assert.equal(entry.zh,'旧齿');assert.equal(entry.type,1);assert.equal(entry.rank,4);
    assert(html.includes('完成奇谭任务「风沙散于荒野」获得。'));
    assert(html.includes('2027年1月14日10:00（服务器时间），永久开放。'));
    assert(html.includes('协助安娜进行第二次竞拍')&&html.includes('接取卡卡罗的飞讯'));
    assert(html.includes('https://mc.kurogames.com/main/news/detail/6045'));
    assert(html.indexOf('获取方式')<html.indexOf('基础属性'));
    const {setLanguage}=await import('../web/assets/i18n.js?v=20261103-wiki1');
    await setLanguage('en');
    const en=nodes.get('main').innerHTML;
    for(const part of ['How to obtain','Dust on the Old Trail','January 14, 2027','server time','Help Anna with the second bid','Calcharo'])assert(en.includes(part),part);
    assert(!en.includes('风沙散于荒野'));
    await setLanguage('zh');assert(nodes.get('main').innerHTML.includes('风沙散于荒野'));
   }
  }
  count++;
 }
}
location.hash='#character/1304';await winEvents.hashchange();
events.change({target:{dataset:{control:'skillLevel'},value:'1'}});
assert(nodes.get('main').innerHTML.includes('33.43%'));
events.change({target:{dataset:{control:'skillLevel'},value:'10'}});
assert(nodes.get('main').innerHTML.includes('66.47%'));
events.click({target:{closest:()=>({dataset:{tab:'overview'},hasAttribute:()=>false})}});
events.change({target:{dataset:{control:'charLevel'},value:'20'}});
assert(nodes.get('main').innerHTML.includes('2,830')||nodes.get('main').innerHTML.includes('2830'));
events.change({target:{dataset:{control:'stage'},value:'0'}});
assert(nodes.get('main').innerHTML.includes('2253'));
events.click({target:{closest:()=>({dataset:{fav:'character:1304'}})}});
assert(JSON.parse(storage.get('baichao-favorites')).includes('character:1304'));
location.hash='#character';await winEvents.hashchange();
events.input({target:{id:'search',value:'今汐'}});
assert(nodes.get('#result-count').textContent.startsWith('共 1 条'));
for(const route of ['teams','favorites','about','beta']){location.hash='#'+route;await winEvents.hashchange();assert(!nodes.get('main').innerHTML.includes('暂时无法打开资料'));}
console.log(`Render checks passed: ${count} detail records, local fetches, skill levels, ascension stages, favorites, search, auxiliary pages.`);

location.hash='#lab';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('数据来源与更新'));
if(meta.provenance){const status=JSON.parse(await fs.readFile(path.join(web,'data/source-status.json'),'utf8').catch(()=>'{"current":{}}'));if(status.current?.commit===meta.provenance.commit)assert(nodes.get('main').innerHTML.includes(status.updateAvailable?'发现新的正式服资源':'最近一次检查未发现更新'));}
location.hash='#character/1304?source=github';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('GITHUB 原始配置'));
assert(!nodes.get('main').innerHTML.includes('存在异常，如有疑问请联系官方客服'));
assert(nodes.get('main').innerHTML.includes('同奏持续时间'));
assert(nodes.get('main').innerHTML.includes('66.47%'));
events.change({target:{dataset:{skillLevel:'1'},value:'1',hasAttribute:()=>false}});
assert(nodes.get('main').innerHTML.includes('33.43%'));
events.change({target:{dataset:{control:'skillLevel'},value:'10',hasAttribute:()=>false}});
assert(nodes.get('main').innerHTML.includes('66.47%'));
events.change({target:{dataset:{},checked:true,hasAttribute:k=>k==='data-simple'}});
assert(!nodes.get('main').innerHTML.includes('进行最多4段的连续攻击'));
events.change({target:{dataset:{control:'charLevel'},value:'20',hasAttribute:()=>false}});
assert(nodes.get('main').innerHTML.includes('2830'));
events.change({target:{dataset:{control:'stage'},value:'0',hasAttribute:()=>false}});
assert(nodes.get('main').innerHTML.includes('2253'));
events.click({target:{closest:()=>({dataset:{tab:'materials'},hasAttribute:()=>false})}});
assert(nodes.get('main').innerHTML.includes('龙吐珠'));
assert(nodes.get('main').innerHTML.includes('2,030,000'));
assert(nodes.get('main').innerHTML.includes('技能材料合计'));
events.click({target:{closest:()=>({dataset:{tab:'chains'},hasAttribute:()=>false})}});
assert(nodes.get('main').innerHTML.includes('共鸣链 6'));
console.log('GitHub pilot checks passed: local data, source routing, independent skill levels, simple text, ascension stages, materials and chains.');

location.hash='#beta';await winEvents.hashchange();assert(!nodes.get('main').innerHTML.includes('?version=4.0.'));
for(const [preview,live] of [['beta/1213','character/1213'],['beta-echo/6000226','echo/6000226'],['beta-weapon/80080010','weapon/80080010']]){
 location.hash='#'+preview+'?version=4.0.0%2B2';await winEvents.hashchange();
 const [kind,id]=live.split('/');
 if(betaVersionsForKind(registry,kind,id).length){
  assert(nodes.get('main').innerHTML.includes('该版本资料不可用'));
 }else{
  assert.equal(location.hash,'#'+live);
  assert(!nodes.get('main').innerHTML.includes('暂时无法打开资料'));
 }
}
location.hash='#character/1506';await winEvents.hashchange();assert(nodes.get('main').innerHTML.includes('菲比'));assert(nodes.get('main').innerHTML.includes('衍射'));assert(!nodes.get('main').innerHTML.includes('JINHSI'));
console.log('All-character layout and released-version beta exclusion checks passed.');

location.hash='#character/1304';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('#team-builder?character=1304'));
location.hash='#teams';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('打开配队工作台'));
location.hash='#team-builder?character=1304';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('配队工作台'));
assert(nodes.get('#team-builder-root').innerHTML.includes('已收录完整配队'));
assert(nodes.get('#team-builder-root').innerHTML.includes('href="#character/1304"'));
assert.equal(location.hash,'#team-builder');
location.hash='#character/1105';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('pilot-top'));
location.hash='#team-builder';await winEvents.hashchange();
assert(nodes.get('#team-builder-root').innerHTML.includes('三人编队已就绪')===false);
assert(nodes.get('#team-builder-root').innerHTML.includes('1/3'));
console.log('Team builder routing passed: navigation, preselection, profile links and return-state preservation.');

location.hash='#teams?character=1206';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('BV1LERPYUEQs'));
assert(!nodes.get('main').innerHTML.includes('BV1JeAwegEUy'));
assert(nodes.get('main').innerHTML.includes('href="#character/1206"'));
events.change({target:{id:'team-character',value:'1506',dataset:{}}});await winEvents.hashchange();
assert.equal(location.hash,'#teams?character=1506');assert(nodes.get('main').innerHTML.includes('BV1JeAwegEUy'));
location.hash='#character/1412';await winEvents.hashchange();
events.click({target:{closest:()=>({dataset:{tab:'teams'},hasAttribute:()=>false})}});
assert(nodes.get('main').innerHTML.includes('BV1E7Awz8Evn'));
assert(nodes.get('main').innerHTML.includes('第三人与适用链数按具体片段查看'));
location.hash='#team-builder?character=1412';await winEvents.hashchange();
assert(nodes.get('#team-builder-root').innerHTML.includes('BV1E7Awz8Evn'));
assert(nodes.get('#team-builder-root').innerHTML.includes('角色攻略与手法参考'));
console.log('Workbook integration UI passed: role filtering, Brant and Phoebe sources, character guide tabs and builder guide display.');

location.hash='#echo';await winEvents.hashchange();
const echoCards=nodes.get('#results').innerHTML;
assert(echoCards.includes('COST 1'));assert(echoCards.includes('COST 3'));assert(echoCards.includes('COST 4'));
assert(!/<span class="badge">\d+<\/span>/.test(echoCards),'Echo badges must not show internal IDs');
location.hash='#echo/6000038';await winEvents.hashchange();
assert(nodes.get('main').innerHTML.includes('编号：6000038 · COST 1'));
console.log('Echo catalog passed: COST badges and IDs retained in detail pages.');

location.hash='#echo';await winEvents.hashchange();window.scrollY=640;
location.hash='#echo/6000038';await winEvents.hashchange();assert.equal(window.scrollY,0,'New routes must start at the top');
location.hash='#echo';await winEvents.hashchange();assert.equal(window.scrollY,640,'Returning to a list must restore its scroll position');
console.log('Hash route scroll restoration passed.');

location.hash='#character/1304';await winEvents.hashchange();assert(nodes.get('main').innerHTML.includes('id="tab-skills"'));assert(nodes.get('main').innerHTML.includes('aria-labelledby="tab-skills"'));assert(nodes.get('main').innerHTML.includes('tabindex="-1"'));
const tabButtons=['skills','chains','materials','overview','teams'].map(key=>({dataset:{tab:key},focus(){this.focused=true;}}));
document.querySelectorAll=selector=>selector==='.tabs [role="tab"][data-tab]'?tabButtons:[];
document.querySelector=selector=>{const match=selector.match(/^\[data-tab="(.+)"\]$/);return match?tabButtons.find(t=>t.dataset.tab===match[1]):nodes.get(selector)||null;};
let prevented=false;events.keydown({target:{closest:()=>tabButtons[0]},key:'ArrowRight',preventDefault(){prevented=true;}});
assert(prevented);assert(tabButtons[1].focused);assert(nodes.get('main').innerHTML.includes('aria-labelledby="tab-chains"'));assert(nodes.get('main').innerHTML.includes('data-tab="chains" class="active"'));
console.log('Tab ARIA relationships, roving tabindex and arrow-key focus passed.');
const activeNav={scrollIntoView(options){this.options=options;}};document.querySelector=selector=>selector==='[data-nav].active'?activeNav:nodes.get(selector)||null;
location.hash='#about';await winEvents.hashchange();assert.equal(activeNav.options.inline,'center');assert.equal(activeNav.options.block,'nearest');
console.log('Active mobile navigation is scrolled into view.');

events.click({target:{closest:()=>({dataset:{fav:'character:1304'}})}});
events.click({target:{closest:()=>({dataset:{fav:'character:999999'}})}});
location.hash='#favorites';await winEvents.hashchange();assert(nodes.get('main').innerHTML.includes('还没有收藏资料'),'Stale favorites must not suppress the empty state');assert.deepEqual(JSON.parse(storage.get('baichao-favorites')),[],'Stale favorites must be removed from storage');
console.log('Stale favorite cleanup and visible empty state passed.');
