import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {initLanguage,setLanguage,getLanguage,translateText,gameText,localizedPreview,localizeDOM,readLanguagePack} from '../web/assets/i18n.js?v=20261103-wiki1';
import {echoCost,imageLookupKey,plain,paramsAt} from '../web/assets/core.js';
const read=async file=>JSON.parse(await fs.readFile(new URL('../web/'+file,import.meta.url)));
const meta=await read('data/index.json'),packed=await fs.readFile(new URL('../web/data/locales/en.game.json.gz',import.meta.url)),data=JSON.parse(gunzipSync(packed));
assert.equal(data.source.commit,meta.provenance.commit);assert(!('' in data.texts));
const browserDecoded=await readLanguagePack(new Response(gunzipSync(packed),{headers:{'Content-Encoding':'gzip'}}));assert.equal(browserDecoded.source.commit,data.source.commit);assert.equal(browserDecoded.names['今汐'],'Jinhsi');
let requests=0;globalThis.fetch=async url=>{assert.equal(url,'data/locales/en.game.json.gz');requests++;return new Response(packed);};
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
await initLanguage(meta.provenance.commit);assert.equal(getLanguage(),'zh');assert.equal(requests,0,'Chinese should not download English text');
await setLanguage('en');assert.equal(requests,1);assert.equal(storage.get('baichao-language'),'en');
for(const [version,wording] of [['4.0.0','Dealing Resonance Liberation DMG increases'],['4.0.0+2','After dealing Resonance Liberation DMG,']]){
 const weapon=await read(`data/beta/${version}/weapon/21010114.json`);
 assert(plain(localizedPreview(weapon).effect,paramsAt(weapon.param,1)).includes(wording));
}
assert.equal(translateText('资料首页'),'Home');assert.equal(translateText('声骸图鉴'),'Echo Catalog');
assert.equal(translateText('共 5 条 / 187 条资料'),'5 of 187 entries');
assert.equal(translateText('选择第 2 位角色'),'Select Resonator 2');
assert.equal(translateText('1. 队伍 1'),'1. Team 1');
assert.equal(translateText('编辑队伍 1'),'Edit Team 1');
assert.equal(translateText('查看今汐档案'),'View Jinhsi profile');
assert.equal(translateText('  今汐 / 长离 / 维里奈  '),'  Jinhsi / Changli / Verina  ');
assert.equal(gameText('今汐'),'Jinhsi');
const rue=await read(`data/${meta.snapshot}/weapon/21020107.json`);assert.equal(gameText(rue.effect),data.texts[rue.effect]);assert(data.texts[rue.effect].includes('fewer than'));
assert(!/[\u4e00-\u9fff]/.test(translateText('花满梦土 / 重击·编织的梦之童话祈梦之愿治疗量 / Lv.10')));assert.equal(translateText('旧 · 3.8.1'),'Earlier · 3.8.1');
assert.equal(gameText('莉莉'),'Lily');assert.equal(gameText('安魂'),'Lullaby');
assert.equal(translateText('同奏'),'Unison');
const recommendations=await read('data/team-recommendations.json');
for(const team of recommendations.teams.filter(t=>t.characters.includes('1512'))){
 for(const text of [team.kind,team.rotation,team.requirements,team.references[0].kind]){
  assert(!/[\u4e00-\u9fff]/.test(translateText(text)),text);
 }
}
const notice=JSON.parse(await fs.readFile(new URL('./data/echo-name-notice.json',import.meta.url)));
for(const {zh,en} of Object.values(notice.names))assert.equal(gameText(zh),en);
assert.equal(gameText('绮梦百合'),'Reverie Lily');
assert.equal(translateText('搜索共鸣者'),'Search Resonators');
assert.equal(translateText('寒光技能等级'),`${gameText('寒光')} skill level`);
assert.equal(translateText('漂泊者·导电'),gameText('漂泊者·导电'));
assert.equal(translateText('普通模式 · 共 3 队 · 10/23/2026'),'Normal mode · 3 teams · 10/23/2026');
for(const value of ['莫宁必须1链；莫特斐高阶华彩乐段、莫宁高阶异响空灵，作者未测一阶。嘉贝莉娜共效115%～120%，建议120%+。仅打桩演示。','千咲主C需3+1及以上；视频具体配置请另行确认。'])assert(!/[\u4e00-\u9fff]/.test(translateText(value)),value);
const detail=await read(`data/${meta.snapshot}/character/1304.json`),skill=detail.skill_trees['1'].skill;
assert(/[a-z]/i.test(plain(skill.desc,paramsAt(skill.param,10))));assert(!/[\u4e00-\u9fff]/.test(plain(skill.desc,paramsAt(skill.param,10))));
assert.equal(translateText('<script>'),'<script>','Translation must not inject markup');
const textNode={nodeValue:'资料首页',parentElement:{closest:()=>null}},originalVideo={nodeValue:'原始视频标题',parentElement:{closest:()=>true}};
const attributes=new Map([['placeholder','搜索角色名、拼音首字母或 ID']]),input={closest:()=>null,getAttribute:k=>attributes.get(k)??null,setAttribute:(k,v)=>attributes.set(k,v)};
const root={querySelectorAll:()=>[input]};globalThis.NodeFilter={SHOW_TEXT:4};
globalThis.document={body:root,title:'今汐 · 白潮资料站',documentElement:{},querySelector:()=>null,createTreeWalker:()=>{let i=0;return {nextNode:()=>[textNode,originalVideo][i++]||null};}};
localizeDOM();assert.equal(textNode.nodeValue,'Home');assert.equal(originalVideo.nodeValue,'原始视频标题');assert.equal(attributes.get('placeholder'),'Search by name, pinyin initials or ID');assert.equal(document.title,'Jinhsi · Baichao Wiki');
await setLanguage('zh');assert.equal(textNode.nodeValue,'资料首页');assert.equal(attributes.get('placeholder'),'搜索角色名、拼音首字母或 ID');assert.equal(document.title,'今汐 · 白潮资料站');
await setLanguage('en');textNode.nodeValue='角色列表';localizeDOM();assert.equal(textNode.nodeValue,'Roster');await setLanguage('zh');assert.equal(textNode.nodeValue,'角色列表');
delete globalThis.document;
await setLanguage('zh');assert.equal(translateText('资料首页'),'资料首页');assert.equal(gameText(skill.desc),skill.desc);
await setLanguage('en');assert.equal(requests,1,'Reuse English data when toggling');await setLanguage('zh');
for(const [tier,cost] of [[0,1],[1,3],[2,4],[3,4]])assert.equal(echoCost({intensity:tier}),cost);
assert.equal(echoCost({intensity_code:3}),4);assert.equal(echoCost({cost:3}),3);assert.equal(echoCost({}),null);
const key=imageLookupKey('/Game/Aki/UI/UIResources/Test/Icon.Icon');assert.equal(key,'https://static.nanoka.cc/assets/ww/UIResources/Test/Icon.webp');
assert.equal(imageLookupKey('assets/test.webp'),'assets/test.webp');
console.log('Localization passed: pinned English data, lazy loading, preference persistence, reversible switching, official skill text, special conditions, COST tiers and image lookup keys.');

const {highlightedDiff}=await import('../web/assets/versions.js');const translatedDiff=highlightedDiff('伤害提升10%，持续5秒。','伤害提升20%，持续5秒。');assert(translatedDiff.before.includes('<del>'));
await setLanguage('en');const versionDiff=highlightedDiff('旧 · 3.8.1','新 · 3.8.3');assert(!/[\u4e00-\u9fff]/.test(versionDiff.before+versionDiff.after));
