// Recommendations require an explicitly sourced, complete three-character team.
export const roleNames={main:'主力输出',support:'协奏增益',sustain:'生存治疗'};
// Permanent allowances apply in every matrix period; temporary bonuses never stack.
export let matrixPermanent=['1110','1505','1503','1307','1209','1103','1512','1513'];
export let matrixCurrent=['1308'];
export function configureMatrixRules(rules,profiles){
 const families=new Set(profiles.characters.map(p=>p.family));
 if(!rules||rules.schema!==1||(rules.currentMajor!==undefined&&!Number.isInteger(rules.currentMajor))||!['permanent','current'].every(key=>Array.isArray(rules[key])&&rules[key].every(id=>typeof id==='string'&&families.has(id))&&new Set(rules[key]).size===rules[key].length)||rules.permanent.some(id=>rules.current.includes(id)))throw Error('矩阵规则暂时无法读取，请刷新重试。');
 const active=rules.currentMajor===undefined||String(profiles.version).split('.')[0]===String(rules.currentMajor);
 matrixPermanent=[...rules.permanent];matrixCurrent=active?[...rules.current]:[];
}
export const defaultState=()=>({schema:4,matrix:false,excluded:[],draft:[],teams:[]});
export function characterMap(profiles){return new Map(profiles.characters.map(p=>[p.id,p]));}
export function canonicalId(value,profiles){return profiles.aliases?.[String(value)]||null;}
export function uses(state,characters,skipTeamId=null){
 const counts={};
 for(const team of state.teams){
  if(skipTeamId&&team.id===skipTeamId)continue;
  for(const id of team.characters){const family=characters.get(id)?.family;if(family)counts[family]=(counts[family]||0)+1;}
 }
 return counts;
}
export function limitFor(state,p){return state.matrix&&(matrixPermanent.includes(p.family)||matrixCurrent.includes(p.family))?2:1;}
export function unavailableReason(state,p,characters){
 if(state.excluded.includes(p.family))return '未设为可用角色';
 if(state.draft.some(id=>characters.get(id)?.family===p.family))return '已在当前编队中';
 if((uses(state,characters,state.editingTeamId)[p.family]||0)>=limitFor(state,p))return '本轮使用次数已用完';
 if(state.draft.length>=3)return '当前编队已满';
 return '';
}
export function budgetConflicts(state,characters){const count=uses(state,characters),seen=new Set();return [...characters.values()].filter(p=>{if(seen.has(p.family))return false;seen.add(p.family);return (count[p.family]||0)>limitFor(state,p);});}
export function exhaustedMembers(state,characters,ids,skipTeamId=null){
 const count=uses(state,characters,skipTeamId);
 return ids.map(id=>characters.get(id)).filter(p=>p&&(count[p.family]||0)>=limitFor(state,p));
}
export function draftBudgetConflicts(state,characters){return exhaustedMembers(state,characters,state.draft,state.editingTeamId);}
export function unavailableMembers(state,characters,ids){return [...new Set(ids)].map(id=>characters.get(id)).filter(p=>p&&state.excluded.includes(p.family));}
export function selectCharacter(state,id,characters){const p=characters.get(id);if(!p)return '角色不存在';const why=unavailableReason(state,p,characters);if(why)return why;state.draft.push(id);return '';}
let teamSequence=0;
function newTeamId(teams){let id;do{id=`team-${Date.now().toString(36)}-${(++teamSequence).toString(36)}`;}while(teams.some(t=>t.id===id));return id;}
function newTeamName(teams){let n=1;while(teams.some(t=>t.name===`队伍 ${n}`))n++;return `队伍 ${n}`;}
export function saveTeam(state,characters){
 if(state.draft.length!==3)return '请选择三名角色后再暂存';
 const editing=state.editingTeamId&&state.teams.find(t=>t.id===state.editingTeamId);
 if(state.teams.length>=100&&!editing)return '最多暂存100支队伍，请先删除部分队伍。';
 const count=uses(state,characters,state.editingTeamId),families=new Set();
 for(const id of state.draft){const p=characters.get(id);if(!p||families.has(p.family))return '同一角色及漂泊者的不同形态不能在同队重复';families.add(p.family);if(state.excluded.includes(p.family))return '当前编队包含不可用角色，请先启用或替换该角色';if((count[p.family]||0)>=limitFor(state,p))return '当前编队超出可用次数，请调整';}
 if(editing)editing.characters=[...state.draft];
 else state.teams.push({id:newTeamId(state.teams),name:newTeamName(state.teams),characters:[...state.draft]});
 delete state.editingTeamId;state.draft=[];return '';
}
export function parseState(raw,profiles){
 if(!raw||typeof raw!=='object'||![1,2,3,4].includes(raw.schema)||!Array.isArray(raw.teams)||raw.teams.length>100)throw Error('不是有效的白潮配队文件，最多导入 100 支队伍');
 const characters=characterMap(profiles),state=defaultState();
 state.matrix=raw.matrix===true;
 const families=new Set([...characters.values()].map(p=>p.family));
 if(raw.schema===2){
  if(raw.matrixCharacter!==undefined&&(typeof raw.matrixCharacter!=='string'||(raw.matrixCharacter&&!families.has(raw.matrixCharacter))))throw Error('本期指定角色设置不正确');
  if(raw.limits!==undefined||raw.defaultLimit!==undefined)throw Error('旧版自定义次数设置无效，请使用当前矩阵规则');

 }
 if(raw.schema===3&&raw.matrixPeriod!==undefined&&typeof raw.matrixPeriod!=='string')throw Error('旧版矩阵设置格式不正确');
 if(raw.schema===4&&(raw.limits!==undefined||raw.defaultLimit!==undefined||raw.matrixCharacter!==undefined||raw.matrixPeriod!==undefined))throw Error('矩阵次数由当前已确认规则决定');
 // Legacy quotas/designations/period selections are discarded; teams and roster remain intact.
 if(raw.excluded!==undefined&&(!Array.isArray(raw.excluded)||raw.excluded.some(key=>!families.has(key))))throw Error('可用角色设置格式不正确');
 state.excluded=[...new Set(raw.excluded||[])];
 function ids(input,max){if(!Array.isArray(input)||input.length>max)throw Error('队伍角色数量不正确');const ids=input.map(v=>canonicalId(v,profiles));if(ids.some(v=>!v))throw Error('文件包含当前资料库中不存在的角色');const fs=ids.map(id=>characters.get(id).family);if(new Set(fs).size!==ids.length)throw Error('同队存在重复角色或漂泊者形态');return ids;}
 const usedTeamIds=new Set();
 state.teams=raw.teams.map((t,i)=>{if(!t||typeof t!=='object')throw Error('队伍格式不正确');const characters=ids(t.characters,3);if(characters.length!==3)throw Error('暂存队伍必须有三名角色');const base=typeof t.id==='string'&&t.id.trim()?t.id.trim().slice(0,80):`team-${i+1}`;let id=base,suffix=2;while(usedTeamIds.has(id))id=`${base}-${suffix++}`;usedTeamIds.add(id);return {id,name:typeof t.name==='string'?t.name.slice(0,60):`队伍 ${i+1}`,characters};});
 state.draft=ids(raw.draft||[],3);
 if(raw.schema===4&&raw.editingTeamId!==undefined){
  if(!usedTeamIds.has(raw.editingTeamId))throw Error('找不到正在编辑的队伍');
  state.editingTeamId=raw.editingTeamId;
 }
 // Exceeding budgets after a mode/config change is retained and visibly flagged.
 return state;
}
export function matchingTeams(state,profiles,config={}){
 if(!state.draft.length)return [];
 const chars=characterMap(profiles);
 const count=uses(state,chars,state.editingTeamId);
 return (config.teams||[]).filter(t=>t.characters.length===3&&state.draft.every(id=>t.characters.includes(id))&&t.characters.every(id=>{
  const p=chars.get(id);return p&&!state.excluded.includes(p.family)&&(count[p.family]||0)<limitFor(state,p);
 }));
}
export function recommend(state,profiles,config={}){
 if(!state.draft.length||state.draft.length>=3)return [];
 const chars=characterMap(profiles),matches=matchingTeams(state,profiles,config),candidates=new Map();
 for(const team of matches)for(const id of team.characters){
  const p=chars.get(id);if(unavailableReason(state,p,chars))continue;
  if(!candidates.has(id))candidates.set(id,{...p,score:0,reasons:[],teams:[]});
  const rec=candidates.get(id);rec.score++;rec.teams.push(team);rec.reasons.push(`${team.system} · ${team.name}`);
 }
 return [...candidates.values()].sort((a,b)=>b.score-a.score||b.releaseOrder-a.releaseOrder||a.id.localeCompare(b.id));
}
