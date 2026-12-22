import {translateText,getLocale} from './i18n.js?v=20261103-wiki1';
import {renderTeamVideos} from './team-videos.js?v=20261103-wiki1';
import {esc,elements} from './core.js?v=20261103-wiki1';
import {configureMatrixRules,matrixPermanent,matrixCurrent,roleNames,defaultState,parseState,characterMap,uses,limitFor,unavailableReason,budgetConflicts,exhaustedMembers,draftBudgetConflicts,unavailableMembers,selectCharacter,saveTeam,recommend,matchingTeams} from './team-builder-core.js?v=20261103-wiki1';
import {echoGrade} from './training-text.js?v=20261103-wiki1';
import {readTraining,linkTrainingAvailability,saveAvailableRoster,TRAINING_BACKUP} from './training-core.js?v=20261103-wiki1';
const BASE_STORAGE='baichao-team-builder-v1';
function normalizeSearch(value){return value.normalize('NFKC').toLowerCase().replace(/[\s·・]/gu,'');}
export function createTeamBuilder({profiles,img,teams=[],recommendations:config={},matrixRules,storage=globalThis.localStorage,notify=()=>{},trainingImport=false}){
 const STORAGE=BASE_STORAGE;let trainingUi,trainingUiPromise,trainingActionPending=false,training=trainingImport?readTraining(storage):null;
 if(matrixRules)configureMatrixRules(matrixRules,profiles);
 const chars=characterMap(profiles);let state=defaultState(),root,editing=false,group=false,q='',role='',element='',dialog='',initialMessage='',recommendRole='',deletedTeam=null,dialogReturnFocus='';
 try{const saved=storage.getItem(STORAGE);if(saved){const raw=JSON.parse(saved);state=parseState(raw,profiles);}}catch{initialMessage='此前保存的编队无法读取，已开启新的编队。';}
 const primary=p=>roleNames[p.primary];
 const searchableRoster=profiles.characters.map(profile=>({
  profile,
  terms:[profile.name,profile.en,...profile.aliases].filter(Boolean).map(value=>normalizeSearch(String(value)))
 }));
 const charLink=p=>`<a class="tb-profile" href="#character/${p.id}" aria-label="查看${esc(p.name)}档案" title="查看${esc(p.name)}档案">档案 ↗</a>`;
 const portrait=p=>img(p.icon,'','tb-avatar');
 function persist(manualRoster=false){try{if(manualRoster&&trainingImport)training=saveAvailableRoster(storage,STORAGE,state);else storage.setItem(STORAGE,JSON.stringify(state));}catch{initialMessage='浏览器未允许保存，本次修改暂存于当前页面；可导出备份。';}}
 function trainingSummary(p,compact=false,inline=false){
  if(!trainingImport)return '';
  const entry=training?.entries?.[p.id],unowned=state.excluded.includes(p.family),grade=echoGrade(entry?.grade);
  if(compact)return grade?`<span class="training-tile-grade ${grade?'grade-'+grade.toLowerCase():''}">${grade}</span>`:'';
  if(!entry)return `<div class="tb-training tb-training-empty">${unowned?'未拥有 · 无练度资料':'未导入练度资料'}</div>`;
  const score=entry.score!==null&&entry.score!==undefined&&entry.score!==''&&Number.isFinite(Number(entry.score))?Number(entry.score).toFixed(2):'未导入';
  const weapon=entry.weaponRarity!==null&&entry.weaponRarity!==undefined&&entry.weaponRarity<5?'低星武器':entry.weaponName||(entry.weaponRarity===5?'五星武器':'武器未导入');
  const rank=entry.weaponRarity===5?` · 精炼 ${entry.refine??'—'} 阶`:'';
  return `<div class="tb-training"><div class="tb-training-echo"><span>声骸</span>${grade?`<b class="training-grade grade-${grade.toLowerCase()}">${grade}</b>`:''}<strong>${score}${score==='未导入'?'':' 分'}</strong></div><div class="tb-training-weapon">${esc(weapon)}${rank}</div>${inline?'':`<div class="tb-training-chain">共鸣链 ${entry.chain??'—'}</div>`}</div>`;
 }
 function chainBadge(p){const entry=trainingImport&&training?.entries?.[p.id];return entry?`<span class="tb-chain-badge" aria-label="共鸣链 ${entry.chain??'—'}">${entry.chain??'—'}链</span>`:'';}
 function hasTrainingBackup(){try{return Boolean(storage.getItem(TRAINING_BACKUP));}catch{return false;}}
 function trainingToolbar(){return !trainingImport?'':`<div class="training-toolbar"><span>练度资料 · 图片本地识别</span><div><button data-tb="training-import">导入练度图</button><button data-tb="training-undo" ${!hasTrainingBackup()?'disabled':''}>撤销上次导入</button><button data-tb="training-export">备份练度与配队</button><button data-tb="training-restore">恢复备份</button></div><small>图片在浏览器本地处理，核对后才应用；暂存队伍和原有手动编辑均可继续使用。</small></div>`;}
 function syncTrainingAvailability(){
  if(!trainingImport)return;training=readTraining(storage);
  if(state.matrix&&training&&training.rosterLinked!==true){try{const linked=linkTrainingAvailability(storage,STORAGE,state,profiles);state=linked.builder;training=linked.training;}catch(e){initialMessage=e.message;}}
 }
 function excludedCharacter(p){return state.excluded.includes(p.family);}
 function pickCharacter(id){return selectCharacter(state,id,chars);}
 function roster(){
  const usage=uses(state,chars,state.editingTeamId),recs=new Map(recommend(state,profiles,config).map(p=>[p.id,p]));
  const query=normalizeSearch(q);
  const visible=searchableRoster.filter(({profile,terms})=>{
   if(role&&!profile.roles.includes(role)||element&&String(profile.element)!==element)return false;
   return !query||profile.pinyinInitials?.startsWith(query)||terms.some(term=>term.includes(query));
  }).map(entry=>entry.profile).sort((a,b)=>Number(excludedCharacter(a))-Number(excludedCharacter(b))||b.releaseOrder-a.releaseOrder);
  function tiles(list){return `<div class="tb-roster-grid">${list.map(p=>{
   const selected=state.draft.includes(p.id),why=unavailableReason(state,p,chars),rec=recs.get(p.id),excluded=state.excluded.includes(p.family),used=usage[p.family]||0;
   return `<article class="tb-char ${selected?'is-selected':''} ${rec?'is-recommended':''} ${why&&!selected&&!editing?'is-unavailable':''} ${excluded?'is-excluded':''}"><button type="button" class="tb-pick" data-tb="${editing?'available':'pick'}" data-id="${p.id}" aria-label="${editing?(excluded?'设为可用':'设为不可用'):selected?'取消选择':'选择'}${esc(p.name)}" aria-pressed="${editing?!excluded:selected}" ${!editing&&!selected&&why?'disabled':''} title="${esc(editing?'切换是否拥有此角色':selected?'再次点击取消选择':why||rec?.reasons[0]||'加入当前编队')}">${portrait(p)}<strong>${esc(p.name)}</strong>${trainingSummary(p,true)}<small>${editing?(excluded?'未启用':'✓ 可用'):selected?'已选 · 点击取消':rec?'✦ 推荐':primary(p)}</small>${state.matrix?`<span class="tb-quota">${used}/${limitFor(state,p)}</span>`:!editing&&used?'<span class="tb-quota">已使用</span>':''}</button>${charLink(p)}</article>`;
  }).join('')}</div>`;}
  return visible.length?(group?Object.entries(roleNames).map(([key,name])=>{const list=visible.filter(p=>p.primary===key&&!excludedCharacter(p));return list.length?`<h3 class="tb-group-heading">${name}<span>${list.length}</span></h3>${tiles(list)}`:'';}).join('')+(visible.some(excludedCharacter)?`<h3 class="tb-group-heading">未启用的角色</h3>${tiles(visible.filter(excludedCharacter))}`:''):tiles(visible)):'<p class="tb-empty">没有匹配的角色，试试其他名称或筛选。</p>';
 }
 function slots(){return [0,1,2].map(i=>{const p=chars.get(state.draft[i]),unavailable=p&&state.excluded.includes(p.family);return p?`<article class="tb-slot filled ${unavailable?'has-unavailable':''}"><div class="tb-slot-number">0${i+1}</div><div class="tb-slot-person">${portrait(p)}<div class="tb-slot-info"><div class="tb-person-name"><strong>${esc(p.name)}</strong>${chainBadge(p)}</div><small>${elements[p.element]} · ${primary(p)}</small></div></div>${unavailable?'<small class="tb-unavailable-label">不可用 · 请启用或替换角色</small>':''}${trainingSummary(p,false,true)}<div class="tb-slot-foot">${charLink(p)}<div class="tb-slot-tools"><button data-tb="left" data-index="${i}" aria-label="${esc(p.name)}前移" ${i===0?'disabled':''}>←</button><button data-tb="right" data-index="${i}" aria-label="${esc(p.name)}后移" ${i===state.draft.length-1?'disabled':''}>→</button><button data-tb="remove" data-index="${i}" aria-label="移除${esc(p.name)}">×</button></div></div></article>`:`<div class="tb-slot"><span class="tb-slot-number">0${i+1}</span><span class="tb-slot-placeholder">选择第 ${i+1} 位角色<small>可从任意定位开始</small></span></div>`;}).join('');}
 function recommendations(){
  if(draftBudgetConflicts(state,chars).length)return '<p class="tb-warning">当前编队有角色已用完次数，请替换后再继续。</p>';
  if(unavailableMembers(state,chars,state.draft).length)return '<p class="tb-warning">当前编队含不可用角色，请先启用或替换，再查看推荐。</p>';
  const list=recommend(state,profiles,config);
  if(!state.draft.length)return '<div class="tb-guide"><span>✦</span><h3>从你想玩的角色开始</h3><p>选择主 C，寻找增益与治疗；选择辅助，反向寻找适配的输出角色。</p><small>推荐会随当前编队、可用角色及剩余次数更新。</small></div>';
  if(state.draft.length===3)return '<div class="tb-ready"><strong>三人编队已就绪</strong><p>可以调整顺序、查看档案，或点击“暂存队伍”继续规划下一队。</p></div>';
  if(!list.length)return '<p class="tb-empty">未收录能同时包含已选角色的可用完整配队，不会按标签凑队。可手动编队，或检查可用角色与剩余次数。</p>';
  if(recommendRole&&!list.some(p=>p.primary===recommendRole))recommendRole='';
  const filters=[['','全部'],...Object.entries(roleNames)],visible=list.filter(p=>!recommendRole||p.primary===recommendRole);
  const tabs=`<div class="tb-rec-filters" role="group" aria-label="筛选推荐定位">${filters.map(([key,name])=>{const count=key?list.filter(p=>p.primary===key).length:list.length;return `<button data-tb="rec-filter" data-role="${key}" aria-pressed="${recommendRole===key}" ${!count?'disabled':''}><span>${name}</span><span class="tb-filter-count">${count}</span></button>`;}).join('')}</div>`;
  return `${tabs}<div class="tb-rec-grid">${visible.map(p=>`<article class="tb-rec"><div class="tb-rec-person">${portrait(p)}<div class="tb-rec-identity"><div class="tb-person-name"><strong>${esc(p.name)}</strong>${chainBadge(p)}</div><small class="tb-rec-role">${primary(p)}</small></div><button class="tb-add" data-tb="pick" data-id="${p.id}" aria-label="加入${esc(p.name)}">＋ 加入</button></div>${trainingSummary(p,false,true)}<div class="tb-rec-foot">${charLink(p)}<details class="tb-rec-matches"><summary><span>适配配队 · ${p.teams.length}组</span><span class="compare-chevron" aria-hidden="true"></span></summary><div>${p.teams.map(t=>`<p><strong>${esc(t.system)}</strong><span>${t.characters.map(id=>`<a href="#character/${id}">${esc(chars.get(id).name)} ↗</a>`).join(' / ')}</span></p>`).join('')}</div></details></div></article>`).join('')}</div>${curatedTeams()}`;

 }
 function curatedTeams(){
  const matches=matchingTeams(state,profiles,config);
  return matches.length?`<div class="tb-videos tb-curated"><strong>已收录完整配队 · ${matches.length} 条</strong>${matches.map(t=>`<article class="tb-curated-team"><h3>${esc(t.system)} · ${esc(t.kind)}</h3><p>${t.characters.map(id=>`<a href="#character/${id}">${esc(chars.get(id).name)} ↗</a>`).join(' / ')}</p><small>${esc(t.requirements)}</small>${t.rotation?`<p class="stat-note">${esc(t.rotation)}</p>`:''}${renderTeamVideos(t,config.sources)}</article>`).join('')}</div>`:'';
 }
 function characterGuides(){const records=teams.filter(t=>t.type==='guide'&&t.characters.some(id=>state.draft.includes(String(id))));return records.length?`<div class="tb-videos"><strong>角色攻略与手法参考</strong>${records.map(t=>renderTeamVideos(t,config.sources)).join('')}</div>`:'';}
 function relatedVideos(ids){const records=teams.filter(t=>t.type!=='guide'&&ids.length>=2&&ids.every(id=>t.characters.map(String).some(raw=>profiles.aliases[raw]===id)));return records.length?`<div class="tb-videos"><strong>已有配队视频</strong>${records.map(t=>renderTeamVideos(t,config.sources)).join('')}</div>`:'';}
 function savedTeams(){return state.teams.length?`<div class="tb-saved-list">${state.teams.map((t,i)=>{const unavailable=unavailableMembers(state,chars,t.characters);return `<article class="tb-saved ${unavailable.length?'has-unavailable':''}"><div class="tb-saved-head"><h3><span>${String(i+1).padStart(2,'0')}</span>${esc(t.name)}</h3><div><button data-tb="edit-team" data-index="${i}" aria-label="编辑${esc(t.name)}">编辑</button><button data-tb="delete-team" data-index="${i}" ${t.id===state.editingTeamId?'disabled':''} aria-label="删除${esc(t.name)}">删除</button></div></div>${unavailable.length?`<p class="tb-warning" role="status">队伍含不可用角色：${unavailable.map(p=>esc(p.name)).join('、')}。请调整可用角色设置或编辑队伍。</p>`:''}<div class="tb-saved-roles">${t.characters.map(id=>{const p=chars.get(id);return `<a class="${state.excluded.includes(p.family)?'has-unavailable':''}" href="#character/${id}" aria-label="查看${esc(p.name)}档案">${portrait(p)}<div class="tb-saved-info">${state.excluded.includes(p.family)?'<small class="tb-unavailable-label">不可用</small>':''}${esc(p.name)}<small>${primary(p)}</small>${trainingSummary(p)}</div><span>↗</span></a>`;}).join('')}</div>${relatedVideos(t.characters)}</article>`;}).join('')}</div>`:'<div class="tb-saved-empty"><span>▱</span><strong>还没有暂存的队伍</strong><p>选满三名角色后点击“暂存队伍”，再继续规划下一队。</p></div>';}
 function undoDeleteHtml(){return deletedTeam&&deletedTeam.expiresAt>Date.now()?`<div class="tb-undo-delete" role="status"><span>已删除“${esc(deletedTeam.team.name)}”</span><button data-tb="undo-delete">撤销删除</button></div>`:'';}
 function dialogHtml(){
  if(!dialog)return '';
  return `<dialog class="tb-dialog" aria-label="${dialog==='import'?'导入配队':'清空暂存队伍'}" tabindex="-1"><div class="tb-dialog-inner">${dialog==='import'?'<h2>导入白潮配队文件</h2><p>将此前导出的 JSON 内容粘贴到这里。确认后会替换当前编队、暂存队伍和可用角色设置。</p><textarea id="tb-import-text" rows="9" aria-label="配队 JSON 内容" placeholder="粘贴导出的完整 JSON 内容"></textarea><p id="tb-import-error" class="error" role="alert"></p><button class="button primary" data-tb="confirm-import">确认导入</button>':'<h2>清空全部暂存队伍</h2><p>将移除暂存队伍并释放已使用次数；当前编队和可用角色设置会保留。可先导出备份。</p><button class="button primary" data-tb="confirm-clear">确认清空</button>'}<button class="button" data-tb="cancel-dialog">取消</button></div></dialog>`;
 }
 function focusDescriptor(node){if(!node)return null;const key={id:node.id||'',action:node.dataset?.tb||'',character:node.dataset?.id||'',index:node.dataset?.index||'',role:node.dataset?.role||''};return key.id||key.action?key:null;}
 function restoreFocus(key,fallback=''){if(!root)return;let target=key?.id?root.querySelector(`#${key.id}`):null;if(!target&&key?.action)target=[...root.querySelectorAll('[data-tb]')].find(n=>n.dataset.tb===key.action&&(n.dataset.id||'')===key.character&&(n.dataset.index||'')===key.index&&(n.dataset.role||'')===key.role);if(!target&&fallback)target=root.querySelector(`[data-tb="${fallback}"]`);target?.focus({preventScroll:true});}
 function paint(){
  if(!root)return;
  const rosterScroll=root.querySelector('#tb-roster-list')?.scrollTop||0,focused=focusDescriptor(globalThis.document?.activeElement);
  syncTrainingAvailability();
  const count=uses(state,chars),conflicts=budgetConflicts(state,chars),draftUnavailable=unavailableMembers(state,chars,state.draft),draftOverBudget=draftBudgetConflicts(state,chars);
  root.innerHTML=`<div class="tb-summary"><span class="pill">正式服 ${esc(profiles.version)} · ${profiles.characters.length} 个角色形态</span><span>自动保存在当前浏览器 · 无需登录</span></div><div class="tb-layout"><aside class="tb-panel tb-roster" aria-label="可选角色"><div class="tb-panel-head"><h2>角色列表 <small>${profiles.characters.filter(p=>!state.excluded.includes(p.family)).length}/${profiles.characters.length}</small></h2><button data-tb="edit">${editing?'完成设置':'编辑可用角色'}</button></div><div class="tb-roster-controls"><div class="tb-toggle-row"><div class="tb-segments"><button data-tb="order" aria-pressed="${!group}">角色顺序</button><button data-tb="group" aria-pressed="${group}">角色定位</button></div><button role="switch" aria-checked="${state.matrix}" aria-label="矩阵模式" data-tb="matrix" class="tb-switch ${state.matrix?'on':''}"><span></span>矩阵模式</button></div>${state.matrix?`<p class="tb-help"><strong>本期矩阵规则</strong></p><p class="tb-help">每期固定可用 2 次：${matrixPermanent.map(id=>esc([...chars.values()].find(p=>p.family===id)?.name||id)).join('、')}。</p><p class="tb-help">本期额外可用 2 次：${matrixCurrent.map(id=>esc([...chars.values()].find(p=>p.family===id)?.name||id)).join('、')||'—'}。其余角色各可用 1 次。</p>`:''}<input id="tb-search" type="search" value="${esc(q)}" aria-label="搜索配队角色" placeholder="搜索角色名、拼音首字母或 ID"><div class="tb-select-row"><select id="tb-role" aria-label="筛选角色定位"><option value="">全部定位</option>${Object.entries(roleNames).map(([key,name])=>`<option value="${key}" ${role===key?'selected':''}>${name}</option>`).join('')}</select><select id="tb-element" aria-label="筛选角色属性"><option value="">全部属性</option>${Object.entries(elements).map(([key,name])=>`<option value="${key}" ${element===key?'selected':''}>${name}</option>`).join('')}</select></div>${trainingToolbar()}${editing?`<div class="tb-edit-toolbar"><button data-tb="all">全选</button><button data-tb="none">全不选</button></div>`:''}</div><p class="tb-help">${editing?'点击头像切换是否可用；档案链接始终可以打开。':state.matrix?'角标为已用 / 可用次数；固定角色与当期额外角色均按 2 次计算。':'普通模式下，已暂存队伍使用过的角色不能重复选用。'}</p><div id="tb-roster-list" class="tb-roster-scroll">${roster()}</div></aside><div class="tb-workspace tb-compact-workspace"><section class="tb-panel tb-current"><div class="tb-panel-head"><h2>当前编队 <small>${state.draft.length}/3</small></h2><button data-tb="clear-draft" ${!state.draft.length&&!state.editingTeamId?'disabled':''}>${state.editingTeamId?'取消编辑':'清空编队'}</button></div>${draftUnavailable.length?`<p class="tb-warning" role="status">当前编队含不可用角色：${draftUnavailable.map(p=>esc(p.name)).join('、')}。请启用或替换后再暂存。</p>`:''}${draftOverBudget.length?`<p class="tb-warning" role="status">当前编队次数不足：${draftOverBudget.map(p=>esc(p.name)).join('、')}。请替换角色或调整暂存队伍。</p>`:''}<div class="tb-slots">${slots()}</div><div class="tb-current-foot"><p>${(state.teams.length>=100&&!state.editingTeamId)?'最多暂存100支队伍，请先删除部分队伍。':'点击头像选择，再点一次取消；箭头可调换位置。'}</p><button class="button primary" data-tb="save" ${state.draft.length!==3||draftUnavailable.length||draftOverBudget.length||(state.teams.length>=100&&!state.editingTeamId)?'disabled':''}>${state.editingTeamId?'✓ 保存队伍修改':'＋ 暂存队伍'}</button></div>${state.draft.length===3&&!draftUnavailable.length&&!draftOverBudget.length?curatedTeams():''}</section><section class="tb-panel"><div class="tb-panel-head"><h2>适配推荐 <small>双向匹配</small></h2><span class="tb-legend">✦ 绿色标记推荐角色</span></div>${recommendations()}${characterGuides()}<details class="tb-method"><summary>推荐依据与使用说明</summary><p>按 B站视频中已收录的完整三人配队推荐，已覆盖 ${config.coveredMains?.length||0} 名主 C、${config.teams?.length||0} 条组合。选主 C 推荐同队辅助，选辅助反向推荐同队主 C；选两人后仅推荐能补全同一条配队的第三人。不同体系不会通过标签拼接。</p><p>${esc(config.verification||'')}</p><p>固定可用 2 次：${matrixPermanent.map(id=>esc([...chars.values()].find(p=>p.family===id)?.name||id)).join('、')||'无'}；本期额外可用 2 次：${matrixCurrent.map(id=>esc([...chars.values()].find(p=>p.family===id)?.name||id)).join('、')||'无'}。其余角色各 1 次。后续规则以当期实际内容为准。漂泊者不同属性共享次数，同队仅能选择一种形态。</p></details></section><section class="tb-panel"><div class="tb-panel-head tb-saved-toolbar"><h2>暂存队伍 <small>${state.teams.length} 支</small></h2><div><button data-tb="import">导入</button><button data-tb="export" ${!state.teams.length&&!state.draft.length?'disabled':''}>导出 JSON</button><button data-tb="image" ${!state.teams.length?'disabled':''}>导出队伍图</button><button data-tb="clear-teams" ${!state.teams.length?'disabled':''}>清空</button></div></div><p class="tb-help">${state.matrix?'矩阵模式 · 固定'+matrixPermanent.length+'名、本期额外'+matrixCurrent.length+'名角色各2次':'普通模式 · 每名角色只能用于一支暂存队伍'} · 已分配 ${Object.values(count).reduce((a,b)=>a+b,0)} 个位置</p>${conflicts.length?`<p class="tb-warning" role="alert">当前设置下超出次数：${conflicts.map(p=>esc(p.name)).join('、')}。已保留原队伍，请编辑队伍并核对当前矩阵规则。</p>`:''}${undoDeleteHtml()}${savedTeams()}</section></div></div>${initialMessage?`<p class="tb-warning" role="status">${esc(initialMessage)}</p>`:''}<div id="tb-message" class="tb-message" role="status" aria-live="polite"></div>${dialogHtml()}`;
  const list=root.querySelector('#tb-roster-list');if(list)list.scrollTop=rosterScroll;
  if(dialog){const box=root.querySelector('.tb-dialog');if(box&&!box.open)box.showModal?.();box?.focus();}
  else{restoreFocus(focused,dialogReturnFocus||'save');dialogReturnFocus='';}
 }
 function message(s){const box=root?.querySelector('#tb-message');if(box)box.textContent=s;notify(s);}
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 async function exportImage(){
  const list=state.teams.map(t=>({...t,characters:[...t.characters]}));
  if(list.length>30){message('队伍图最多导出 30 队；更多队伍请使用 JSON 备份。');return;}
  message('正在生成队伍图…');
  try{
   const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=150+list.length*174;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#0b111c';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#e7edf7';ctx.font='bold 34px sans-serif';ctx.fillText(translateText('白潮 · 我的配队'),38,59);ctx.font='18px sans-serif';ctx.fillStyle='#a4b3c8';ctx.fillText(translateText(`${state.matrix?'矩阵模式 · 固定'+matrixPermanent.length+'名、本期额外'+matrixCurrent.length+'名角色各2次':'普通模式'} · 共 ${list.length} 队 · ${new Date().toLocaleDateString(getLocale())}`),40,98);
   const bitmapCache=new Map();
   for(let i=0;i<list.length;i++){
    const t=list[i],y=130+i*174;ctx.fillStyle='#151f2e';ctx.fillRect(30,y,1020,156);ctx.fillStyle='#83b8ff';ctx.font='bold 19px sans-serif';ctx.fillText(translateText(`${i+1}. ${t.name}`).slice(0,60),48,y+29);
    for(let j=0;j<3;j++){
     const p=chars.get(t.characters[j]),x=49+j*330;
     if(!bitmapCache.has(p.id)){
      const holder=document.createElement('div');holder.innerHTML=portrait(p);const src=holder.querySelector('img')?.getAttribute('src');
      if(src){const res=await fetch(src);if(res.ok)bitmapCache.set(p.id,await createImageBitmap(await res.blob()));}
     }
     const bm=bitmapCache.get(p.id);if(bm)ctx.drawImage(bm,x,y+43,85,85);
     ctx.fillStyle='#e7edf7';ctx.font='bold 21px sans-serif';ctx.fillText(translateText(p.name),x+97,y+79);ctx.fillStyle='#a4b3c8';ctx.font='17px sans-serif';ctx.fillText(translateText(primary(p)),x+97,y+110);
    }
   }
   for(const bm of bitmapCache.values())bm.close?.();
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('图片生成失败');download(blob,'白潮配队.png');message('已导出队伍图。');
  }catch{message('队伍图导出失败，请重试或使用 JSON 备份。');}
 }
 async function click(e){
  const button=e.target.closest('[data-tb]');if(!button||button.disabled)return;const action=button.dataset.tb,id=button.dataset.id,i=Number(button.dataset.index);let feedback='';
  if(action==='rec-filter'){recommendRole=button.dataset.role;paint();root.querySelector(`[data-tb="rec-filter"][data-role="${recommendRole}"]`)?.focus();return;}
  if(action.startsWith('training-')){
   if(trainingActionPending)return;trainingActionPending=true;
   try{
    if(!trainingUi){trainingUiPromise??=import('./training-import.js?v=20261103-wiki1').then(({createTrainingImport})=>createTrainingImport({profiles,storage,builderKey:STORAGE,getState:()=>state,onApplied:(next,msg,replaced=false)=>{if(next){state=next;if(replaced)deletedTeam=null;}paint();message(msg);},host:root})).catch(error=>{trainingUiPromise=null;throw error;});trainingUi=await trainingUiPromise;}
    if(action==='training-import')trainingUi.open();else if(action==='training-undo')trainingUi.undo();else if(action==='training-export')trainingUi.exportData();else if(action==='training-restore')trainingUi.restore();
   }catch(error){message(error.message||'练度导入组件加载失败，请重试。');}
   finally{trainingActionPending=false;}return;
  }
  if(action==='pick'){if(state.draft.includes(id)){state.draft=state.draft.filter(selectedId=>selectedId!==id);feedback=`已取消选择${chars.get(id).name}`;}else{feedback=pickCharacter(id);if(!feedback)feedback=`已加入${chars.get(id).name}`;}}
  else if(action==='edit')editing=!editing;
  else if(action==='matrix')state.matrix=!state.matrix;
  else if(action==='group')group=true;
  else if(action==='order')group=false;
  else if(action==='all')state.excluded=[];
  else if(action==='none')state.excluded=[...new Set(profiles.characters.map(p=>p.family))];
  else if(action==='available'){const family=chars.get(id).family;state.excluded=state.excluded.includes(family)?state.excluded.filter(x=>x!==family):[...state.excluded,family];}
  else if(action==='remove')state.draft.splice(i,1);
  else if(action==='left'||action==='right'){const j=i+(action==='left'?-1:1);if(j>=0&&j<state.draft.length)[state.draft[i],state.draft[j]]=[state.draft[j],state.draft[i]];}
  else if(action==='clear-draft'){delete state.editingTeamId;state.draft=[];}
  else if(action==='save'){const wasEditing=Boolean(state.editingTeamId);feedback=saveTeam(state,chars)||(wasEditing?'队伍修改已保存。':'队伍已暂存，可以继续选择下一队。');}
  else if(action==='delete-team'){
   if(state.teams[i]?.id===state.editingTeamId)return;const [team]=state.teams.splice(i,1);if(!team)return;
   deletedTeam={team,index:i,expiresAt:Date.now()+10000};dialogReturnFocus='undo-delete';feedback='已删除队伍并释放使用次数，10 秒内可撤销。';
  }
  else if(action==='undo-delete'){
   if(!deletedTeam||deletedTeam.expiresAt<=Date.now()){deletedTeam=null;feedback='撤销时间已结束。';}
   else{
    const {team,index}=deletedTeam;
    const conflicts=exhaustedMembers(state,chars,team.characters);
    if(state.teams.length>=100)feedback='最多暂存100支队伍，请先删除部分队伍。';
    else if(conflicts.length)feedback='无法恢复队伍，以下角色次数已用完：'+conflicts.map(p=>p.name).join('、')+'。';
    else{state.teams.splice(Math.min(index,state.teams.length),0,team);deletedTeam=null;feedback='已恢复删除的队伍。';}
   }
  }
  else if(action==='edit-team'){
   if(state.draft.length||state.editingTeamId){message('请先暂存或清空当前编队，再编辑其他队伍。');return;}
   const team=state.teams[i];if(!team)return;state.editingTeamId=team.id;state.draft=[...team.characters];feedback='正在编辑队伍，保存后将更新原队。';
  }
  else if(action==='import'||action==='clear-teams'){dialog=action==='import'?'import':'clear';dialogReturnFocus=action;}
  else if(action==='cancel-dialog')dialog='';
  else if(action==='confirm-clear'){state.teams=[];delete state.editingTeamId;deletedTeam=null;dialog='';dialogReturnFocus='import';feedback='已清空暂存队伍。';}
  else if(action==='confirm-import'){
   try{const incoming=parseState(JSON.parse(root.querySelector('#tb-import-text').value),profiles);state=incoming;deletedTeam=null;dialog='';dialogReturnFocus='import';feedback='配队已导入。';}
   catch(error){root.querySelector('#tb-import-error').textContent=error instanceof SyntaxError?'JSON 格式有误，请粘贴完整导出内容。':error.message;return;}
  }
  else if(action==='export'){download(new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}),'白潮配队.json');message('已导出配队，可用于备份或换浏览器导入。');return;}
  else if(action==='image'){await exportImage();return;}
  persist(['available','all','none','confirm-import'].includes(action));paint();if(feedback)message(feedback);
 }
 function change(e){const t=e.target;if(t.id==='tb-role')role=t.value;else if(t.id==='tb-element')element=t.value;else return;persist();paint();}
 function input(e){if(e.target.id==='tb-search'){q=e.target.value;root.querySelector('#tb-roster-list').innerHTML=roster();}}
 function keydown(e){if(!dialog)return;if(e.key==='Escape'){dialog='';paint();return;}if(e.key==='Tab'){const nodes=[...root.querySelectorAll('.tb-dialog button,.tb-dialog textarea')];const first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement===root.querySelector('.tb-dialog'))){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}
 return {
  mount(node,seed){if(root){root.removeEventListener('click',click);root.removeEventListener('change',change);root.removeEventListener('input',input);root.removeEventListener('keydown',keydown);}root=node;syncTrainingAvailability();if(seed){const id=profiles.aliases[String(seed)];if(id&&!state.draft.includes(id)){const why=pickCharacter(id);if(why)initialMessage=`未加入${chars.get(id).name}：${why}`;persist();}}root.addEventListener('click',click);root.addEventListener('change',change);root.addEventListener('input',input);root.addEventListener('keydown',keydown);paint();},
  getState:()=>JSON.parse(JSON.stringify(state))
 };
}
