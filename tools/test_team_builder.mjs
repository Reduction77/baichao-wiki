import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {configureMatrixRules,matrixPermanent,matrixCurrent,defaultState,parseState,characterMap,uses,limitFor,unavailableReason,budgetConflicts,selectCharacter,saveTeam,recommend,matchingTeams} from '../web/assets/team-builder-core.js';
import {createTeamBuilder} from '../web/assets/team-builder.js';
const web=new URL('../web/',import.meta.url);
const profiles=JSON.parse(await fs.readFile(new URL('data/team-builder.json',web)));
const records=JSON.parse(await fs.readFile(new URL('data/teams.json',web)));
const config=JSON.parse(await fs.readFile(new URL('data/team-recommendations.json',web)));

const meta=JSON.parse(await fs.readFile(new URL('data/index.json',web)));
const chars=characterMap(profiles);
assert.equal(profiles.source.commit,meta.provenance.commit);
assert.equal(Object.keys(profiles.aliases).length,meta.counts.character);
assert.equal(new Set(profiles.characters.map(p=>p.name)).size,profiles.characters.length);
for(const p of chars.values()){assert(p.tags.length);assert(p.roles.length);for(const id of p.aliases)assert.equal(profiles.aliases[id],p.id);}
const jinhsi=chars.get('1304'),zhezhi=chars.get('1105');
for(const p of profiles.characters.filter(p=>p.primary==='main'))assert(config.teams.some(t=>t.mains.includes(p.id)),p.name+' lacks a sourced team');
for(const t of config.teams){assert.equal(t.characters.length,3);assert.equal(new Set(t.characters.map(id=>chars.get(id)?.family)).size,3);for(const key of t.sourceIds){const v=config.sources[key];assert.match(v.url,/^https:\/\/www.bilibili.com\/video\/BV/);assert(!/打游戏的老二|长风ei|久晨ovo/.test(v.up));}}
let s=defaultState();selectCharacter(s,'1304',chars);
assert(recommend(s,profiles,config).some(p=>p.id==='1105'));
assert(recommend(s,profiles,config).some(p=>p.id==='1503'));
s=defaultState();selectCharacter(s,'1105',chars);
assert(recommend(s,profiles,config).filter(p=>p.primary==='main').some(p=>p.id==='1304'));
assert(recommend(s,profiles,config).filter(p=>p.primary==='main').some(p=>p.id==='1107'));
s.excluded=['1304'];assert(!recommend(s,profiles,config).some(p=>p.id==='1304'));
assert.equal(recommend(defaultState(),profiles,config).length,0);
s=defaultState();for(const id of ['1304','1105','1503'])assert.equal(selectCharacter(s,id,chars),'');
assert.equal(recommend(s,profiles,config).length,0);assert.match(selectCharacter(s,'1505',chars),/已满/);
assert.equal(saveTeam(s,chars),'');assert.equal(s.teams.length,1);assert.equal(s.draft.length,0);
assert.match(unavailableReason(s,jinhsi,chars),/次数/);
s.matrix=true;assert.equal(limitFor(s,jinhsi),1);assert.equal(limitFor(s,zhezhi),1);
assert.deepEqual(matrixPermanent,['1110','1505','1503','1307','1209','1103','1512','1513']);assert.deepEqual(matrixCurrent,['1308']);
for(const id of [...matrixPermanent,...matrixCurrent])assert.equal(limitFor(s,chars.get(id)),2,`${id} must have two uses in the current rules`);
s=defaultState();s.matrix=true;
for(const team of [['1512','1513','1308'],['1512','1513','1308']]){for(const id of team)assert.equal(selectCharacter(s,id,chars),'');assert.equal(saveTeam(s,chars),'');}
for(const id of ['1512','1513','1308'])assert.equal(uses(s,chars)[id],2);
for(const id of ['1512','1513','1308'])assert.match(selectCharacter(s,id,chars),/次数/);
assert.equal(budgetConflicts(s,chars).length,0);
s.matrix=false;assert.equal(budgetConflicts(s,chars).length,3);
s.teams.splice(0,1);assert.equal(budgetConflicts(s,chars).length,0);
// Atomic team matching: the electric and concerto systems must never cross-pollinate.
s=defaultState();s.draft=['1311','1309'];assert(recommend(s,profiles,config).some(p=>p.id==='1307'));assert(!recommend(s,profiles,config).some(p=>p.id==='1505'));
s.draft=['1311','1304'];assert(recommend(s,profiles,config).some(p=>p.id==='1505'));assert(!recommend(s,profiles,config).some(p=>p.id==='1307'));
s.draft=['1311','1601'];assert.equal(recommend(s,profiles,config).length,0);
s.draft=['1311'];s.excluded=[chars.get('1309').family];assert(!recommend(s,profiles,config).some(p=>p.id==='1307'),'Do not suggest a member if the full team cannot be completed');
const atomic={teams:[{characters:['1304','1105','1503'],system:'A',name:'A'},{characters:['1107','1601','1505'],system:'B',name:'B'}]};
s=defaultState();s.draft=['1304','1601'];assert.equal(matchingTeams(s,profiles,atomic).length,0);
const rover=profiles.characters.filter(p=>p.family==='rover');assert(rover.length>1);
const r=defaultState();selectCharacter(r,rover[0].id,chars);assert.match(selectCharacter(r,rover[1].id,chars),/已在当前/);
assert.throws(()=>parseState({schema:1,teams:[{characters:[rover[0].id,rover[1].id,'1304']}]},profiles),/重复/);
const restored=parseState({schema:1,matrix:true,teams:[{name:'<script>text</script>',characters:['1304','1105','1503']}],draft:['1502'],limits:{rover:3}},profiles);
assert.equal(restored.draft[0],profiles.aliases['1502']);assert.equal(restored.schema,4);assert(!('matrixPeriod' in restored));assert(!('matrixCharacter' in restored));assert(!('limits' in restored));assert.equal(limitFor(restored,jinhsi),1);
const legacy=parseState({schema:2,matrix:true,matrixCharacter:'1304',teams:[]},profiles);assert(!('matrixPeriod' in legacy));assert.equal(limitFor(legacy,jinhsi),1);assert.equal(limitFor(legacy,chars.get('1509')),1);
const oldPeriod=parseState({schema:3,matrix:true,matrixPeriod:'legacy-period',teams:[{characters:['1509','1304','1503']},{characters:['1509','1107','1512']}]},profiles);assert(!('matrixPeriod' in oldPeriod));assert.equal(oldPeriod.teams.length,2);assert.deepEqual(budgetConflicts(oldPeriod,chars).map(p=>p.id),['1509']);
for(const raw of [{schema:4,teams:[],matrixPeriod:'invalid'},{schema:4,teams:[],matrixCharacter:'1304'},{schema:99,teams:[]},{schema:1,teams:[{characters:['1304','1105','999999']}]},{schema:2,teams:[],matrixCharacter:['1304','1107']},{schema:2,teams:[],matrixCharacter:'unknown'},{schema:2,teams:[],limits:{rover:2}},{schema:1,teams:[{characters:['1304','1304','1503']}]},{schema:1,teams:[],excluded:['unknown']},{schema:1,teams:[{characters:['1304','1105']}]}])assert.throws(()=>parseState(raw,profiles));

globalThis.document={activeElement:null};
class Node{constructor(){this.innerHTML='';this.textContent='';this.value='';this.handlers={};this.dataset={};}addEventListener(n,f){this.handlers[n]=f;}removeEventListener(n){delete this.handlers[n];}focus(){document.activeElement=this;}showModal(){this.open=true;}querySelector(selector){const match=selector.match(/^\[data-tb="([^"]+)"\]$/);if(match){if(!nodes.has(selector)){const node=new Node();node.dataset.tb=match[1];nodes.set(selector,node);}return nodes.get(selector);}return nodes.get(selector)||null;}querySelectorAll(selector){return selector==='[data-tb]'?[...nodes.values()].filter(n=>n.dataset.tb):[];}}
const root=new Node(),nodes=new Map(['#tb-message','#tb-roster-list','#tb-import-text','#tb-import-error','#tb-role','.tb-dialog'].map(k=>[k,new Node()]));
const local=new Map();const storage={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)};
const builder=createTeamBuilder({profiles,teams:records,recommendations:config,img:()=>'<img src="assets/test.webp" alt="">',storage});
builder.mount(root);
function searchRoster(value){
 root.handlers.input({target:{id:'tb-search',value}});
 const html=nodes.get('#tb-roster-list').innerHTML;
 return [...html.matchAll(/data-tb="pick" data-id="(\d+)"/g)].map(match=>match[1]).sort();
}
for(const p of profiles.characters){
 assert.match(p.pinyinInitials,/^[a-z]+$/,p.name);
 assert.equal(p.pinyinInitials.length,[...p.name.replace(/[\s·]/gu,'')].length,p.name);
 assert(searchRoster(p.pinyinInitials).includes(p.id),p.name);
}
for(const query of ['守岸人','守 岸','岸人','sar',' ＳＡＲ ','s a'])assert(searchRoster(query).includes('1505'),query);
assert(!searchRoster('ar').includes('1505'),'Match pinyin only from the start');
assert(searchRoster('cl').includes('1205'));
for(const query of ['陆赫斯','陆 · 赫斯','LHS'])assert.deepEqual(searchRoster(query),['1510']);
for(const query of ['Lucilla','瑟菈','1109','lsl'])assert.deepEqual(searchRoster(query),['1109']);
assert.deepEqual(searchRoster('jx'),['1304','1405']);
assert.deepEqual(searchRoster('pbz'),rover.map(p=>p.id).sort());
for(const query of ['pbzdd','导电','1310'])assert.deepEqual(searchRoster(query),['1309']);
for(const [id,name,initials] of [['1213','安娜','an'],['1513','露希尔','lxe']]){
 for(const query of [name,initials,id])assert(searchRoster(query).includes(id),query);
}
assert.deepEqual(searchRoster('没有这个角色'),[]);
root.handlers.change({target:{id:'tb-element',value:String(jinhsi.element)}});
assert.deepEqual(searchRoster('jx'),['1304']);
root.handlers.change({target:{id:'tb-role',value:'sustain'}});
assert.deepEqual(searchRoster('jx'),[]);
for(const id of ['tb-element','tb-role'])root.handlers.change({target:{id,value:''}});
assert.equal(searchRoster('').length,profiles.characters.length);
const click=async(tb,extra={})=>root.handlers.click({target:{closest:()=>({dataset:{tb,...extra}})}});
const roleFilter=nodes.get('#tb-role');roleFilter.value='main';roleFilter.focus();root.handlers.change({target:roleFilter});assert.equal(document.activeElement,roleFilter,'Filter redraw must preserve focus');roleFilter.value='';root.handlers.change({target:roleFilter});
assert(root.innerHTML.includes('矩阵模式'));assert(root.innerHTML.includes(profiles.characters.length+' 个角色形态'));
await click('pick',{id:'1304'});
assert(root.innerHTML.includes('已收录完整配队'));assert(root.innerHTML.includes('bilibili.com/video/'));assert(!root.innerHTML.includes('伤害加深匹配'));
assert(root.innerHTML.includes('href="#character/1105"'));
await click('pick',{id:'1105'});await click('pick',{id:'1503'});
assert(root.innerHTML.includes('已收录完整配队'));
await click('left',{index:'2'});assert.deepEqual(builder.getState().draft,['1304','1503','1105']);
await click('save');assert.equal(builder.getState().teams.length,1);
assert(root.innerHTML.includes('href="#character/1304"'));
await click('matrix');assert.equal(builder.getState().matrix,true);
assert(!root.innerHTML.includes('tb-matrix-period'));assert(root.innerHTML.includes('本期矩阵规则'));assert(root.innerHTML.includes('釉瑚'));assert(!root.innerHTML.includes('下一期'));assert(!root.innerHTML.includes('tb-matrix-character'));assert(root.innerHTML.includes('每期固定可用 2 次'));assert(!root.innerHTML.includes('tb-default-limit'));assert(!root.innerHTML.includes('data-limit='));

await click('pick',{id:'1509'});assert.equal(builder.getState().draft.length,1);
await click('edit-team',{index:'0'});assert.equal(builder.getState().teams.length,1,'Editing must not overwrite a current draft');
await click('clear-draft');await click('edit-team',{index:'0'});assert.equal(builder.getState().teams.length,1);
assert.equal(builder.getState().draft.length,3);
await click('save');await click('import');assert.equal(nodes.get('.tb-dialog').open,true,'Import must use a modal dialog');nodes.get('#tb-import-text').value='{"schema":1,"teams":[{"characters":["1304","1105","9999"]}]}';
await click('confirm-import');assert.equal(builder.getState().teams.length,1);assert(nodes.get('#tb-import-error').textContent.includes('不存在'));
nodes.get('#tb-import-text').value=JSON.stringify({...builder.getState(),teams:[{name:'<script>unsafe</script>',characters:['1304','1105','1503']}]});
await click('confirm-import');assert(root.innerHTML.includes('&lt;script&gt;unsafe&lt;/script&gt;'));assert(!root.innerHTML.includes('<script>unsafe'));
await click('clear-teams');assert.equal(builder.getState().teams.length,1);await click('cancel-dialog');assert.equal(builder.getState().teams.length,1);assert.equal(document.activeElement.dataset.tb,'clear-teams','Closing a dialog must return focus to its trigger');
await click('clear-teams');await click('confirm-clear');assert.equal(builder.getState().teams.length,0);
const reopened=createTeamBuilder({profiles,img:()=>'',storage});reopened.mount(new Node());assert.deepEqual(reopened.getState(),builder.getState());
console.log('Team builder checks passed: released profiles, bidirectional recommendations, shared Rover quota, matrix budgets, ordering, persistence, safe import, links and UI events.');

const editableRoot=new Node(),editableStorage=new Map(),editable=createTeamBuilder({profiles,img:()=>'',storage:{getItem:k=>editableStorage.get(k),setItem:(k,v)=>editableStorage.set(k,v)}});editable.mount(editableRoot);
const editClick=async(tb,extra={})=>editableRoot.handlers.click({target:{closest:()=>({dataset:{tb,...extra}})}});
for(const team of [['1304','1105','1503'],['1509','1107','1307'],['1311','1309','1110']]){for(const id of team)await editClick('pick',{id});await editClick('save');}
const beforeEdit=editable.getState().teams;assert.deepEqual(beforeEdit.map(t=>t.name),['队伍 1','队伍 2','队伍 3']);assert.equal(new Set(beforeEdit.map(t=>t.id)).size,3);
await editClick('edit-team',{index:'0'});await editClick('save');const afterEdit=editable.getState().teams;assert.deepEqual(afterEdit,beforeEdit,'Editing must preserve IDs, names and positions');
await editClick('delete-team',{index:'1'});assert.equal(editable.getState().teams.length,2);assert(editableRoot.innerHTML.includes('撤销删除'));
await editClick('undo-delete');assert.deepEqual(editable.getState().teams,beforeEdit,'Undo must restore the deleted team at its original position');
await editClick('edit-team',{index:'0'});await editClick('clear-draft');assert.deepEqual(editable.getState().teams,beforeEdit,'Clearing an edited draft must not discard the original team');
console.log('Stable team IDs, in-place editing and ten-second delete undo passed.');

await editClick('edit-team',{index:'1'});
await editClick('remove',{index:'1'});
const resumed=createTeamBuilder({profiles,img:()=>'',storage:{
 getItem:key=>editableStorage.get(key),setItem:(key,value)=>editableStorage.set(key,value)
}});
const resumedRoot=new Node();resumed.mount(resumedRoot);
const resumeClick=(tb,extra={})=>resumedRoot.handlers.click({target:{closest:()=>({dataset:{tb,...extra}})}});
assert.deepEqual(resumed.getState().teams,beforeEdit);
assert.deepEqual(resumed.getState().draft,['1509','1307']);
await resumeClick('pick',{id:'1109'});
await resumeClick('save');
const changed=beforeEdit.map((team,index)=>index===1?{...team,characters:['1509','1307','1109']}:team);
assert.deepEqual(resumed.getState().teams,changed);
assert.equal(resumed.getState().editingTeamId,undefined);

await resumeClick('edit-team',{index:'1'});
for(let i=0;i<3;i++)await resumeClick('remove',{index:'0'});
assert.match(resumedRoot.innerHTML,/data-tb="clear-draft"\s*>取消编辑/);
await resumeClick('clear-draft');
assert.deepEqual(resumed.getState().teams,changed);
await resumeClick('matrix');
assert(resumedRoot.innerHTML.includes('每期固定可用 2 次：穗穗、守岸人、维里奈、卜灵、莫宁、白芷、莉莉、露希尔。'));
assert(resumedRoot.innerHTML.includes('本期额外可用 2 次：丽贝卡。'));
await resumeClick('delete-team',{index:'1'});
for(const id of ['1509','1512','1513'])await resumeClick('pick',{id});
await resumeClick('save');
const replacement=resumed.getState().teams;
await resumeClick('undo-delete');
assert.deepEqual(resumed.getState().teams,replacement);
assert.match(nodes.get('#tb-message').textContent,/次数已用完：琳奈。/);
// Editing releases this team's uses only for the draft. Undo still counts the saved team.
await resumeClick('edit-team',{index:'2'});
await resumeClick('pick',{id:'1509'});
await resumeClick('undo-delete');
assert.deepEqual(resumed.getState().teams,replacement);
await resumeClick('pick',{id:'1107'});
await resumeClick('save');
await resumeClick('undo-delete');
assert.equal(resumed.getState().teams.length,4);
assert.deepEqual(resumed.getState().teams[1],changed[1]);
assert.equal(budgetConflicts(resumed.getState(),chars).length,0);
console.log('Reload during editing, empty draft cancellation and matrix quota checks on undo passed.');

const configured=JSON.parse(await fs.readFile(new URL('data/matrix-rules.json',web)));
assert.deepEqual(configured.permanent,matrixPermanent);
assert.deepEqual(configured.current,matrixCurrent);
configureMatrixRules(configured,profiles);
const previousMatrix=parseState({...defaultState(),matrix:true,teams:[{characters:['1109','1512','1509']},{characters:['1109','1512','1308']}]},profiles);
assert.equal(previousMatrix.teams.length,2);
assert.deepEqual(budgetConflicts(previousMatrix,chars).map(p=>p.id),['1109']);
for(const [id,limit] of [['1512',2],['1513',2],['1308',2],['1109',1],['1509',1]])assert.equal(limitFor({...defaultState(),matrix:true},chars.get(id)),limit);
assert.equal(limitFor({...defaultState(),matrix:true},chars.get('1106')),1);
for(const [version,bonus] of [['4.0',2],['4.1',2],['5.0',1]]){
 configureMatrixRules(configured,{...profiles,version});
 for(const id of ['1512','1513','1308','1109']){
  assert.equal(limitFor({matrix:false},chars.get(id)),1);
  assert.equal(limitFor({matrix:true},chars.get(id)),id==='1308'?bonus:id==='1109'?1:2);
 }
}
configureMatrixRules({schema:1,permanent:['1503'],current:['1304']},profiles);
assert.equal(limitFor({...defaultState(),matrix:true},chars.get('1304')),2);
assert.equal(limitFor({...defaultState(),matrix:true},chars.get('1509')),1);
assert.throws(()=>configureMatrixRules({schema:1,permanent:['1503'],current:['1503']},profiles));
assert.throws(()=>configureMatrixRules({schema:1,permanent:[],current:['99999']},profiles));
configureMatrixRules(configured,profiles);
console.log('Published matrix JSON configuration and validation passed.');

// The published training UI must reuse the established Wiki storage key.
const previous=builder.getState();
previous.excluded=['1304'];
local.set('baichao-team-builder-v1',JSON.stringify(previous));
local.set('baichao-team-builder-training-preview-v1',JSON.stringify(defaultState()));
const integrated=createTeamBuilder({profiles,img:()=>'',storage,trainingImport:true});
const integratedRoot=new Node();integrated.mount(integratedRoot);
assert.deepEqual(integrated.getState(),previous);
assert(integratedRoot.innerHTML.includes('导入练度图'));
assert(!integratedRoot.innerHTML.includes('独立副本'));
await integratedRoot.handlers.click({target:{closest:()=>({dataset:{tb:'matrix'}})}});
assert.deepEqual(JSON.parse(local.get('baichao-team-builder-v1')),integrated.getState());
assert.deepEqual(JSON.parse(local.get('baichao-team-builder-training-preview-v1')),defaultState());
console.log('Production training UI preserves and updates the existing Wiki storage without switching to preview storage.');
const builderCss=await fs.readFile(new URL('assets/team-builder.css',web),'utf8');assert(/@media\(max-width:850px\)\{[^}]*\.tb-layout\{display:flex;flex-direction:column/.test(builderCss));assert(/\.tb-workspace>\.tb-current\{order:1\}/.test(builderCss));assert(/\.tb-roster\{order:2\}/.test(builderCss));
console.log('Mobile layout keeps the current team before the character roster.');

const deniedStorage={getItem(){throw new DOMException('denied','SecurityError');},setItem(){throw new DOMException('denied','SecurityError');},removeItem(){}};
const deniedRoot=new Node(),denied=createTeamBuilder({profiles,img:()=>'',storage:deniedStorage,trainingImport:true});denied.mount(deniedRoot);
assert(deniedRoot.innerHTML.includes('角色列表'));assert(deniedRoot.innerHTML.includes('此前保存的编队无法读取'));
await deniedRoot.handlers.click({target:{closest:()=>({dataset:{tb:'pick',id:'1304'}})}});
assert.deepEqual(denied.getState().draft,['1304']);assert(deniedRoot.innerHTML.includes('浏览器未允许保存'));assert(deniedRoot.innerHTML.includes('data-tb="training-undo" disabled'));
console.log('Storage denial keeps the team builder usable in memory and disables training undo.');
