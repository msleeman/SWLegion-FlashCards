const CARDS = /*CARD_JSON*/;
const ST = {};
function dispName(n){ return n.replace(/\[\]/g,'').trim(); }

// "Issued an order" means a commander handed the unit one -- easy to confuse
// with drawing a token from the order pool, so every rules text says so.
// Idempotent: text that already carries the note is left alone.
function annotateRules(text){
  return typeof text==='string'
    ? text.replace(/\bissued an order\b(?!\s*\(not drawn)/gi,'$& (not drawn from order pool)')
    : text;
}
function annotateAllRules(){
  CARDS.forEach(c=>{ c.definition=annotateRules(c.definition); c.summary=annotateRules(c.summary); });
  if(typeof COMMANDS!=='undefined') COMMANDS.forEach(c=>{ c.d=annotateRules(c.d); });
}
// ─── LEGION ICON FONT ────────────────────────────────────────────────────────
// Rules text carries icons as bracket tokens ("[HIT]", "[RANGE 2]"), set by the
// Legion Helper scraper's _ICON_TITLE_MAP. Each one this font has a glyph for
// is drawn with it; anything else ([RANGE 1/2], [RANGE 5], the sub-faction
// icons, Ordnance...) has no glyph in the font and stays as text.
// The glyph letters were matched by eye against Legion Helper's own icons --
// note range-infinite is "0" (dot in the middle), melee is "a", and the
// exhaust icon ([TAP], which the upgrade OCR restores) is "z", the bent arrow.
const LEGION_GLYPHS={
  'HIT':'h','CRIT':'c','CRITICAL':'c','BLOCK':'s',
  'SURGE: HIT':'o','SURGE: BLOCK':'d','COURAGE':'m',
  'ATTACK SURGE':'o','DEFENSE SURGE':'d','TAP':'z','EXHAUST':'z',
  'MELEE':'a','RANGE 1':'1','RANGE 2':'2','RANGE 3':'3','RANGE 4':'4',
  'RANGE ∞':'0','RANGE INFINITE':'0',
  'ACTION':'x','ACTION FREE':'y','FREE ACTION':'y',
  'COMMANDER':'5','OPERATIVE':'b','CORPS':'6','SPECIALIST':'7',
  'SPECIAL FORCES':'7','SUPPORT':'8','HEAVY':'9',
  'UPGRADE CREW':'A','UPGRADE ARMAMENT':'B','UPGRADE COMMAND':'C',
  'UPGRADE FORCE':'F','UPGRADE GEAR':'G','UPGRADE HARDPOINT':'H',
  'UPGRADE GENERATOR':'I','UPGRADE TRAINING':'M','UPGRADE GRENADES':'N',
  'UPGRADE COMMS':'O','UPGRADE PILOT':'P','UPGRADE PERSONNEL':'U',
  'UPGRADE HEAVY':'W','UPGRADE HEAVY WEAPON':'W',
  'REBEL':'!','REBELS':'!','FACTION REBELS':'!',
  'EMPIRE':'#','FACTION EMPIRE':'#',
  'MANDALORIAN':'%','MANDALORIANS':'%','FACTION MANDALORIANS':'%',
};
// "[RANGE2]" (missing space) and "[Action]" (lower case) also occur.
function _legionKey(tok){
  return tok.toUpperCase().replace(/\s+/g,' ').replace(/^RANGE(\d)$/,'RANGE $1').trim();
}
const _LEGION_TOKEN_RE=/\[([A-Za-z][A-Za-z _0-9∞:]{0,30})\]/g;
const _LEGION_SKIP={SCRIPT:1,STYLE:1,TEXTAREA:1,INPUT:1,SELECT:1,OPTION:1,CODE:1,PRE:1};
function _hasLegionGlyph(text){
  if(!text||text.indexOf('[')<0) return false;
  const re=new RegExp(_LEGION_TOKEN_RE.source,'g'); let m;
  while((m=re.exec(text))) if(LEGION_GLYPHS[_legionKey(m[1])]) return true;
  return false;
}
// Native title tooltips can't use the symbol font, so a title holding an
// icon token moves to data-lgtip and shows in the #lg-tip hover bubble.
function _legionTitles(root){
  if(!root.querySelectorAll) return;
  const els=[...root.querySelectorAll('[title]')];
  if(root.hasAttribute&&root.hasAttribute('title')) els.push(root);
  for(const el of els){
    if(el.classList.contains('lgi')||!_hasLegionGlyph(el.title)) continue;
    el.dataset.lgtip=el.title; el.removeAttribute('title');
  }
}
function _initLegionTip(){
  const tip=document.createElement('div');
  tip.id='lg-tip'; tip.setAttribute('role','tooltip');
  document.body.appendChild(tip);
  let cur=null;
  const hide=()=>{ cur=null; tip.classList.remove('on'); };
  document.addEventListener('mouseover',e=>{
    const el=e.target.closest&&e.target.closest('[data-lgtip]');
    if(el===cur) return;
    if(!el){ hide(); return; }
    cur=el; tip.textContent=el.dataset.lgtip; legionIconize(tip);
    tip.classList.add('on');
    const r=el.getBoundingClientRect(), t=tip.getBoundingClientRect();
    let x=Math.min(Math.max(8,r.left), innerWidth-t.width-8);
    let y=r.bottom+6; if(y+t.height>innerHeight-8) y=Math.max(8,r.top-t.height-6);
    tip.style.left=x+'px'; tip.style.top=y+'px';
  });
  document.addEventListener('scroll',hide,true);
  document.addEventListener('mousedown',hide,true);
}
function legionIconize(root){
  if(!root) return;
  _legionTitles(root);
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(n){
    if(!n.nodeValue||n.nodeValue.indexOf('[')<0) return NodeFilter.FILTER_REJECT;
    for(let p=n.parentNode;p&&p!==root.parentNode;p=p.parentNode){
      if(p.nodeType!==1) continue;
      if(_LEGION_SKIP[p.nodeName]||p.isContentEditable||p.classList.contains('lgi'))
        return NodeFilter.FILTER_REJECT;
    }
    return NodeFilter.FILTER_ACCEPT;
  }});
  const nodes=[]; while(walker.nextNode()) nodes.push(walker.currentNode);
  for(const n of nodes){
    const text=n.nodeValue; let last=0, frag=null, m;
    _LEGION_TOKEN_RE.lastIndex=0;
    while((m=_LEGION_TOKEN_RE.exec(text))){
      const g=LEGION_GLYPHS[_legionKey(m[1])];
      if(!g) continue;
      frag=frag||document.createDocumentFragment();
      if(m.index>last) frag.appendChild(document.createTextNode(text.slice(last,m.index)));
      const sp=document.createElement('i');
      sp.className='lgi'; sp.textContent=g;
      sp.title=m[0]; sp.setAttribute('role','img'); sp.setAttribute('aria-label',m[0]);
      frag.appendChild(sp);
      last=m.index+m[0].length;
    }
    if(!frag) continue;
    if(last<text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    n.parentNode.replaceChild(frag,n);
  }
}
// Rules text reaches the page through dozens of textContent / innerHTML writes
// (card backs, the catalogue modal, command cards, both print sheets), so
// rather than touching each one, watch the DOM and iconize whatever arrives.
function startLegionIcons(){
  // Touch the font once so it is loaded before anything is printed.
  const pre=document.createElement('i');
  pre.className='lgi lgi-preload'; pre.textContent='h'; pre.setAttribute('aria-hidden','true');
  document.body.appendChild(pre);
  _initLegionTip();
  legionIconize(document.body);
  let queued=new Set(), scheduled=false;
  new MutationObserver(muts=>{
    for(const mu of muts){
      if(mu.type==='characterData') queued.add(mu.target.parentNode);
      else mu.addedNodes.forEach(n=>queued.add(n.nodeType===3?n.parentNode:n));
    }
    if(scheduled) return; scheduled=true;
    queueMicrotask(()=>{
      scheduled=false; const q=[...queued]; queued=new Set();
      q.forEach(n=>{ if(n&&n.isConnected&&n.nodeType===1) legionIconize(n); });
    });
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',startLegionIcons);
else startLegionIcons();

CARDS.forEach(c => { ST[c.name]={idx:0,learned:false,flagged:false,busy:false,notes:'',pinned:false}; });

function loadState(){
  try{
    const saved=JSON.parse(localStorage.getItem('swlegion_v1')||'{}');
    Object.keys(saved).forEach(n=>{ if(ST[n]) Object.assign(ST[n],saved[n]); });
  }catch(e){}
}
function saveState(){
  const out={};
  Object.keys(ST).forEach(n=>{ const{idx,learned,flagged,notes,pinned}=ST[n]; out[n]={idx,learned,flagged,notes:notes||'',pinned:!!pinned}; });
  localStorage.setItem('swlegion_v1',JSON.stringify(out));
  scheduleSync();
}
function s(n){ return ST[n]||{idx:0,learned:false,flagged:false,busy:false,notes:'',pinned:false}; }
function ci(c){ const st=s(c.name); return (c.imgs&&c.imgs[st.idx])||(c.imgs&&c.imgs[0])||''; }
function ic(c){ return (c.imgs&&c.imgs.length)||0; }

let _st=null;
function setStatus(msg,cls,ms){
  const el=document.getElementById('fs-status');
  el.textContent=msg; el.className='show '+(cls||'ok');
  clearTimeout(_st); if(ms) _st=setTimeout(()=>{el.textContent='';el.className='';},ms);
}
function clrStatus(){ clearTimeout(_st); const el=document.getElementById('fs-status'); el.textContent='';el.className=''; }

function showScreen(id){
  document.querySelectorAll('.screen').forEach(el=>el.classList.remove('on'));
  closeKwPop();
  document.getElementById(id).classList.add('on');
  // A list's own page and its play view sit under the Lists tab.
  const tab=(id==='list-screen'||id==='play-screen')?'lists-screen':id;
  document.querySelectorAll('#app-nav .nav-tab').forEach(b=>
    b.classList.toggle('active',b.dataset.screen===tab));
  if(id==='catalog-screen') renderCatalog();
  if(id==='lists-screen'){ renderSavedLists(); }
  if(id==='list-screen') renderListDetail();
  if(id==='play-screen') renderPlay();
  if(id==='commands-screen') initCommands();
}

let typeFilter='all';
let activeListId=null; // flashcard/quiz list filter
let catListId=null;    // catalog list filter (null=inherit, ''=explicit none, id=specific)
const catExtras=new Set(); // extra types union-included when a list filter is active

function setTypeFilter(t){
  typeFilter=t;
  ['all','unit','weapon','concept'].forEach(x=>{
    const el=document.getElementById('pill-'+x); if(el) el.classList.remove('active');
  });
  const activeId = t==='noconcept'?'pill-concept':'pill-'+t;
  const activeEl=document.getElementById(activeId); if(activeEl) activeEl.classList.add('active');
  clrStatus(); initDeck(); render();
}
function filteredCards(){
  let cards=CARDS;
  if(activeListId){
    const lst=getListById(activeListId);
    if(lst){
      // Resolve each keyword spelling to its card ("Sharpshooter 1" ->
      // "Sharpshooter X"), the same way the list page and printouts do.
      const idx=_cardIndexByNorm();
      const base=[...new Set(lst.keywords.map(k=>findCardForKeyword(k,idx)).filter(Boolean))];
      const extras=CARDS.filter(c=>catExtras.has(c.type));
      const pinned=CARDS.filter(c=>s(c.name).pinned);
      cards=[...new Set([...base,...extras,...pinned])];
    }
  }
  const pinnedAll=CARDS.filter(c=>s(c.name).pinned);
  if(typeFilter==='weapon'){const f=cards.filter(c=>c.type==='weapon');return[...new Set([...f,...pinnedAll])];}
  // Upgrade-card keywords (Repair, Treat, Small...) count as unit keywords here.
  if(typeFilter==='unit'){const f=cards.filter(c=>c.type==='unit'||c.type==='upgrade');return[...new Set([...f,...pinnedAll])];}
  if(typeFilter==='noconcept'){const f=cards.filter(c=>c.type!=='concept');return[...new Set([...f,...pinnedAll])];}
  return [...new Set([...cards,...pinnedAll])];
}
function setListFilter(listId){
  activeListId=listId||null;
  savePrefs();
  updateListPillLabel();
  updateCatListPillLabel();
  renderListFilterBadges();
  clrStatus(); initDeck(); render();
}
function clearListFilter(){
  activeListId=null;
  savePrefs();
  updateListPillLabel();
  updateCatListPillLabel();
  renderListFilterBadges();
  clrStatus(); initDeck(); render();
}
function updateListPillLabel(){
  const pill=document.getElementById('pill-list'); if(!pill) return;
  if(activeListId){
    const lst=getListById(activeListId);
    pill.innerHTML=(lst?escHtml(lst.name):'List')+' &#9660;';
    pill.classList.add('active');
  } else {
    pill.innerHTML='List: None &#9660;';
    pill.classList.remove('active');
  }
}
function updateCatListPillLabel(){
  const pill=document.getElementById('cat-pill-list'); if(!pill) return;
  if(catListId===null){
    if(activeListId){
      const lst=getListById(activeListId);
      pill.innerHTML='('+escHtml(lst?lst.name:'?')+') &#9660;';
      pill.classList.add('active');
    } else { pill.innerHTML='List: None &#9660;'; pill.classList.remove('active'); }
  } else if(catListId===''){
    pill.innerHTML='List: None &#9660;'; pill.classList.remove('active');
  } else {
    const lst=getListById(catListId);
    pill.innerHTML=(lst?escHtml(lst.name):'List')+' &#9660;';
    pill.classList.add('active');
  }
}
function toggleListDropdown(){
  const dd=document.getElementById('list-dropdown');
  if(dd.classList.contains('open')){ dd.classList.remove('open'); return; }
  // Build items
  const lists=loadLists();
  let html=`<div class="list-dd-item none-item${!activeListId?' active':''}" onclick="setListFilter(null);document.getElementById('list-dropdown').classList.remove('open')">None</div>`;
  lists.forEach(l=>{
    const active=activeListId===l.id;
    html+=`<div class="list-dd-item${active?' active':''}" onclick="setListFilter('${l.id}');document.getElementById('list-dropdown').classList.remove('open')">${escHtml(l.name)}</div>`;
  });
  if(!lists.length) html+=`<div class="list-dd-item none-item">No lists saved</div>`;
  dd.innerHTML=html;
  dd.classList.add('open');
  // Close on outside click
  setTimeout(()=>{ document.addEventListener('click', function _c(e){ if(!document.getElementById('list-dropdown-wrap').contains(e.target)){ dd.classList.remove('open'); document.removeEventListener('click',_c); } }); },0);
}
function toggleCatListDropdown(){
  const dd=document.getElementById('cat-list-dropdown');
  if(dd.classList.contains('open')){ dd.classList.remove('open'); return; }
  const lists=loadLists();
  let html=`<div class="list-dd-item none-item${catListId===''||(catListId===null&&!activeListId)?' active':''}" onclick="setCatList('');document.getElementById('cat-list-dropdown').classList.remove('open')">None</div>`;
  lists.forEach(l=>{
    const active=catListId===l.id;
    html+=`<div class="list-dd-item${active?' active':''}" onclick="setCatList('${l.id}');document.getElementById('cat-list-dropdown').classList.remove('open')">${escHtml(l.name)}</div>`;
  });
  if(!lists.length) html+=`<div class="list-dd-item none-item">No lists saved</div>`;
  dd.innerHTML=html;
  dd.classList.add('open');
  setTimeout(()=>{ document.addEventListener('click', function _c(e){ if(!document.getElementById('cat-list-dropdown-wrap').contains(e.target)){ dd.classList.remove('open'); document.removeEventListener('click',_c); } }); },0);
}
function setCatList(listId){
  catListId=(listId===undefined)?null:listId;
  savePrefs();
  updateCatListPillLabel();
  updateCatAddRow();
  renderCatalog();
}
function updateCatAddRow(){
  const effectiveId=catListId===null?activeListId:catListId;
  const row=document.getElementById('cat-add-row');
  if(row) row.style.display=effectiveId?'flex':'none';
}
function toggleCatExtra(type,btn){
  if(catExtras.has(type)){ catExtras.delete(type); btn.classList.remove('extra-on'); }
  else { catExtras.add(type); btn.classList.add('extra-on'); }
  renderCatalog();
}
function renderListFilterBadges(){
  document.querySelectorAll('.list-card').forEach(el=>{
    el.classList.toggle('active-filter', el.dataset.listId===activeListId);
  });
  document.querySelectorAll('.list-btn-filter').forEach(el=>{
    el.classList.toggle('on', el.dataset.listId===activeListId);
    el.textContent=el.dataset.listId===activeListId?'Filtering':'Filter';
  });
}

let deck=[],cur=0,mode='learn',revealed=false,answered=false,sc=0,sw=0,_quizChoices=[];
let _stDeck=[],_stCur=0,_stSc=0,_stSw=0,_stQ=null,_stAnswered=false;
function activeDeck(){ return filteredCards().filter(c=>!s(c.name).learned); }
function shuffle(a){ for(let i=a.length-1;i>0;i--){const j=0|Math.random()*(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; }
function initDeck(){ deck=[...activeDeck()]; shuffle(deck); cur=0; }

function render(){
  if(mode==='stats'){ renderStatCard(); return; }
  document.getElementById('fs-stats-cover').style.display='none';
  const alive=activeDeck();
  const alldone=document.getElementById('fs-alldone');
  if(!alive.length){ alldone.classList.add('on'); return; }
  alldone.classList.remove('on');
  while(deck[cur]&&s(deck[cur].name).learned&&cur<deck.length) cur++;
  if(!deck[cur]||s(deck[cur].name).learned) initDeck();
  const c=deck[cur];
  revealed=false; answered=false;
  const qr=document.getElementById('fs-qres'); qr.className=''; qr.textContent='';
  document.getElementById('fs-opts').className='';
  document.getElementById('fs-pfill').style.width=Math.round(((cur+1)/deck.length)*100)+'%';
  document.getElementById('fs-ctr').textContent=(cur+1)+'/'+deck.length;
  document.getElementById('fs-prev').disabled=cur===0;
  document.getElementById('fs-next').disabled=cur===deck.length-1;
  const img=document.getElementById('fs-img');
  img.onload=null;
  const src=ci(c);
  if(src){ img.src=src; img.style.display='block'; }
  else   { img.style.display='none'; }
  showCostBadge(src,c);
  showFront(c); renderActions(c);
}

function typeBadgeHTML(type){
  const labels={unit:'Unit Keyword',weapon:'Weapon Keyword',upgrade:'Upgrade',concept:'Concept'};
  return `<span class="type-badge type-${type}">${labels[type]||type}</span>`;
}
function fitImg(){
  const img=document.getElementById('fs-img');
  const bot=document.getElementById('fs-bottom');
  if(!img||!bot) return;
  requestAnimationFrame(()=>{
    const botH=bot.getBoundingClientRect().height;
    const clearH=Math.max(0,botH-60); // 60px = gradient top-padding, overlap is intentional
    img.style.height=`calc(100% - 68px - ${clearH}px)`;
  });
}
function showFront(c){
  document.getElementById('fs-front-content').style.display='block';
  document.getElementById('fs-back-content').style.display='none';
  document.getElementById('fs-keyword-name').textContent=dispName(c.name);
  document.getElementById('fs-keyword-subtext').innerHTML=typeBadgeHTML(c.type);
  document.getElementById('fs-tap-hint').style.display=mode==='learn'?'block':'none';
  document.getElementById('fs-img').classList.remove('dim');
  if(mode==='quiz') renderOpts(c);
  fitImg();
}
let _rulesOpen=false;
function toggleRulesSection(){
  _rulesOpen=!_rulesOpen;
  const defEl=document.getElementById('fs-definition');
  const caretEl=document.getElementById('fs-rules-caret');
  if(defEl) defEl.style.display=_rulesOpen?'block':'none';
  if(caretEl) caretEl.style.transform=_rulesOpen?'rotate(180deg)':'';
}
function autoSummary(def){
  if(!def) return '';
  if(def.length<=700) return def;
  let t=def.slice(0,700);
  const last=Math.max(t.lastIndexOf(' '),t.lastIndexOf('.'),t.lastIndexOf(','));
  if(last>400) t=t.slice(0,last);
  return t+'\u2026';
}
async function badSummary(){
  const c=deck[cur]; if(!c) return;
  const st=s(c.name);
  const def=(c.definition||'').trim();
  if(!def){ setStatus('No definition to summarise','err',2000); return; }
  setStatus('Generating AI summary\u2026','work');
  try {
    const resp=await fetch(SUPA_URL+'/functions/v1/summarize',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+SUPA_KEY},
      body:JSON.stringify({definition:def,name:c.name})
    });
    if(!resp.ok) throw new Error('HTTP '+resp.status);
    const {summary,error}=await resp.json();
    if(error) throw new Error(error);
    st.notes=summary; saveState();
    const el=document.getElementById('fs-notes');
    if(el){ el.value=summary; el.oninput=()=>{ st.notes=el.value; saveState(); }; syncNotesView(); }
    setStatus('AI summary ready','ok',2000);
  } catch(e){
    setStatus('AI unavailable — '+e.message,'err',3000);
  }
}
function cardSource(c){ return c._ownerDef ? 'Admin' : (c.credit||'legion.takras.net'); }
// Copy the summary textarea into its display div, where [HIT] etc. get drawn
// as Legion glyphs (legionIconize skips textareas: they can't mix fonts).
function syncNotesView(){
  const ta=document.getElementById('fs-notes'), view=document.getElementById('fs-notes-view');
  if(!ta||!view) return;
  view.textContent=ta.value;
  legionIconize(view);
}
function showBack(c){
  document.getElementById('fs-front-content').style.display='none';
  document.getElementById('fs-back-content').style.display='block';
  document.getElementById('fs-back-name').innerHTML=dispName(c.name)+' '+typeBadgeHTML(c.type);
  const st=s(c.name);
  const def=c.definition||'';
  // Notes / Summary — owner's notes are the shared summary visible to all
  const notesEl=document.getElementById('fs-notes');
  if(notesEl){
    notesEl.value=(st.notes!==undefined&&st.notes!=='')?st.notes:(c.summary||autoSummary(def));
    const isOwner=(_currentUser?.email==='martinjsleeman@gmail.com');
    notesEl.readOnly=!isOwner;
    notesEl.style.opacity=isOwner?'1':'0.85';
    notesEl.oninput=isOwner?()=>{ st.notes=notesEl.value; saveState(); }:null;
    notesEl.onblur=()=>{ notesEl.classList.remove('editing'); syncNotesView(); };
    notesEl.classList.remove('editing');
    const view=document.getElementById('fs-notes-view');
    if(view){
      view.classList.toggle('owner',isOwner);
      view.onclick=isOwner?()=>{
        notesEl.classList.add('editing'); notesEl.focus();
      }:null;
    }
    syncNotesView();
  }
  // Rules section (collapsed by default)
  _rulesOpen=false;
  const defEl=document.getElementById('fs-definition');
  const caretEl=document.getElementById('fs-rules-caret');
  const previewEl=document.getElementById('fs-rules-preview');
  if(defEl){ defEl.style.display='none'; defEl.textContent=def; }
  if(caretEl) caretEl.style.transform='';
  if(previewEl){
    const first=(def.match(/^[^.!?]+[.!?]/)||[''])[0].trim();
    previewEl.textContent=first||def.slice(0,80);
  }
  // Source
  const srcEl=document.getElementById('fs-source');
  if(srcEl) srcEl.textContent=cardSource(c);
  const unitsEl=document.getElementById('fs-units');
  if(unitsEl) unitsEl.textContent=c.units?'Units: '+c.units:'';
  // Reset feedback area
  const fba=document.getElementById('fs-feedback-area');
  if(fba) fba.style.display='none';
  const fbi=document.getElementById('fs-feedback-input');
  if(fbi) fbi.value='';
  // Owner feedback display
  renderOwnerFeedbackEl(c.name, 'fs-owner-feedback');
  fitImg();
}
function renderActions(c){
  const st=s(c.name);
  const sn=c.name.replace(/'/g,"\\'");
  document.getElementById('fs-actions').innerHTML=
    `<button class="fs-btn${st.learned?' learned':''}" onclick="toggleLearned('${sn}')">${st.learned?'Learned':'Mark as learned'}</button>`+
    `<button class="fs-btn" onclick="toggleFsFeedback()">Feedback</button>`;
}
function handleTap(){
  if(mode==='stats') return;
  if(mode==='quiz'&&!answered) return;
  if(!revealed){ revealed=true; showBack(deck[cur]); }
  else { if(cur<deck.length-1){ cur++; render(); } }
}
function go(d){
  if(mode==='stats'){ _stCur=Math.max(0,Math.min(_stDeck.length-1,_stCur+d)); renderStatCard(); return; }
  cur=Math.max(0,Math.min(deck.length-1,cur+d)); render();
}
function setMode(m){
  mode=m;
  document.getElementById('pill-learn').classList.toggle('active',m==='learn');
  document.getElementById('pill-quiz').classList.toggle('active',m==='quiz');
  document.getElementById('pill-stats').classList.toggle('active',m==='stats');
  document.getElementById('fs-quiz-stats').style.display=m==='quiz'?'flex':'none';
  document.getElementById('fs-stats-score').style.display=m==='stats'?'flex':'none';
  document.getElementById('fs-stats-cover').style.display=m==='stats'?'block':'none';
  if(m==='quiz'){sc=0;sw=0;['sc','sw'].forEach(id=>document.getElementById(id).textContent=0);}
  clrStatus();
  if(m==='stats'){ initStatsDeck(); renderStatCard(); }
  else { document.getElementById('fs-stats-cover').style.display='none'; initDeck(); render(); }
}
function renderOpts(c){
  const pool=filteredCards().filter(x=>x.name!==c.name); shuffle(pool);
  _quizChoices=[{card:c,correct:true},...pool.slice(0,3).map(x=>({card:x,correct:false}))];
  shuffle(_quizChoices);
  const el=document.getElementById('fs-opts'); el.className='on';
  el.innerHTML=_quizChoices.map((ch,i)=>{
    const escaped=ch.card.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const raw=s(ch.card.name).notes||ch.card.definition||'';
    const def=raw.replace(new RegExp('\\b'+escaped+'\\b','gi'),'the keyword')
                  .replace(/\bthe keyword keyword\b/gi,'the keyword');
    const display=def.length>220?def.slice(0,def.lastIndexOf(' ',220))+'…':def;
    return `<button class="fs-opt" onclick="pick(this,${i})">${display}</button>`;
  }).join('');
  document.getElementById('fs-tap-hint').style.display='none';
}
function pick(btn,idx){
  if(answered)return; answered=true;
  const ok=_quizChoices[idx].correct;
  document.querySelectorAll('.fs-opt').forEach((b,i)=>{
    b.disabled=true;
    if(_quizChoices[i].correct) b.classList.add('correct');
    else if(b===btn&&!ok) b.classList.add('wrong');
  });
  if(ok){sc++;}else{sw++;}
  document.getElementById('sc').textContent=sc;
  document.getElementById('sw').textContent=sw;
  const qr=document.getElementById('fs-qres');
  const correctName=_quizChoices.find(ch=>ch.correct).card.name;
  qr.textContent=ok?'Correct!':'Nope — the answer was "'+correctName+'"';
  qr.className='on '+(ok?'ok':'no');
  revealed=true;
  const total=sc+sw;
  if(cur<deck.length-1){
    setTimeout(()=>{cur++;render();},2200);
  } else {
    const pct=total>0?Math.round(sc/total*100):0;
    let msg;
    if(pct===100) msg=`Perfect score! ${sc}/${total} — you're a Legion master!`;
    else if(pct>=80) msg=`Excellent! ${sc}/${total} — nearly perfect!`;
    else if(pct>=60) msg=`Great effort! ${sc}/${total} — you're getting there!`;
    else if(pct>=40) msg=`Good start! ${sc}/${total} — keep practicing!`;
    else msg=`${sc}/${total} — keep studying, you've got this!`;
    setTimeout(()=>{qr.textContent=msg; qr.className='on ok';},2200);
  }
}
function initStatsDeck(){
  _stDeck=Object.keys(UNIT_STATS).filter(k=>UNIT_DB[k]);
  shuffle(_stDeck);
  _stCur=0; _stSc=0; _stSw=0;
  document.getElementById('ss').textContent=0;
  document.getElementById('se').textContent=0;
}

function makeStatQuestion(code){
  const st=UNIT_STATS[code];
  // All questions must produce exactly 4 options.
  // Movement: only 1/2/3 exist in-game; "4" is always a wrong distractor.
  // Attack Surge: "Block" is a defense-surge result — good distractor to test knowledge.
  // Defense Die removed: only 2 real values (Red/White), can't make a fair 4-choice question.
  const qs=[
    {key:'sp', label:'Movement?', ans:String(st.sp),
      opts:()=>shuffle(['1','2','3','4'])},
    {key:'w',  label:'Total Wounds?', ans:String(st.w),
      opts:()=>{
        const pool=[...new Set(Object.values(UNIT_STATS).map(u=>u.w))];
        shuffle(pool);
        const wrong=pool.filter(v=>v!==st.w).slice(0,3);
        return shuffle([st.w,...wrong]).map(String);
      }},
    {key:'cg', label:'Courage?', ans:st.cg===null?'Fearless':String(st.cg),
      opts:()=>shuffle(['1','2','3','Fearless'])},
    {key:'as', label:'Attack Surge?',
      ans:st.as==='h'?'Hit':st.as==='c'?'Critical':'None',
      opts:()=>shuffle(['Hit','Critical','None','Block'])},
  ];
  const q=qs[Math.floor(Math.random()*qs.length)];
  const opts=q.opts();
  if(!opts.includes(q.ans)) opts[0]=q.ans;
  return {label:q.label, ans:q.ans, opts};
}

// ─── POINTS BADGE ON STUDY CARDS ─────────────────────────────────────────────
// Most Study art is a unit card, often saved under a keyword's name
// ("Inspire.webp" is Leia Organa's card). The build records which unit each
// image shows in card.iu; the badge shows that unit's current Tabletop
// Admiral points, falling back to LegionHQ2's.
let _costUnit=null;
function unitForArt(src,card){
  if(!src) return null;
  const tta=/^images\/units\/tta\/(.+)$/.exec(src);
  if(tta){
    const a=decodeURIComponent(tta[1]);
    const t=Object.values(TTA_UNITS).find(u=>u.a===a);
    return t?{n:t.n,t:t.t||'',c:t.c}:null;
  }
  let file='';
  if(card&&card.iu&&card.imgs){ const i=card.imgs.indexOf(src); if(i>=0) file=card.iu[i]||''; }
  if(!file){ const b=decodeURIComponent(src.replace(/^images\//,'')); if(!b.includes('/')) file=b; }
  if(!file) return null;
  const u=Object.values(UNIT_DB).find(x=>x.i===file);
  if(!u) return null;
  const t=ttaUnitFor({name:u.n,title:u.t||'',rank:u.r||''});
  return {n:u.n, t:u.t||'', c:t&&t.c!==undefined?t.c:u.c};
}
function showCostBadge(src,card){
  const u=unitForArt(src,card);
  _costUnit=u&&u.c?u:null;
  const el=document.getElementById('fs-cost');
  if(!el) return;
  if(!_costUnit){ el.style.display='none'; return; }
  el.innerHTML=`<strong>${escHtml(u.c)}</strong> pts`;
  el.title=`${u.n}${u.t?' — '+u.t:''}: ${u.c} points`;
  positionCostBadge();
}
// Where the card is actually drawn inside #fs-img, relative to #fs-bg: the
// image box can be wider or taller than the card (object-fit: contain, top
// centre). Null until the image has loaded.
function drawnCardRect(){
  const img=document.getElementById('fs-img');
  if(!img||img.style.display==='none'||!img.complete||!img.naturalWidth) return null;
  const imgR=img.getBoundingClientRect();
  const bgR=document.getElementById('fs-bg').getBoundingClientRect();
  const scale=Math.min(imgR.width/img.naturalWidth, imgR.height/img.naturalHeight);
  const w=img.naturalWidth*scale, h=img.naturalHeight*scale;
  return {left:imgR.left-bgR.left+(imgR.width-w)/2, top:imgR.top-bgR.top, width:w, height:h};
}
// Badge on the card's top-left corner.
function positionCostBadge(){
  const el=document.getElementById('fs-cost');
  if(!el) return;
  const r=_costUnit?drawnCardRect():null;
  if(!r){ el.style.display='none'; return; }
  el.style.left=(r.left+8)+'px';
  el.style.top=(r.top+8)+'px';
  el.style.display='block';
}
function placeCardOverlays(){ positionCostBadge(); positionStatsOverlay(); }
(function(){
  const img=document.getElementById('fs-img');
  if(!img) return;
  img.addEventListener('load',placeCardOverlays);
  img.addEventListener('error',()=>{ document.getElementById('fs-cost').style.display='none'; });
  if(window.ResizeObserver) new ResizeObserver(placeCardOverlays).observe(img);
  window.addEventListener('resize',placeCardOverlays);
})();

// Stats quiz: cover the card's stat box (bottom-right of the card as drawn).
function positionStatsOverlay(){
  if(mode!=='stats') return;
  const cover=document.getElementById('fs-stats-cover');
  const r=drawnCardRect();
  if(!cover||!r) return;
  const ow=r.width*0.44, oh=r.height*0.28;
  cover.style.left=(r.left+r.width-ow)+'px';
  cover.style.top=(r.top+r.height-oh)+'px';
  cover.style.width=ow+'px';
  cover.style.height=oh+'px';
  cover.style.display='block';
}

function renderStatCard(){
  if(_stCur>=_stDeck.length){
    document.getElementById('fs-alldone').classList.add('on');
    return;
  }
  document.getElementById('fs-alldone').classList.remove('on');
  const code=_stDeck[_stCur];
  const unit=UNIT_DB[code];
  _stQ=makeStatQuestion(code);
  _stAnswered=false;
  // Progress
  document.getElementById('fs-pfill').style.width=Math.round((_stCur+1)/_stDeck.length*100)+'%';
  document.getElementById('fs-ctr').textContent=(_stCur+1)+'/'+_stDeck.length;
  document.getElementById('fs-prev').disabled=_stCur===0;
  document.getElementById('fs-next').disabled=true;
  // Show unit card image
  const img=document.getElementById('fs-img');
  img.src='images/'+unit.i;
  img.style.display='block';
  showCostBadge(img.getAttribute('src'),null);
  img.classList.remove('dim');
  // Front content: show unit name + question
  document.getElementById('fs-front-content').style.display='block';
  document.getElementById('fs-back-content').style.display='none';
  const uname=(unit.t?unit.n+' — '+unit.t:unit.n);
  document.getElementById('fs-keyword-name').textContent=uname;
  document.getElementById('fs-keyword-subtext').innerHTML='<span style="font-size:18px;color:var(--gold);font-weight:700">'+_stQ.label+'</span>';
  document.getElementById('fs-tap-hint').style.display='none';
  // Options
  const el=document.getElementById('fs-opts'); el.className='on';
  el.innerHTML=_stQ.opts.map((o,i)=>`<button class="fs-opt" onclick="pickStat(this,'${o.replace(/'/g,"\\'")}',${i})">${o}</button>`).join('');
  // Result
  const qr=document.getElementById('fs-qres'); qr.className=''; qr.textContent='';
  // Position overlay after image loads
  if(img.complete) positionStatsOverlay();
  else img.onload=positionStatsOverlay;
}

function pickStat(btn,chosen,idx){
  if(_stAnswered) return;
  _stAnswered=true;
  const ok=chosen===_stQ.ans;
  document.querySelectorAll('.fs-opt').forEach(b=>{
    b.disabled=true;
    if(b.textContent.trim()===_stQ.ans) b.classList.add('correct');
    else if(b===btn&&!ok) b.classList.add('wrong');
  });
  if(ok){_stSc++;}else{_stSw++;}
  document.getElementById('ss').textContent=_stSc;
  document.getElementById('se').textContent=_stSw;
  const qr=document.getElementById('fs-qres');
  qr.textContent=ok?'Correct!':'The answer is "'+_stQ.ans+'"';
  qr.className='on '+(ok?'ok':'no');
  const total=_stSc+_stSw;
  if(_stCur<_stDeck.length-1){
    setTimeout(()=>{_stCur++;renderStatCard();},2200);
  } else {
    const pct=total>0?Math.round(_stSc/total*100):0;
    let msg;
    if(pct===100) msg='Perfect! '+_stSc+'/'+total+' — you know every unit!';
    else if(pct>=80) msg='Excellent! '+_stSc+'/'+total+' — nearly perfect!';
    else if(pct>=60) msg='Good work! '+_stSc+'/'+total+' — getting there!';
    else msg=_stSc+'/'+total+' — keep studying those stat cards!';
    setTimeout(()=>{qr.textContent=msg; qr.className='on ok'; document.getElementById('fs-stats-cover').style.display='none';},2200);
  }
}
function toggleLearned(name){
  const wasLearned=ST[name].learned;
  ST[name].learned=!wasLearned;
  saveState();
  if(!wasLearned){
    deck.splice(cur,1);
    if(cur>=deck.length) cur=Math.max(0,deck.length-1);
  } else {
    const card=CARDS.find(c=>c.name===name);
    if(card) deck.push(card);
  }
  render();
  syncToCloud();
}
function resetLearned(){
  CARDS.forEach(c=>{ ST[c.name].learned=false; });
  saveState(); initDeck();
  document.getElementById('fs-alldone').classList.remove('on');
  render();
}
function unitImgsForKeyword(c){
  const kw=c.name, base=kw.replace(/\s+\d+$/,'');
  return Object.values(UNIT_DB)
    .filter(u=>u.k&&u.k.some(k=>k===kw||k===base||k.startsWith(base+' ')))
    .map(u=>'images/'+u.i);
}
const KEYWORD_FALLBACK=[
  ['Compulsory Move',    'AT-ST.webp'],
  ['Cumbersome',         'AT-ST.webp'],
  ['Plodding',           'Imperial Dark Troopers.webp'],
  ['Unstoppable',        'Imperial Dark Troopers.webp'],
  ['Unconcerned',        'Imperial Dark Troopers.webp'],
  ['Climbing Vehicle',   'AT-RT Reb.webp'],
  ['Expert Climber',     'AT-RT Reb.webp'],
  ['Fixed Front',        'AAT Battle Tank.webp'],
  ['Barrage',            'AAT Battle Tank.webp'],
  ['Hover Air',          'LAAT Patrol Transport E.webp'],
  ['Hover Ground',       'AAT Battle Tank.webp'],
  ['Transport',          'TX-225 GAVw Occupier Tank.webp'],
  ['Weak Point',         'AT-ST.webp'],
  ['Command Vehicle',    'Jedi Knight Mounted Jedi General.webp'],
  ['Mobile',             'TSMEU-6 Wheel Bikes.webp'],
  ['Wheel Mode',         'Droidekas.webp'],
  ['Ion',                'AT-ST.webp'],
  ['Immune: Melee',      'T-47 Airspeeder.webp'],
  ['Immune: Blast',      'T-47 Airspeeder.webp'],
  ['Immune: Range',      'T-47 Airspeeder.webp'],
  ['Immune: Pierce',     'Obi-Wan Kenobi.webp'],
  ['Immune:',            'Darth Vader Dark Lord of the Sith.webp'],
  ['Soresu Mastery',     'Obi-Wan Kenobi.webp'],
  ['Makashi Mastery',    'Count Dooku.webp'],
  ['Ataru Mastery',      'Ki-Adi-Mundi.webp'],
  ['Djem So Mastery',    'Anakin Skywalker.webp'],
  ['Juyo Mastery',       'Maul Impatient Apprentice.webp'],
  ["Jar'Kai Mastery",    'Asajj Ventress.webp'],
  ['Vaapad Mastery',     'Mace Windu.webp'],
  ['Shien Mastery',      'Ahsoka Tano Padawan Commander.webp'],
  ['Master of the Force','Obi-Wan Kenobi.webp'],
  ['Deflect',            'Obi-Wan Kenobi.webp'],
  ['Pierce',             'Luke Skywalker Jedi Knight.webp'],
  ['Melee',              'Luke Skywalker Jedi Knight.webp'],
  ['Impact',             'General Grievous Sinister Cyborg.webp'],
  ['Blast',              'AAT Battle Tank.webp'],
  ['Programmed',         'Droidekas.webp'],
  ['Override',           'Command and Control Droid.webp'],
  ['Speeder',            '74-Z Speeder Bikes.webp'],
  ['Strafe',             'T-47 Airspeeder.webp'],
  ['Attack Run',         'Raddaugh Gnasp Fluttercraft Attack Craft.webp'],
  ['Scout',              'Rebel Commandos.webp'],
  ['Infiltrate',         'Jyn Erso.webp'],
  ['Incognito',          'K-2SO.webp'],
  ['Inconspicuous',      'R2-D2 Hero of a Thousand Devices.webp'],
  ['Inconspicious',      'R2-D2 Hero of a Thousand Devices.webp'],
  ['Shielded',           'Droidekas.webp'],
  ['Generator',          'Droidekas.webp'],
  ['Bounty',             'Boba Fett Infamous Bounty Hunter.webp'],
  ['Suppressive',        'Stormtroopers.webp'],
  ['Demoralize',         'Stormtroopers.webp'],
  ['Jump',               'Sabine Wren.webp'],
  ['Repair',             'R2-D2 Hero of a Thousand Devices.webp'],
  ['Enrage',             'Chewbacca Walking Carpet.webp'],
  ['Scale',              'Chewbacca Walking Carpet.webp'],
  ['Indomitable',        'Wookiee Warriors Freedom Fighters.webp'],
  ['Guardian',           'Obi-Wan Kenobi.webp'],
  ['Inspire',            'Leia Organa.webp'],
  ['Bolster',            'T-Series Tactical Droid.webp'],
  ['Observe',            'Imperial Probe Droid.webp'],
  ['Entourage',          'Darth Vader Dark Lord of the Sith.webp'],
  ['Charge',             'Luke Skywalker Hero of the Rebellion.webp'],
];
const EXTRA_IMGS = {
  'Anti-Materiel X':                ['images/AT-ST.webp'],
  'Anti-Personnel X':               ['images/Wicket.webp','images/Ewok Skirmishers.webp'],
  'Upgrading and Downgrading Dice': ['images/Grand Admiral Thrawn.webp'],
  'Cumbersome':                     ['images/AT-ST.webp'],
  'Beam X':                         ['images/Iden Versio.webp'],
};
function fallbackImg(name){
  const lower=name.toLowerCase();
  for(const [pat,img] of KEYWORD_FALLBACK){
    if(lower.startsWith(pat.toLowerCase())) return 'images/'+img;
  }
  return null;
}
function applyPermImgs(){
  CARDS.forEach(c=>{
    const base=c.name.replace(/\s+\d+$/,'');
    // Named overrides (exact match or base name match)
    const named=EXTRA_IMGS[c.name]||EXTRA_IMGS[base];
    if(named){ if(!c.imgs)c.imgs=[]; named.forEach(p=>{if(!c.imgs.includes(p))c.imgs.push(p);}); }
    // KEYWORD_FALLBACK for any card still without images
    if(!c.imgs||!c.imgs.length){
      const fb=fallbackImg(c.name);
      if(fb){ if(!c.imgs)c.imgs=[]; c.imgs.push(fb); }
    }
  });
}

let _allFeedback = {}; // card_name -> [{user_identifier, feedback, created_at}]
let catFilter='all';
function setCF(v,btn){
  catFilter=v;
  document.querySelectorAll('#cat-filters .dark-pill').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active'); renderCatalog();
}
function renderCatalog(){
  let list=[...CARDS];
  // Apply list filter (catListId===null inherits activeListId)
  const effectiveCatListId=catListId===null?activeListId:catListId;
  if(effectiveCatListId){
    const lst=getListById(effectiveCatListId);
    if(lst){
      const kwSet=new Set(lst.keywords.map(k=>k.toLowerCase()));
      const extras=CARDS.filter(c=>catExtras.has(c.type));
      const pinnedExtra=CARDS.filter(c=>catExtras.has('pinned')&&s(c.name).pinned);
      list=[...new Set([...CARDS.filter(c=>kwSet.has(c.name.toLowerCase())),...extras,...pinnedExtra])];
    }
  }
  if(catFilter==='learned')    list=list.filter(c=>s(c.name).learned);
  if(catFilter==='unlearned')  list=list.filter(c=>!s(c.name).learned);
  if(catFilter==='unit')       list=list.filter(c=>c.type==='unit'||c.type==='upgrade');
  if(catFilter==='weapon')     list=list.filter(c=>c.type==='weapon');
  if(catFilter==='concept')    list=list.filter(c=>c.type==='concept');
  if(catFilter==='noconcept')  list=list.filter(c=>c.type!=='concept');
  if(catFilter==='feedback')   list=list.filter(c=>(_allFeedback[c.name]||[]).some(r=>!r.handled));
  // Search filter
  const q=(document.getElementById('cat-search')?.value||'').toLowerCase().trim();
  if(q) list=list.filter(c=>c.name.toLowerCase().includes(q)||(c.definition||'').toLowerCase().includes(q));
  list.sort((a,b)=>a.name.localeCompare(b.name));
  document.getElementById('cat-count').textContent=`${list.length} keyword${list.length!==1?'s':''}`;
  const g=document.getElementById('cat-grid');
  if(!list.length){ g.innerHTML='<p class="empty-msg">Nothing here.</p>'; return; }
  g.innerHTML=list.map(c=>{
    const st=s(c.name), src=ci(c);
    const sn=c.name.replace(/'/g,"\\'");
    const def=c.definition||'';
    const preview=def.length>90?def.slice(0,90).replace(/\s\S*$/,'')+'\u2026':def;
    const dn=dispName(c.name);
    const th=src
      ?`<img class="cat-thumb" src="${src}" alt="${dn}" loading="lazy"
             onerror="this.outerHTML='<div class=cat-thumb-ph>${dn[0]}</div>'">`
      :`<div class="cat-thumb-ph">${dn[0]}</div>`;
    return `<div class="cat-card${st.learned?' lrnd':''}" onclick="openMod('${sn}')">
      ${th}
      ${st.learned?'<span class="cat-badge badge-learned">Learned</span>':''}${st.pinned?'<span class="cat-badge" style="background:rgba(245,197,24,.9);color:#000;top:6px;left:6px">&#128204;</span>':''}
      <div class="cat-lbl">
        <div class="cat-name">${dn}</div>
        <div class="cat-type">${c.type}</div>
        <div style="font-size:10px;color:rgba(255,255,255,.3);margin-top:3px;line-height:1.4;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">${escHtml(preview)}</div>
      </div>
    </div>`;
  }).join('');
}

let mcard=null;
function openMod(name){
  mcard=CARDS.find(c=>c.name===name);
  renderMod(); document.getElementById('modal-bg').classList.add('on');
}
function renderMod(){
  const c=mcard, st=s(c.name), src=ci(c);
  const stEl=document.getElementById('mod-st');
  if(stEl){ stEl.textContent=''; stEl.className='modal-status'; }
  const picker=document.getElementById('mod-list-picker');
  if(picker) picker.style.display='none';
  document.getElementById('mod-img').innerHTML=src
    ?`<img class="modal-photo" src="${src}" alt="${c.name}"
           onerror="this.outerHTML='<div class=modal-photo-ph>No image</div>'">`
    :`<div class="modal-photo-ph">No image</div>`;
  document.getElementById('mod-name').textContent=dispName(c.name);
  document.getElementById('mod-type').innerHTML=typeBadgeHTML(c.type);
  const defText=c.definition;
  const modSum=document.getElementById('mod-summary');
  if(modSum){
    let summary=c.summary||'';
    if(!summary){
      const firstSent=(defText||'').split(/(?<=\.)\s/)[0]||'';
      summary=firstSent.length>20&&(defText||'').length>firstSent.length+30?firstSent:'';
    }
    modSum.textContent=summary;
    modSum.style.display=summary?'':'none';
    modSum.style.borderColor=c._ownerSum?'rgba(245,197,24,.3)':'';
  }
  const sumTA=document.getElementById('mod-summary-edit');
  const sumActs=document.getElementById('mod-summary-edit-acts');
  if(sumTA) sumTA.style.display='none';
  if(sumActs) sumActs.style.display='none';
  document.getElementById('mod-def').textContent=defText;
  document.getElementById('mod-def').style.borderColor=c._ownerDef?'rgba(245,197,24,.3)':'';
  const modSrc=document.getElementById('mod-src');
  if(modSrc) modSrc.textContent='Source: '+cardSource(c);
  const modArtCredit=document.getElementById('mod-art-credit');
  if(modArtCredit){
    const ac=c.art_credit||'';
    modArtCredit.textContent=ac?'Image: '+ac:'';
    modArtCredit.style.display=ac?'':'none';
  }
  const modUnits=document.getElementById('mod-units');
  if(modUnits){
    modUnits.textContent=c.units?'Units: '+c.units:'';
    modUnits.style.display=c.units?'':'none';
  }
  const ml=document.getElementById('mod-lrnd');
  ml.textContent=st.learned?'Learned \u2014 reset':'Mark as learned';
  ml.className='modal-btn'+(st.learned?' lrnd':'');
  const mp=document.getElementById('mod-pin');
  if(mp){ mp.innerHTML=st.pinned?'&#128204; Pinned':'&#128204; Pin'; mp.className='modal-btn'+(st.pinned?' pin-on':''); }
  const editTA=document.getElementById('mod-def-edit');
  const editActs=document.getElementById('mod-def-edit-acts');
  if(editTA){ editTA.style.display='none'; document.getElementById('mod-def').style.display='block'; }
  if(editActs) editActs.style.display='none';
  // Reset feedback area
  const mfa=document.getElementById('mod-feedback-area');
  const mfi=document.getElementById('mod-feedback-input');
  if(mfa) mfa.style.display='none';
  if(mfi) mfi.value='';
  // Owner feedback display
  renderOwnerFeedbackEl(c.name, 'mod-owner-feedback');
}
function modTogglePin(){
  const st=s(mcard.name); st.pinned=!st.pinned;
  saveState(); renderMod(); renderCatalog();
}
function _ownerUpsert(cardName, fields){
  // Write shared content to owner_content table. Only works when signed in as owner.
  if(!_supa || _currentUser?.email !== 'martinjsleeman@gmail.com') return;
  _supa.from('owner_content').upsert(
    {card_name:cardName, ...fields, updated_at:new Date().toISOString()},
    {onConflict:'card_name'}
  ).then(({error})=>{ if(error) console.warn('[OWNER] upsert failed:',error.message); });
}
function modToggleEditDef(){
  const editTA=document.getElementById('mod-def-edit');
  const editActs=document.getElementById('mod-def-edit-acts');
  const defEl=document.getElementById('mod-def');
  if(!editTA) return;
  const isOpen=editTA.style.display!=='none';
  if(isOpen){
    editTA.style.display='none';
    if(editActs) editActs.style.display='none';
    defEl.style.display='block';
  } else {
    editTA.value=mcard.definition;
    editTA.style.display='block';
    if(editActs) editActs.style.display='flex';
    defEl.style.display='none';
    editTA.focus();
  }
}
function modSaveDef(){
  const val=document.getElementById('mod-def-edit').value.trim();
  // Update CARDS in memory so all views see the new text immediately
  if(!mcard._builtinDef) mcard._builtinDef=mcard.definition;
  mcard.definition=annotateRules(val||mcard._builtinDef);
  mcard._ownerDef=!!val;
  // Persist to shared owner_content table
  _ownerUpsert(mcard.name, {custom_def: val||null});
  // UI
  document.getElementById('mod-def').textContent=mcard.definition;
  document.getElementById('mod-def').style.borderColor=mcard._ownerDef?'rgba(245,197,24,.3)':'';
  document.getElementById('mod-def-edit').style.display='none';
  document.getElementById('mod-def-edit-acts').style.display='none';
  document.getElementById('mod-def').style.display='block';
  const modSrc=document.getElementById('mod-src');
  if(modSrc) modSrc.textContent='Source: '+cardSource(mcard);
}
function modResetDef(){
  mcard.definition=mcard._builtinDef||mcard.definition;
  mcard._ownerDef=false;
  _ownerUpsert(mcard.name, {custom_def: null});
  document.getElementById('mod-def-edit').value=mcard.definition;
  document.getElementById('mod-def').textContent=mcard.definition;
  document.getElementById('mod-def').style.borderColor='';
  const modSrc=document.getElementById('mod-src');
  if(modSrc) modSrc.textContent='Source: '+cardSource(mcard);
}
function modToggleEditSummary(){
  const sumTA=document.getElementById('mod-summary-edit');
  const sumActs=document.getElementById('mod-summary-edit-acts');
  if(!sumTA) return;
  const isOpen=sumTA.style.display!=='none';
  if(isOpen){
    sumTA.style.display='none';
    if(sumActs) sumActs.style.display='none';
  } else {
    sumTA.value=mcard.summary||'';
    sumTA.style.display='block';
    if(sumActs) sumActs.style.display='flex';
    sumTA.focus();
  }
}
function modSaveSummary(){
  const val=document.getElementById('mod-summary-edit').value.trim();
  if(!mcard._builtinSummary) mcard._builtinSummary=mcard.summary;
  mcard.summary=annotateRules(val);
  mcard._ownerSum=!!val;
  _ownerUpsert(mcard.name, {custom_summary: val||null});
  const modSum=document.getElementById('mod-summary');
  if(modSum){ modSum.textContent=val||''; modSum.style.display=val?'':'none'; modSum.style.borderColor=val?'rgba(245,197,24,.3)':''; }
  document.getElementById('mod-summary-edit').style.display='none';
  document.getElementById('mod-summary-edit-acts').style.display='none';
}
function modResetSummary(){
  mcard.summary=mcard._builtinSummary||'';
  mcard._ownerSum=false;
  _ownerUpsert(mcard.name, {custom_summary: null});
  document.getElementById('mod-summary-edit').value='';
  const modSum=document.getElementById('mod-summary');
  if(modSum){ modSum.textContent=mcard.summary||''; modSum.style.display=mcard.summary?'':'none'; modSum.style.borderColor=''; }
}
function modToggleLearned(){ toggleLearned(mcard.name); renderMod(); renderCatalog(); }
function modToggleFeedback(){
  const area=document.getElementById('mod-feedback-area');
  if(!area) return;
  area.style.display=area.style.display==='none'?'block':'none';
  if(area.style.display==='block') document.getElementById('mod-feedback-input')?.focus();
}
async function submitModFeedback(){
  const text=(document.getElementById('mod-feedback-input')?.value||'').trim();
  if(!text){ alert('Please enter some feedback.'); return; }
  const el=document.getElementById('mod-st');
  if(el){ el.textContent='Submitting\u2026'; el.className='modal-status work'; }
  const ok=await submitFeedback(mcard.name, text);
  if(ok){
    document.getElementById('mod-feedback-input').value='';
    document.getElementById('mod-feedback-area').style.display='none';
    if(el){ el.textContent='Feedback submitted \u2014 thank you!'; el.className='modal-status ok'; }
  } else {
    if(el){ el.textContent='Failed to submit feedback.'; el.className='modal-status err'; }
  }
}
function toggleFsFeedback(){
  const area=document.getElementById('fs-feedback-area');
  if(!area) return;
  area.style.display=area.style.display==='none'?'block':'none';
  if(area.style.display==='block') document.getElementById('fs-feedback-input')?.focus();
}
async function submitFsFeedback(){
  const text=(document.getElementById('fs-feedback-input')?.value||'').trim();
  if(!text){ setStatus('Please enter some feedback.','err',2000); return; }
  setStatus('Submitting\u2026','work');
  const ok=await submitFeedback(deck[cur].name, text);
  if(ok){
    document.getElementById('fs-feedback-input').value='';
    document.getElementById('fs-feedback-area').style.display='none';
    setStatus('Feedback submitted \u2014 thank you!','ok',3000);
  } else {
    setStatus('Failed to submit feedback.','err',3000);
  }
}
async function submitFeedback(cardName, text){
  if(!_supa) return false;
  try{
    const userIdentifier=_currentUser?.email||'guest';
    const{error}=await _supa.from('card_feedback').insert({card_name:cardName,user_identifier:userIdentifier,feedback:text});
    if(error) throw error;
    return true;
  }catch(e){ console.warn('submitFeedback failed:',e.message); return false; }
}
async function modRegenSummary(){
  if(!mcard) return;
  const c=mcard, st=s(c.name);
  const def=(c.definition||'').trim();
  const el=document.getElementById('mod-st');
  if(!def){ if(el){ el.textContent='No definition to summarise'; el.className='modal-status err'; } return; }
  if(el){ el.textContent='Generating AI summary\u2026'; el.className='modal-status work'; }
  try{
    const resp=await fetch(SUPA_URL+'/functions/v1/summarize',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+SUPA_KEY},
      body:JSON.stringify({definition:def,name:c.name})
    });
    if(!resp.ok) throw new Error('HTTP '+resp.status);
    const{summary,error}=await resp.json();
    if(error) throw new Error(error);
    if(!mcard._builtinSummary) mcard._builtinSummary=mcard.summary;
    mcard.summary=summary; mcard._ownerSum=true;
    _ownerUpsert(mcard.name, {custom_summary: summary});
    const modSum=document.getElementById('mod-summary');
    if(modSum){ modSum.textContent=summary; modSum.style.display=''; modSum.style.borderColor='rgba(245,197,24,.3)'; }
    if(el){ el.textContent='AI summary updated'; el.className='modal-status ok'; }
  }catch(e){
    if(el){ el.textContent='AI unavailable \u2014 '+e.message; el.className='modal-status err'; }
  }
}
async function loadOwnerFeedback(){
  if(!_supa||!_currentUser) return;
  try{
    const{data,error}=await _supa.from('card_feedback').select('id,card_name,user_identifier,feedback,created_at,handled').order('created_at',{ascending:false});
    if(error) throw error;
    _allFeedback={};
    (data||[]).forEach(r=>{
      if(!_allFeedback[r.card_name]) _allFeedback[r.card_name]=[];
      _allFeedback[r.card_name].push(r);
    });
    const fbPill=document.getElementById('cat-pill-feedback');
    if(fbPill) fbPill.style.display='';
  }catch(e){ console.warn('loadOwnerFeedback failed:',e.message); }
}
async function markFeedbackHandled(id, cardName){
  if(!_supa) return;
  try{
    const{error}=await _supa.from('card_feedback').update({handled:true}).eq('id',id);
    if(error) throw error;
    // Update local state
    const entries=_allFeedback[cardName]||[];
    const entry=entries.find(r=>r.id===id);
    if(entry) entry.handled=true;
    renderOwnerFeedbackEl(cardName,'mod-owner-feedback');
    renderOwnerFeedbackEl(cardName,'fs-owner-feedback');
    renderCatalog(); // refresh feedback filter
  }catch(e){ console.warn('markFeedbackHandled failed:',e.message); }
}
function renderOwnerFeedbackEl(cardName, elId){
  const el=document.getElementById(elId);
  if(!el) return;
  const isOwner=(_currentUser?.email==='martinjsleeman@gmail.com');
  const entries=_allFeedback[cardName]||[];
  if(!isOwner||!entries.length){ el.style.display='none'; return; }
  el.style.display='block';
  const sn=cardName.replace(/'/g,"\\'");
  el.innerHTML='<div style="font-size:10px;font-weight:700;color:rgba(245,197,24,.6);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">Feedback</div>'+
    entries.map(r=>{
      const dt=new Date(r.created_at).toLocaleDateString();
      const dim=r.handled?'opacity:.4;':'';
      const btn=r.handled
        ?`<span style="font-size:10px;color:rgba(255,255,255,.3)">\u2713 Handled</span>`
        :`<button onclick="markFeedbackHandled('${r.id}','${sn}')" style="font-size:10px;padding:2px 7px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15);border-radius:4px;color:rgba(255,255,255,.6);cursor:pointer;font-family:inherit">\u2713 Mark handled</button>`;
      return `<div style="${dim}margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,.07)"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px"><span style="color:rgba(245,197,24,.7);font-size:11px">${escHtml(r.user_identifier)} &bull; ${dt}</span>${btn}</div>${escHtml(r.feedback)}</div>`;
    }).join('');
}
function closeMod(e){
  if(e&&!e.target.classList.contains('modal-bg')&&e.target.id!=='modal-bg') return;
  const picker=document.getElementById('mod-list-picker');
  if(picker) picker.style.display='none';
  document.getElementById('modal-bg').classList.remove('on'); mcard=null;
  // Learned ticks on the list page follow changes made in the modal.
  if(document.getElementById('list-screen').classList.contains('on')) renderListDetail();
}
function modShowAddToList(){
  const picker=document.getElementById('mod-list-picker');
  if(!picker) return;
  if(picker.style.display!=='none'){ picker.style.display='none'; return; }
  const lists=loadLists();
  const stEl=document.getElementById('mod-st');
  if(!lists.length){
    stEl.textContent='No lists saved yet \u2014 go to Lists to create one.';
    stEl.className='modal-status err'; return;
  }
  const kwName=mcard.name;
  picker.innerHTML=lists.map(l=>{
    const has=(l.keywords||[]).some(k=>k.toLowerCase()===kwName.toLowerCase());
    const id=l.id.replace(/'/g,"\\'");
    return `<div class="list-dd-item${has?' active':''}" onclick="modAddToList('${id}')">`+
      `${escHtml(l.name)}`+
      (has?' <span style="color:var(--G);font-size:11px">&#10003; already in list</span>':'')+
      `</div>`;
  }).join('');
  picker.style.display='block';
}
function modAddToList(listId){
  const lists=loadLists();
  const list=lists.find(l=>l.id===listId);
  if(!list||!mcard) return;
  const kwName=mcard.name;
  const stEl=document.getElementById('mod-st');
  const picker=document.getElementById('mod-list-picker');
  const idx=(list.keywords||[]).findIndex(k=>k.toLowerCase()===kwName.toLowerCase());
  if(idx===-1){
    if(!list.keywords) list.keywords=[];
    list.keywords.push(kwName);
    list.keywords.sort();
    saveLists(lists);
    stEl.textContent=`"${dispName(kwName)}" added to "${list.name}"`;
    stEl.className='modal-status ok';
  } else {
    stEl.textContent=`Already in "${list.name}"`;
    stEl.className='modal-status work';
  }
  if(picker) picker.style.display='none';
}

// ─── UNIT DATABASE (from LegionHQ2) ──────────────────────────────────────────
/*UNIT_DB_JSON*/

// ─── UPGRADE DATABASE (from LegionHQ2) — only upgrades that grant keywords ───
/*UPGRADE_DB_JSON*/

// ─── TABLETOP ADMIRAL UNIT LOOKUP (hex id → name) ────────────────────────────
/*TTA_DB_JS*/

// ─── TABLETOP ADMIRAL UPGRADE LOOKUP (hex id → name) ─────────────────────────
/*TTA_UPGRADES_JSON*/

// ─── TABLETOP ADMIRAL KEYWORD LOOKUP (numeric id → name) ─────────────────────
// Authoritative: units/upgrades reference keywords by id, so no name matching.
/*TTA_KEYWORDS_JSON*/

// ─── COMMAND CARDS (all factions) ────────────────────────────────────────────
/*COMMANDS_JSON*/

// ─── UPGRADE CARD TEXT (OCR of the card art, see ocr_upgrades.py) ────────────
// Keyed "name|cost": {t: rules text, w: weapon bar, m: miniatures added}.
/*UPGRADE_TEXT_JSON*/
/*EXPEND_JSON*/

const UNIT_STATS={
  "at":{"sp":2,"w":20,"cg":null,"dd":"r","ds":false,"as":"c"},
  "au":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "av":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "ay":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "az":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "ba":{"sp":2,"w":5, "cg":1,   "dd":"w","ds":false,"as":null},
  "bd":{"sp":2,"w":8, "cg":2,   "dd":"w","ds":false,"as":null},
  "be":{"sp":1,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "bg":{"sp":1,"w":11,"cg":3,   "dd":"r","ds":false,"as":null},
  "bf":{"sp":3,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "bh":{"sp":2,"w":10,"cg":3,   "dd":"r","ds":false,"as":null},
  "fn":{"sp":2,"w":8, "cg":null,"dd":"r","ds":false,"as":"c"},
  "kg":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "nm":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "on":{"sp":2,"w":10,"cg":3,   "dd":"r","ds":false,"as":null},
  "tm":{"sp":1,"w":8, "cg":3,   "dd":"r","ds":false,"as":null},
  "we":{"sp":1,"w":11,"cg":3,   "dd":"r","ds":false,"as":null},
  "wl":{"sp":2,"w":5, "cg":null,"dd":"r","ds":false,"as":"c"},
  "wm":{"sp":2,"w":5, "cg":null,"dd":"r","ds":false,"as":"c"},
  "ui":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "Ff":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "Fg":{"sp":2,"w":4, "cg":3,   "dd":"w","ds":false,"as":null},
  "hf":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":true, "as":null},
  "xh":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "xz":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "sr":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "ab":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "ac":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":"h"},
  "ad":{"sp":2,"w":6, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "ae":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "af":{"sp":2,"w":8, "cg":null,"dd":"r","ds":false,"as":"c"},
  "ag":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "ah":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "ai":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "aj":{"sp":2,"w":8, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "ak":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "an":{"sp":1,"w":4, "cg":2,   "dd":"w","ds":false,"as":null},
  "ao":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "ap":{"sp":3,"w":9, "cg":3,   "dd":"r","ds":false,"as":null},
  "aq":{"sp":3,"w":8, "cg":3,   "dd":"r","ds":false,"as":null},
  "fm":{"sp":2,"w":6, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "gv":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "he":{"sp":3,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "jg":{"sp":2,"w":4, "cg":3,   "dd":"w","ds":false,"as":null},
  "kf":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "lv":{"sp":2,"w":6, "cg":3,   "dd":"w","ds":false,"as":null},
  "nl":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":"h"},
  "om":{"sp":3,"w":9, "cg":3,   "dd":"r","ds":false,"as":null},
  "vd":{"sp":2,"w":6, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "Fb":{"sp":2,"w":6, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "Fc":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":"h"},
  "ve":{"sp":2,"w":4, "cg":2,   "dd":"w","ds":false,"as":null},
  "vk":{"sp":2,"w":4, "cg":1,   "dd":"w","ds":false,"as":null},
  "vu":{"sp":2,"w":3, "cg":1,   "dd":"w","ds":false,"as":null},
  "vv":{"sp":2,"w":3, "cg":3,   "dd":"w","ds":false,"as":null},
  "wd":{"sp":2,"w":4, "cg":2,   "dd":"w","ds":false,"as":null},
  "pl":{"sp":2,"w":8, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "gw":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "na":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "Fp":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "Gs":{"sp":2,"w":5, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "Gu":{"sp":2,"w":5, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "Gw":{"sp":2,"w":5, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "fy":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "fz":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "gb":{"sp":2,"w":10,"cg":3,   "dd":"r","ds":false,"as":null},
  "ic":{"sp":3,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "jh":{"sp":2,"w":4, "cg":3,   "dd":"w","ds":false,"as":null},
  "kw":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "kz":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "mb":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "ns":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "oo":{"sp":2,"w":10,"cg":3,   "dd":"r","ds":false,"as":null},
  "ol":{"sp":2,"w":5, "cg":null,"dd":"r","ds":false,"as":"c"},
  "ue":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "xi":{"sp":2,"w":6, "cg":3,   "dd":"w","ds":false,"as":null},
  "xj":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "xp":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "ph":{"sp":2,"w":8, "cg":null,"dd":"r","ds":false,"as":"c"},
  "pg":{"sp":2,"w":8, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "pm":{"sp":2,"w":8, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "po":{"sp":2,"w":8, "cg":null,"dd":"r","ds":false,"as":"c"},
  "qs":{"sp":2,"w":9, "cg":3,   "dd":"r","ds":false,"as":null},
  "qh":{"sp":3,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "fx":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "ga":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "gc":{"sp":2,"w":10,"cg":3,   "dd":"r","ds":false,"as":null},
  "gx":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "ia":{"sp":2,"w":11,"cg":null,"dd":"r","ds":false,"as":"c"},
  "ie":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "la":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "mc":{"sp":3,"w":5, "cg":1,   "dd":"w","ds":false,"as":null},
  "nb":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "px":{"sp":2,"w":6, "cg":2,   "dd":"r","ds":false,"as":"c"},
  "pz":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "qa":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "qk":{"sp":2,"w":6, "cg":2,   "dd":"r","ds":false,"as":null},
  "qt":{"sp":2,"w":10,"cg":3,   "dd":"r","ds":false,"as":null},
  "ut":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "wn":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "wo":{"sp":3,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "wp":{"sp":3,"w":5, "cg":1,   "dd":"w","ds":false,"as":null},
  "ya":{"sp":2,"w":6, "cg":2,   "dd":"r","ds":false,"as":null},
  "aw":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "ax":{"sp":2,"w":8, "cg":null,"dd":"r","ds":false,"as":null},
  "Bj":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "Fe":{"sp":3,"w":8, "cg":3,   "dd":"r","ds":false,"as":null},
  "Hb":{"sp":2,"w":8, "cg":null,"dd":"r","ds":false,"as":"c"},
  "Hc":{"sp":2,"w":8, "cg":null,"dd":"r","ds":false,"as":"c"},
  "Hr":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "Hw":{"sp":2,"w":6, "cg":3,   "dd":"r","ds":false,"as":null},
  "Hz":{"sp":2,"w":6, "cg":3,   "dd":"r","ds":false,"as":null},
  "Hy":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "kx":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "mk":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "qy":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "qz":{"sp":2,"w":6, "cg":1,   "dd":"w","ds":false,"as":null},
  "ra":{"sp":2,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "rb":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
  "rc":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "rd":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "sm":{"sp":3,"w":9, "cg":3,   "dd":"r","ds":false,"as":null},
  "sq":{"sp":3,"w":5, "cg":2,   "dd":"w","ds":false,"as":null},
  "ti":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "tj":{"sp":2,"w":5, "cg":null,"dd":"r","ds":false,"as":"c"},
  "tk":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":null},
  "tl":{"sp":2,"w":6, "cg":null,"dd":"r","ds":false,"as":"c"},
  "vj":{"sp":1,"w":12,"cg":null,"dd":"r","ds":false,"as":"c"},
  "Ef":{"sp":3,"w":11,"cg":null,"dd":"r","ds":false,"as":"c"},
  "xd":{"sp":2,"w":6, "cg":2,   "dd":"r","ds":false,"as":"c"},
  "xe":{"sp":2,"w":10,"cg":3,   "dd":"r","ds":false,"as":null},
  "Bc":{"sp":2,"w":5, "cg":3,   "dd":"r","ds":false,"as":"c"},
  "Hq":{"sp":2,"w":4, "cg":1,   "dd":"w","ds":false,"as":null},
  "nr":{"sp":2,"w":5, "cg":3,   "dd":"w","ds":false,"as":null},
  "nk":{"sp":2,"w":3, "cg":2,   "dd":"w","ds":false,"as":null},
  "Fd":{"sp":2,"w":6, "cg":2,   "dd":"w","ds":false,"as":null},
};

// ─── ARMY LIST PARSING ───────────────────────────────────────────────────────
function parseUnitCode(code){
  // Format: {count}{2-char-unit-id}{upgrade-tokens...}
  // upgrade token: '0' = empty slot, otherwise 2 chars = upgrade ID
  let i=0;
  const count=parseInt(code[i++])||1;
  const unitId=code.slice(i,i+2); i+=2;
  const upgrades=[];
  while(i<code.length){
    if(code[i]==='0'){ upgrades.push(null); i++; }
    else{ upgrades.push(code.slice(i,i+2)); i+=2; }
  }
  return {count,unitId,upgrades};
}

function parseLegionHQUrl(url){
  // URL format: https://legionhq2.com/list/{faction}/{points}:{codes}
  //         or: https://legionhq2.com/list/{faction}/{points}:{subfaction}:{codes}
  // codes = comma-separated unit codes and card IDs
  try{
    const m=url.match(/legionhq2\.com\/list\/([^/]+)\/([^/?#]+)/);
    if(!m) return null;
    const faction=m[1];
    const hashPart=m[2];
    const parts=hashPart.split(':');
    if(parts.length<2) return null;
    const points=parseInt(parts[0])||0;
    // parts[1] is either the codes string (old format) or a subfaction code (new format)
    const codesStr=parts.length>=3 ? parts.slice(2).join(':') : parts[1];
    const codes=codesStr.split(',');
    return {faction,points,codes};
  }catch(e){ return null; }
}

function getUnitFromCode(code){
  const unit=UNIT_DB[code];
  if(unit) return unit; // direct card reference (command/battle card)
  return null;
}

// Normalize keyword base name (strip trailing numbers)
function kwBase(kw){
  return kw.replace(/\s+\d+(\s+.*)?$/,'').replace(/\s*:\s*.+$/,function(m){
    // keep colon for keywords that are defined with subtypes like "Immune: Pierce"
    return m;
  }).trim();
}

// Normalize a card name to a lookup key (strips [], trailing X, and colon subtypes)
function normKw(name){
  return name.replace(/\[\]/g,'').replace(/\s+X$/,'').replace(/:\s*.+$/,'').trim().toLowerCase();
}

// Normalize a LegionHQ2 keyword to its canonical card name.
// LegionHQ2 encodes parametric keywords differently:
//   "Weak Point 1: Rear"      → "Weak Point"  (number+colon suffix stripped)
//   "Compel Corps"            → "Compel"       (unit-type suffix matched against card DB)
//   "Teamwork Han Solo"       → "Teamwork"
//   "Immune: Pierce"          → "Immune: Pierce" (already canonical — preserved)
let _cardNormSet=null;
function kwNormalize(kw){
  // Strip trailing number and everything after it (handles "Weak Point 1: Rear")
  let base=kw.replace(/\s+\d+.*$/,'').trim();
  // For colon-free keywords, try progressive word truncation against the card DB
  if(!base.includes(':')){
    if(!_cardNormSet) _cardNormSet=new Set(CARDS.map(c=>normKw(c.name)));
    const words=base.split(/\s+/);
    for(let i=words.length;i>=1;i--){
      const candidate=words.slice(0,i).join(' ');
      if(_cardNormSet.has(candidate.toLowerCase())) return candidate;
    }
  }
  return base;
}

// Some upgrades (e.g. "Fire Control", "Hit the Dirt") have no keyword mechanic --
// their whole ability is freeform rules text under the upgrade's own name. Those
// never show up via kwNormalize() since there's no keyword string to normalize,
// so equipping one is only detectable by checking the upgrade's NAME directly
// against the flashcard catalog.
function matchesKnownCard(name){
  if(!name) return false;
  if(!_cardNormSet) _cardNormSet=new Set(CARDS.map(c=>normKw(c.name)));
  return _cardNormSet.has(normKw(name));
}

// Build the complete keyword list for ONE unit: the unit's own keywords (which
// already include its weapon keywords, since build_unit_db_js() folds
// card.weapons[].keywords into UNIT_DB's k field), plus every keyword granted by
// its equipped upgrades, plus any upgrade whose own NAME is a flashcard
// (Fire Control, Hit the Dirt -- freeform-text upgrades with no keyword mechanic).
// upgradeCards is an array of UPGRADE_DB-shaped {n,k} objects.
function collectUnitKeywords(dbUnit, upgradeCards){
  const out=new Set();
  ((dbUnit&&dbUnit.k)||[]).forEach(kw=>out.add(kwNormalize(kw)));
  (upgradeCards||[]).forEach(u=>{
    if(!u) return;
    (u.k||[]).forEach(kw=>out.add(kwNormalize(kw)));
    if(matchesKnownCard(u.n)) out.add(u.n);
  });
  return [...out].sort((a,b)=>a.localeCompare(b));
}

// Tabletop Admiral references keywords by numeric id, which tells us WHICH
// keyword a card has but not its X value. LegionHQ2 spells the value into the
// keyword string ("Strategize 2", "Tactical 1"), so pull the numbers from there
// and pin them to the TTA names.
function kwValueMap(dbUnit, upgradeCards){
  const map={};
  const scan=list=>(list||[]).forEach(kw=>{
    const m=/^(.*?)\s+(\d+)\s*$/.exec(String(kw).replace(/:.*$/,'').trim());
    if(m) map[m[1].trim().toLowerCase()]=m[2];
  });
  scan(dbUnit&&dbUnit.k);
  (dbUnit&&dbUnit.w||[]).forEach(w=>scan(w.k));
  (upgradeCards||[]).forEach(u=>{
    if(!u) return;
    scan(u.lk);                       // LegionHQ2 strings carry the values
    (u.w||[]).forEach(w=>scan(w.k));  // weapon keywords, e.g. "Critical 2"
  });
  return map;
}

// Apply those values: "Strategize" -> "Strategize 2", "Tactical X" -> "Tactical 1".
// TTA spells some names with a literal X ("Tactical X", "Critical X"), so strip
// that before matching and then substitute rather than append.
function applyKwValues(names, valueMap){
  return names.map(n=>{
    if(/\d/.test(n)) return n;                       // already carries a value
    const base=n.replace(/\s+X$/i,'').trim();
    const v=valueMap[base.toLowerCase()];
    if(!v) return n;
    return /\s+X$/i.test(n)?`${base} ${v}`:`${n} ${v}`;
  });
}

// ─── DICE MATHS ──────────────────────────────────────────────────────────────
// Face counts verified against legion.takras.net/dice-calculator by driving it
// directly: 20 dice of one colour with no keywords returns 12.51 / 8.32 / 4.18
// average wounds for red / black / white, and switching the defender to a red
// die takes 20 black from 8.34 to exactly 5.00.
//
//   attack (d8)   red   5 hit, 1 crit, 1 surge, 1 blank
//                 black 3 hit, 1 crit, 1 surge, 3 blank
//                 white 1 hit, 1 crit, 1 surge, 5 blank
//   defence (d6)  red   3 block, 1 surge, 2 blank
//                 white 1 block, 1 surge, 4 blank
//
// Note the calculator's headline "avg wounds" already subtracts a WHITE save;
// the figures below are raw successes before any defence, so that the weapon
// stat and the defending unit's save stay separate numbers.
const ATK_FACES={r:{hit:5,crit:1,surge:1},b:{hit:3,crit:1,surge:1},w:{hit:1,crit:1,surge:1}};

function _binomAtLeast(n,p,k){
  // P(X >= k) for X ~ Binomial(n, p)
  let cdf=0, term=Math.pow(1-p,n);
  for(let i=0;i<k;i++){
    if(i>0) term*= (n-i+1)/i * (p/(1-p));
    cdf+=term;
  }
  return Math.max(0,Math.min(1,1-cdf));
}

// Expected successes for a dice pool. surge is '', 'h' (surge->hit) or
// 'c' (surge->crit); criticalX converts up to X surges to crits first.
function poolStats(pool, criticalX, surge){
  const n=(pool.r||0)+(pool.b||0)+(pool.w||0);
  if(!n) return {hits:0,crits:0,total:0,dice:0};
  let hits=0, crits=0;
  for(const c of ['r','b','w']){
    const cnt=pool[c]||0;
    if(!cnt) continue;
    hits += cnt*ATK_FACES[c].hit/8;
    crits+= cnt*ATK_FACES[c].crit/8;
  }
  const pSurge=1/8, expSurge=n*pSurge;
  // Critical X: E[min(S, X)] = sum over k=1..X of P(S >= k)
  let toCrit=0;
  for(let k=1;k<=(criticalX||0);k++) toCrit+=_binomAtLeast(n,pSurge,k);
  crits+=toCrit;
  const leftover=Math.max(0,expSurge-toCrit);
  if(surge==='h') hits+=leftover;
  else if(surge==='c') crits+=leftover;
  return {hits,crits,total:hits+crits,dice:n};
}

// Chance a single defence die saves one incoming hit.
function saveChance(defDie, defSurge){
  if(!defDie) return null;
  const blocks=defDie==='r'?3:1;
  return (blocks+(defSurge==='b'?1:0))/6;
}

// Upgrades that rewrite the unit's surge chart. These carry NO keyword -- the
// whole effect is printed card text ("This unit gains defence surge: block") --
// and none of our sources expose it: LegionHQ2 and Tabletop Admiral only list
// keywords, and the upgrade OCR drops the surge/block icons ("This unit
// gains:"). So the dice maths only ever saw the unit card's own chart: a
// Mandalorian Hunter with Full Beskar Armor showed 50% (red, no surge) instead
// of 67% (red + surge). Keyed by upgrade NAME and applied at render time, so
// lists saved before this table existed are corrected too.
//   ds:'b'      defence surge -> block
//   hs:'h'|'c'  attack surge  -> hit | crit
const UPGRADE_SURGE_MODS={
  'Full Beskar Armor': {ds:'b'},   // Mandalorian Hunter only
};

// Is this upgrade in the Grenades slot? UPGRADE_DB carries the slot ('s',
// LegionHQ2's cardSubtype) once the build has refetched it; before that, fall
// back to the card name.
const _UPG_HAS_SLOTS=typeof UPGRADE_DB!=='undefined'&&Object.values(UPGRADE_DB).some(u=>u.s);
function isGrenadeCard(name,dbUp){
  if(_UPG_HAS_SLOTS&&dbUp) return /^grenade/i.test(dbUp.s||'');
  return /\b(grenades?|detonators?|detpacks?|jetpack rockets)\b/i.test(name||'');
}

// A unit's effective surge chart: its card's own chart plus any upgrade that
// grants a surge. Never downgrades (an existing crit surge stays crit).
// Returns the names of the upgrades responsible so the sheet can say why.
function effectiveSurges(u){
  let ds=u.ds||'', hs=u.hs||'';
  const from=[];
  const names=new Set([...(u.upgrades||[]), ...(u.upgradeCards||[]).map(c=>c&&c.n)]);
  for(const n of names){
    const m=n&&UPGRADE_SURGE_MODS[n];
    if(!m) continue;
    let changed=false;
    if(m.ds&&ds!==m.ds){ ds=m.ds; changed=true; }
    if(m.hs&&hs!==m.hs&&!(hs==='c'&&m.hs==='h')){ hs=m.hs; changed=true; }
    if(changed) from.push(n);
  }
  return {ds,hs,from};
}

// Resolve card art by NAME at render time rather than trusting the filename a
// list captured when it was saved. Art filenames have been re-keyed once
// already (public_id -> id) and a saved list then points at files that no
// longer exist, which shows up as broken images only after deploy.
// Cost disambiguates the 13 upgrade names shared by several cards -- matching
// on name alone puts Sabine's Darksaber on Moff Gideon.
function currentUpgradeArt(name, cost){
  const pick=list=>{
    const hits=list.filter(u=>u.n===name);
    if(hits.length<2) return hits[0];
    return hits.find(u=>(u.c||0)===cost)||null;
  };
  const t=pick(Object.values(TTA_UPGRADES));
  if(t&&t.a) return 'images/upgrades/tta/'+encodeURIComponent(t.a);
  const l=pick(Object.values(UPGRADE_DB));
  if(l&&l.i) return 'images/upgrades/'+encodeURIComponent(l.i);
  return '';
}
function currentUnitArt(name,title,rank){
  // Title must match exactly: an untitled "Scout Troopers" used to match a
  // "Strike Team" request and hand it the wrong card. Where one name+title
  // has several cards (the Special Forces Strike Team and its 2026 Support
  // replacement), the rank picks the right one.
  const pick=list=>{
    const hits=list.filter(u=>u.n===name&&(u.t||'')===(title||''));
    return (rank&&hits.find(u=>u.r===rank))||hits[hits.length-1];
  };
  const t=pick(Object.values(TTA_UNITS).filter(u=>u.a));
  if(t) return 'images/units/tta/'+encodeURIComponent(t.a);
  const l=pick(Object.values(UNIT_DB).filter(u=>u.i));
  if(l) return 'images/'+encodeURIComponent(l.i);
  return '';
}

function critValue(keywords){
  for(const kw of (keywords||[])){
    const m=/^Critical\s+(\d+)/i.exec(String(kw));
    if(m) return parseInt(m[1],10);
  }
  return 0;
}

function fmtPool(d){
  return ['r','b','w'].filter(c=>d[c]).map(c=>d[c]+({r:'R',b:'B',w:'W'})[c]).join(' ');
}

// Upgrade n dice one colour step. Upgrading always takes the weakest die first
// (white -> black, then black -> red), which is what Assault X and Fire Control
// do to a pool.
function upgradeDice(pool, n){
  const out={r:pool.r||0,b:pool.b||0,w:pool.w||0};
  for(let i=0;i<n;i++){
    if(out.w>0){ out.w--; out.b++; }
    else if(out.b>0){ out.b--; out.r++; }
    else break;
  }
  return out;
}

function kwNumber(kws, name){
  for(const kw of (kws||[])){
    // "Assault 2", bare "Assault", or "Assault X" when no source carries the
    // value -- treat the last two as 1.
    const m=new RegExp('^'+name+'(?:\\s+(\\d+|X))?\\s*$','i').exec(String(kw).trim());
    if(m) return (m[1]&&m[1]!=='X'&&m[1]!=='x')?parseInt(m[1],10):1;
  }
  return 0;
}

// ─── CROSS-DATABASE CARD MATCHING ────────────────────────────────────────────
// UNIT_DB/UPGRADE_DB come from LegionHQ2 and are keyed by its own ids, so
// Tabletop Admiral records have to be matched across by NAME -- but names are
// not unique. 32 unit names and 13 upgrade names are shared by two or more
// distinct cards ("Stormtroopers" is both the base unit and the Heavy Response
// Unit; "The Darksaber" exists once per character who can carry it). Taking the
// first name hit silently attributes the wrong variant's art and keywords.
function _normTitle(s){ return String(s||'').trim().toLowerCase(); }
function _normFaction(s){ return String(s||'').trim().toLowerCase().replace(/s$/,''); }

// Units: title splits 28 of the 32 collisions and faction splits the other 4.
function findDbUnit(name, title, faction){
  const hits=Object.values(UNIT_DB).filter(u=>u.n===name);
  if(hits.length<2) return hits[0]||null;
  const t=_normTitle(title), f=_normFaction(faction);
  const byBoth=hits.filter(u=>_normTitle(u.t)===t&&_normFaction(u.f)===f);
  if(byBoth.length===1) return byBoth[0];
  const byTitle=hits.filter(u=>_normTitle(u.t)===t);
  if(byTitle.length===1) return byTitle[0];
  const byFaction=hits.filter(u=>_normFaction(u.f)===f);
  if(byFaction.length===1) return byFaction[0];
  console.warn('[list] ambiguous unit, skipping keywords:',name,title,faction);
  return null;
}

// Upgrades: Tabletop Admiral gives them no title and leaves faction null, so
// cost is the only discriminator available. When it can't pick exactly one we
// return nothing on purpose -- an unresolved upgrade loses its art and keywords
// but keeps its name and cost, which beats showing another character's card.
// TTA's export name (`tn`) often ends in a bearer/faction tag -- "Heavy Blaster
// Pistol (Empire)", "The Darksaber (Gar)" -- and LegionHQ2's art filename for
// the same card carries the same tag ("... E.webp", "Gar Saxon The
// Darksaber.webp"). That is tried before cost, because TTA's points move with
// each update while LegionHQ2's cached costs do not.
function _upgTag(tn){
  const m=/\(([^)]+)\)\s*$/.exec(tn||'');
  return m?m[1].toLowerCase():'';
}
function _upgArtTokens(u){
  const own=new Set(String(u.n).toLowerCase().split(/[\s()]+/));
  return String(u.i||'').toLowerCase().replace(/\.[a-z]+$/,'')
    .split(/[\s()]+/).filter(t=>t&&!own.has(t));
}
function findDbUpgrade(name, cost, tn){
  let hits=Object.values(UPGRADE_DB).filter(u=>u.n===name);
  if(!hits.length){
    // TTA sometimes suffixes the bearer onto a heavy-weapon upgrade's name
    // ("Mertalizer Dark Trooper" vs LegionHQ2's "Mertalizer"). Fall back to a
    // DB card whose name is a word-prefix of TTA's AND whose cost matches --
    // the cost check keeps e.g. "Astromech Droid" (8) off "Astromech" (10).
    hits=Object.values(UPGRADE_DB).filter(u=>u.n&&name.startsWith(u.n+' ')&&(u.c||0)===cost);
  }
  if(hits.length<2) return hits[0]||null;
  const tag=_upgTag(tn);
  if(tag){
    const byTag=hits.filter(u=>_upgArtTokens(u).some(t=>t.startsWith(tag)||tag.startsWith(t)));
    if(byTag.length===1) return byTag[0];
  }
  const byCost=hits.filter(u=>(u.c||0)===cost);
  if(byCost.length===1) return byCost[0];
  console.warn('[list] ambiguous upgrade, skipping art/keywords:',name,cost);
  return null;
}

// Standard Legion army-list rank order, used to sort the print-by-unit sheet
// so commanders lead and heavies bring up the rear.
const RANK_ORDER={commander:0,operative:1,corps:2,special:3,'special forces':3,
                  support:4,heavy:5};
function rankIndex(rank){
  const r=(rank||'').toLowerCase();
  return RANK_ORDER[r]!==undefined?RANK_ORDER[r]:99;
}
function sortUnitsByRank(units){
  return units.slice().sort((a,b)=>{
    const d=rankIndex(a.rank)-rankIndex(b.rank);
    if(d) return d;
    // Within a rank, most expensive first, then alphabetical for stability.
    const c=(b.cost||0)-(a.cost||0);
    if(c) return c;
    return String(a.name||'').localeCompare(String(b.name||''));
  });
}

// Keywords one unit's card gives other units in the same army. Lists store
// each unit's keywords when imported, so this runs on every parse and again
// on every saved list as it loads (older lists pick it up too).
//   Bo-Katan Kryze: every Mandalorian Warriors unit (corps and Fire Support)
//   in her army gains Mandalorians Are Stronger Together.
const KEYWORD_GRANTS=[
  {source:/^bo-katan kryze$/i, target:/^mandalorian warriors$/i,
   keyword:/^mandalorians are stronger together$/i,
   fallback:'Mandalorians Are Stronger Together'},
];
function applyKeywordGrants(army){
  if(!army||!Array.isArray(army.units)) return army;
  const nameOf=u=>(u.unit&&u.unit.n)||u.name||'';
  for(const g of KEYWORD_GRANTS){
    const src=army.units.find(u=>g.source.test(nameOf(u)));
    if(!src) continue;
    // Copy the source's own spelling so it matches the same flashcard.
    const kw=(src.kws||[]).find(k=>g.keyword.test(k))||g.fallback;
    let granted=false;
    for(const u of army.units){
      if(!g.target.test(nameOf(u))) continue;
      u.kws=Array.isArray(u.kws)?u.kws:[];
      if(u.kws.some(k=>g.keyword.test(k))) continue;
      u.kws.push(kw); u.kws.sort((a,b)=>a.localeCompare(b));
      granted=true;
    }
    // Only when a unit newly gained it, so a keyword the player removed from
    // the list by hand is not forced back on every load.
    if(granted&&Array.isArray(army.keywords)&&!army.keywords.some(k=>g.keyword.test(k))){
      army.keywords.push(kw); army.keywords.sort();
    }
  }
  return army;
}

function decodeArmy(url){
  const parsed=parseLegionHQUrl(url);
  if(!parsed) return null;
  const {faction,points,codes}=parsed;
  const units=[];
  const allKeywords=new Set();

  for(const code of codes){
    // Check if it's a direct card ID (command/battle - 2 chars, no count prefix)
    if(UNIT_DB[code]){
      // standalone card - skip (command cards, battle cards)
      continue;
    }
    // Try to parse as unit code
    if(code.length<3) continue;
    const firstChar=code[0];
    if(!/[0-9]/.test(firstChar)) continue; // must start with count digit
    const {count,unitId,upgrades}=parseUnitCode(code);
    const unit=UNIT_DB[unitId];
    if(!unit) continue;
    const upgCards=(upgrades||[]).map(u=>u?UPGRADE_DB[u]:null).filter(Boolean);
    const kws=collectUnitKeywords(unit,upgCards);
    units.push({count,unit,unitId,upgrades,kws,
                rank:unit.r||'',
                cost:unit.c||0,
                upgradeNames:upgCards.map(u=>u.n),
                upgradeCards:upgCards.map(u=>({n:u.n,c:u.c||0,i:u.i||'',w:u.w||[]}))});
    // The army-wide keyword set is just the union of the per-unit sets.
    kws.forEach(kw=>allKeywords.add(kw));
  }

  return applyKeywordGrants({faction,points,units,keywords:[...allKeywords].sort()});
}

// ─── TABLETOP ADMIRAL URL PARSER ─────────────────────────────────────────────
// URL format: https://tabletopadmiral.com/listbuilder/{Faction}/{hash}
// hash: {version_prefix}-{_hexId_upg1,upg2,..._hexId_upg1,...}-{battle-deck cards, "-"-delimited}
//
// IMPORTANT: hexId codes are each card's `public_id` field, NOT its database `id` --
// those only coincide by chance for a handful of early/base-game cards. TTA_UNITS and
// TTA_UPGRADES (built in src/render.py) are keyed by public_id-in-hex to match.
function parseTtaUrl(url){
  try{
    const m=url.match(/tabletopadmiral\.com\/listbuilder\/([^/]+)\/([^/?#]+)/);
    if(!m) return null;
    const factionRaw=m[1];
    const hash=m[2];
    // Strip version prefix like "N-"
    const rest=hash.replace(/^[A-Za-z]+-?/,'');
    // The unit/upgrade section ends at the first bare "-" (the battle-deck card
    // section that follows uses "-" as its own delimiter, not "_", and would
    // otherwise get swallowed into the last unit's upgrade list).
    const unitSection=rest.split('-')[0];

    // Walk each "_hexId_content" block, where content is a comma-separated list
    // of upgrade hexIds (or "EM"/blank for an empty slot) up to the next "_".
    const blocks=[...unitSection.matchAll(/_([0-9a-f]+)_([^_]*)/gi)]
      .map(x=>({hexId:x[1].toLowerCase(), codes:x[2].split(',').filter(c=>c&&c!=='EM')}));

    return buildTtaArmy(blocks, factionRaw);
  }catch(e){return null;}
}

// Shared by the URL and JSON importers: blocks is [{hexId, codes:[upgrade hexId]}].
function buildTtaArmy(blocks, factionRaw){
    const groups={}; // key: hexId + sorted upgrade codes -> {count,unit,hexId,upgrades}
    const allKeywords=new Set();
    let points=0;

    for(const {hexId,codes} of blocks){
      const tta=TTA_UNITS[hexId];
      if(!tta) continue;
      // Keywords come from TTA's numeric ids -- exact for this card, no name
      // matching. UNIT_DB is still consulted, but only for its card art.
      const dbUnit=findDbUnit(tta.n,tta.t,tta.f);
      const displayUnit={n:tta.n,t:tta.t||'',
                         k:(tta.kw||[]).map(id=>TTA_KEYWORDS[id]).filter(Boolean),
                         i:(dbUnit&&dbUnit.i)||'', a:tta.a||'',
                         dd:(dbUnit&&dbUnit.dd)||'', ds:(dbUnit&&dbUnit.ds)||'',
                         hs:(dbUnit&&dbUnit.hs)||'', mc:(dbUnit&&dbUnit.mc)||1,
                         w:(dbUnit&&dbUnit.w)||[]};
      points+=tta.c||0;

      const upgradeNames=[];
      const upgCards=[];
      const upgDetails=[];
      for(const code of codes){
        const ttaUpg=TTA_UPGRADES[code];
        if(!ttaUpg) continue;
        upgradeNames.push(ttaUpg.n);
        points+=ttaUpg.c||0;
        // Keywords straight from TTA's ids -- exact for this card. UPGRADE_DB is
        // only consulted for art, and only as a fallback.
        const dbUpg=findDbUpgrade(ttaUpg.n,ttaUpg.c||0,ttaUpg.tn);
        upgCards.push({n:ttaUpg.n,
                       k:(ttaUpg.kw||[]).map(id=>TTA_KEYWORDS[id]).filter(Boolean),
                       lk:(dbUpg&&dbUpg.k)||[],
                       w:(dbUpg&&dbUpg.w)||[]});
        // Art: TTA's own image is addressed by public_id so it is always the
        // right card; LegionHQ2's has broader coverage but must be name-matched.
        upgDetails.push({n:ttaUpg.n,c:ttaUpg.c||0,h:code,
                         i:(dbUpg&&dbUpg.i)||'', a:ttaUpg.a||'',
                         w:(dbUpg&&dbUpg.w)||[]});
      }

      // Keyword SET comes from TTA ids; X values come from LegionHQ2 strings.
      const ttaNames=[...new Set([
        ...(tta.kw||[]).map(id=>TTA_KEYWORDS[id]).filter(Boolean),
        ...upgCards.flatMap(u=>u.k||[]),
        ...upgCards.filter(u=>matchesKnownCard(u.n)).map(u=>u.n)
      ])];
      const kws=applyKwValues(ttaNames, kwValueMap(dbUnit,upgCards))
                  .sort((a,b)=>a.localeCompare(b));
      kws.forEach(kw=>allKeywords.add(kw));

      const groupKey=hexId+'|'+upgradeNames.slice().sort().join(',');
      if(groups[groupKey]){
        groups[groupKey].count++;
      } else {
        groups[groupKey]={count:1,unit:displayUnit,unitId:hexId,
                          rank:(dbUnit&&dbUnit.r)||tta.r||'',
                          cost:tta.c||0,
                          upgrades:upgradeNames,upgradeNames,kws,
                          upgradeCards:upgDetails};
      }
    }

    const units=Object.values(groups);
    // Faction name mapping
    const fLow=factionRaw.toLowerCase().replace(/\s/g,'');
    const fMap={'empire':'empire','rebel':'rebels','galacticrepublic':'republic',
                'separatistalliance':'separatist','mercenary':'mercenary'};
    const faction=fMap[fLow]||fLow;
    return applyKeywordGrants({faction,points,units,keywords:[...allKeywords].sort(),source:'tta'});
}

// ─── TABLETOP ADMIRAL JSON EXPORT ────────────────────────────────────────────
// TTA's "export JSON" gives cards by NAME, not id:
//   {"listname":..., "armyFaction":"empire", "listlink":"https://modular.tabletopadmiral.com/209726",
//    "commandCards":[...], "units":[{"name":"Darth Vader The Emperor's Apprentice",
//                                     "upgrades":["Saber Throw",...]}, ...]}
// A unit's name is its card name and title joined by a space. Names are matched
// back onto TTA_UNITS / TTA_UPGRADES and then built exactly like a URL import.
// Where a name is shared by several cards (the 2026 Strike Team re-releases, the
// six Darksabers) the army's faction narrows it first and then the newest card
// (highest public_id) wins, since an export comes from the current list builder.
function _ttaNameKey(s){
  return String(s||'').toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();
}
function _newestHex(ids){
  return ids.slice().sort((a,b)=>parseInt(b,16)-parseInt(a,16))[0];
}
// The export names a card by its TTA `tts_name` (kept as `tn`) where it has
// one -- "The Darksaber (Gideon)", not "The Darksaber" -- so that is tried
// first. A card with a `tn` never exports under its plain name, so it is left
// out of the plain-name match, as are hidden (`h`) superseded duplicates.
function _ttaHitsByName(db, key, plainName){
  const ids=Object.keys(db);
  const prefer=(hits,ok)=>{ const p=hits.filter(ok); return p.length?p:hits; };
  const byTn=ids.filter(h=>db[h].tn&&_ttaNameKey(db[h].tn)===key);
  if(byTn.length) return prefer(byTn,h=>!db[h].h);
  const byName=ids.filter(h=>plainName(db[h]).some(n=>_ttaNameKey(n)===key));
  return prefer(byName,h=>!db[h].tn&&!db[h].h);
}
function findTtaUnitByName(fullName, faction){
  const hits=_ttaHitsByName(TTA_UNITS, _ttaNameKey(fullName),
    u=>u.t?[u.n+' '+u.t]:[u.n]);
  if(hits.length<2) return hits[0]||null;
  const f=_normFaction(faction);
  const inFaction=hits.filter(h=>_normFaction(TTA_UNITS[h].f)===f);
  return _newestHex(inFaction.length?inFaction:hits);
}
function findTtaUpgradeByName(name){
  const hits=_ttaHitsByName(TTA_UPGRADES, _ttaNameKey(name), u=>[u.n]);
  return hits.length?_newestHex(hits):null;
}

// The export's battle deck:
//   "battlefieldDeck":{"scenario":"standard","conditions":[...],
//                      "deployment":[...],"objective":[...]}
// Kept as plain card names so the by-unit sheet can list them at the end.
function normBattlefieldDeck(d){
  if(!d||typeof d!=='object') return null;
  const names=a=>Array.isArray(a)?a.map(s=>String(s||'').trim()).filter(Boolean):[];
  const deck={scenario:String(d.scenario||'').trim(),
              objective:names(d.objective),
              deployment:names(d.deployment),
              conditions:names(d.conditions)};
  return (deck.objective.length||deck.deployment.length||deck.conditions.length)?deck:null;
}

function parseTtaJson(text){
  let data;
  try{ data=JSON.parse(text); }catch(e){ return {error:'That is not valid JSON.'}; }
  if(!data||!Array.isArray(data.units)) return {error:'JSON has no "units" list.'};
  const missing=[];
  const blocks=[];
  for(const u of data.units){
    const hexId=findTtaUnitByName(u.name, data.armyFaction);
    if(!hexId){ missing.push(u.name); continue; }
    const codes=[];
    for(const n of (u.upgrades||[])){
      const code=findTtaUpgradeByName(n);
      if(code) codes.push(code); else missing.push(n);
    }
    blocks.push({hexId,codes});
  }
  if(!blocks.length) return {error:'None of the units in that JSON were recognised.'};
  const army=buildTtaArmy(blocks, data.armyFaction||'');
  army.listName=data.listname||'';
  army.listUrl=data.listlink||'';
  army.commandCards=Array.isArray(data.commandCards)?data.commandCards:[];
  army.battlefieldDeck=normBattlefieldDeck(data.battlefieldDeck);
  army.missing=missing;
  return army;
}

// ─── LIST PERSISTENCE ─────────────────────────────────────────────────────────
function loadLists(){
  try{
    const lists=JSON.parse(localStorage.getItem('swlegion_lists')||'[]');
    return Array.isArray(lists)?lists.map(applyKeywordGrants):[];
  }
  catch(e){ return []; }
}
function saveLists(lists){
  localStorage.setItem('swlegion_lists',JSON.stringify(lists));
  scheduleSync();
}
function getListById(id){
  return loadLists().find(l=>l.id===id)||null;
}

// ─── LISTS SCREEN ─────────────────────────────────────────────────────────────
let _parsedArmy=null;

function parseListUrl(){
  const url=document.getElementById('list-url-input').value.trim();
  if(!url){ showListStatus('Please enter a LegionHQ2 or Tabletop Admiral URL, or Tabletop Admiral JSON','err'); return; }
  if(url.startsWith('{')){
    const res=parseTtaJson(url);
    if(res.error){ _parsedArmy=null; showListStatus(res.error,'err'); return; }
    _parsedArmy=res;
    renderParseResult(_parsedArmy, res.listUrl);
    if(res.missing.length)
      showListStatus('Not recognised, left out: '+res.missing.join(', '),'err');
    return;
  }
  if(url.includes('legionhq2.com')){
    _parsedArmy=decodeArmy(url);
  } else if(url.includes('tabletopadmiral.com')){
    _parsedArmy=parseTtaUrl(url);
  } else {
    showListStatus('Supports LegionHQ2 (legionhq2.com) and Tabletop Admiral (tabletopadmiral.com)','err');
    return;
  }
  if(!_parsedArmy){
    showListStatus('Could not parse URL — check that it includes the list hash.','err'); return;
  }
  renderParseResult(_parsedArmy, url);
}

function renderParseResult(army, url){
  const panel=document.getElementById('list-parse-result');
  panel.style.display='block';

  // Faction badge
  const fb=document.getElementById('list-parse-faction-badge');
  fb.textContent=army.faction.toUpperCase();
  fb.className='faction-badge faction-'+army.faction.toLowerCase();
  document.getElementById('list-parse-points').textContent=army.points?army.points+' pts':(army.source==='tta'?'Tabletop Admiral':'');
  document.getElementById('list-parse-unit-count').textContent=army.units.length+' unit types';

  // Units
  const unitsEl=document.getElementById('list-parse-units');
  unitsEl.innerHTML=army.units.map(({count,unit,unitId})=>{
    const kws=(unit.k||[]).map(k=>k.replace(/\s+\d+(\s+.*)?$/,'').trim()).slice(0,3).join(', ');
    const title=unit.t?` <em style="color:rgba(255,255,255,.4);font-size:11px">${unit.t}</em>`:'';
    return `<div class="list-unit-row">
      <span class="list-unit-count">${count}x</span>
      <div><div class="list-unit-name">${unit.n}${title}</div>
      ${kws?`<div class="list-unit-kws">${kws}${(unit.k||[]).length>3?'...':''}</div>`:''}
      </div></div>`;
  }).join('');

  // Keywords
  document.getElementById('list-kw-count').textContent=army.keywords.length;
  const tagsEl=document.getElementById('list-kw-tags');
  tagsEl.innerHTML=army.keywords.map(kw=>`<span class="kw-tag">${escHtml(kw)}</span>`).join('');

  // Pre-fill list name
  const fCap=army.faction.charAt(0).toUpperCase()+army.faction.slice(1);
  const defaultName=army.points?fCap+' '+army.points+'pts':fCap+' List';
  document.getElementById('list-name-input').value=army.listName||defaultName;
  document.getElementById('list-save-status').textContent='';
}

function saveList(){
  if(!_parsedArmy){ showListStatus('Parse a URL first','err'); return; }
  const name=document.getElementById('list-name-input').value.trim();
  if(!name){ showListStatus('Enter a list name','err'); return; }
  const raw=document.getElementById('list-url-input').value.trim();
  // A JSON import keeps its list link, not the pasted JSON blob.
  const url=raw.startsWith('{')?(_parsedArmy.listUrl||''):raw;

  const lists=loadLists();
  const id='lst_'+Date.now();
  lists.push({
    id, name,
    faction:_parsedArmy.faction,
    points:_parsedArmy.points,
    keywords:_parsedArmy.keywords,
    // Slim per-unit snapshot for the unit-card printout. Stored at parse time so
    // the printout doesn't need to re-resolve UNIT_DB/UPGRADE_DB later.
    units:(_parsedArmy.units||[]).map(u=>({
      count:u.count,
      name:(u.unit&&u.unit.n)||'',
      title:(u.unit&&u.unit.t)||'',
      img:(u.unit&&u.unit.i)||'',
      artTta:(u.unit&&u.unit.a)||'',
      rank:u.rank||'',
      cost:u.cost||0,
      upgrades:u.upgradeNames||[],
      upgradeCards:u.upgradeCards||[],
      kws:u.kws||[],
      // Dice maths inputs for the unit sheet.
      dd:(u.unit&&u.unit.dd)||'', ds:(u.unit&&u.unit.ds)||'',
      hs:(u.unit&&u.unit.hs)||'', mc:(u.unit&&u.unit.mc)||1,
      weapons:[...((u.unit&&u.unit.w)||[]),
               ...(u.upgradeCards||[]).flatMap(c=>c.w||[])]
    })),
    armyUrl:url,
    ...(_parsedArmy.commandCards?{commandCards:_parsedArmy.commandCards}:{}),
    ...(_parsedArmy.battlefieldDeck?{battlefieldDeck:_parsedArmy.battlefieldDeck}:{}),
    createdAt:new Date().toISOString()
  });
  saveLists(lists);
  showListStatus('List saved!','ok');
  _parsedArmy=null;
  document.getElementById('list-url-input').value='';
  document.getElementById('list-parse-result').style.display='none';
  toggleImportPanel(false);
  updateListPillLabel();
  // Straight to the new list's page.
  openListDetail(id);
}

function showListStatus(msg,cls){
  const el=document.getElementById('list-save-status');
  el.textContent=msg;
  el.style.color=cls==='err'?'#f08080':'#6effc4';
}

// ─── LISTS HOME ───────────────────────────────────────────────────────────────
// When each list was last opened, per device. Kept out of the list records so
// opening a list doesn't trigger a cloud sync.
function _listOpenedMap(){
  try{ return JSON.parse(localStorage.getItem('swlegion_list_opened')||'{}'); }
  catch(e){ return {}; }
}
function _markListOpened(id){
  const m=_listOpenedMap(); m[id]=Date.now();
  try{ localStorage.setItem('swlegion_list_opened',JSON.stringify(m)); }catch(e){}
}
// Most recently opened (or created) first.
function sortedLists(){
  const opened=_listOpenedMap();
  const when=l=>opened[l.id]||Date.parse(l.createdAt||'')||0;
  return loadLists().sort((a,b)=>when(b)-when(a));
}

function toggleImportPanel(force){
  const panel=document.getElementById('list-create-panel');
  const open=force===undefined?!panel.classList.contains('open'):!!force;
  panel.classList.toggle('open',open);
  document.getElementById('lists-import-btn').style.display=open?'none':'';
  if(open) setTimeout(()=>document.getElementById('list-url-input').focus(),0);
}

// Art for a saved list's unit: resolved fresh so lists saved before an art
// re-key still render.
function savedUnitArt(u){
  return currentUnitArt(u.name,u.title,u.rank)
    ||(u.artTta?'images/units/tta/'+encodeURIComponent(u.artTta):'')
    ||(u.img?'images/'+encodeURIComponent(u.img):'');
}
function savedUpgradeArt(up){
  const tta=ttaUpgradeOf(up);
  return (tta&&tta.a?'images/upgrades/tta/'+encodeURIComponent(tta.a):'')
    ||currentUpgradeArt(up.n,up.c||0)
    ||(up.a?'images/upgrades/tta/'+encodeURIComponent(up.a):'')
    ||(up.i?'images/upgrades/'+encodeURIComponent(up.i):'');
}

// {learned, total} over the cards a list's keywords resolve to.
function listLearnProgress(list){
  const idx=_cardIndexByNorm();
  const seen=new Set();
  (list.keywords||[]).forEach(k=>{ const c=findCardForKeyword(k,idx); if(c) seen.add(c.name); });
  const learned=[...seen].filter(n=>ST[n]&&ST[n].learned).length;
  return {learned, total:seen.size};
}
function progressBar(p){
  const pct=p.total?Math.round(p.learned/p.total*100):0;
  return `<div class="lp-bar"><div class="lp-fill" style="width:${pct}%"></div></div>`+
         `<span class="lp-txt">${p.learned}/${p.total} keywords learned</span>`;
}

function renderSavedLists(){
  const lists=sortedLists();
  const el=document.getElementById('lists-container');
  const sub=document.getElementById('lists-sub');
  if(sub) sub.textContent=lists.length
    ? `${lists.length} saved list${lists.length===1?'':'s'}` : '';
  if(!lists.length){
    toggleImportPanel(true);
    document.getElementById('list-import-close').style.display='none';
    el.innerHTML=`<div class="lists-empty">
      <div class="lists-empty-icon">&#9935;</div>
      <div>No lists yet. Paste a LegionHQ2 or Tabletop Admiral link above to get started.</div></div>`;
    return;
  }
  document.getElementById('list-import-close').style.display='';
  el.innerHTML=lists.map(lst=>{
    const units=sortUnitsByRank(lst.units||[]);
    const thumbs=units.slice(0,4).map(u=>{
      const src=savedUnitArt(u);
      return src?`<img loading="lazy" src="${src}" alt="" onerror="this.remove()">`:'';
    }).join('');
    const roster=units.map(u=>(u.count>1?u.count+'× ':'')+u.name).join(' · ');
    const nUnits=units.reduce((n,u)=>n+(u.count||1),0);
    const isActive=activeListId===lst.id;
    return `<div class="lcard faction-edge-${escHtml(lst.faction||'')}${isActive?' active-filter':''}"
        data-list-id="${lst.id}" onclick="openListDetail('${lst.id}')">
      <div class="lcard-art${thumbs?'':' empty'}">${thumbs||'&#9935;'}</div>
      <div class="lcard-body">
        <div class="lcard-name">${escHtml(lst.name)}</div>
        <div class="lcard-meta">
          <span class="faction-badge faction-${escHtml(lst.faction||'')}">${escHtml((lst.faction||'').toUpperCase())}</span>
          ${lst.points?`<span>${lst.points} pts</span>`:''}
          ${nUnits?`<span>${nUnits} units</span>`:''}
          <span>${listKeywordEntries(lst).length} keywords</span>
        </div>
        ${roster?`<div class="lcard-roster" title="${escHtml(roster)}">${escHtml(roster)}</div>`:''}
        <div class="lcard-progress">${progressBar(listLearnProgress(lst))}</div>
      </div>
      <div class="lcard-acts" onclick="event.stopPropagation()">
        <button class="lcard-btn primary" onclick="studyList('${lst.id}','learn')" title="Flashcards for this list's keywords">&#9654; Study</button>
        <button class="lcard-btn primary" onclick="openPlay('${lst.id}')" title="Unit cards and keywords on screen, with dead units and used cards marked off">${pvInProgress(lst.id)?'Resume game':'Play'}</button>
        <button class="lcard-btn" onclick="printListUnits('${lst.id}')" title="Print unit cards with their keywords">&#128444; By unit</button>
        <button class="lcard-btn" onclick="printListKeywords('${lst.id}')" title="Print every keyword in the list">&#128438; Keywords</button>
      </div>
    </div>`;
  }).join('');
}

// Study (or quiz) only this list's keywords.
function studyList(listId,m){
  if(!getListById(listId)) return;
  setListFilter(listId);
  showScreen('flashcard-screen');
  setMode(m||'learn');
}
function toggleListFilter(listId){
  if(activeListId===listId) setListFilter(null);
  else studyList(listId,'learn');
}

function renameList(listId){
  const lists=loadLists();
  const lst=lists.find(l=>l.id===listId);
  if(!lst) return;
  const name=(prompt('Rename list',lst.name)||'').trim();
  if(!name||name===lst.name) return;
  lst.name=name.slice(0,60);
  saveLists(lists);
  updateListPillLabel(); updateCatListPillLabel();
  renderListDetail();
}

// ─── LIST PAGE ────────────────────────────────────────────────────────────────
let _ldListId=null;
let _ldKwFilter='all';

function openListDetail(listId){
  if(!getListById(listId)) return;
  _ldListId=listId;
  _ldKwFilter='all';
  _markListOpened(listId);
  showScreen('list-screen');
  document.getElementById('list-screen').scrollTop=0;
}

function _kwChip(name, card){
  const learned=card&&ST[card.name]&&ST[card.name].learned;
  const type=card?card.type||'':'';
  const tip=card?(card.summary||card.definition||'').slice(0,220):'No rules card for this keyword';
  const click=card?` onclick="openMod(${escHtml(JSON.stringify(card.name))})"`:'';
  return `<span class="kw-tag ld-kw ld-kw-${escHtml(type)}${learned?' learned':''}${card?'':' nocard'}"`+
         ` title="${escHtml(tip)}"${click}>${learned?'&#10003; ':''}${escHtml(name)}</span>`;
}

function setLdKwFilter(f){ _ldKwFilter=f; renderListDetail(); }

function renderListDetail(){
  const list=getListById(_ldListId);
  if(!list){ showScreen('lists-screen'); return; }
  const units=sortUnitsByRank(list.units||[]);

  // Hero: name, faction, points, the commander's art as a backdrop.
  document.getElementById('ld-name').textContent=list.name;
  const nUnits=units.reduce((n,u)=>n+(u.count||1),0);
  const metaBits=[
    `<span class="faction-badge faction-${escHtml(list.faction||'')}">${escHtml((list.faction||'').toUpperCase())}</span>`,
    list.points?`<span>${list.points} pts</span>`:'',
    nUnits?`<span>${nUnits} units</span>`:'',
    list.createdAt?`<span>Saved ${escHtml(new Date(list.createdAt).toLocaleDateString())}</span>`:''];
  document.getElementById('ld-meta').innerHTML=metaBits.filter(Boolean).join('');
  document.getElementById('ld-progress').innerHTML=progressBar(listLearnProgress(list));
  document.getElementById('ld-play').textContent=pvInProgress(list.id)?'Resume game':'Play';
  const hero=document.getElementById('ld-hero');
  const lead=units.find(u=>savedUnitArt(u));
  hero.style.setProperty('--hero-img',lead?`url("${savedUnitArt(lead)}")`:'none');
  hero.className='ld-hero faction-edge-'+(list.faction||'');
  const link=document.getElementById('ld-source-link');
  if(list.armyUrl&&/^https?:\/\//.test(list.armyUrl)){
    link.href=list.armyUrl; link.style.display='';
  } else link.style.display='none';

  // Roster
  document.getElementById('ld-unit-count').textContent=nUnits?`${nUnits} units`:'';
  const active=(list.keywords&&list.keywords.length)?list.keywords.map(kwParse):null;
  const rosterEl=document.getElementById('ld-roster');
  if(!units.length){
    rosterEl.innerHTML=`<div class="lists-empty">This list was saved before unit details were kept.
      Re-import it to see the roster.</div>`;
  } else rosterEl.innerHTML=units.map(u=>{
    const removed=new Set(active?(u.kws||[]).map(kwParse)
      .filter(e=>!active.some(a=>kwSame(a,e))).map(e=>e.key):[]);
    const srcs=unitKeywordSources(u,removed);
    const art=savedUnitArt(u);
    const cap=escHtml(JSON.stringify(u.name+(u.title?' — '+u.title:'')));
    const img=art
      ? `<img class="ld-unit-art" loading="lazy" src="${art}" alt=""
           onclick="openImgViewer(${escHtml(JSON.stringify(art))},${cap})"
           onerror="this.outerHTML='<div class=\\'ld-unit-art noimg\\'>No card art</div>'">`
      : `<div class="ld-unit-art noimg">No card art</div>`;
    const ttaU=ttaUnitFor(u);
    const base=ttaU&&ttaU.c!==undefined?ttaU.c:(u.cost||0);
    const upgCards=u.upgradeCards&&u.upgradeCards.length
      ? u.upgradeCards : (u.upgrades||[]).map(n=>({n,c:0,i:''}));
    const upgCost=up=>{ const t=ttaUpgradeOf(up); return t&&t.c!==undefined?t.c:(up.c||0); };
    const each=base+upgCards.reduce((n,up)=>n+upgCost(up),0);
    const upgs=upgCards.map(up=>{
      const src=savedUpgradeArt(up);
      const c=upgCost(up);
      const ucap=escHtml(JSON.stringify(up.n));
      return `<span class="ld-upg${src?'':' noart'}"${src?` onclick="openImgViewer(${escHtml(JSON.stringify(src))},${ucap})"`:''}>`+
        (src?`<img loading="lazy" src="${src}" alt="" onerror="this.parentNode.classList.add('noart');this.remove()">`:'')+
        `<span>${escHtml(up.n)}${c?` <em>${c}</em>`:''}</span></span>`;
    }).join('');
    const chips=g=>_kwChip(kwDisplay(g),g.card);
    const unitKws=srcs.unit.map(chips).join('');
    const upgKws=srcs.upgrades.map(chips).join('');
    return `<div class="ld-unit">
      ${img}
      <div class="ld-unit-body">
        <div class="ld-unit-head">
          ${u.count>1?`<span class="list-unit-count">${u.count}&times;</span>`:''}
          <span class="ld-unit-name">${escHtml(u.name)}</span>
          ${u.title?`<span class="ld-unit-title">${escHtml(u.title)}</span>`:''}
        </div>
        <div class="ld-unit-sub">
          ${u.rank?`<span class="ld-rank">${escHtml(u.rank)}</span>`:''}
          ${each?`<span>${each} pts${u.count>1?' each':''}</span>`:''}
        </div>
        ${upgs?`<div class="ld-upgs">${upgs}</div>`:''}
        ${unitKws?`<div class="ld-kwrow">${unitKws}</div>`:''}
        ${upgKws?`<div class="ld-kwrow"><span class="ld-kwlbl">From upgrades</span>${upgKws}</div>`:''}
      </div>
    </div>`;
  }).join('');

  // Keywords: one chip per keyword meaning, filterable by type.
  const entries=listKeywordEntries(list);
  const typeOf=e=>e.card?(e.card.type||'other'):'other';
  const counts={all:entries.length,unit:0,weapon:0,upgrade:0,concept:0,other:0};
  entries.forEach(e=>{ const t=typeOf(e); counts[t in counts?t:'other']++; });
  const learnedN=entries.filter(e=>e.card&&ST[e.card.name]&&ST[e.card.name].learned).length;
  counts.todo=entries.length-learnedN;
  document.getElementById('ld-kw-count').textContent=entries.length;
  const filters=[['all','All'],['unit','Unit'],['weapon','Weapon'],['upgrade','Upgrade'],['concept','Concept'],['todo','Not learned']]
    .filter(([k])=>k==='all'||counts[k]);
  document.getElementById('ld-kw-filter').innerHTML=filters.map(([k,l])=>
    `<button class="dark-pill${_ldKwFilter===k?' active':''}" onclick="setLdKwFilter('${k}')">${l} <span>${counts[k]}</span></button>`).join('');
  const shown=entries.filter(e=>_ldKwFilter==='all'
    ||(_ldKwFilter==='todo'?!(e.card&&ST[e.card.name]&&ST[e.card.name].learned):typeOf(e)===_ldKwFilter));
  document.getElementById('ld-kws').innerHTML=shown.map(e=>_kwChip(e.name,e.card)).join('')
    ||'<div class="lists-empty">Nothing here.</div>';

  // Command cards (Tabletop Admiral JSON imports carry them).
  const cmds=list.commandCards||[];
  document.getElementById('ld-cmd-sec').style.display=cmds.length?'':'none';
  document.getElementById('ld-cmds').innerHTML=cmds.map(n=>{
    const name=String(n);
    const idx=typeof COMMANDS!=='undefined'
      ? COMMANDS.findIndex(c=>c.n.toLowerCase()===name.toLowerCase()) : -1;
    const c=idx>=0?COMMANDS[idx]:null;
    const pips=c&&c.p?'●'.repeat(c.p):'';
    return `<div class="ld-cmd"${idx>=0?` onclick="openCmdModal(${idx})"`:''}>`+
      (c&&c.i?`<img loading="lazy" src="images/commands/${encodeURIComponent(c.i)}" alt="" onerror="this.remove()">`:'')+
      `<span>${pips?`<em>${pips}</em> `:''}${escHtml(name)}</span></div>`;
  }).join('');

  // Battlefield deck
  const bd=list.battlefieldDeck;
  document.getElementById('ld-bf-sec').style.display=bd?'':'none';
  if(bd){
    const grp=(h,a)=>a&&a.length?`<div class="ld-bf-grp"><div class="ld-kwlbl">${h}</div>${a.map(x=>`<div class="ld-bf-item">${escHtml(x)}</div>`).join('')}</div>`:'';
    document.getElementById('ld-bf').innerHTML=
      (bd.scenario?`<div class="ld-bf-scn">${escHtml(bd.scenario)}</div>`:'')+
      grp('Objective',bd.objective)+grp('Deployment',bd.deployment)+grp('Conditions',bd.conditions);
  }
}

function openImgViewer(src,cap){
  document.getElementById('img-viewer-img').src=src;
  document.getElementById('img-viewer-cap').textContent=cap||'';
  document.getElementById('img-viewer').classList.add('on');
}
function closeImgViewer(){ document.getElementById('img-viewer').classList.remove('on'); }
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeImgViewer(); });

// kept for compatibility - just refreshes pill labels
function updateListSelectDropdown(){ updateListPillLabel(); updateCatListPillLabel(); }

// ─── LIST MODAL ───────────────────────────────────────────────────────────────
let _lmListId=null;
let _lmEditKws=[];

function openListModal(listId){
  _lmListId=listId;
  const lst=getListById(listId);
  if(!lst) return;
  _lmEditKws=[...lst.keywords];
  document.getElementById('lm-name').textContent=lst.name;
  document.getElementById('lm-meta').innerHTML=
    `<span class="faction-badge faction-${lst.faction||''}" style="font-size:10px;padding:2px 7px">${(lst.faction||'').toUpperCase()}</span>`+
    ` &nbsp;${lst.points||0} pts &nbsp;&#183;&nbsp; ${lst.keywords.length} keywords`;

  // KW tab
  document.getElementById('lm-kw-tags').innerHTML=
    lst.keywords.map(kw=>`<span class="kw-tag">${escHtml(kw)}</span>`).join('');

  setLmTab('kw');
  document.getElementById('list-modal-bg').classList.add('on');
}

function closeListModal(e){
  if(e&&e.target.id!=='list-modal-bg') return;
  document.getElementById('list-modal-bg').classList.remove('on');
  _lmListId=null;
}

function setLmTab(tab){
  document.getElementById('lm-tab-kw').classList.toggle('active',tab==='kw');
  document.getElementById('lm-tab-edit').classList.toggle('active',tab==='edit');
  document.getElementById('lm-tab-kw-panel').style.display=tab==='kw'?'block':'none';
  document.getElementById('lm-tab-edit-panel').style.display=tab==='edit'?'block':'none';
  if(tab==='edit') renderLmEditTags();
}

function renderLmEditTags(){
  const el=document.getElementById('lm-edit-tags');
  el.innerHTML=_lmEditKws.map((kw,i)=>
    `<span class="kw-tag removable" onclick="lmRemoveKw(${i})" title="Remove">${escHtml(kw)} &#215;</span>`
  ).join('');
  // Populate datalist
  const dl=document.getElementById('kw-datalist');
  const existing=new Set(_lmEditKws.map(k=>k.toLowerCase()));
  dl.innerHTML=CARDS.map(c=>c.name).filter(n=>!existing.has(n.toLowerCase()))
    .map(n=>`<option value="${escHtml(n)}">`).join('');
}

function lmRemoveKw(idx){
  _lmEditKws.splice(idx,1);
  renderLmEditTags();
}

function lmAddKeyword(){
  const inp=document.getElementById('lm-add-kw-input');
  const val=inp.value.trim();
  if(!val) return;
  if(!_lmEditKws.map(k=>k.toLowerCase()).includes(val.toLowerCase())){
    _lmEditKws.push(val);
    renderLmEditTags();
  }
  inp.value='';
}

function lmSaveEdit(){
  const lists=loadLists();
  const idx=lists.findIndex(l=>l.id===_lmListId);
  if(idx<0) return;
  lists[idx].keywords=[..._lmEditKws];
  saveLists(lists);
  // Refresh view
  openListModal(_lmListId);
  setLmTab('kw');
  renderSavedLists();
  if(document.getElementById('list-screen').classList.contains('on')) renderListDetail();
  updateListPillLabel();
  // Update active filter if needed
  if(activeListId===_lmListId){ clrStatus(); initDeck(); render(); }
  document.getElementById('lm-edit-status').textContent='Saved!';
  document.getElementById('lm-edit-status').style.color='#6effc4';
}

// Shared by the Delete button on each saved-list row and the one in the list
// modal. Returns whether the list was deleted.
function deleteList(listId){
  const lst=getListById(listId);
  if(!lst) return false;
  if(!confirm(`Delete "${lst.name}"? This can't be undone.`)) return false;
  saveLists(loadLists().filter(l=>l.id!==listId));
  pvSave(listId,null);
  if(activeListId===listId) setListFilter(null);
  if(_lmListId===listId) document.getElementById('list-modal-bg').classList.remove('on');
  renderSavedLists();
  updateListPillLabel();
  return true;
}
function lmDeleteList(){ deleteList(_lmListId); }

function escHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

// ─── PRINT LIST KEYWORDS ─────────────────────────────────────────────────────
// Resolve a keyword name to its flashcard. Tries direct match, then normalized,
// then progressive word truncation so old-format/parametric names still land.
// Wait for every <img> in `root` to finish loading before returning.
// window.print() snapshots the page synchronously, so printing straight after
// setting innerHTML races the image downloads: on a local file:// build they
// resolve instantly and look fine, but over the network (GitHub Pages) the
// print dialog opens before the art arrives and the cards come out blank.
// Images that already failed are `complete`, so they don't stall us; the
// timeout is a backstop for anything that neither loads nor errors.
function whenImagesReady(root, timeoutMs=10000){
  const pending=[...root.querySelectorAll('img')].filter(i=>!i.complete);
  if(!pending.length) return Promise.resolve();
  return Promise.race([
    Promise.all(pending.map(i=>new Promise(res=>{
      i.addEventListener('load',res,{once:true});
      i.addEventListener('error',res,{once:true});
    }))),
    new Promise(res=>setTimeout(res,timeoutMs))
  ]);
}

function _cardIndexByNorm(){
  const cardByNorm={};
  CARDS.forEach(c=>{ cardByNorm[normKw(c.name)]=c; });
  return cardByNorm;
}
function findCardForKeyword(kw, cardByNorm){
  let card=cardByNorm[kw.toLowerCase()]||cardByNorm[normKw(kw)];
  if(!card){
    const stripped=kw.replace(/\s+\d+.*$/,'').trim();
    card=cardByNorm[normKw(stripped)];
    if(!card&&!stripped.includes(':')){
      const words=stripped.split(/\s+/);
      for(let i=words.length-1;i>=1&&!card;i--)
        card=cardByNorm[words.slice(0,i).join(' ').toLowerCase()];
    }
  }
  return card||null;
}

// One entry per keyword meaning in a list, with the units' real values:
// [{name, card, value}] sorted A-Z. Shared by the keyword printout and the
// list page.
function listKeywordEntries(list){
  if(!list||!list.keywords||!list.keywords.length) return [];
  // The list's keyword names come from Tabletop Admiral with "X" for the
  // value, so take the real values from the units: "Impact 1/4" when units
  // differ, "Assault 1" rather than "Assault X".
  const active=list.keywords.map(kwParse);
  const groups=[];
  (list.units||[]).forEach(u=>{
    const removed=new Set((u.kws||[]).map(kwParse)
      .filter(e=>!active.some(a=>kwSame(a,e))).map(e=>e.key));
    const s=unitKeywordSources(u,removed);
    groups.push(...s.unit,...s.upgrades);
  });
  // One row per keyword and parameter -- "Detachment: Shoretroopers" and
  // "Detachment: Scout Troopers" are separate rows -- collecting every value.
  const byMeaning=[];
  const collect=g=>{
    let row=byMeaning.find(r=>r.key===g.key&&_kwParamNorm(r.param)===_kwParamNorm(g.param));
    if(!row){ row={...g, vals:new Set()}; byMeaning.push(row); }
    if(g.value!==null) row.vals.add(g.value);
  };
  groups.filter(g=>active.some(a=>kwSame(a,g))).forEach(collect);
  // Keywords added by hand in the Edit tab belong to no unit.
  active.filter(e=>!groups.some(g=>kwSame(g,e))).forEach(collect);
  return byMeaning.map(r=>{
    const vals=[...r.vals].sort((a,b)=>a-b);
    const param=r.param||r.paramRaw;
    const name=r.base+(vals.length?' '+vals.join('/'):(r.numeric?' X':''))+(param?': '+param:'');
    return {name, card:r.card, value:vals.length===1?vals[0]:null};
  }).sort((a,b)=>a.name.localeCompare(b.name));
}

// Command cards chosen for the list (Tabletop Admiral JSON imports carry
// them), for both print sheets: name and pips only, fewest pips first, then
// by name. A card not found in COMMANDS has no known pips and goes last.
function printCommandBlock(list){
  const names=(list&&list.commandCards)||[];
  if(!names.length) return '';
  const key=s=>String(s||'').toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim();
  const cards=names.map(n=>{
    const c=typeof COMMANDS!=='undefined'?COMMANDS.find(x=>key(x.n)===key(n)):null;
    return {name:String(n), pips:c&&typeof c.p==='number'?c.p:null};
  }).sort((a,b)=>(a.pips===null?99:a.pips)-(b.pips===null?99:b.pips)
                 ||a.name.localeCompare(b.name));
  const pipCell=p=>p===null?'<span class="pc-pips pc-zero">?</span>'
    :p===0?'<span class="pc-pips pc-zero">0</span>'
    :`<span class="pc-pips">${'●'.repeat(p)}</span>`;
  return `<div class="pb-deck">
    <div class="pu-name">Command cards</div>
    <ul class="pu-kwlist pc-list">${cards.map(c=>
      `<li>${pipCell(c.pips)}<span>${escHtml(c.name)}</span></li>`).join('')}</ul>
  </div>`;
}

function printListKeywords(listId){
  const list=getListById(listId);
  if(!list||!list.keywords||!list.keywords.length){
    alert('No keywords in this list to print.'); return;
  }
  const entries=listKeywordEntries(list);
  const sorted=entries;

  const rows=entries.map(({name,card,value})=>{
    let def=card?(card.summary||card.definition||''):'';
    if(value!==null&&def) def=def.replace(/\bX\b/g,String(value));
    const type=card?((card.type||'').charAt(0).toUpperCase()+(card.type||'').slice(1)):'';
    return `<tr>
      <td class="pk-kw"><strong>${escHtml(name)}</strong>${type?`<br><span class="pk-type">${escHtml(type)}</span>`:''}
      </td><td class="pk-def">${escHtml(def)}</td></tr>`;
  }).join('');

  const faction=(list.faction||'').toUpperCase();
  const pts=list.points?` · ${list.points} pts`:'';
  const src=list.source==='tta'?' · Tabletop Admiral':'';

  const pane=document.getElementById('print-keywords');
  pane.innerHTML=`
    <div class="pk-header">
      <h1>${escHtml(list.name)}</h1>
      <p class="pk-meta">${faction}${pts}${src} · ${sorted.length} keywords · Alphabetical</p>
    </div>
    <table class="pk-table"><tbody>${rows}</tbody></table>
    ${printCommandBlock(list)}
    <p class="pk-footer">SW Legion Keywords App: ${new Date().toLocaleDateString()}</p>`;
  window.print();
}

// ─── KEYWORD IDENTITY ────────────────────────────────────────────────────────
// The same keyword arrives spelled several ways. Tabletop Admiral names are
// templates ("Armor [X]", "Coordinate: Emplacement Trooper", "Fixed:
// Front/Sides/Rear", "Scout X"); LegionHQ2 strings carry values and run the
// parameter on without a colon ("Armor 3", "Coordinate Emplacement Trooper",
// "Direct Empire Unit"). Comparing spellings printed each of those twice, so
// kwParse() reduces any spelling to what it MEANS: the rules card it resolves
// to, its numeric value, and its specific parameter.
let _kwCardIdx=null;
function kwParse(raw){
  if(!_kwCardIdx) _kwCardIdx=_cardIndexByNorm();
  const s=String(raw).replace(/\[\]/g,'').replace(/\s+/g,' ').trim();
  const card=findCardForKeyword(s,_kwCardIdx);
  const strip=n=>n.replace(/:.*$/,'').replace(/\s*(\[X\]|\bX)\s*$/i,'').trim();
  const base=strip(card?dispName(card.name):kwNormalize(s));
  // What follows the base name: " 3", " [X]", ": Emplacement Trooper",
  // " Empire Unit", " 1: Rear". The card name and the spelling can differ
  // ("Anti-Materiel X" vs "Anti-Material 2"), so fall back to the spelling's
  // own stem when the card's base isn't a prefix.
  let rest='';
  if(s.toLowerCase().startsWith(base.toLowerCase())) rest=s.slice(base.length);
  else{ const stem=strip(kwNormalize(s)); if(s.startsWith(stem)) rest=s.slice(stem.length); }
  let value=null;
  const v=/^\s*(\d+)/.exec(rest);
  if(v){ value=parseInt(v[1],10); rest=rest.slice(v[0].length); }
  else rest=rest.replace(/^\s*(\[X\]|X\b)/i,'');
  const paramRaw=rest.replace(/^\s*:?\s*/,'').trim();
  // "Front/Sides/Rear", "Melee/Ranged", "[X]" are the card's template, not a
  // choice this unit made -- they match any concrete value.
  const template=!paramRaw||/[\/\[]/.test(paramRaw)||/^x$/i.test(paramRaw);
  const cardName=card?dispName(card.name).replace(/:.*$/,''):'';
  return {raw:s, card, base, key:base.toLowerCase(), value,
          param:template?'':paramRaw, paramRaw,
          numeric:value!==null||/(\s|^)(\[X\]|X)$/.test(cardName)};
}
function _kwParamNorm(p){ return String(p||'').toLowerCase().replace(/[^a-z0-9]/g,''); }
function kwSame(a,b){
  return a.key===b.key&&(!a.param||!b.param||_kwParamNorm(a.param)===_kwParamNorm(b.param));
}
// "Impact 2", "Coordinate: Emplacement Trooper", "Weak Point 1: Rear".
function kwDisplay(g){
  const p=g.param||g.paramRaw;
  return g.base+(g.value!==null?' '+g.value:(g.numeric?' X':''))+(p?': '+p:'');
}

// Upgrade card text read off the art (ocr_upgrades.py): rules, weapon bar,
// miniatures added. Keyed "name|cost"; falls back to any cost of that name.
function upgradeText(name,cost,tn){
  if(typeof UPGRADE_TEXT==='undefined') return null;
  if(tn&&tn!==name){ const t=upgradeText(tn,cost); if(t) return t; }
  const hit=UPGRADE_TEXT[name+'|'+(cost||0)];
  if(hit) return hit;
  const k=Object.keys(UPGRADE_TEXT).find(k=>k.startsWith(name+'|'));
  return k?UPGRADE_TEXT[k]:null;
}
// Attack types a card's "Sidearm: X" covers, read off the card text
// ("SIDEARM: MELEE, RANGED."). The data sources only carry the template
// "Sidearm: Melee/Ranged" or a bare "Sidearm". OCR sometimes reads "RAMGED".
function sidearmOf(ocr){
  if(!ocr) return null;
  const m=/sidearm[:;]?\s*((?:melee|ra[nm]ged)(?:[.,]?\s*(?:melee|ra[nm]ged))?)/i
    .exec((ocr.t||'')+' '+(ocr.w||''));
  return m?{melee:/melee/i.test(m[1]), ranged:/ra[nm]ged/i.test(m[1])}:null;
}
// A keyword's value as printed on the card ("gain Assault 1", "IMPACT 4").
// Neither data source carries every value, but the card always does.
function ocrKwValue(ocr,base){
  if(!ocr) return null;
  const text=((ocr.t||'')+' '+(ocr.w||'')).replace(/\s+/g,'');
  const m=new RegExp(base.replace(/\s+/g,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(\\d+)','i').exec(text);
  return m?parseInt(m[1],10):null;
}

// The saved unit's current UNIT_DB record, resolved fresh so corrections
// (data/unit_corrections.json) reach lists saved before them.
function dbUnitFor(u){
  const hits=Object.values(UNIT_DB).filter(x=>x.n===u.name);
  const byTitle=hits.filter(x=>(x.t||'')===(u.title||''));
  if(byTitle.length>1&&u.rank){
    const r=byTitle.find(x=>x.r===u.rank); if(r) return r;
  }
  return byTitle[0]||(hits.length===1?hits[0]:null);
}

// Tabletop Admiral is preferred over LegionHQ2 wherever both have the data:
// it is updated more often and has proved more accurate. These find the TTA
// record for a saved unit / upgrade card.
function ttaUnitFor(u){
  const hits=Object.values(TTA_UNITS).filter(t=>t.n===u.name&&(t.t||'')===(u.title||''));
  return (u.rank&&hits.find(t=>t.r===u.rank))||hits[hits.length-1]||null;
}
function ttaUpgradeFor(name,cost){
  const hits=Object.values(TTA_UPGRADES).filter(t=>t.n===name);
  return hits.length===1?hits[0]:(hits.find(t=>(t.c||0)===(cost||0))||null);
}
// A saved upgrade's TTA record. Its id (saved since the JSON importer learned
// tts_name) or its TTA art filename (one per record) pin the exact card; name
// and cost are a last resort, since saved costs go stale when TTA's points move
// ("The Darksaber" at 15 stopped matching Gideon's card when it dropped to 10).
function ttaUpgradeOf(up){
  if(up.h&&TTA_UPGRADES[up.h]&&TTA_UPGRADES[up.h].n===up.n) return TTA_UPGRADES[up.h];
  if(up.a){
    const byArt=Object.values(TTA_UPGRADES).find(t=>t.a===up.a);
    if(byArt) return byArt;
  }
  return ttaUpgradeFor(up.n,up.c||0);
}
// Which keywords a card has comes from Tabletop Admiral; its names are
// templates ("Scout X", "Coordinate: Emplacement Trooper"), so the matching
// LegionHQ2 spelling is used where there is one, for its value / parameter.
function ttaKeywordsWithValues(ttaIds, lhqNames){
  const lhq=(lhqNames||[]).map(kwParse);
  return (ttaIds||[]).map(id=>TTA_KEYWORDS[id]).filter(Boolean).map(kw=>{
    const e=kwParse(kw);
    const l=lhq.filter(x=>kwSame(x,e)).sort((a,b)=>(b.value!==null)-(a.value!==null))[0];
    return l?l.raw:kw;
  });
}

// An upgrade with a weapon but no weapon data (Gideon's Darksaber has no
// LegionHQ2 card) still prints the weapon on the card, so its OCR weapon line
// says which of the card's keywords belong to the weapon: those printed there
// and not in the card text ("gains Demoralize 1 and Immune: Melee Pierce" vs
// "THE DARKSABER Impact 1. Pierce 1"). A numbered keyword counts as in the card
// text only with its number, so "Immune: Melee Pierce" doesn't claim Pierce.
// The range comes from same-named LegionHQ2 weapons when they all agree (every
// other Darksaber is melee); with none it stays unknown.
function ocrWeapon(name, ocr, kwNames){
  if(!ocr||!ocr.w) return [];
  const sq=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const wTxt=sq(ocr.w), tTxt=sq(ocr.t);
  const k=(kwNames||[]).filter(raw=>{
    const e=kwParse(raw), b=sq(e.base);
    if(!b||!wTxt.includes(b)) return false;
    return e.numeric ? !new RegExp(b+'\\d').test(tTxt) : !tTxt.includes(b);
  });
  if(!k.length) return [];
  const twins=Object.values(UPGRADE_DB).filter(u=>u.n===name)
    .flatMap(u=>u.w||[]).filter(w=>w.n===name&&w.rg);
  const rgs=[...new Set(twins.map(w=>JSON.stringify(w.rg)))];
  return [{n:name, k, rg:rgs.length===1?JSON.parse(rgs[0]):undefined}];
}

// Every keyword on a saved unit, grouped by meaning and attributed to the
// card or weapon it comes from. Returns {unit, upgrades, bare}:
//   unit      keywords from the unit card and its weapons -- unit card ones
//             first, alphabetical (the order the cards print them), then
//             weapon keywords
//   upgrades  keywords from upgrade cards and their weapons, in card order
//   bare      upgrades that grant no keyword, with their card text
// The same keyword from several cards is combined, and numbered ones add up:
// KX-Series Security Droids (Impact 1) + Fifth Brother (Impact 1) = Impact 2.
// `removed` holds keys taken off the list in the Edit tab; those stay off.
function unitKeywordSources(u, removed){
  const groups=[];
  const add=(raw,label,type,fill,wpn)=>{
    const e=kwParse(raw);
    if(!e.base||removed.has(e.key)) return;
    if(e.value===null&&fill) e.value=fill(e.base);
    let g=groups.find(x=>kwSame(x,e));
    if(!g){
      g={...e, srcs:[], order:groups.length};
      groups.push(g);
    }
    if(!g.param&&e.param) g.param=e.param;
    if(!g.paramRaw&&e.paramRaw) g.paramRaw=e.paramRaw;
    g.numeric=g.numeric||e.numeric;
    // One card listing a keyword twice ("Impact" and "Impact 1") is one source.
    const same=g.srcs.find(x=>x.label===label);
    if(same){ if(same.value===null) same.value=e.value; }
    else g.srcs.push({label,type,value:e.value,rg:wpn&&wpn.rg});
  };
  // Keywords a card only repeats because its weapon has them.
  const minus=(list,weapons)=>{
    const wk=weapons.flatMap(w=>(w.k||[]).map(kwParse));
    return (list||[]).filter(k=>{ const e=kwParse(k); return !wk.some(w=>kwSame(w,e)); });
  };

  const dbUnit=dbUnitFor(u);
  const upgWpnNames=new Set((u.upgradeCards||[]).flatMap(c=>(c.w||[]).map(w=>w.n)));
  const unitWeapons=dbUnit?(dbUnit.w||[]):(u.weapons||[]).filter(w=>!upgWpnNames.has(w.n));

  const ttaU=ttaUnitFor(u);
  const cardKws=ttaU?ttaKeywordsWithValues(ttaU.kw,dbUnit&&dbUnit.k):((dbUnit&&dbUnit.k)||[]);
  minus(cardKws,unitWeapons).forEach(kw=>add(kw,'Unit card','unit'));
  unitWeapons.forEach(w=>(w.k||[]).forEach(kw=>add(kw,`Weapon: ${w.n}`,'weapon',null,w)));

  const bare=[];
  const upgs=u.upgradeCards&&u.upgradeCards.length
    ? u.upgradeCards : (u.upgrades||[]).map(n=>({n,c:0}));
  upgs.forEach(up=>{
    const tta=ttaUpgradeOf(up);
    const dbUp=findDbUpgrade(up.n,up.c||0,tta&&tta.tn);
    const weapons=(up.w&&up.w.length)?up.w:((dbUp&&dbUp.w)||[]);
    const ocr=upgradeText(up.n,up.c||0,tta&&tta.tn);
    const fill=base=>ocrKwValue(ocr,base);
    const before=groups.reduce((n,g)=>n+g.srcs.length,0);
    const names=tta?ttaKeywordsWithValues(tta.kw,dbUp&&dbUp.k):((dbUp&&dbUp.k)||[]);
    if(matchesKnownCard(up.n)) names.push(up.n);
    const wpns=weapons.length?weapons:ocrWeapon(up.n,ocr,names);
    minus(names,wpns).forEach(kw=>add(kw,up.n,'upgrade',fill));
    wpns.forEach(w=>(w.k||[]).forEach(kw=>add(kw,`${up.n} › ${w.n}`,'upgweapon',fill,w)));
    if(groups.reduce((n,g)=>n+g.srcs.length,0)===before)
      bare.push({n:up.n, text:ocr&&ocr.t||''});
  });

  // The saved list's own keywords, for anything no card above accounted for
  // (a unit missing from UNIT_DB, a keyword only Tabletop Admiral knows).
  // Matched by meaning, so "Armor [X]" no longer duplicates "Armor 3".
  (u.kws||[]).forEach(kw=>{
    const e=kwParse(kw);
    if(!groups.some(g=>kwSame(g,e))) add(kw,'Unit card','unit');
  });

  // A weapon keyword only counts in an attack that uses that weapon, and one
  // attack pool only holds weapons that reach the same range. So weapon
  // sources add up only within a range band they share: Gideon's blaster
  // (range 1-2, Pierce 1) and the Darksaber (melee, Pierce 1) give Pierce 1,
  // not 2. Card keywords (unit or upgrade) apply to every attack.
  const isWpn=x=>x.type==='weapon'||x.type==='upgweapon';
  const band=rg=>{
    const r=(rg||[]).filter(v=>typeof v==='number');
    if(!r.length) return null;               // unknown range: assume it fits
    const lo=Math.min(...r), hi=r.length>1?Math.max(...r):r[0];
    return [lo, (rg.length>1&&rg[rg.length-1]===null)?99:hi];
  };
  const weaponSets=ws=>{
    if(ws.length<2) return [ws];
    const bs=ws.map(x=>band(x.rg));
    const edges=[...new Set(bs.filter(Boolean).flat())].sort((a,b)=>a-b);
    const sets=[];
    for(const r of (edges.length?edges:[0])){
      const s=ws.filter((x,i)=>!bs[i]||(r>=bs[i][0]&&r<=bs[i][1]));
      if(!sets.some(o=>s.every(x=>o.includes(x)))){
        for(let i=sets.length-1;i>=0;i--) if(sets[i].every(x=>s.includes(x))) sets.splice(i,1);
        sets.push(s);
      }
    }
    return sets.length?sets:[ws];
  };
  const part=(g,x)=>x.label+(g.numeric&&x.value!==null?' '+x.value:'');
  groups.forEach(g=>{
    const fixed=g.srcs.filter(x=>!isWpn(x));
    const sets=weaponSets(g.srcs.filter(isWpn));
    const sum=xs=>xs.reduce((a,x)=>a+(x.value||0),0);
    const hasVal=g.srcs.some(x=>x.value!==null);
    g.value=hasVal?sum(fixed)+Math.max(...sets.map(sum)):null;
    const only=g.srcs.length===1?g.srcs[0]:null;
    // The heading already says "Unit keywords", so a lone unit-card source
    // needs no tag; anything combined spells out its parts, with "or" between
    // weapons that can't be in the same attack.
    if(only){ g.label=only.type==='unit'||only.label===g.base?'':only.label; return; }
    const wpnLabel=sets.filter(s=>s.length).map(s=>s.map(x=>part(g,x)).join(' + '));
    const alt=wpnLabel.length>1
      ? (fixed.length?'('+wpnLabel.join(' or ')+')':wpnLabel.join(' or '))
      : wpnLabel[0];
    g.label=[...fixed.map(x=>part(g,x)),...(alt?[alt]:[])].join(' + ');
  });
  const isUnit=g=>g.srcs.some(x=>x.type==='unit'||x.type==='weapon');
  const onCard=g=>g.srcs.some(x=>x.type==='unit');
  const unit=groups.filter(isUnit).sort((a,b)=>
    (onCard(b)-onCard(a))||(onCard(a)?kwDisplay(a).localeCompare(kwDisplay(b)):a.order-b.order));
  return {unit, upgrades:groups.filter(g=>!isUnit(g)), bare};
}

// ─── PRINT UNIT CARDS + KEYWORDS (2-column) ──────────────────────────────────
// One row per unit loadout: card image on the left, that unit's full keyword
// list on the right. Keywords include the unit's own, its weapons' (already
// folded into UNIT_DB's k field), and every keyword granted by its upgrades.
function printListUnits(listId){
  const list=getListById(listId);
  if(!list){ alert('List not found.'); return; }
  const units=list.units||[];
  if(!units.length){
    alert('This list was saved before per-unit details were captured.\n\n'+
          'Re-parse its army URL and save it again to use this printout.');
    return;
  }

  // Keywords removed via the Edit tab shouldn't reappear on the printout.
  const active=(list.keywords&&list.keywords.length)?list.keywords.map(kwParse):null;
  const covered=[];

  const kwItem=g=>{
    // Print the rule text in full -- this is a play reference, so a clipped
    // definition ending in "..." is worse than a longer row.
    let def=g.card?(g.card.summary||g.card.definition||''):'';
    // Substitute the unit's actual value for X, so Thrawn reads "Strategize 2 --
    // ... then 2 allies ..." rather than leaving the reader to do the swap.
    if(g.value!==null&&def) def=def.replace(/\bX\b/g,String(g.value));
    return `<li><span class="pu-kwname">${escHtml(kwDisplay(g))}</span>`+
           `${g.label?` <span class="pu-kwsrc">${escHtml(g.label)}</span>`:''}`+
           `${def?`: ${escHtml(def)}`:''}</li>`;
  };
  // An upgrade with no keyword prints its card text instead.
  const bareItem=b=>`<li><span class="pu-kwname">${escHtml(b.n)}</span>`+
    `${b.text?`: ${escHtml(b.text)}`:' <span class="pu-none">(no keywords)</span>'}</li>`;

  let rows=sortUnitsByRank(units).map(u=>{
    // A keyword the unit had at parse time but the list no longer carries was
    // removed in the Edit tab.
    const removed=new Set(active?(u.kws||[]).map(kwParse)
      .filter(e=>!active.some(a=>kwSame(a,e))).map(e=>e.key):[]);
    const srcs=unitKeywordSources(u,removed);
    covered.push(...srcs.unit,...srcs.upgrades);
    const kwSection=(head,items)=>items.length
      ? `<div class="pu-kwhead">${head}</div><ul class="pu-kwlist">${items.join('')}</ul>` : '';
    const kwBlock=kwSection('Unit keywords',srcs.unit.map(kwItem))+
      kwSection('Upgrade keywords',[...srcs.upgrades.map(kwItem),...srcs.bare.map(bareItem)]);

    // Resolve fresh so lists saved before an art re-key still render.
    const unitSrc=currentUnitArt(u.name,u.title,u.rank)
      ||(u.artTta?'images/units/tta/'+encodeURIComponent(u.artTta):'')
      ||(u.img?'images/'+encodeURIComponent(u.img):'');
    const img=unitSrc
      ? `<img class="pu-unitcard" src="${unitSrc}" alt="" onerror="this.style.display='none'">`
      : `<div class="pu-noimg">${escHtml(u.name)}</div>`;

    // Upgrade cards under the unit card: real art where we have it, a named
    // placeholder box where we don't (unreleased cards, art fetch failures).
    const upgCards=u.upgradeCards&&u.upgradeCards.length
      ? u.upgradeCards
      : (u.upgrades||[]).map(n=>({n,c:0,i:''}));
    const upgThumbs=upgCards.map(up=>{
      const tta=ttaUpgradeOf(up);
      const c=(tta||{c:up.c}).c;
      const cost=c?`<span class="pu-upgcost">${escHtml(c)}</span>`:'';
      // Resolve fresh so lists saved before an art re-key still render.
      const src=(tta&&tta.a?'images/upgrades/tta/'+encodeURIComponent(tta.a):'')
        ||currentUpgradeArt(up.n,up.c||0)
        ||(up.a?'images/upgrades/tta/'+encodeURIComponent(up.a):'')
        ||(up.i?'images/upgrades/'+encodeURIComponent(up.i):'');
      const inner=src
        ? `<img src="${src}" alt=""
             onerror="this.parentNode.classList.add('pu-upgfallback');this.remove()">`
        : '';
      return `<div class="pu-upgcard${src?'':' pu-upgfallback'}">${inner}`+
             `<span class="pu-upgname">${escHtml(up.n)}${cost}</span></div>`;
    }).join('');

    const ttaCost=(r,fallback)=>r&&r.c!==undefined?r.c:(fallback||0);
    const upgCost=up=>ttaCost(ttaUpgradeOf(up),up.c);
    const baseCost=ttaCost(ttaUnitFor(u),u.cost);
    const upgSum=upgCards.reduce((n,up)=>n+upgCost(up),0);
    const each=baseCost+upgSum;
    const costLine=each
      ? `<span class="pu-cost"><strong>${escHtml(each)}</strong> pts`+
        `${u.count>1?' each':''}`+
        `<span class="pu-costbits"> (${escHtml(baseCost)} base`+
        `${upgSum?` + ${escHtml(upgSum)} upg`:''})`+
        `${u.count>1?` · ${escHtml(each*u.count)} total`:''}</span></span>`
      : '';

    const title=u.title?` <span class="pu-title">${escHtml(u.title)}</span>`:'';
    const rank=u.rank?`<span class="pu-rank">${escHtml(u.rank)}</span>`:'';
    const upgNames=(u.upgrades&&u.upgrades.length)
      ? `<span class="pu-upg">Upgrades: ${escHtml(u.upgrades.join(', '))}</span>` : '';
    // Rank on the left, upgrades right-justified on the same line.
    const rankLine=(rank||upgNames)?`<div class="pu-rankrow">${rank}${upgNames}</div>`:'';

    // Per-weapon expected hits, plus this unit's own save chance.
    // Surge charts include upgrade-granted surges (Full Beskar Armor, ...).
    const surges=effectiveSurges(u);
    const save=saveChance(u.dd,surges.ds);
    const wpnRows=(u.weapons||[]).filter(w=>w.n!=='Unarmed').map(w=>{
      const st=poolStats(w.d||{},critValue(w.k),surges.hs);
      const kw=(w.k||[]).join(', ');
      const rg=w.rg&&w.rg.length
        ? (w.rg.length>1?`${w.rg[0]}-${w.rg[w.rg.length-1]}`:String(w.rg[0])) : '';
      return `<tr>
        <td class="pw-n">${escHtml(w.n)}${rg?` <span class="pw-rg">R${escHtml(rg)}</span>`:''}
          ${kw?`<span class="pw-kw">${escHtml(kw)}</span>`:''}</td>
        <td class="pw-d">${escHtml(fmtPool(w.d||{}))}</td>
        <td class="pw-h"><strong>${st.total.toFixed(2)}</strong>
          <span class="pw-c">(${st.crits.toFixed(2)} crit)</span></td>
      </tr>`;
    }).join('');
    // Full-unit pools, one per range. Each miniature adds ONE weapon to a
    // pool: the best it has that reaches. A miniature added by an upgrade
    // ("Add 1 Sonic Charge Saboteur miniature") also carries every weapon on
    // the unit card, so 4 Scouts + a Saboteur throw 5x EC-17 at range 2 and
    // 4x EC-17 + the Sonic Charge at range 1.
    let totalRow='';
    const dbu=dbUnitFor(u);
    // Fresh from UNIT_DB so data/unit_corrections.json reaches saved lists.
    const mc=(dbu||{}).mc||u.mc||1;
    const upgWpnNames=new Set((u.upgradeCards||[]).flatMap(c=>(c.w||[]).map(w=>w.n)));
    const unitWpns=(dbu?(dbu.w||[]):(u.weapons||[]).filter(w=>!upgWpnNames.has(w.n)))
      .map(w=>({...w,unitWpn:true}));
    // Each miniature: {ws: every weapon it carries, own: its card's weapons,
    // side: Sidearm attack types}. "Sidearm: X" means that miniature may use
    // ONLY its card's weapon for X -- Fifth Brother (Sidearm: Melee, Ranged)
    // swings his lightsaber in melee and, since it is melee-only, adds
    // nothing at all to a ranged pool.
    const minis=[];
    for(let i=0;i<mc;i++) minis.push({ws:unitWpns, own:[], side:null});
    // Weapons on an upgrade that adds no miniature of its own (armaments)
    // can be used by EVERY miniature, unless the card limits it ("1 miniature
    // in this unit may use the weapon below" -- Flame Projector). A Grenades
    // card is always used by 1 miniature only: 6 Fire Support with Jetpack
    // Rockets throw 4 black dice for the rockets, not 24. Each such card goes
    // to a different miniature, since one miniature adds one weapon per attack. A Reconfigure card (E-11D Focused Fire / Grenade Launcher)
    // has one weapon per side, and the whole unit is on one side at a time:
    // each side is a "mode", and each range uses the mode that hits hardest.
    const everyMini=[], oneMini=[], modeSets=[];
    for(const up of (u.upgradeCards||[])){
      const own=(up.w||[]).map(w=>({...w,assault:kwNumber(w.k,'Assault')}));
      if(!own.length) continue;
      const tn=(ttaUpgradeOf(up)||{}).tn;
      const ocr=upgradeText(up.n,up.c||0,tn);
      const dbUp=findDbUpgrade(up.n,up.c||0,tn);
      const reconf=own.length>1&&(/reconfigure/i.test((ocr&&ocr.t)||'')||
        ((dbUp&&dbUp.k)||[]).some(k=>/^reconfigure$/i.test(k)));
      if(reconf){
        const set=modeSets.length;
        own.forEach((w,i)=>{ w.mode=[set,i]; });
        modeSets.push(own.length);
      }
      // No card text read at all: assume it adds its own miniature, as most
      // weapon-bearing upgrades do.
      const added=ocr?(ocr.m||0):1;
      const side=sidearmOf(ocr);
      if(added) for(let i=0;i<added;i++) minis.push({ws:[...unitWpns,...own], own, side});
      else if(isGrenadeCard(up.n,dbUp)||
              /\b(1|one) miniature in this unit may use/i.test((ocr&&ocr.t)||'')) oneMini.push(own);
      else everyMini.push(...own);
    }
    minis.forEach((m,i)=>{
      // Card j goes to miniature j (wrapping round if cards outnumber minis).
      const mine=oneMini.filter((_,j)=>j%minis.length===i).flat();
      const extra=[...everyMini,...mine];
      if(extra.length) minis[i]={...m, ws:[...m.ws,...extra]};
    });
    const usable=(m,r)=>m.side&&(r===0?m.side.melee:m.side.ranged)?m.own:m.ws;
    // Every combination of Reconfigure sides (almost always 1 card, 2 sides).
    const scenarios=modeSets.reduce((acc,n)=>acc.flatMap(a=>
      Array.from({length:n},(_,i)=>[...a,i])),[[]]);
    const inMode=(w,sc)=>!w.mode||sc[w.mode[0]]===w.mode[1];

    const dice=d=>({r:(d&&d.r)||0,b:(d&&d.b)||0,w:(d&&d.w)||0});
    const reaches=(w,r)=>w.rg&&w.rg.length&&r>=Math.min(...w.rg)&&r<=Math.max(...w.rg);
    const hs=surges.hs;
    const alone=w=>poolStats(dice(w.d),critValue(w.k),hs).total;
    // Assault X upgrades X dice of each weapon when the defender is within
    // range 1. It applies to every miniature's copy of a unit-card weapon; an
    // upgrade's own weapon only when it lists Assault itself (Proton Charge
    // does, Sonic Charge only grants it to the other weapons).
    const assault=kwNumber(u.kws,'Assault')||
      Math.max(0,...minis.flatMap(m=>m.ws).map(w=>w.assault||0));
    const count=list=>{
      const c={}; list.forEach(n=>{ c[n]=(c[n]||0)+1; });
      return Object.entries(c).map(([n,k])=>k>1?`${k}× ${n}`:n).join(', ');
    };
    // The unit's pool at range r (0 = melee) with Reconfigure sides `sc`:
    // each miniature adds its best weapon that reaches.
    const poolAt=(r,sc)=>{
      const picks=minis.map(m=>{
        const ok=usable(m,r).filter(w=>inMode(w,sc)&&reaches(w,r)&&
          Object.values(dice(w.d)).some(Boolean));
        // Ties go to the longer reach, so neighbouring ranges pick the same
        // weapon and merge into one row.
        const score=w=>alone(w)+Math.max(...w.rg)*1e-6;
        return ok.length?ok.reduce((a,b)=>score(b)>score(a)?b:a):null;
      }).filter(Boolean);
      if(!picks.length) return null;
      const upg=r===1&&assault
        ? picks.map(w=>({w, x:w.unitWpn&&w.rg&&Math.max(...w.rg)>0?assault:(w.assault||0)}))
        : picks.map(w=>({w, x:0}));
      const pool=upg.reduce((a,{w,x})=>{
        const d=x?upgradeDice(dice(w.d),x):dice(w.d);
        return {r:a.r+d.r,b:a.b+d.b,w:a.w+d.w};
      },{r:0,b:0,w:0});
      const crit=Math.max(0,...picks.map(w=>critValue(w.k)));
      const upgraded=upg.filter(x=>x.x);
      // Melee is range 0, not range 1, and Assault only upgrades Ranged
      // weapons (Sonic Charge: "other Ranged weapons ... gain Assault 1"), so
      // Unarmed stays black in melee. Settled with Martin 2026-09-27; the
      // sheet says so on the melee row so it isn't re-argued.
      const note=upgraded.length
        ? `Assault ${assault}: upgrade ${assault} die on each: ${count(upgraded.map(x=>x.w.n))}`
        : (r===0&&assault
          ? `Assault ${assault} upgrades Ranged weapons only, so melee dice are not upgraded`
          : '');
      return {r, pool, crit, st:poolStats(pool,crit,hs), note,
              parts:count(picks.map(w=>w.n)),
              sig:picks.map(w=>w.n).sort().join('|')+'#'+fmtPool(pool)+'#'+note};
    };
    // The best attack at each range: melee, 1, 2, ... out to the unit's
    // longest weapon, taking whichever Reconfigure side hits hardest there.
    const band=r=>scenarios.map(sc=>poolAt(r,sc)).filter(Boolean)
      .reduce((a,b)=>!a||b.st.total>a.st.total?b:a,null);
    const row=(label,b)=>`<tr class="pw-total">
      <td class="pw-n"><strong>Full unit at ${label}</strong>
        <span class="pw-kw">${escHtml(b.parts)}${b.crit?`, Critical ${b.crit}`:''}</span>
        ${b.note?`<span class="pw-kw">${escHtml(b.note)}</span>`:''}</td>
      <td class="pw-d">${escHtml(fmtPool(b.pool))}</td>
      <td class="pw-h"><strong>${b.st.total.toFixed(2)}</strong>
        <span class="pw-c">(${b.st.crits.toFixed(2)} crit)</span></td></tr>`;

    const maxR=Math.max(0,...minis.flatMap(m=>m.ws).map(w=>w.rg&&w.rg.length?Math.max(...w.rg):0));
    // One row per run of consecutive ranges that throw the same pool, so the
    // table never repeats itself: "melee–range 1", "range 2–3", "range 4".
    const runs=[];
    for(let r=0;r<=maxR;r++){
      const b=band(r);
      if(!b) continue;
      const last=runs[runs.length-1];
      if(last&&last.b.sig===b.sig&&last.to===r-1) last.to=r;
      else runs.push({from:r,to:r,b});
    }
    const span=x=>x.from===x.to?(x.from===0?'melee':`range ${x.from}`)
      :(x.from===0?`melee–range ${x.to}`:`range ${x.from}–${x.to}`);
    totalRow=runs.map(x=>row(span(x),x.b)).join('');
    const wpnBlock=wpnRows
      ? `<table class="pw-table"><thead><tr>
           <th>Weapon</th><th>Dice</th><th>Avg hits</th></tr></thead>
         <tbody>${wpnRows}${totalRow}</tbody></table>` : '';
    const saveLine=save!==null
      ? `<div class="pu-save">Save vs 1 hit: <strong>${Math.round(save*100)}%</strong>
         <span class="pu-savebits">(${u.dd==='r'?'red':'white'} defence${
           surges.ds==='b'?' + surge':''}${
           surges.from.length?' from '+escHtml(surges.from.join(', ')):''})</span></div>` : '';

    return `<tr class="pu-row">
      <td class="pu-img">
        ${img}
        ${upgThumbs?`<div class="pu-upgrow">${upgThumbs}</div>`:''}
      </td>
      <td class="pu-cell">
        <div class="pu-name"><span>${u.count>1?escHtml(u.count)+'× ':''}${escHtml(u.name)}${title}</span>${costLine}</div>
        ${rankLine}
        ${saveLine}
        ${wpnBlock}
        ${kwBlock||'<ul class="pu-kwlist"><li class="pu-none">No keywords</li></ul>'}
      </td></tr>`;
  }).join('');

  // Keywords added by hand in the Edit tab don't belong to any unit — list them
  // separately rather than dropping them silently.
  const extra=(list.keywords||[]).map(kwParse)
    .filter(e=>!covered.some(g=>kwSame(g,e)))
    .map(e=>({...e,label:''}))
    .sort((a,b)=>kwDisplay(a).localeCompare(kwDisplay(b)));
  if(extra.length){
    rows+=`<tr class="pu-row">
      <td class="pu-img"><div class="pu-noimg">+</div></td>
      <td class="pu-cell">
        <div class="pu-name">Additional keywords</div>
        <ul class="pu-kwlist">${extra.map(kwItem).join('')}</ul>
      </td></tr>`;
  }

  const faction=(list.faction||'').toUpperCase();
  const pts=list.points?` · ${list.points} pts`:'';
  const totalMinis=units.reduce((n,u)=>n+(u.count||1),0);

  // Battle deck from a Tabletop Admiral JSON import, after the last unit.
  const bd=list.battlefieldDeck;
  const bdCol=(head,cards)=>`<div class="pb-col"><div class="pu-kwhead">${head}</div>`+
    `<ul class="pu-kwlist">${cards.length?cards.map(c=>`<li>${escHtml(c)}</li>`).join('')
      :'<li class="pu-none">None</li>'}</ul></div>`;
  const deckBlock=bd
    ? `<div class="pb-deck">
        <div class="pu-name">Battlefield deck${bd.scenario
          ?` <span class="pu-title">${escHtml(bd.scenario.charAt(0).toUpperCase()+bd.scenario.slice(1))}</span>`:''}</div>
        <div class="pb-cols">${bdCol('Objective',bd.objective||[])}${
          bdCol('Deployment',bd.deployment||[])}${bdCol('Conditions',bd.conditions||[])}</div>
      </div>` : '';

  const pane=document.getElementById('print-keywords');
  pane.innerHTML=`
    <div class="pk-header pk-header-row">
      <h1>${escHtml(list.name)}</h1>
      <p class="pk-meta">${faction}${pts} · ${totalMinis} units · By unit</p>
    </div>
    <table class="pu-table"><tbody>${rows}</tbody></table>
    ${printCommandBlock(list)}
    ${deckBlock}
    <p class="pk-footer">SW Legion Keywords App: ${new Date().toLocaleDateString()}</p>`;
  whenImagesReady(pane).then(()=>window.print());
}

// ─── PLAY VIEW ───────────────────────────────────────────────────────────────
// The print-by-unit sheet as a live page: every unit's card, upgrade cards and
// keywords, with state you can mark. Not a turn tracker -- it only remembers
// which units are dead, which cards are used up, and the command card in play.
//
// State is per list and per device, kept out of the list records (like
// swlegion_list_opened) so tapping during a game doesn't trigger a cloud sync:
//   swlegion_play = {listId: {dead:{unitKey:1}, used:{cardKey:1},
//                             cmds:[names], cmdUsed:{name:1}, cmd:name}}
// unitKey is "<index in list.units>-<copy>", so each copy of a 3x unit is its own.
let _pvListId=null;
let _pvKws=[];    // keyword groups behind the chips on screen, by data-kw
let _pvCosts={};  // unitKey -> points

function _pvAll(){
  try{ return JSON.parse(localStorage.getItem('swlegion_play')||'{}')||{}; }
  catch(e){ return {}; }
}
function pvState(listId){
  const st=_pvAll()[listId]||{};
  return {dead:{}, used:{}, cmds:[], cmdUsed:{}, cmd:'', ...st};
}
function pvSave(listId, st){
  const all=_pvAll();
  if(st) all[listId]=st; else delete all[listId];
  try{ localStorage.setItem('swlegion_play',JSON.stringify(all)); }catch(e){}
}
function pvInProgress(listId){
  const st=pvState(listId);
  return !!(st.cmd||[st.dead,st.used,st.cmdUsed].some(o=>Object.keys(o).length));
}

function openPlay(listId){
  if(!getListById(listId)) return;
  _pvListId=listId;
  _markListOpened(listId);
  showScreen('play-screen');
  document.getElementById('play-screen').scrollTop=0;
}

function savedUpgradeCost(up){
  const t=ttaUpgradeOf(up);
  return t&&t.c!==undefined?t.c:(up.c||0);
}
// Points one copy of a saved unit is worth: unit card + its upgrades, at
// current Tabletop Admiral points (the same sum the by-unit sheet prints).
function savedUnitCost(u, upgCards){
  const t=ttaUnitFor(u);
  return (t&&t.c!==undefined?t.c:(u.cost||0))
    +upgCards.reduce((n,up)=>n+savedUpgradeCost(up),0);
}

// A keyword chip that opens the popover.
function _pvChip(g){
  return `<button type="button" class="kw-tag ld-kw ld-kw-${escHtml(g.card&&g.card.type||'')}`+
    `${g.card?'':' nocard'}" data-kw="${_pvKws.push(g)-1}">${escHtml(kwDisplay(g))}</button>`;
}

function renderPlay(){
  const list=getListById(_pvListId);
  if(!list){ showScreen('lists-screen'); return; }
  const st=pvState(list.id);
  _pvKws=[]; _pvCosts={};
  document.getElementById('pv-name').textContent=list.name;

  // Keywords taken off the list in the Edit tab stay off here too.
  const active=(list.keywords&&list.keywords.length)?list.keywords.map(kwParse):null;
  const all=list.units||[];
  const html=sortUnitsByRank(all).map(u=>{
    const upgCards=u.upgradeCards&&u.upgradeCards.length
      ? u.upgradeCards : (u.upgrades||[]).map(n=>({n,c:0,i:''}));
    const removed=new Set(active?(u.kws||[]).map(kwParse)
      .filter(e=>!active.some(a=>kwSame(a,e))).map(e=>e.key):[]);
    const srcs=unitKeywordSources(u,removed);
    const kwRow=(lbl,gs)=>gs.length
      ? `<div class="ld-kwrow"><span class="ld-kwlbl">${lbl}</span>${gs.map(_pvChip).join('')}</div>` : '';
    const kws=kwRow('Unit',srcs.unit)+kwRow('Upgrades',srcs.upgrades);
    const art=savedUnitArt(u);
    const cost=savedUnitCost(u,upgCards);
    const copies=u.count||1;
    return Array.from({length:copies},(_,i)=>{
      const key=all.indexOf(u)+'-'+i;
      _pvCosts[key]=cost;
      const dead=!!st.dead[key];
      const label=u.name+(copies>1?' #'+(i+1):'');
      const upgs=upgCards.map((up,j)=>_pvUpgrade(up,`${key}-${j}`,st)).join('');
      return `<section class="pv-unit${dead?' dead':''}" data-unit="${key}" data-rank="${rankIndex(u.rank)}">
        <div class="pv-head">
          <span class="pv-uname">${escHtml(label)}</span>
          ${u.title?`<span class="ld-unit-title">${escHtml(u.title)}</span>`:''}
          ${u.rank?`<span class="ld-rank">${escHtml(u.rank)}</span>`:''}
          <span class="pv-cost">${cost} pts</span>
          <button type="button" class="pv-dead-btn" aria-label="Mark ${escHtml(label)} dead" aria-pressed="${dead}"
            onclick="pvToggleDead('${key}')">${dead?'Undo':'&#10005; Dead'}</button>
        </div>
        <div class="pv-body">
          <div class="pv-card">${art
            ? `<img src="${art}" alt="${escHtml(u.name)} card" onclick="openImgViewer(this.src,this.alt)"
                 onerror="this.parentNode.classList.add('noart');this.remove()">`:''}
            <span class="pv-artname">${escHtml(u.name)}</span></div>
          <div class="pv-info">
            ${kws||'<div class="ld-kwrow"><span class="ld-kwlbl">No keywords</span></div>'}
          </div>
          ${upgs?`<div class="pv-upgs" style="--n:${Math.min(6,Math.max(4,upgCards.length))}">${upgs}</div>`:''}
        </div>
      </section>`;
    }).join('');
  }).join('');
  document.getElementById('pv-units').innerHTML=html
    ||`<div class="lists-empty">This list was saved before unit details were kept.
        Re-import it to play with it here.</div>`;
  document.getElementById('pv-jump').innerHTML=PV_RANKS.map(([label,icon],r)=>
    all.some(u=>rankIndex(u.rank)===r)
      ? `<button type="button" onclick="pvJump(${r})"><i class="lgi" aria-hidden="true">${icon}</i>${label}</button>` : '').join('');
  renderPlayScore();
  renderPlayCommands();
}

// Jump buttons in the title bar, by rankIndex(), with each rank's card symbol.
const PV_RANKS=[['Commander','5'],['Operative','b'],['Corps','6'],['Special','7'],['Support','8'],['Heavy','9']];
function pvJump(rank){
  const scr=document.getElementById('play-screen');
  const el=scr.querySelector(`.pv-unit[data-rank="${rank}"]`);
  if(!el) return;
  // Land just below the sticky title bar.
  // On a narrow screen an open command panel is stuck below the bar as well.
  const wrap=document.getElementById('pv-wrap'), side=document.getElementById('pv-side');
  const bar=scr.querySelector('.pv-bar').getBoundingClientRect().bottom;
  const stacked=wrap.classList.contains('cmd-open')&&getComputedStyle(wrap).display==='flex';
  const top=scr.scrollTop+el.getBoundingClientRect().top-bar-(stacked?side.offsetHeight:0)-8;
  scr.scrollTo({top, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}

// One upgrade card. Tapping the art enlarges it; only the Expend button (on
// cards printed with the expend icon) crosses it off.
function _pvCanExpend(up){
  const tta=ttaUpgradeOf(up);
  return !!(tta&&tta.a&&EXPEND_UPGRADES[tta.a]);
}
function _pvUpgrade(up, key, st){
  const src=savedUpgradeArt(up);
  const cost=savedUpgradeCost(up);
  const expend=_pvCanExpend(up);
  const used=expend&&!!st.used[key];
  return `<div class="pv-upg${expend?' expend':''}${used?' used':''}" data-upg="${key}">
    <div class="pv-upg-art${src?'':' noart'}">
      ${src?`<img src="${src}" alt="${escHtml(up.n)} card" onclick="openImgViewer(this.src,this.alt)"
        onerror="this.parentNode.classList.add('noart');this.remove()">`:''}
      <span class="pv-artname">${escHtml(up.n)}</span></div>
    <div class="pv-upg-cap"><span>${escHtml(up.n)}${cost?` <em>${cost}</em>`:''}</span></div>
    ${expend?`<button type="button" class="pv-expend" aria-pressed="${used}" aria-label="Expend ${escHtml(up.n)}"
      onclick="pvToggleUsed('${key}')">${_pvExpendLabel(used)}</button>`:''}
  </div>`;
}
function _pvExpendLabel(used){ return used?'Undo':'&#10005; Expend'; }

function _pvFlip(map, key){ if(map[key]) delete map[key]; else map[key]=1; return !!map[key]; }

function pvToggleDead(key){
  const st=pvState(_pvListId), dead=_pvFlip(st.dead,key);
  pvSave(_pvListId,st);
  const el=document.querySelector(`#pv-units [data-unit="${key}"]`);
  el.classList.toggle('dead',dead);
  const btn=el.querySelector('.pv-dead-btn');
  btn.innerHTML=dead?'Undo':'&#10005; Dead';
  btn.setAttribute('aria-pressed',dead);
  renderPlayScore();
}
function pvToggleUsed(key){
  const st=pvState(_pvListId), used=_pvFlip(st.used,key);
  pvSave(_pvListId,st);
  const el=document.querySelector(`#pv-units [data-upg="${key}"]`);
  el.classList.toggle('used',used);
  const btn=el.querySelector('.pv-expend');
  btn.innerHTML=_pvExpendLabel(used);
  btn.setAttribute('aria-pressed',used);
}
function renderPlayScore(){
  const st=pvState(_pvListId), keys=Object.keys(_pvCosts);
  const sum=ks=>ks.reduce((n,k)=>n+_pvCosts[k],0);
  const dead=keys.filter(k=>st.dead[k]);
  document.getElementById('pv-kp').textContent=sum(dead);
  document.getElementById('pv-alive').textContent=`${keys.length-dead.length}/${keys.length}`;
}
function pvReset(){
  if(!confirm('Start a new game? This clears the dead units, crossed-off cards and the command card in play.')) return;
  // The command hand is part of the list, not of one game, so it stays.
  const {cmds,cmdOpen}=pvState(_pvListId);
  pvSave(_pvListId,{cmds,cmdOpen});
  renderPlay();
}

// Keywords a command card's text hands out ("gains BARRAGE and Relentless").
// The text has no markup, so look for the names of keywords that units and
// upgrades carry. Rules text capitalises a keyword (OCR often leaves it in
// caps) while everyday uses ("unit leader") stay lower case, unless a value
// follows ("immobilize 1").
// Never a keyword on a command card: tokens, wounds, "Mercenary unit", ...
const _CMD_KW_NOT=/^(dodge|wound|cover|surge token|smoke tokens|mercenary|target|block|direct|equip|leader|ready|shields|transport|small)$/i;
// Only with their value: "Super Tactical Command Droid", "Treat this card as".
const _CMD_KW_VALUE=/^(tactical|treat|immobilize|poison)$/i;
const _CMD_KW_PARAM=/^(teamwork|arm|detonate|coordinate|guardian|cache|immune|independent)$/i;
let _cmdKwRe=null;
function _cmdKwNames(){
  const raws=[...Object.values(TTA_KEYWORDS),
    ...[...Object.values(UNIT_DB),...Object.values(UPGRADE_DB)].flatMap(u=>u.k||[])];
  const names=new Set(raws.map(kwParse).filter(e=>e.card)
    .map(e=>e.base.replace(/[^\w' -]/g,'').replace(/ \d+$/,'').trim()));
  // Longest first, so "Death From Above" wins over anything inside it.
  return [...names].filter(n=>n.length>2&&!_CMD_KW_NOT.test(n)).sort((a,b)=>b.length-a.length);
}
function commandKeywords(c){
  if(!_cmdKwRe) _cmdKwRe=new RegExp('(?<![A-Za-z])('+
    _cmdKwNames().map(n=>n.replace(/[ -]+/g,'[ -]*')).join('|')+')(?![a-z])(?:\\s*(\\d+))?','gi');
  // The card's own name can hold one: Overwhelming Barrage names its weapon.
  const text=String(c&&c.d||'').split(c&&c.n||'\n').join(' '), found=[];
  const title=w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase();
  _cmdKwRe.lastIndex=0;
  for(let m;(m=_cmdKwRe.exec(text));){
    const [all,kw,val]=m, rest=text.slice(m.index+all.length);
    if(!/^[A-Z]/.test(kw)&&!val) continue;
    if(/^\s+tokens?\b/i.test(rest)) continue;
    // One card only resolves by its full name, "Detonate X (Charge Type)".
    let e0=kwParse(kw);
    if(!e0.card) e0=kwParse(kw+' X');
    if(!e0.card||(_CMD_KW_VALUE.test(e0.base)&&!val)) continue;
    let raw=e0.base+(val?' '+val:'');
    const p=_CMD_KW_PARAM.test(e0.base)&&/^:\s*((?:[A-Z][\w-]+\s*)+(?:\d+)?)/.exec(rest);
    if(p){
      const words=p[1].trim().split(/\s+/);
      if(words.join('').length>2) raw+=': '+words.map(title).join(' ');
      _cmdKwRe.lastIndex=m.index+all.length+p[0].length;
    }
    const e=kwParse(raw);
    e.card=e.card||e0.card;
    if(!found.some(f=>f.key===e.key)) found.push({...e,label:''});
  }
  return found;
}
// Tabletop Admiral has filler ("asdf") for some cards' text.
function commandTextMissing(c){ return String(c&&c.d||'').trim().length<25; }

// ── Command cards ──
// The panel stays out of the way until the title bar's Command button opens it;
// whether it is open is remembered with the game.
function pvToggleCmd(open){
  const st=pvState(_pvListId);
  st.cmdOpen=open===undefined?!st.cmdOpen:open;
  pvSave(_pvListId,st);
  closeKwPop();
  _pvShowCmd(st.cmdOpen);
}
function _pvShowCmd(open){
  document.getElementById('pv-wrap').classList.toggle('cmd-open',!!open);
  const btn=document.getElementById('pv-cmd-btn');
  btn.classList.toggle('active',!!open);
  btn.setAttribute('aria-expanded',!!open);
  _pvBarHeight();
}
// The title bar's height, so the panel can sit right under it on narrow screens.
function _pvBarHeight(){
  const scr=document.getElementById('play-screen');
  scr.style.setProperty('--pv-bar-h',scr.querySelector('.pv-bar').offsetHeight+'px');
}
addEventListener('resize',_pvBarHeight);
// The hand is the list's own command cards (Tabletop Admiral JSON imports have
// them) plus any picked here, since list links don't carry them.
function _cmdKey(s){ return String(s||'').toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ').trim(); }
function findCommand(name){ return COMMANDS.find(c=>_cmdKey(c.n)===_cmdKey(name))||null; }
function pvHand(list, st){
  const seen=new Set();
  return [...(list.commandCards||[]),...st.cmds].map(String)
    .filter(n=>{ const k=_cmdKey(n); return !seen.has(k)&&seen.add(k); })
    .map(n=>({n,c:findCommand(n)}))
    .sort((a,b)=>((a.c&&a.c.p)||0)-((b.c&&b.c.p)||0)||a.n.localeCompare(b.n));
}
function _cmdImg(c, attrs){
  return c&&c.i?`<img src="images/commands/${encodeURIComponent(c.i)}" ${attrs||'alt=""'}
    onerror="this.parentNode.classList.add('noart');this.remove()">`:'';
}
function renderPlayCommands(){
  const list=getListById(_pvListId), st=pvState(_pvListId);
  const hand=pvHand(list,st);
  const cur=hand.find(h=>h.n===st.cmd);
  _pvShowCmd(st.cmdOpen);
  document.getElementById('pv-cmd-now').innerHTML=cur
    ? `<div class="pv-cmd-big${cur.c&&cur.c.i?'':' noart'}">${_cmdImg(cur.c,
        `alt="${escHtml(cur.n)}" onclick="openImgViewer(this.src,this.alt)"`)}
        <span class="pv-artname">${escHtml(cur.n)}</span></div>`
    : `<div class="pv-cmd-none">${hand.length?'Tap a card below to put it in play.'
        :'Add your command cards to pick one.'}</div>`;
  const kws=cur?commandKeywords(cur.c):[];
  document.getElementById('pv-cmd-kws').innerHTML=kws.length
    ? `<div class="ld-kwrow"><span class="ld-kwlbl">Keywords</span>${kws.map(_pvChip).join('')}</div>`
    : cur&&commandTextMissing(cur.c)
      ? '<p class="pv-cmd-nokw">Keywords aren&rsquo;t available for this card yet. Tap the card to read it.</p>' : '';
  document.getElementById('pv-cmd-hand').innerHTML=hand.map((h,i)=>{
    const used=!!st.cmdUsed[h.n], on=h.n===st.cmd;
    return `<div class="pv-hand${used?' used':''}${on?' on':''}">
      <button type="button" class="pv-hand-card${h.c&&h.c.i?'':' noart'}" aria-pressed="${on}"
        title="${escHtml(h.n)}" onclick="pvPlayCmd(${i})">${_cmdImg(h.c)}
        <span class="pv-artname">${escHtml(h.n)}</span></button>
      <button type="button" class="pv-hand-x" aria-pressed="${used}" title="Cross off"
        aria-label="Cross off ${escHtml(h.n)}" onclick="pvUseCmd(${i})">&#10005;</button>
    </div>`;
  }).join('');
}
function _pvHandName(i){
  return pvHand(getListById(_pvListId),pvState(_pvListId))[i].n;
}
// Tap a card to put it in play; tap it again to clear it.
function pvPlayCmd(i){
  const st=pvState(_pvListId), n=_pvHandName(i);
  st.cmd=st.cmd===n?'':n;
  pvSave(_pvListId,st); renderPlayCommands();
}
function pvUseCmd(i){
  const st=pvState(_pvListId);
  _pvFlip(st.cmdUsed,_pvHandName(i));
  pvSave(_pvListId,st); renderPlayCommands();
}

function openCmdPicker(){
  document.getElementById('pv-pick-q').value='';
  renderCmdPicker();
  document.getElementById('pv-pick-bg').classList.add('on');
}
function closeCmdPicker(e){
  if(e&&e.target.id!=='pv-pick-bg') return;
  document.getElementById('pv-pick-bg').classList.remove('on');
}
// Without a search: the cards this list can take (generic, its faction's, its
// commanders'). A search looks through every command card.
function renderCmdPicker(){
  const list=getListById(_pvListId), st=pvState(_pvListId);
  const q=_cmdKey(document.getElementById('pv-pick-q').value);
  const names=new Set((list.units||[]).map(u=>_cmdKey(u.name)));
  // Tabletop Admiral files the Mandalorian units under Mercenary, while their
  // command cards say Mandalorians.
  const side=f=>_normFaction(f).replace('mandalorian','mercenary');
  const fits=c=>c.c?c.c.split('/').some(p=>names.has(_cmdKey(p)))
    :(!c.f||side(c.f)===side(list.faction));
  const fromList=new Set((list.commandCards||[]).map(_cmdKey));
  const added=new Set(st.cmds.map(_cmdKey));
  const rank=c=>c.c?0:c.f?1:2;   // commanders' own, faction, generic
  const hits=COMMANDS.filter(c=>q?_cmdKey(c.n+' '+(c.c||'')).includes(q):fits(c))
    .sort((a,b)=>rank(a)-rank(b)||(a.p||0)-(b.p||0)||a.n.localeCompare(b.n));
  document.getElementById('pv-pick-grid').innerHTML=hits.map(c=>{
    const k=_cmdKey(c.n), own=fromList.has(k), on=own||added.has(k);
    return `<button type="button" class="cmd-card pv-pick${on?' on':''}" aria-pressed="${on}"${own?' disabled':''}
        onclick="pvPickCmd(${COMMANDS.indexOf(c)})">
      <div class="cmd-thumb">${c.i?`<img loading="lazy" src="images/commands/${encodeURIComponent(c.i)}" alt="">`:''}
        <span class="cmd-pip">${c.p?'●'.repeat(c.p):'—'}</span></div>
      <div class="cmd-lbl"><div class="cmd-name">${escHtml(c.n)}</div>
        <div class="cmd-sub">${own?'In your list':on?'In your hand':escHtml(c.c||CMD_FACTION_LABELS[c.f||'']||'Generic')}</div></div>
    </button>`;
  }).join('')||'<div class="cat-count">No command cards match.</div>';
}
function pvPickCmd(idx){
  const n=COMMANDS[idx].n, st=pvState(_pvListId);
  if(st.cmds.includes(n)){
    st.cmds=st.cmds.filter(x=>x!==n);
    delete st.cmdUsed[n];
    if(st.cmd===n) st.cmd='';
  } else st.cmds.push(n);
  pvSave(_pvListId,st);
  renderCmdPicker(); renderPlayCommands();
}

// ── Keyword popover ──
// Hover (or tap) a chip for our summary; its button opens the official rule.
let _kwPop=null, _kwPopFor=null, _kwPopPinned=false, _kwPopTimer=null;
function closeKwPop(){
  clearTimeout(_kwPopTimer);
  if(_kwPop) _kwPop.classList.remove('on');
  _kwPopFor=null; _kwPopPinned=false;
}
function _placeKwPop(){
  const r=_kwPopFor.getBoundingClientRect(), p=_kwPop.getBoundingClientRect();
  const x=Math.min(Math.max(8,r.left),innerWidth-p.width-8);
  // Below the chip, or above it when that side has more room.
  const below=innerHeight-r.bottom-14, above=r.top-14;
  const up=p.height>below&&above>below;
  _kwPop.style.left=x+'px';
  _kwPop.style.top=Math.max(8,Math.min(up?r.top-6-p.height:r.bottom+6,innerHeight-p.height-8))+'px';
}
function openKwPop(chip){
  clearTimeout(_kwPopTimer);
  if(_kwPopFor===chip) return;
  const g=_pvKws[+chip.dataset.kw], card=g.card;
  _kwPopFor=chip; _kwPopPinned=false;
  let sum=card?(card.summary||''):'';
  if(g.value!==null) sum=sum.replace(/\bX\b/g,String(g.value));
  const rule=card?(card.definition||''):'';
  const ruleHtml=`<div class="kwp-rule">${escHtml(rule)}<div class="kwp-src">${card?escHtml(cardSource(card)):''}</div></div>`;
  _kwPop.innerHTML=`<div class="kwp-name">${escHtml(kwDisplay(g))}</div>
    ${g.label?`<div class="kwp-from">${escHtml(g.label)}</div>`:''}
    ${sum?`<div class="kwp-sum">${escHtml(sum)}</div>`:''}
    ${!rule?(sum?'':'<div class="kwp-sum">No rules text for this keyword.</div>')
      :sum?`<button type="button" class="kwp-more" aria-expanded="false">Official rule</button>`
      :ruleHtml}`;
  const more=_kwPop.querySelector('.kwp-more');
  if(more) more.onclick=e=>{
    e.stopPropagation();
    _kwPopPinned=true;   // being read: don't vanish if the mouse drifts off
    more.outerHTML=ruleHtml;
    _placeKwPop();
  };
  _kwPop.scrollTop=0;
  _kwPop.classList.add('on');
  _placeKwPop();
}
function _initKwPop(){
  _kwPop=document.createElement('div');
  _kwPop.id='kw-pop'; _kwPop.setAttribute('role','dialog'); _kwPop.setAttribute('aria-label','Keyword');
  document.body.appendChild(_kwPop);
  const scr=document.getElementById('play-screen');
  const chipOf=e=>e.target.closest&&e.target.closest('#play-screen [data-kw]');
  const leave=()=>{ clearTimeout(_kwPopTimer); if(!_kwPopPinned) _kwPopTimer=setTimeout(closeKwPop,250); };
  scr.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse') return;   // touch opens on tap, below
    const chip=chipOf(e);
    if(!chip||_kwPopPinned) return;
    clearTimeout(_kwPopTimer);
    if(chip!==_kwPopFor) _kwPopTimer=setTimeout(()=>openKwPop(chip),120);
  });
  scr.addEventListener('pointerout',e=>{ if(e.pointerType==='mouse'&&chipOf(e)) leave(); });
  _kwPop.addEventListener('pointerenter',()=>clearTimeout(_kwPopTimer));
  _kwPop.addEventListener('pointerleave',e=>{ if(e.pointerType==='mouse') leave(); });
  // Click or tap a chip pins it open; again, or anywhere else, closes it.
  scr.addEventListener('click',e=>{
    const chip=chipOf(e);
    if(!chip) return;
    if(chip===_kwPopFor&&_kwPopPinned){ closeKwPop(); return; }
    openKwPop(chip); _kwPopPinned=true;
  });
  // pointerdown, not click: Safari on iPad sends no click for a tap on plain
  // page background.
  document.addEventListener('pointerdown',e=>{
    if(_kwPopFor&&!_kwPop.contains(e.target)&&!chipOf(e)) closeKwPop();
  });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ closeKwPop(); closeCmdPicker(); } });
  // Capture, so scrolling the command panel closes it too.
  scr.addEventListener('scroll',closeKwPop,{passive:true,capture:true});
  addEventListener('resize',closeKwPop);
}
_initKwPop();

// ─── COMMAND CARD BROWSER ────────────────────────────────────────────────────
// COMMANDS is every Command Card across all factions. Roster + art come from
// LegionHQ2; rules text from Tabletop Admiral, which only covers about half of
// them -- for the rest the card image is the reference, so it's always shown.
let _cmdFaction='all', _cmdPip='all', _cmdInit=false;

const CMD_FACTION_LABELS={all:'All Factions',empire:'Empire',rebels:'Rebels',
  republic:'Republic',separatists:'Separatists',mandalorians:'Mandalorians',
  mercenary:'Mercenary','':'Generic'};

function initCommands(){
  if(_cmdInit){ renderCommands(); return; }
  _cmdInit=true;
  const factions=[...new Set(COMMANDS.map(c=>c.f||''))].sort((a,b)=>{
    if(a==='') return 1; if(b==='') return -1; return a.localeCompare(b);
  });
  const fWrap=document.getElementById('cmd-faction-filters');
  fWrap.innerHTML=['all',...factions].map((f,i)=>
    `<button class="dark-pill${i===0?' active':''}" data-f="${escHtml(f)}"
       onclick="setCmdFaction(this)">${escHtml(CMD_FACTION_LABELS[f]||f)}</button>`).join('');
  const pips=[...new Set(COMMANDS.map(c=>c.p||0))].sort((a,b)=>a-b);
  const pWrap=document.getElementById('cmd-pip-filters');
  pWrap.innerHTML=`<button class="dark-pill active" data-p="all" onclick="setCmdPip(this)">All Pips</button>`+
    pips.map(p=>`<button class="dark-pill" data-p="${p}" onclick="setCmdPip(this)">${
      p?('●'.repeat(p)):'Flaw'}</button>`).join('');
  renderCommands();
}

function setCmdFaction(btn){
  _cmdFaction=btn.dataset.f;
  [...btn.parentNode.children].forEach(b=>b.classList.toggle('active',b===btn));
  renderCommands();
}
function setCmdPip(btn){
  _cmdPip=btn.dataset.p;
  [...btn.parentNode.children].forEach(b=>b.classList.toggle('active',b===btn));
  renderCommands();
}

function commandMatches(c,q){
  if(_cmdFaction!=='all'&&(c.f||'')!==_cmdFaction) return false;
  if(_cmdPip!=='all'&&String(c.p||0)!==_cmdPip) return false;
  if(!q) return true;
  return (c.n||'').toLowerCase().includes(q)
      || (c.c||'').toLowerCase().includes(q)
      || (c.d||'').toLowerCase().includes(q);
}

function renderCommands(){
  const q=(document.getElementById('cmd-search').value||'').trim().toLowerCase();
  const list=COMMANDS.filter(c=>commandMatches(c,q));
  document.getElementById('cmd-count').textContent=
    `${list.length} card${list.length===1?'':'s'}`+
    (list.length!==COMMANDS.length?` of ${COMMANDS.length}`:'');
  document.getElementById('cmd-grid').innerHTML=list.map(c=>{
    const idx=COMMANDS.indexOf(c);
    const pip=c.p?'●'.repeat(c.p):'—';
    const img=c.i?`<img loading="lazy" src="images/commands/${encodeURIComponent(c.i)}" alt=""
                     onerror="this.style.display='none'">`:'';
    return `<div class="cmd-card" onclick="openCmdModal(${idx})">
      <div class="cmd-thumb">${img}<span class="cmd-pip">${pip}</span></div>
      <div class="cmd-lbl">
        <div class="cmd-name">${escHtml(c.n)}</div>
        <div class="cmd-sub">${escHtml(c.c||CMD_FACTION_LABELS[c.f||'']||'Generic')}</div>
      </div></div>`;
  }).join('')||'<div class="cat-count">No command cards match.</div>';
}

function openCmdModal(idx){
  const c=COMMANDS[idx];
  if(!c) return;
  document.getElementById('cmd-mod-name').textContent=c.n;
  const bits=[c.p?('●'.repeat(c.p)+` (${c.p} pip${c.p===1?'':'s'})`):'Flaw card'];
  if(c.c) bits.push(c.c);
  bits.push(CMD_FACTION_LABELS[c.f||'']||c.f);
  document.getElementById('cmd-mod-meta').textContent=bits.join(' · ');
  document.getElementById('cmd-mod-img').innerHTML=c.i
    ? `<img src="images/commands/${encodeURIComponent(c.i)}" alt=""
         onerror="this.parentNode.innerHTML='<div class=\\'cmd-noimg\\'>No card image</div>'">`
    : '<div class="cmd-noimg">No card image</div>';
  const t=document.getElementById('cmd-mod-text');
  // c.o marks text read off the card art by OCR rather than supplied by a
  // data source: it can drop inline icons and garble small-caps keywords, so
  // say so and keep the card image above it as the authority.
  t.innerHTML=c.d
    ? (c.o?'<div class="cmd-ocr-note">Read from the card image — check against the card above.</div>':'')
      +escHtml(c.d)
    : '';
  t.style.display=c.d?'':'none';
  document.getElementById('cmd-modal-bg').classList.add('on');
}
function closeCmdModal(e){
  if(e&&e.target.id!=='cmd-modal-bg') return;
  document.getElementById('cmd-modal-bg').classList.remove('on');
}

// ─── SUPABASE AUTH & CLOUD SYNC ───────────────────────────────────────────────
const SUPA_URL = 'https://ddpretixfmrvkhyllcbm.supabase.co';
const SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRkcHJldGl4Zm1ydmtoeWxsY2JtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0NDA5NTUsImV4cCI6MjA5MTAxNjk1NX0.VFSG5ybkTu2pUW4Yjw9GN8r4Vl1CQt59w4tXlJ-hwoU';
let _supa = null, _currentUser = null, _syncTimer = null, _isGuest = false;
let _authReady = false; // tracks whether initAuth completed
let _appStarted = false; // guard: prevents startApp() from running twice

function _timeout(ms, label){
  return new Promise((_,rej)=>setTimeout(()=>rej(new Error(label+' timed out after '+ms+'ms')),ms));
}

function initSupabase(){
  try{
    console.log('[AUTH] Creating Supabase client...');
    _supa = supabase.createClient(SUPA_URL, SUPA_KEY);
    console.log('[AUTH] Supabase client created OK');
  }catch(e){
    console.error('[AUTH] Supabase init FAILED:', e);
  }
}

async function initAuth(){
  console.log('[AUTH] initAuth starting...');
  initSupabase();
  if(!_supa){ console.warn('[AUTH] No client, going guest'); guestMode(); return; }

  // Single auth handler — covers both page-reload (INITIAL_SESSION) and
  // explicit sign-in (SIGNED_IN).  Supabase v2 fires INITIAL_SESSION on load,
  // NOT SIGNED_IN, so we must handle both to stay logged in across refreshes.
  async function _handleSession(event, session){
    console.log('[AUTH] onAuthStateChange:', event, session?.user?.email||'no user');
    if((event==='SIGNED_IN' || event==='INITIAL_SESSION') && session){
      if(_appStarted && _currentUser?.id === session.user.id){
        // Already running as this user (e.g. TOKEN_REFRESHED fired first); nothing to do.
        _currentUser = session.user; return;
      }
      _currentUser = session.user; _isGuest = false;
      console.log('[AUTH]', event, '— loading state...');
      await loadCloudState();
      await loadSharedContent();
      hideAuthScreen();
      startApp();
    } else if(event==='TOKEN_REFRESHED' && session){
      _currentUser = session.user; // keep user data fresh
    } else if(event==='SIGNED_OUT'){
      _currentUser = null;
      console.log('[AUTH] SIGNED_OUT');
    }
  }

  _supa.auth.onAuthStateChange(_handleSession);

  // getSession() as belt-and-suspenders: catches cases where onAuthStateChange
  // fires after a long delay (e.g. slow token refresh on first load).
  try{
    console.log('[AUTH] Calling getSession...');
    const t0 = Date.now();
    const { data, error } = await Promise.race([
      _supa.auth.getSession(),
      _timeout(8000, 'getSession')
    ]);
    console.log('[AUTH] getSession completed in', Date.now()-t0, 'ms',
      data?.session ? 'HAS SESSION ('+data.session.user.email+')' : 'no session',
      error || '');
    // Only act if the listener hasn't already started the app
    if(data?.session && !_appStarted){
      _currentUser = data.session.user; _isGuest = false;
      await loadCloudState();
      await loadSharedContent();
      hideAuthScreen();
      startApp();
    }
  }catch(e){
    console.warn('[AUTH] getSession failed/timed out:', e.message);
  }
  _authReady = true;
  console.log('[AUTH] initAuth complete, _authReady=true');
  // If neither path started the app, show sign-in screen
  if(!_appStarted) showAuthScreen();
}

function savePrefs(){
  try{ localStorage.setItem('swlegion_prefs',JSON.stringify({activeListId:activeListId,catListId:catListId})); }catch(e){}
}
function loadPrefs(){
  try{
    const p=JSON.parse(localStorage.getItem('swlegion_prefs')||'{}');
    if(p.activeListId!==undefined) activeListId=p.activeListId;
    if(p.catListId!==undefined) catListId=p.catListId;
  }catch(e){}
}
function startApp(){
  if(_appStarted){ console.log('[AUTH] startApp: already started, skipping'); return; }
  _appStarted = true;
  console.log('[AUTH] startApp, user:', _currentUser?.email||'guest');
  loadState();
  loadPrefs();
  updateListPillLabel();
  updateCatListPillLabel();
  updateCatAddRow();
  updateAccountUI();
  applyPermImgs();
  annotateAllRules();
  const aiBtn=document.getElementById('fs-ai-summary-btn');
  if(aiBtn) aiBtn.style.display=(_currentUser?.email==='martinjsleeman@gmail.com')?'':'none';
  setMode('learn');
  // Lists are the home screen.
  showScreen('lists-screen');
}

async function loadSharedContent(){
  // Fetch owner's curated definitions and summaries — shared with ALL users including guests.
  if(!_supa) return;
  try{
    const {data} = await Promise.race([
      _supa.from('owner_content').select('card_name,custom_def,custom_summary'),
      _timeout(5000,'loadSharedContent')
    ]);
    if(data && data.length){
      const map={};
      data.forEach(r=>{ map[r.card_name]=r; });
      CARDS.forEach(c=>{
        const oc=map[c.name]; if(!oc) return;
        if(oc.custom_def){
          if(!c._builtinDef) c._builtinDef=c.definition;
          c.definition=oc.custom_def; c._ownerDef=true;
        }
        if(oc.custom_summary){
          if(!c._builtinSummary) c._builtinSummary=c.summary;
          c.summary=oc.custom_summary; c._ownerSum=true;
        }
      });
      annotateAllRules();
      console.log('[CONTENT] Shared content loaded:',data.length,'card overrides');
    }
  }catch(e){ console.warn('[CONTENT] loadSharedContent failed:',e.message); }
}

async function loadCloudState(){
  if(!_supa || !_currentUser) return;
  try{
    console.log('[AUTH] loadCloudState for', _currentUser.id);
    const t0 = Date.now();
    const { data, error } = await Promise.race([
      _supa.from('user_state').select('card_states,army_lists').eq('user_id', _currentUser.id).maybeSingle(),
      _timeout(5000, 'loadCloudState')
    ]);
    console.log('[AUTH] loadCloudState completed in', Date.now()-t0, 'ms',
      data ? 'got data' : 'no data', error || '');
    // Always clear stale cache first — even if there's no cloud row yet, a new
    // user must never inherit lists or card states from whoever logged in before them
    localStorage.removeItem('swlegion_lists');
    localStorage.setItem('swlegion_data_owner', _currentUser.id);
    if(data){
      if(data.card_states && Object.keys(data.card_states).length){
        let merged = data.card_states;
        try{
          const local=JSON.parse(localStorage.getItem('swlegion_v1')||'{}');
          if(Object.keys(local).length){
            merged={...data.card_states};
            Object.keys(local).forEach(k=>{ if(local[k]?.learned && merged[k]) merged[k]={...merged[k],learned:true}; });
          }
        }catch(e){}
        localStorage.setItem('swlegion_v1', JSON.stringify(merged));
      }
      if(data.army_lists && data.army_lists.length)
        localStorage.setItem('swlegion_lists', JSON.stringify(data.army_lists));
    }
  }catch(e){ console.warn('[AUTH] Cloud load failed:', e.message); }
}

async function syncToCloud(){
  if(!_supa || !_currentUser || _isGuest) return;
  try{
    const out={};
    Object.keys(ST).forEach(n=>{ const{idx,learned,flagged,notes,pinned}=ST[n]; out[n]={idx,learned,flagged,notes:notes||'',pinned:!!pinned}; });
    console.log('[AUTH] syncToCloud starting...');
    const t0 = Date.now();
    const { error } = await Promise.race([
      _supa.from('user_state').upsert({
        user_id: _currentUser.id,
        card_states: out,
        army_lists: loadLists(),
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' }),
      _timeout(5000, 'syncToCloud')
    ]);
    console.log('[AUTH] syncToCloud completed in', Date.now()-t0, 'ms', error || 'OK');
  }catch(e){ console.warn('[AUTH] Cloud sync failed:', e.message); }
}

function scheduleSync(){
  if(!_currentUser || _isGuest) return;
  clearTimeout(_syncTimer);
  _syncTimer = setTimeout(syncToCloud, 2000);
}

// Auth screen visibility
function showAuthScreen(){
  document.getElementById('auth-screen').classList.remove('hidden');
}
function hideAuthScreen(){
  document.getElementById('auth-screen').classList.add('hidden');
}
function showAuthFromApp(){
  closeAcctDropdown();
  showAuthScreen();
}

// Auth mode tabs
let _authMode = 'login';
function setAuthMode(m){
  _authMode = m;
  document.getElementById('auth-tab-login').classList.toggle('active', m==='login');
  document.getElementById('auth-tab-signup').classList.toggle('active', m==='signup');
  document.getElementById('auth-submit').textContent = m==='login'?'Sign In':'Create Account';
  document.getElementById('auth-status').textContent = '';
  document.getElementById('auth-status').className = 'auth-status';
}
function setAuthStatus(msg, cls){
  const el = document.getElementById('auth-status');
  el.textContent = msg;
  el.className = 'auth-status ' + (cls||'');
}

// Sign in / sign up
async function authSubmit(){
  if(!_supa){ console.warn('[AUTH] No client in authSubmit'); guestMode(); return; }
  const email = document.getElementById('auth-email').value.trim();
  const pwd   = document.getElementById('auth-pwd').value;
  if(!email){ setAuthStatus('Enter your email','err'); return; }
  if(!pwd)  { setAuthStatus('Enter your password','err'); return; }
  console.log('[AUTH] authSubmit:', _authMode, email, '_authReady='+_authReady);
  const btn = document.getElementById('auth-submit');
  btn.disabled = true;
  try{
    if(_authMode === 'login'){
      setAuthStatus('Signing in…','work');
      console.log('[AUTH] calling signInWithPassword...');
      const t0 = Date.now();
      const result = await Promise.race([
        _supa.auth.signInWithPassword({ email, password: pwd }),
        _timeout(10000, 'signInWithPassword')
      ]);
      const ms = Date.now()-t0;
      console.log('[AUTH] signInWithPassword completed in', ms, 'ms');
      console.log('[AUTH] result:', JSON.stringify({error:result.error?.message, user:result.data?.user?.email}));
      btn.disabled = false;
      if(result.error){
        const msg = result.error.message.includes('Email not confirmed')
          ? 'Email not confirmed — check your inbox (or disable confirmation in Supabase dashboard)'
          : result.error.message;
        setAuthStatus(msg,'err');
      }
      // success handled by onAuthStateChange
    } else {
      if(pwd.length < 6){ btn.disabled=false; setAuthStatus('Password must be at least 6 characters','err'); return; }
      setAuthStatus('Creating account…','work');
      console.log('[AUTH] calling signUp...');
      const t0 = Date.now();
      const result = await Promise.race([
        _supa.auth.signUp({ email, password: pwd }),
        _timeout(10000, 'signUp')
      ]);
      const ms = Date.now()-t0;
      console.log('[AUTH] signUp completed in', ms, 'ms');
      console.log('[AUTH] result:', JSON.stringify({error:result.error?.message, user:result.data?.user?.email, confirmed:result.data?.user?.confirmed_at}));
      btn.disabled = false;
      if(result.error){
        setAuthStatus(result.error.message,'err');
      } else if(result.data?.user && !result.data.user.confirmed_at){
        setAuthStatus('Account created! Check your email to confirm, then sign in.','ok');
      } else {
        setAuthStatus('Signed up and logged in!','ok');
      }
    }
  }catch(e){
    btn.disabled = false;
    console.error('[AUTH] authSubmit error:', e);
    setAuthStatus(e.message||'Connection error — try again','err');
  }
}

async function authSignOut(){
  closeAcctDropdown();
  // Flush any pending sync first
  clearTimeout(_syncTimer);
  await syncToCloud();
  if(_supa) await _supa.auth.signOut();
  _currentUser = null; _isGuest = false;
  // Clear local cache
  localStorage.removeItem('swlegion_v1');
  localStorage.removeItem('swlegion_lists');
  // Reset in-memory state
  CARDS.forEach(c=>{ ST[c.name]={idx:0,learned:false,flagged:false,busy:false,notes:'',customDef:'',pinned:false}; });
  // Reset auth form
  document.getElementById('auth-email').value = '';
  document.getElementById('auth-pwd').value = '';
  setAuthStatus('','');
  showAuthScreen();
}

async function guestMode(){
  _isGuest = true; _currentUser = null;
  // Guests never see another user's data: wipe cached state a signed-in
  // account left behind. A guest's own lists and progress stay -- the sign-in
  // screen promises "Guest progress is saved locally on this device".
  if(localStorage.getItem('swlegion_data_owner')!=='guest'){
    localStorage.removeItem('swlegion_lists');
    localStorage.removeItem('swlegion_v1');
  }
  localStorage.setItem('swlegion_data_owner','guest');
  await loadSharedContent();  // guests still see owner's curated content
  hideAuthScreen();
  startApp();
}

// Account button dropdown
function toggleAcctDropdown(){
  const dd = document.getElementById('acct-dropdown');
  if(dd.classList.contains('open')){ closeAcctDropdown(); return; }
  dd.classList.add('open');
  setTimeout(()=>{ document.addEventListener('click', function _c(e){
    if(!document.getElementById('acct-dropdown-wrap').contains(e.target)){
      closeAcctDropdown(); document.removeEventListener('click',_c);
    }
  }); },0);
}
function closeAcctDropdown(){
  document.getElementById('acct-dropdown').classList.remove('open');
}
function updateAccountUI(){
  const btn   = document.getElementById('acct-btn');
  const label = document.getElementById('acct-email-label');
  const siItem = document.getElementById('acct-signin-item');
  const soItem = document.getElementById('acct-signout-item');
  const gLabel = document.getElementById('acct-guest-label');
  if(!btn) return;
  const loggedIn = !!_currentUser;
  const isOwner = (_currentUser?.email === 'martinjsleeman@gmail.com');
  const notesCol = document.getElementById('fs-notes-col');
  const editRulesBtn = document.getElementById('mod-edit');
  const editSumBtn = document.getElementById('mod-edit-summary');
  const regenSumBtn = document.getElementById('mod-regen-summary');
  if(notesCol) notesCol.style.display = '';
  if(editRulesBtn) editRulesBtn.style.display = isOwner ? '' : 'none';
  if(editSumBtn) editSumBtn.style.display = isOwner ? '' : 'none';
  if(regenSumBtn) regenSumBtn.style.display = isOwner ? '' : 'none';
  if(isOwner) loadOwnerFeedback();
  if(loggedIn){
    const email = _currentUser.email || '';
    const short = email.split('@')[0].substring(0,10);
    btn.textContent   = '\u{1F464} ' + short;
    label.textContent = email;
    siItem.style.display = 'none';
    soItem.style.display = 'block';
    gLabel.style.display = 'none';
  } else {
    btn.textContent   = '\u{1F464}';
    label.textContent = 'Guest mode';
    siItem.style.display = 'block';
    soItem.style.display = 'none';
    gLabel.style.display = 'block';
  }
}

// Boot
initAuth();
