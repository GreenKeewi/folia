"use strict";
/* =============================================================
   Folia — core loop prototype
   Speak → Lora-serif transcript, to-dos, formulas, diagrams,
   live summary, tags, flashcards. 100% local, zero APIs.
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

let cur=null;                 // note in progress
let mode='idle';              // idle | recording | finalizing | done
let lang='en-US';
let recog=null, stream=null, recorder=null, audioChunks=[], audioBlob=null;
let t0=0, elapsed=0, timerInt=null, raf=null;
let analyser=null, freqData=null;
let demoAbort=false, recogGuard=false;

/* ---------- hardening: validate notes on load ----------
   localStorage is user-modifiable: never trust its shape.
   Everything is coerced, unknown fields are dropped. */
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

/* ---------- utilities ---------- */
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cap=s=>s? s.charAt(0).toUpperCase()+s.slice(1):s;
function showToast(msg){ toastEl.textContent=msg; toastEl.classList.add('show');
  clearTimeout(showToast._t); showToast._t=setTimeout(()=>toastEl.classList.remove('show'),2600); }
function timeAgo(ts){
  const m=Math.floor((Date.now()-ts)/60000);
  if(m<1)return"just now"; if(m<60)return`${m} min ago`;
  const h=Math.floor(m/60); if(h<24)return`${h} h ago`;
  return new Date(ts).toLocaleDateString('en-US',{day:'numeric',month:'short'});
}
function fmt(sec){ sec=Math.floor(sec); return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'); }
function autoscroll(){ const sc=$('#scroll'); sc.scrollTop=sc.scrollHeight; }

/* ---------- structuring heuristics ---------- */
const FILLERS=/^(ok|ok so|so|alright|well|um|uh|hmm|anyway|right)\b[,\s]+/i;
const TODO_RE=/\b(I\s+(?:also\s+|still\s+)?(?:need to|have to|must|should|gotta)|we\s+(?:also\s+)?(?:need to|have to)|todo|remember to|don't forget to)\b/i;
const TODO_STRIP=/^(I\s+(?:also\s+|still\s+)?(?:need to|have to|must|should|gotta)|we\s+(?:also\s+)?(?:need to|have to)|todo|remember to|don't forget to)\s*/i;
const SEQ_RE=/^(first|firstly|second|secondly|then|next|after that|lastly|finally)\b[,\s]*/i;
const STOPWORDS=new Set(('the a an and or but so of to in on at for with without from by is are was were be been being am do does did have has had i you he she it we they this that these those my your his her its our their there here what which who when where why how not no yes very really just also too more most some any all each every other another such own same than then once about into over under again further because as if while during before after above below up down out off only own same thing things stuff get got make made take took go went come came say said said know known think thought want wanted like okay ok yeah yep well now what how all any big small good great new old long short own sure kind sort lot bit way time day week month year').split(' '));

function cleanFillers(s){ let prev; do{ prev=s; s=s.replace(FILLERS,''); }while(s!==prev); return s.trim(); }
function splitSentences(t){ if(t.split) try{ return t.split(/(?<=[.!?])\s+/).filter(x=>x.trim()); }catch(e){} return [t]; }

function detectFormula(text){
  const m=/\b([a-zA-Z])\s+(?:equals|is equal to)\s+([^,.;]+)/i.exec(text);
  if(!m) return null;
  let left=m[1], right=m[2]
    .replace(/\bdivided by\b/gi,'÷').replace(/\btimes\b/gi,'×')
    .replace(/\bplus\b/gi,'+').replace(/\bminus\b/gi,'−')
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
  const m=/^([A-Za-z][A-Za-z' -]{1,38}?)\s+(?:is|are)\s+(.{8,})[.]?$/.exec(text.replace(/[.]$/,''));
  if(!m) return null;
  const subject=m[1].trim(), words=subject.split(/\s+/);
  if(words.length>4) return null;
  if(/^(for|in|on|with|because|if|when|but|and|or|so|since|after|before|that|this|it)\b/i.test(subject)) return null;
  return {q:`What is ${subject.toLowerCase()}?`, a:cap(text.replace(/[.]$/,''))+'.'};
}
function computeTags(sentences){
  const freq=new Map(), order=new Map();
  sentences.join(' ').toLowerCase().match(/[a-z-]{4,}/g)?.forEach(w=>{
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

/* ---------- block rendering ---------- */
function mountBlock(b){
  const d=document.createElement('div');
  if(b.type==='transcript'){
    d.className='block b-transcript'; d.textContent=b.text;
    if(mode==='done'||mode==='finalizing') d.dataset.editable='1';
    d.addEventListener('blur',()=>{ b.text=d.textContent; persistMeta(); });
  }
  else if(b.type==='todo'){
    d.className='block b-todo';
    const wrap=cur.blocks.filter(x=>x.type==='todo');
    d.innerHTML=`<div class="todo-label">To-do</div>` + wrap.map((t,i)=>`
      <div class="todo-item"><input type="checkbox" id="td${i}" ${t.done?'checked':''}><label for="td${i}">${esc(t.text)}</label></div>`).join('');
    d.querySelectorAll('input').forEach((inp,i)=>{
      inp.addEventListener('change',()=>{ wrap[i].done=inp.checked; persistMeta(); });
    });
    const old=blocksEl.querySelector('.b-todo'); if(old) old.remove();
  }
  else if(b.type==='formula'){
    d.className='block b-formula';
    d.innerHTML=`<div class="f-label">Detected formula</div><div class="f-eq">${esc(b.formula)}</div><div class="f-cap">"${esc(b.caption)}"</div>`;
  }
  else if(b.type==='step'){
    d.className='block b-diagram';
    const steps=cur.blocks.filter(x=>x.type==='step');
    d.innerHTML=`<div class="d-label">Process</div><div class="d-flow">`+
      steps.map((s,i)=>`<div class="d-step"><span class="n">${i+1}</span>${esc(s.text)}</div>`)
           .join(`<span class="d-arrow">→</span>`)+`</div>`;
    const old=blocksEl.querySelector('.b-diagram'); if(old) old.remove();
  }
  else if(b.type==='audio'){
    d.className='block b-audio';
    d.innerHTML=`<span class="a-label">Replay</span><audio controls src="${b.url}"></audio>`;
  }
  blocksEl.appendChild(d);
  autoscroll();
}

/* ---------- per-sentence pipeline ---------- */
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

/* ---------- lifecycle ---------- */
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
  titleEl.textContent='Listening…'; titleEl.classList.add('listening');
  metaEl.innerHTML=`${new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}`;
  blocksEl.innerHTML=''; interimEl.textContent='';
  summaryEl.textContent=''; tagsEl.innerHTML=''; studySection.hidden=true; fcEl.innerHTML='';
  mode='recording';
  recorderEl.classList.add('recording');
  setRecUI(true);
}

function setRecUI(on){
  recordBtn.classList.toggle('rec',on);
  recordBtn.title=on?'Stop (Esc)':'Record (R)';
  waveCv.classList.toggle('on',on);
  timerEl.classList.toggle('on',on);
  if(on){ t0=Date.now(); timerInt=setInterval(()=>{ elapsed=(Date.now()-t0)/1000; timerEl.textContent=fmt(elapsed); },500); startWave(); }
  else{ clearInterval(timerInt); stopWave(); }
}

/* ---------- demo ---------- */
const DEMO=[
 "OK, reviewing for tomorrow's science exam.",
 "The cell is the basic unit of life.",
 "The mitochondrion is the powerhouse of the cell.",
 "Cellular respiration is a four-step process.",
 "First, glucose enters the cell.",
 "Then, it gets broken down in the cytoplasm.",
 "Next, the mitochondria convert that into energy, into ATP.",
 "Finally, the cell releases carbon dioxide.",
 "Different topic, in math the slope of a line: y equals 2 x plus 3, so a slope of 2.",
 "I need to review chapter 4 tonight.",
 "I also have to do exercises 12 through 18.",
 "In short, the exam is worth 30 points and formula sheets are provided."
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

/* ---------- live microphone ---------- */
async function startLive(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ showToast("Your browser doesn't support speech recognition — try Chrome, or play the demo."); return; }
  try{ stream=await navigator.mediaDevices.getUserMedia({audio:true}); }
  catch(e){ showToast("Microphone unavailable — play the demo note to see the experience."); return; }

  // real waveform
  try{
    const actx=new (window.AudioContext||window.webkitAudioContext)();
    const src=actx.createMediaStreamSource(stream);
    analyser=actx.createAnalyser(); analyser.fftSize=128;
    src.connect(analyser); freqData=new Uint8Array(analyser.frequencyBinCount);
  }catch(e){ analyser=null; }

  // audio for replay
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
  recog.onerror=e=>{ if(e.error==='not-allowed'){ showToast("Microphone access denied — play the demo."); stopRecording(); } };
  recog.onend=()=>{ if(mode==='recording' && !recogGuard){ try{recog.start();}catch(_){}} };
  try{ recog.start(); }catch(e){ showToast("Could not start listening."); stopRecording(); }
}

function stopRecording(){
  if(mode!=='recording') return;
  demoAbort=true;
  elapsed=elapsed|| (Date.now()-t0)/1000;
  recogGuard=true;
  if(recog){ try{recog.stop();}catch(_){ } recog=null; }
  if(recorder && recorder.state!=='inactive'){ const r=recorder; setTimeout(()=>{try{r.stop();}catch(_){}} ,50); }
  if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; }
  interimEl.textContent='';
  finalize();
}

/* ---------- cleanup pass ---------- */
function finalize(){
  mode='finalizing';
  recorderEl.classList.remove('recording');
  setRecUI(false);
  const ov=document.createElement('div');
  ov.id='finalOverlay';
  ov.innerHTML=`<div class="inner"><div class="spin"></div><p>Cleaning up the transcription…</p></div>`;
  $('#main').appendChild(ov);

  setTimeout(()=>{
    ov.remove();
    cur.duration=elapsed;
    cur.title = cur.tags.length>=2 ? `${cap(cur.tags[0])} — ${cap(cur.tags[1])}`
              : cur.tags.length===1 ? cap(cur.tags[0])
              : cap(cur.sentences[0]?.split(/\s+/).slice(0,5).join(' ')||'Voice note');
    titleEl.textContent=cur.title; titleEl.classList.remove('listening');
    metaEl.innerHTML=`<span>${new Date(cur.ts).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</span><span>·</span><span>${fmt(cur.duration)}</span><span>·</span><span>${cur.words} words</span>`;

    blocksEl.querySelectorAll('.b-transcript').forEach(p=>p.dataset.editable='1');

    if(audioBlob){
      const url=URL.createObjectURL(audioBlob);
      cur.blocks.push({type:'audio', url});
      mountBlock(cur.blocks[cur.blocks.length-1]);
    }

    if(cur.defs.length){
      studySection.hidden=false;
      fcEl.innerHTML='';
      cur.defs.forEach(d=>{
        const b=document.createElement('button');
        b.className='fc';
        b.innerHTML=`<div class="q">${esc(d.q)}</div><div class="a">${esc(d.a)}</div><div class="hint">tap to reveal</div>`;
        b.addEventListener('click',()=>b.classList.toggle('flip'));
        fcEl.appendChild(b);
      });
    }

    saveNote();
    mode='done';
    showToast('Note saved ✓');
  },1500);
}

/* ---------- persistence ---------- */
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
        <div class="meta">${timeAgo(n.ts)} · ${safeWords} words</div>
        <div class="rtags">${(n.tags||[]).slice(0,3).map(t=>`<span>${esc(t)}</span>`).join('')}</div>
        <button class="del" title="Delete">×</button>`;
      d.addEventListener('click',()=>openNote(n.id));
      d.querySelector('.del').addEventListener('click',e=>{
        e.stopPropagation();
        notes=notes.filter(x=>x.id!==n.id);
        try{localStorage.setItem(LS_KEY,JSON.stringify(notes));}catch(_){}
        renderRecents();
        if(cur&&cur.id===n.id) resetCanvas();
        showToast('Note deleted');
      });
      recentsEl.appendChild(d);
    });
}
function openNote(id){
  if(mode==='recording'||mode==='finalizing') stopRecording();
  const n=notes.find(x=>x.id===id); if(!n) return;
  demoAbort=true;
  cur=Object.assign({},n,{saved:true});
  mode='done';
  emptyEl.hidden=true; noteHead.hidden=false;
  titleEl.textContent=n.title; titleEl.classList.remove('listening');
  metaEl.innerHTML=`<span>${new Date(n.ts).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</span><span>·</span><span>${fmt(n.duration||0)}</span><span>·</span><span>${n.words||'?'} words</span>`;
  blocksEl.innerHTML=''; interimEl.textContent='';
  n.blocks.forEach(mountBlock);
  summaryEl.textContent=n.summary||''; tagsEl.innerHTML=(n.tags||[]).map(t=>`<span>${esc(t)}</span>`).join('');
  if((n.defs||[]).length){
    studySection.hidden=false; fcEl.innerHTML='';
    n.defs.forEach(d2=>{
      const b=document.createElement('button'); b.className='fc';
      b.innerHTML=`<div class="q">${esc(d2.q)}</div><div class="a">${esc(d2.a)}</div><div class="hint">tap to reveal</div>`;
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

/* ---------- events ---------- */
recordBtn.addEventListener('click',()=>{
  if(mode==='idle'||mode==='done') startLive();
  else if(mode==='recording') stopRecording();
});
$('#demoBtn').addEventListener('click',()=>{ if(mode==='idle'||mode==='done') runDemo(); else if(mode==='recording') stopRecording(); });
$('#demoChip').addEventListener('click',()=>{ if(mode==='idle'||mode==='done') runDemo(); });
$('#newNote').addEventListener('click',newNote);
searchEl.addEventListener('input',renderRecents);
langBtn.addEventListener('click',()=>{ lang = lang==='en-US'?'fr-CA':'en-US'; langBtn.textContent=lang.slice(0,2).toUpperCase(); showToast(lang==='en-US'?'Recognition: English':'Reconnaissance : français'); });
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
