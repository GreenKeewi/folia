"use strict";
/* =============================================================
   Folia — prototype du core loop
   Parle → transcript Lora, to-dos, formules, diagrammes,
   résumé live, tags, flashcards. 100 % local, zéro API.
   ============================================================= */

const $ = s => document.querySelector(s);
const blocksEl=$('#blocks'), interimEl=$('#interim'), canvasEl=$('#canvas'),
      emptyEl=$('#empty'), noteHead=$('#noteHead'), titleEl=$('#noteTitle'),
      metaEl=$('#noteMeta'), recentsEl=$('#recents'), searchEl=$('#search'),
      summaryEl=$('#summary'), tagsEl=$('#tags'), fcEl=$('#flashcards'),
      studySection=$('#studySection'), recordBtn=$('#recordBtn'),
      recorderEl=$('#recorder'), waveCv=$('#wave'), timerEl=$('#timer'),
      langBtn=$('#langBtn'), toastEl=$('#toast');

const LS_KEY='folia_notes_v1';
let notes=[];

let cur=null;                 // note en cours
let mode='idle';              // idle | recording | finalizing | done
let lang='fr-CA';
let recog=null, stream=null, recorder=null, audioChunks=[], audioBlob=null;
let t0=0, elapsed=0, timerInt=null, raf=null;
let analyser=null, freqData=null;
let demoAbort=false, recogGuard=false;

/* ---------- hardening : validation des notes au chargement ----------
   Le localStorage est modifiable par l'utilisateur : on ne fait jamais
   confiance à sa shape. Tout est coercé, tout champ inconnu est droppé. */
const BLOCK_TYPES=new Set(['transcript','todo','formula','step','audio']);
function sanitizeBlock(b){
  if(!b||typeof b!=='object'||!BLOCK_TYPES.has(b.type)) return null;
  const o={type:b.type};
  if(b.type==='transcript') o.text=String(b.text??'').slice(0,5000);
  else if(b.type==='todo'){ o.text=String(b.text??'').slice(0,500); o.done=!!b.done; }
  else if(b.type==='formula'){ o.formula=String(b.formula??'').slice(0,300); o.caption=String(b.caption??'').slice(0,500); }
  else if(b.type==='step') o.text=String(b.text??'').slice(0,500);
  else { if(typeof b.url==='string'&&b.url.startsWith('blob:')) o.url=b.url; else return null; }
  return o;
}
function sanitizeNote(n){
  if(!n||typeof n!=='object') return null;
  try{
    return {
      id:String(n.id??Date.now()), ts:Number(n.ts)||Date.now(),
      title:String(n.title??'').slice(0,200), duration:Number(n.duration)||0,
      words:Number(n.words)||0, summary:String(n.summary??'').slice(0,2000),
      tags:Array.isArray(n.tags)?n.tags.slice(0,8).map(t=>String(t).slice(0,40)):[],
      defs:Array.isArray(n.defs)?n.defs.slice(0,10).filter(d=>d&&typeof d==='object')
        .map(d=>({q:String(d.q??'').slice(0,300),a:String(d.a??'').slice(0,1000)})):[],
      blocks:Array.isArray(n.blocks)?n.blocks.map(sanitizeBlock).filter(Boolean).slice(0,400):[]
    };
  }catch(_){ return null; }
}
function loadNotes(){
  let raw=[];
  try{ raw=JSON.parse(localStorage.getItem(LS_KEY)||'[]'); }catch(_){ raw=[]; }
  if(!Array.isArray(raw)) return [];
  return raw.slice(0,200).map(sanitizeNote).filter(Boolean);
}

/* ---------- utilitaires ---------- */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cap=s=>s? s.charAt(0).toUpperCase()+s.slice(1):s;
function showToast(msg){ toastEl.textContent=msg; toastEl.classList.add('show');
  clearTimeout(showToast._t); showToast._t=setTimeout(()=>toastEl.classList.remove('show'),2600); }
function timeAgo(ts){
  const m=Math.floor((Date.now()-ts)/60000);
  if(m<1)return"à l'instant"; if(m<60)return`il y a ${m} min`;
  const h=Math.floor(m/60); if(h<24)return`il y a ${h} h`;
  return new Date(ts).toLocaleDateString('fr-CA',{day:'numeric',month:'short'});
}
function fmt(sec){ sec=Math.floor(sec); return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'); }
function autoscroll(){ const sc=$('#scroll'); sc.scrollTop=sc.scrollHeight; }

/* ---------- heuristiques de structuration ---------- */
const FILLERS=/^(ok|okok|alors|bon|ben|euh|hmm|donc|so|um|uh|well|anyway)\b[,\s]+/i;
const TODO_RE=/\b(il faut que|il faut|je dois|on doit|faut que|j'ai à|todo|à faire|remember to|don't forget)\b/i;
const TODO_STRIP=/^(il faut que|il faut|je dois|on doit|faut que|j'ai à|todo|à faire|remember to|don't forget)\s*(aussi|encore|également)?\s*/i;
const SEQ_RE=/^(premièrement|premier|d'abord|ensuite|puis|après ça|enfin|alors|first|then|next|secondly)\b[,\s]*/i;
const STOPWORDS=new Set(('le la les l un une des de du d au aux et ou mais donc car ne pas plus je tu il elle on nous vous ils elles ce cet cette ces son sa ses leur leurs mon ma mes ton ta tes notre votre avec sans sous sur dans par pour chez vers en y a ai es est sont était sera faut dois doit aussi alors autre affaire chose très trop tout toute tous toutes comme quand si que qui quoi dont où ici là ça cest sait fait parle dire vite lentement ok bref enfin finalement exemple genre').split(' '));

function cleanFillers(s){ let prev; do{ prev=s; s=s.replace(FILLERS,''); }while(s!==prev); return s.trim(); }
function splitSentences(t){ if(t.split) try{ return t.split(/(?<=[.!?])\s+/).filter(x=>x.trim()); }catch(e){} return [t]; }

function detectFormula(text){
  const m=/\b([a-zA-Z])\s+(?:égale|egale|equals)\s+([^,.;]+)/i.exec(text);
  if(!m) return null;
  let left=m[1], right=m[2]
    .replace(/\bdivisé par\b/gi,'÷').replace(/\bfois\b/gi,'×')
    .replace(/\bplus\b/gi,'+').replace(/\bmoins\b/gi,'−')
    .replace(/(\d)\s+([a-zA-Z])\b/g,'$1$2')
    .replace(/([a-zA-Z])\s+(\d)/g,'$1$2')
    .replace(/\s*([+×÷−])\s*/g,' $1 ')
    .replace(/\s+/g,' ').trim();
  if(!/\d/.test(right)) return null;
  return {type:'formula', formula:`${left} = ${right}`, caption:text};
}
function detectTodo(text){
  if(!TODO_RE.test(text)) return null;
  let t=text.replace(TODO_STRIP,'').replace(/[.!]$/,'').trim();
  if(t.length<3) t=text;
  return {type:'todo', text:cap(t)};
}
function detectStep(text){
  const m=SEQ_RE.exec(text);
  if(!m) return null;
  const rest=text.slice(m[0].length).replace(/[.!]$/,'').trim();
  if(rest.length<4) return null;
  return {type:'step', text:cap(rest)};
}
function detectDef(text){
  const m=/^([A-ZÀ-Ÿa-zà-ÿ][A-Za-zÀ-ÿ' -]{1,38}?)\s+(?:est|sont)\s+(.{8,})[.]?$/.exec(text.replace(/[.]$/,''));
  if(!m) return null;
  const subject=m[1].trim(), words=subject.split(/\s+/);
  if(words.length>4) return null;
  if(/^(pour|dans|sur|avec|en|parce|si|quand|mais|et|ou)\b/i.test(subject)) return null;
  return {q:`Qu'est-ce que ${subject.toLowerCase()} ?`, a:cap(text.replace(/[.]$/,''))+'.'};
}
function computeTags(sentences){
  const freq=new Map(), order=new Map();
  sentences.join(' ').toLowerCase().match(/[a-zà-ÿ-]{4,}/g)?.forEach(w=>{
    if(STOPWORDS.has(w))return;
    freq.set(w,(freq.get(w)||0)+1);
    if(!order.has(w)) order.set(w,order.size);
  });
  return [...freq.entries()].sort((a,b)=> b[1]-a[1] || order.get(a[0])-order.get(b[0])).slice(0,5).map(e=>e[0]);
}
function computeSummary(sentences){
  const trim30=s=>{ const w=s.split(/\s+/); return w.length>30? w.slice(0,30).join(' ')+'…' : s; };
  if(!sentences.length) return '';
  let out=trim30(sentences[0]);
  if(sentences.length>1){ const last=sentences[sentences.length-1]; if(last!==sentences[0]) out+=' '+trim30(last); }
  return out;
}

/* ---------- rendu des blocs ---------- */
function mountBlock(b){
  const d=document.createElement('div');
  if(b.type==='transcript'){
    d.className='block b-transcript'; d.textContent=b.text;
    if(mode==='done'||mode==='finalizing') d.dataset.editable='1';
    d.addEventListener('blur',()=>{ b.text=d.textContent; persistMeta(); });
  }
  else if(b.type==='todo'){
    d.className='block b-todo'; d.dataset.bid=cur.blocks.indexOf(b);
    const wrap=cur.blocks.filter(x=>x.type==='todo');
    d.innerHTML=`<div class="todo-label">À faire</div>` + wrap.map((t,i)=>`
      <div class="todo-item"><input type="checkbox" id="td${i}" ${t.done?'checked':''}><label for="td${i}">${esc(t.text)}</label></div>`).join('');
    d.querySelectorAll('input').forEach((inp,i)=>{
      inp.addEventListener('change',()=>{ wrap[i].done=inp.checked; persistMeta(); });
    });
    // remplace l'ancien bloc todo s'il existe
    const old=blocksEl.querySelector('.b-todo'); if(old) old.remove();
  }
  else if(b.type==='formula'){
    d.className='block b-formula';
    d.innerHTML=`<div class="f-label">Formule détectée</div><div class="f-eq">${esc(b.formula)}</div><div class="f-cap">« ${esc(b.caption)} »</div>`;
  }
  else if(b.type==='step'){
    d.className='block b-diagram';
    const steps=cur.blocks.filter(x=>x.type==='step');
    d.innerHTML=`<div class="d-label">Processus</div><div class="d-flow">`+
      steps.map((s,i)=>`<div class="d-step"><span class="n">${i+1}</span>${esc(s.text)}</div>`)
           .join(`<span class="d-arrow">→</span>`)+`</div>`;
    const old=blocksEl.querySelector('.b-diagram'); if(old) old.remove();
  }
  else if(b.type==='audio'){
    d.className='block b-audio';
    d.innerHTML=`<span class="a-label">Rejouer</span><audio controls src="${b.url}"></audio>`;
  }
  blocksEl.appendChild(d);
  autoscroll();
}

/* ---------- pipeline phrase par phrase ---------- */
function handleSentence(raw){
  const text=cleanFillers(raw.trim());
  if(!text) return;
  cur.sentences.push(text);
  cur.words+=text.split(/\s+/).length;

  let b=detectFormula(text) || detectTodo(text) || detectStep(text);
  if(!b){
    b={type:'transcript', text};
    const def=detectDef(text);
    if(def && cur.defs.length<6) cur.defs.push(def);
  }
  cur.blocks.push(b);
  mountBlock(b);
  refreshPanel();
}

function refreshPanel(){
  cur.tags=computeTags(cur.sentences);
  cur.summary=computeSummary(cur.sentences);
  summaryEl.textContent=cur.summary;
  tagsEl.innerHTML=cur.tags.map(t=>`<span>${esc(t)}</span>`).join('');
}

/* ---------- cycle de vie ---------- */
function resetCanvas(){
  cur=null; mode='idle'; demoAbort=true;
  blocksEl.innerHTML=''; interimEl.textContent='';
  emptyEl.hidden=false; noteHead.hidden=true;
  summaryEl.textContent=''; tagsEl.innerHTML='';
  studySection.hidden=true; fcEl.innerHTML='';
  recorderEl.classList.remove('recording'); setRecUI(false);
  document.querySelectorAll('.recent.active').forEach(r=>r.classList.remove('active'));
}
function newNote(){
  if(mode==='recording'||mode==='finalizing') stopRecording();
  resetCanvas();
}
function beginNote(){
  cur={id:Date.now()+''+Math.floor(Math.random()*999), ts:Date.now(), title:'', duration:0,
       blocks:[], sentences:[], tags:[], summary:'', defs:[], words:0};
  audioBlob=null; audioChunks=[];
  emptyEl.hidden=true; noteHead.hidden=false;
  titleEl.textContent='Écoute…'; titleEl.classList.add('listening');
  metaEl.innerHTML=`${new Date().toLocaleDateString('fr-CA',{weekday:'long',day:'numeric',month:'long'})}`;
  blocksEl.innerHTML=''; interimEl.textContent='';
  summaryEl.textContent=''; tagsEl.innerHTML=''; studySection.hidden=true; fcEl.innerHTML='';
  mode='recording';
  recorderEl.classList.add('recording');
  setRecUI(true);
}

function setRecUI(on){
  recordBtn.classList.toggle('rec',on);
  recordBtn.title=on?'Arrêter (Échap)':'Enregistrer (R)';
  waveCv.classList.toggle('on',on);
  timerEl.classList.toggle('on',on);
  if(on){ t0=Date.now(); timerInt=setInterval(()=>{ elapsed=(Date.now()-t0)/1000; timerEl.textContent=fmt(elapsed); },500); startWave(); }
  else{ clearInterval(timerInt); stopWave(); }
}

/* ---------- démo ---------- */
const DEMO=[
 "Ok, révision pour l'examen de science de demain.",
 "La cellule est l'unité de base de la vie.",
 "La mitochondrie est la centrale énergétique de la cellule.",
 "Pour la respiration cellulaire, c'est un processus en quatre étapes.",
 "Premièrement, le glucose entre dans la cellule.",
 "Ensuite, il est décomposé dans le cytoplasme.",
 "Puis, les mitochondries transforment ça en énergie, en ATP.",
 "Enfin, la cellule rejette du dioxyde de carbone.",
 "Autre affaire, en math la pente d'une droite : y égale 2 x plus 3, donc une pente de 2.",
 "Il faut que je révise le chapitre 4 ce soir.",
 "Je dois aussi faire les exercices 12 à 18.",
 "Bref, l'examen compte pour 30 points et les formules sont fournies."
];
async function runDemo(){
  demoAbort=false;
  beginNote();
  await sleep(500);
  for(const sent of DEMO){
    if(demoAbort) return;
    for(const w of sent.split(' ')){
      if(demoAbort) return;
      interimEl.textContent+=w+' ';
      autoscroll();
      await sleep(55+Math.random()*45);
    }
    await sleep(220);
    interimEl.textContent='';
    handleSentence(sent);
    await sleep(340);
  }
  if(!demoAbort) stopRecording();
}

/* ---------- micro réel ---------- */
async function startLive(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ showToast("Ton navigateur ne supporte pas la reconnaissance vocale — essaie Chrome, ou joue la démo."); return; }
  try{ stream=await navigator.mediaDevices.getUserMedia({audio:true}); }
  catch(e){ showToast("Micro indisponible — joue la note démo pour voir l'expérience."); return; }

  // waveform réelle
  try{
    const actx=new (window.AudioContext||window.webkitAudioContext)();
    const src=actx.createMediaStreamSource(stream);
    analyser=actx.createAnalyser(); analyser.fftSize=128;
    src.connect(analyser); freqData=new Uint8Array(analyser.frequencyBinCount);
  }catch(e){ analyser=null; }

  // audio pour « rejouer »
  try{
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=e=>audioChunks.push(e.data);
    recorder.onstop=()=>{ if(audioChunks.length){ audioBlob=new Blob(audioChunks,{type:audioChunks[0].type}); } };
    recorder.start();
  }catch(e){ recorder=null; }

  beginNote();
  recog=new SR();
  recog.lang=lang; recog.continuous=true; recog.interimResults=true;
  recogGuard=false;
  recog.onresult=e=>{
    let interim='';
    for(let i=e.resultIndex;i<e.results.length;i++){
      const r=e.results[i];
      if(r.isFinal) handleSentence(r[0].transcript);
      else interim+=r[0].transcript;
    }
    interimEl.textContent=interim; autoscroll();
  };
  recog.onerror=e=>{ if(e.error==='not-allowed'){ showToast("Accès micro refusé — joue la démo."); stopRecording(); } };
  recog.onend=()=>{ if(mode==='recording' && !recogGuard){ try{recog.start();}catch(_){}} };
  try{ recog.start(); }catch(e){ showToast("Impossible de démarrer l'écoute."); stopRecording(); }
}

function stopRecording(){
  if(mode!=='recording') return;
  demoAbort=true;
  elapsed=elapsed|| (Date.now()-t0)/1000;
  // stop reconnaissance
  recogGuard=true;
  if(recog){ try{recog.stop();}catch(_){ } recog=null; }
  // stop audio
  if(recorder && recorder.state!=='inactive'){ const r=recorder; setTimeout(()=>{try{r.stop();}catch(_){}} ,50); }
  if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; }
  interimEl.textContent='';
  finalize();
}

/* ---------- passe de nettoyage ---------- */
function finalize(){
  mode='finalizing';
  recorderEl.classList.remove('recording');
  setRecUI(false);
  const ov=document.createElement('div');
  ov.id='finalOverlay';
  ov.innerHTML=`<div class="inner"><div class="spin"></div><p>Nettoyage de la transcription…</p></div>`;
  $('#main').appendChild(ov);

  setTimeout(()=>{
    ov.remove();
    cur.duration=elapsed;
    // titre IA (heuristique : top tags)
    cur.title = cur.tags.length>=2 ? `${cap(cur.tags[0])} — ${cap(cur.tags[1])}`
              : cur.tags.length===1 ? cap(cur.tags[0])
              : cap(cur.sentences[0]?.split(/\s+/).slice(0,5).join(' ')||'Note vocale');
    titleEl.textContent=cur.title; titleEl.classList.remove('listening');
    metaEl.innerHTML=`<span>${new Date(cur.ts).toLocaleDateString('fr-CA',{day:'numeric',month:'short'})}</span><span>·</span><span>${fmt(cur.duration)}</span><span>·</span><span>${cur.words} mots</span>`;

    // blocs read-only éditables
    blocksEl.querySelectorAll('.b-transcript').forEach(p=>p.dataset.editable='1');

    // rejouer (session seulement)
    if(audioBlob){
      const url=URL.createObjectURL(audioBlob);
      cur.blocks.push({type:'audio', url});
      mountBlock(cur.blocks[cur.blocks.length-1]);
    }

    // flashcards si contenu éducatif
    if(cur.defs.length){
      studySection.hidden=false;
      fcEl.innerHTML='';
      cur.defs.forEach(d=>{
        const b=document.createElement('button');
        b.className='fc';
        b.innerHTML=`<div class="q">${esc(d.q)}</div><div class="a">${esc(d.a)}</div><div class="hint">clique pour révéler</div>`;
        b.addEventListener('click',()=>b.classList.toggle('flip'));
        fcEl.appendChild(b);
      });
    }

    saveNote();
    mode='done';
    showToast('Note enregistrée ✓');
  },1500);
}

/* ---------- persistance ---------- */
function persistMeta(){
  if(!cur||!cur.saved) return;
  const i=notes.findIndex(n=>n.id===cur.id);
  if(i>-1){ notes[i].blocks=cur.blocks; notes[i].summary=cur.summary; notes[i].tags=cur.tags;
            notes[i].title=cur.title; notes[i].words=cur.words; try{localStorage.setItem(LS_KEY,JSON.stringify(notes));}catch(_){}}
}
function saveNote(){
  const clean={ id:cur.id, ts:cur.ts, title:cur.title, duration:cur.duration, words:cur.words,
    summary:cur.summary, tags:cur.tags, defs:cur.defs,
    blocks:cur.blocks.filter(b=>b.type!=='audio') };
  notes.unshift(clean); cur.saved=true;
  try{ localStorage.setItem(LS_KEY,JSON.stringify(notes)); }catch(_){}
  renderRecents();
}

/* ---------- sidebar ---------- */
function renderRecents(){
  const q=(searchEl.value||'').toLowerCase().trim();
  recentsEl.innerHTML='';
  notes
    .filter(n=>{ if(!q) return true;
      const hay=(n.title+' '+n.tags.join(' ')+' '+(n.summary||'')+' '+
        n.blocks.filter(b=>b.type==='transcript').map(b=>b.text).join(' ')).toLowerCase();
      return hay.includes(q); })
    .forEach(n=>{
      const d=document.createElement('div');
      d.className='recent'+(cur&&cur.id===n.id?' active':'');
      const safeWords=Number(n.words)||0;
      d.innerHTML=`<h3>${esc(n.title||'Note')}</h3>
        <div class="meta">${timeAgo(n.ts)} · ${safeWords} mots</div>
        <div class="rtags">${(n.tags||[]).slice(0,3).map(t=>`<span>${esc(t)}</span>`).join('')}</div>
        <button class="del" title="Supprimer">×</button>`;
      d.addEventListener('click',()=>openNote(n.id));
      d.querySelector('.del').addEventListener('click',e=>{
        e.stopPropagation();
        notes=notes.filter(x=>x.id!==n.id);
        try{localStorage.setItem(LS_KEY,JSON.stringify(notes));}catch(_){}
        renderRecents();
        if(cur&&cur.id===n.id) resetCanvas();
        showToast('Note supprimée');
      });
      recentsEl.appendChild(d);
    });
}
function openNote(id){
  if(mode==='recording'||mode==='finalizing') stopRecording();
  const n=notes.find(x=>x.id===id); if(!n) return;
  demoAbort=true;
  cur=Object.assign({},n,{saved:true});   // copie : l'audio ne survit pas au reload
  mode='done';
  emptyEl.hidden=true; noteHead.hidden=false;
  titleEl.textContent=n.title; titleEl.classList.remove('listening');
  metaEl.innerHTML=`<span>${new Date(n.ts).toLocaleDateString('fr-CA',{day:'numeric',month:'short'})}</span><span>·</span><span>${fmt(n.duration||0)}</span><span>·</span><span>${n.words||'?'} mots</span>`;
  blocksEl.innerHTML=''; interimEl.textContent='';
  n.blocks.forEach(mountBlock);
  summaryEl.textContent=n.summary||''; tagsEl.innerHTML=(n.tags||[]).map(t=>`<span>${esc(t)}</span>`).join('');
  if((n.defs||[]).length){
    studySection.hidden=false; fcEl.innerHTML='';
    n.defs.forEach(d2=>{
      const b=document.createElement('button'); b.className='fc';
      b.innerHTML=`<div class="q">${esc(d2.q)}</div><div class="a">${esc(d2.a)}</div><div class="hint">clique pour révéler</div>`;
      b.addEventListener('click',()=>b.classList.toggle('flip'));
      fcEl.appendChild(b);
    });
  } else { studySection.hidden=true; fcEl.innerHTML=''; }
  renderRecents();
}

/* ---------- waveform ---------- */
const wctx=waveCv.getContext('2d');
let waveT=0;
function startWave(){ raf=requestAnimationFrame(drawWave); }
function stopWave(){ cancelAnimationFrame(raf); wctx.clearRect(0,0,waveCv.width,waveCv.height); }
function drawWave(){
  const W=waveCv.width,H=waveCv.height,N=24,gap=3,bw=(W-(N-1)*gap)/N;
  waveT+=0.09;
  wctx.clearRect(0,0,W,H);
  for(let i=0;i<N;i++){
    let v;
    if(analyser&&freqData){ analyser.getByteFrequencyData(freqData); v=freqData[Math.floor(i*freqData.length/N)]/255; v=Math.max(v,0.04); }
    else { v=0.14+0.34*Math.abs(Math.sin(i*0.55+waveT*1.7))*(0.55+0.45*Math.sin(waveT*0.6+i*0.2)); }
    const h=Math.max(3,v*(H-6));
    wctx.fillStyle=`rgba(62,107,79,${0.35+v*0.6})`;
    const r=Math.min(bw/2,2);
    wctx.beginPath();
    wctx.roundRect(i*(bw+gap),(H-h)/2,bw,h,r);
    wctx.fill();
  }
  raf=requestAnimationFrame(drawWave);
}

/* ---------- événements ---------- */
recordBtn.addEventListener('click',()=>{
  if(mode==='idle'||mode==='done') startLive();
  else if(mode==='recording') stopRecording();
});
$('#demoBtn').addEventListener('click',()=>{ if(mode==='idle'||mode==='done') runDemo(); else if(mode==='recording') stopRecording(); });
$('#demoChip').addEventListener('click',()=>{ if(mode==='idle'||mode==='done') runDemo(); });
$('#newNote').addEventListener('click',newNote);
searchEl.addEventListener('input',renderRecents);
langBtn.addEventListener('click',()=>{ lang = lang==='fr-CA'?'en-CA':'fr-CA'; langBtn.textContent=lang.slice(0,2).toUpperCase(); showToast(lang==='fr-CA'?'Reconnaissance : français':'Recognition: English'); });
window.addEventListener('keydown',e=>{
  const tag=document.activeElement?.tagName;
  if(tag==='INPUT'||document.activeElement?.isContentEditable) return;
  if(e.key==='r'||e.key==='R'){ if(mode==='idle'||mode==='done') startLive(); else if(mode==='recording') stopRecording(); }
  if(e.key==='d'||e.key==='D'){ if(mode==='idle'||mode==='done') runDemo(); }
  if(e.key==='Escape'&&mode==='recording') stopRecording();
});

/* ---------- init ---------- */
notes=loadNotes();
renderRecents();
