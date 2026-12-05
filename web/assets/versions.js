import {esc,plain,paramsAt,rowValue,elements,weapons} from './core.js?v=20261103-wiki1';
import {textDiff} from './text-diff.js?v=20261103-wiki1';
import {translateText} from './i18n.js?v=20261103-wiki1';
export function gameSeries(version){const m=String(version).match(/^(\d+)\.(\d+)(?:\.\d+(?:\+\d+)?)?$/);if(!m)return null;return [Number(m[1]),Number(m[2])];}
export function compareGameVersions(a,b){
 const left=String(a||'0').split(/[.+]/).map(Number),right=String(b||'0').split(/[.+]/).map(Number);
 for(let i=0;i<4;i++){const delta=(left[i]||0)-(right[i]||0);if(delta)return delta;}
 return 0;
}
function compareSeries(a,b){return a[0]-b[0]||a[1]-b[1];}
export function eligibleBetaVersions(registry){const released=gameSeries(registry.releasedGameVersion);if(!released)return [];return (registry.versions||[]).filter(v=>{const s=gameSeries(v.gameVersion);return v.channel==='beta'&&s&&compareSeries(s,released)>0&&v.directory===`data/beta/${v.gameVersion}/`&&['characters','weapons','echoes'].some(k=>Array.isArray(v[k]))&&['characters','weapons','echoes'].every(k=>v[k]===undefined||Array.isArray(v[k]));}).sort((a,b)=>compareGameVersions(a.gameVersion,b.gameVersion));}
export function betaVersionsFor(registry,id){return eligibleBetaVersions(registry).filter(v=>(v.characters||[]).map(String).includes(String(id)));}
export function normalizeText(v){return plain(v).replace(/\s+/g,' ').trim();}
const categories={profile:'角色档案',stats:'基础属性',skills:'技能与倍率',chains:'共鸣链',materials:'突破材料'};
export function characterDiff(before,after,{skillLevel=10,charLevel=90}={}){
 const rows=[];const add=(category,path,a,b)=>{const from=String(a??'—'),to=String(b??'—');rows.push({category,path,before:from,after:to,changed:normalizeText(from)!==normalizeText(to)});};
 for(const k of ['name','rarity','element','weapon','desc'])add('profile',{name:'名称',rarity:'星级',element:'属性',weapon:'武器',desc:'角色简介'}[k],before[k]===undefined?undefined:plain(k==='element'?elements[before[k]]||before[k]:k==='weapon'?weapons[before[k]]||before[k]:before[k]),after[k]===undefined?undefined:plain(k==='element'?elements[after[k]]||after[k]:k==='weapon'?weapons[after[k]]||after[k]:after[k]));
 for(const k of new Set([...Object.keys(before.chara_info||{}),...Object.keys(after.chara_info||{})]))add('profile','档案 / '+({birth:'生日',sex:'性别',country:'出身地',influence:'所属',cv_name_cn:'中文配音',cv_name_jp:'日文配音',cv_name_en:'英文配音',cv_name_ko:'韩文配音'}[k]||k),before.chara_info?.[k],after.chara_info?.[k]);
 for(const stage of new Set([...Object.keys(before.stats||{}),...Object.keys(after.stats||{})])){
  const a=before.stats?.[stage]?.[charLevel],b=after.stats?.[stage]?.[charLevel];if(!a&&!b)continue;
  for(const k of ['life','atk','def'])add('stats',`Lv.${charLevel} / 突破 ${stage} / ${{life:'生命',atk:'攻击',def:'防御'}[k]}`,a?.[k]===undefined?undefined:Number(a[k]).toFixed(4),b?.[k]===undefined?undefined:Number(b[k]).toFixed(4));
 }
 for(const id of new Set([...Object.keys(before.skill_trees||{}),...Object.keys(after.skill_trees||{})])){
  const a=before.skill_trees?.[id]?.skill,b=after.skill_trees?.[id]?.skill,label=(b||a).name;
  add('skills',label+' / 名称',a?.name,b?.name);
  add('skills',label+' / 说明',a?plain(a.desc,paramsAt(a.param,skillLevel)):undefined,b?plain(b.desc,paramsAt(b.param,skillLevel)):undefined);
  // Source row IDs can be renumbered between revisions. Match labels rather
  // than comparing unrelated parameters that happen to occupy the same ID.
  const indexed=rows=>{const counts=new Map();return new Map(Object.values(rows||{}).map(row=>{const n=counts.get(row.name)||0;counts.set(row.name,n+1);return [row.name+'\0'+n,row];}));};
  const left=indexed(a?.level),right=indexed(b?.level);
  for(const key of new Set([...left.keys(),...right.keys()])){
   const av=left.get(key),bv=right.get(key);add('skills',`${label} / ${(bv||av).name} / Lv.${skillLevel}`,av?rowValue(av,skillLevel):undefined,bv?rowValue(bv,skillLevel):undefined);
  }
 }
 for(const id of new Set([...Object.keys(before.skill_branches||{}),...Object.keys(after.skill_branches||{})])){const a=before.skill_branches?.[id],b=after.skill_branches?.[id];add('skills',`共鸣模态 ${id} / 名称`,a?.name,b?.name);add('skills',`共鸣模态 ${id} / 说明`,a?plain(a.desc,a.param):undefined,b?plain(b.desc,b.param):undefined);}
 for(const id of new Set([...Object.keys(before.chains||{}),...Object.keys(after.chains||{})])){const a=before.chains?.[id],b=after.chains?.[id];add('chains','共鸣链 '+id+' / 名称',a?.name,b?.name);add('chains','共鸣链 '+id+' / 说明',a?plain(a.desc,a.param):undefined,b?plain(b.desc,b.param):undefined);}
 for(const stage of new Set([...Object.keys(before.ascensions||{}),...Object.keys(after.ascensions||{})])){const map=cs=>Object.fromEntries((cs||[]).map(c=>[c.key,c.value]));const a=map(before.ascensions?.[stage]),b=map(after.ascensions?.[stage]);for(const key of new Set([...Object.keys(a),...Object.keys(b)]))add('materials',`突破 ${stage} / ${(after.source_items||before.source_items)?.[key]?.name||'材料 #'+key}`,a[key],b[key]);}
 return rows;
}
export function highlightedDiff(before,after){
 const parts=textDiff(translateText(before),translateText(after));
 const side=type=>parts.filter(p=>p.type==='equal'||p.type===type).map(p=>p.type==='equal'?esc(p.text):`<${type==='remove'?'del':'ins'}>${esc(p.text)}</${type==='remove'?'del':'ins'}>`).join('');
 return {before:side('remove'),after:side('add')};
}
function diffItem(r,from,to){
 const text=highlightedDiff(r.before,r.after);
 return `<article class="diff-item ${r.changed?'changed':'unchanged'}"><h3><span>${esc(categories[r.category])}</span> ${esc(r.path)}</h3><div class="diff-columns"><div class="diff-before"><small>旧 · ${esc(from)}</small><p><span class="diff-sign" aria-hidden="true">${r.changed?'−':' '}</span><span class="diff-text">${text.before}</span></p></div><div class="diff-after"><small>新 · ${esc(to)}</small><p><span class="diff-sign" aria-hidden="true">${r.changed?'+':' '}</span><span class="diff-text">${text.after}</span></p></div></div></article>`;
}
export function comparisonPanel(versions,from,to,before,after,state={}){
 const {skillLevel=10,charLevel=90,category='',changedOnly=true,expanded=false}=state;
 const rows=characterDiff(before,after,{skillLevel,charLevel});const visible=rows.filter(r=>(!category||r.category===category)&&(!changedOnly||r.changed));
 const options=(selected,side)=>versions.map(v=>{const invalid=side==='from'?compareGameVersions(v.gameVersion,to)>0:compareGameVersions(v.gameVersion,from)<0;return `<option value="${esc(v.gameVersion)}" ${v.gameVersion===selected?'selected':''} ${invalid?'disabled':''}>${esc(v.gameVersion)}</option>`;}).join('');
 return `<details id="version-compare" class="panel version-compare" aria-label="角色版本资料对比" ${expanded?'open':''}><summary class="compare-heading"><span class="compare-title"><span class="pill beta-pill">版本资料 / 差异对比</span><strong>两个版本有哪些变化？</strong></span><span class="compare-summary-meta"><span class="muted">${rows.filter(r=>r.changed).length} 项差异 / ${rows.length} 项字段</span><span class="compare-chevron" aria-hidden="true">⌄</span></span></summary><div class="compare-body"><div class="compare-controls"><label>旧版本 <select data-beta-version="from" aria-label="对比旧版本">${options(from,'from')}</select></label><label>新版本 <select data-beta-version="to" aria-label="对比新版本">${options(to,'to')}</select></label><label>技能等级 <select data-diff-control="skillLevel">${Array.from({length:10},(_,i)=>`<option ${skillLevel===i+1?'selected':''}>${i+1}</option>`).join('')}</select></label><label>角色等级 <select data-diff-control="charLevel">${[1,20,30,40,50,60,70,80,90].map(v=>`<option ${charLevel===v?'selected':''}>${v}</option>`).join('')}</select></label><label>类别 <select data-diff-control="category"><option value="">全部</option>${Object.entries(categories).map(([k,v])=>`<option value="${k}" ${category===k?'selected':''}>${v}</option>`).join('')}</select></label><label class="simple-toggle"><input type="checkbox" data-diff-control="changedOnly" ${changedOnly?'checked':''}> 只看变化</label></div><p class="stat-note">比较所选等级下的档案、基础属性、技能说明与倍率、共鸣链和突破材料。— 表示该字段在此版本缺失。图片、故事、伤害拆分与配装推荐不参与比较。</p>${versions.length<2?'<div class="notice">目前只有一份版本资料，尚不能比较两个不同版本。</div>':visible.length?`<div class="diff-list">${visible.map(r=>diffItem(r,from,to)).join('')}</div>`:'<div class="empty"><strong>当前筛选下没有差异</strong>可调整等级、类别，或取消“只看变化”。</div>'}</div></details>`;
}
export function betaCatalog(registry,img){
 const versions=eligibleBetaVersions(registry),sections=[];
 for(const [kind,plural,title] of [['character','characters','共鸣者'],['weapon','weapons','武器'],['echo','echoes','声骸']]){
  const entries=new Map();for(const v of versions)for(const id of v[plural]||[]){const d=v.indexes?.[kind]?.[id]||(kind==='character'?v.index?.[id]:v[kind+'Index']?.[id])||{};entries.set(String(id),{...d,id:String(id),version:v.gameVersion});}
  if(entries.size)sections.push(`<div class="section-head"><h2>${title}</h2></div><div class="grid">${[...entries.values()].map(d=>`<article class="card"><a href="#${kind==='character'?'beta':'beta-'+kind}/${esc(d.id)}?version=${encodeURIComponent(d.version)}"><span class="badge">版本资料 ${esc(d.version)}</span><div class="card-art">${img(d.icon,d.name||d.zh||d.id)}</div><div class="card-body"><strong>${esc(d.name||d.zh||d.id)}</strong><small>版本资料 ${esc(d.version)} →</small></div></a></article>`).join('')}</div>`);
 }
 return `<p class="eyebrow">VERSION ARCHIVE / COMPARISON</p><h1 class="page-title">版本资料与差异对比</h1><p class="subtext">展示已收录版本的资料差异，内容以官方正式发布为准。当前正式服：${esc(registry.releasedGameVersion)}。</p>${sections.join('')||`<div class="empty"><strong>暂无可对比的版本资料</strong>当前已收录正式服 ${esc(registry.releasedGameVersion)} 资料。</div>`}<div class="notice"><strong>资料来源与版本</strong><p>版本资料按来源与版本分别标注，具体效果以官方正式发布为准。</p></div>`;
}
