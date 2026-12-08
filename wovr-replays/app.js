const $=s=>document.getElementById(s), keys=['residual','flow','seed','motion','layer','reward'], labels=['Tokenizer residual','Flow instability','Seed spread','Imagined motion','Layer drop','Success: Wan p vs real (dashed)'];
let selected=null,loaded=[null,null],videos=[],playing=false,pos=0,last=0,maxStep=512,request=0,lastSync=0;
$('ready').textContent=`${Object.values(CATALOG.ready).filter(x=>x.signals).length} / 429`;$('updated').textContent=`Published snapshot: ${CATALOG.updated}. Finished episodes appear as collection proceeds.`;
keys.forEach((k,i)=>{const div=document.createElement('div');div.className='plot';div.innerHTML=`<label>${labels[i]} <span id="value-${k}" class="muted"></span></label><canvas id="plot-${k}" aria-label="${labels[i]} over simulator actions"></canvas>`;$('plots').append(div);div.querySelector('canvas').onclick=e=>{const r=e.target.getBoundingClientRect();seek(Math.max(0,Math.min(maxStep,(e.clientX-r.left-48)/(r.width-60)*maxStep)));};});
function episode(c,arm){return `${arm==='sft'?'sft':'step'+c.checkpoint}-${String(c.id).padStart(3,'0')}`}
function filter(){const cs=CATALOG.cases.filter(c=>(!$('checkpoint').value||c.checkpoint==$('checkpoint').value)&&(!$('change').value||c.change==$('change').value)&&(!$('task').value||c.task==$('task').value)&&(!$('available').checked||['sft','rl'].every(a=>CATALOG.ready[episode(c,a)])));$('count').textContent=`${cs.length} comparisons`;$('list').replaceChildren();cs.forEach(c=>{const b=document.createElement('button');b.className='case'+(c===selected?' active':'');b.innerHTML=`<span class="tag ${c.change}">${c.change}</span> <b>Update ${c.checkpoint}</b><br><small>Task ${c.task} · state ${c.start} · ID ${c.id} · ${['sft','rl'].filter(a=>CATALOG.ready[episode(c,a)]).length}/2 ready</small>`;b.onclick=()=>select(c);$('list').append(b);});}
async function select(c){const mine=++request;stopPlayback();pos=0;loaded=[null,null];videos=[];selected=c;filter();$('play').textContent='Play both';$('title').textContent=`Update ${c.checkpoint} · task ${c.task} · state ${c.start}`;$('subtitle').textContent=c.change==='win'?'SFT failed → RL succeeded':'SFT succeeded → RL failed';$('status').replaceChildren();$('players').replaceChildren();maxStep=Math.max(c.sft_steps,c.rl_steps);$('seek').max=maxStep;
 for(const [i,arm] of ['sft','rl'].entries()){const key=episode(c,arm),panel=document.createElement('div');panel.innerHTML=`<h3>${i?'RL '+c.checkpoint:'Released SFT'} · ${(i?(c.change==='win'):(c.change==='regression'))?'success':'failure'}</h3>`;$('players').append(panel);if(!CATALOG.ready[key]){const p=document.createElement('p');p.className='notice';p.textContent='Replay and signal collection pending.';panel.append(p);continue;}
 try{const d=await fetch(`episodes/${key}/data.json?rev=${encodeURIComponent(CATALOG.updated)}`,{cache:"no-store"}).then(x=>{if(!x.ok)throw Error(x.status);return x.json()});if(mine!==request)return;loaded[i]=d;if(d.signals_pending){const p=document.createElement('p');p.className='notice';p.textContent='Real replay verified; Wan video and signals still pending.';panel.append(p);}$('subtitle').textContent=`${d.language} — ${c.change==='win'?'SFT failure → RL success':'SFT success → RL failure'}`;const wrap=document.createElement('div');wrap.className='videos';panel.append(wrap);for(const kind of ['real','imagined']){if(kind==='imagined'&&!d.traces.length)continue;const box=document.createElement('div');box.className='videoitem';box.innerHTML=`<small>${kind==='real'?'REAL · LIBERO ground truth':'IMAGINED · Wan, same actions'}</small>`;const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=`episodes/${key}/${kind}.mp4`;v.onloadedmetadata=()=>{v.currentTime=Math.min(pos/20,Math.max(0,v.duration-.001));};box.append(v);wrap.append(box);videos.push(v);} }catch(e){panel.append(Object.assign(document.createElement('p'),{textContent:'Failed to load published replay: '+e.message}));}}
 seek(0);
}
function stopPlayback(){playing=false;for(const v of videos)v.pause();$('play').textContent='Play both';}
function resumeVideo(v){if(v.paused&&!v.ended&&Number.isFinite(v.duration)&&pos/20<v.duration-.025){v.playbackRate=Number($('speed').value);v.play().catch(e=>{if(e.name!=='AbortError'){stopPlayback();$('status').textContent='Playback could not start. Press Play to retry.';}});}}
function seek(x){pos=Math.min(maxStep,Math.max(0,x));for(const v of videos)if(Number.isFinite(v.duration)){v.currentTime=Math.min(pos/20,Math.max(0,v.duration-.001));if(playing){v.onseeked=()=>{v.onseeked=null;if(playing)resumeVideo(v);};}}draw();}
function startPlayback(){if(pos>=maxStep)seek(0);playing=true;lastSync=0;$('play').textContent='Pause';$('status').textContent='';for(const v of videos){v.playbackRate=Number($('speed').value);v.play().catch(e=>{if(e.name!=='AbortError'){stopPlayback();$('status').textContent='Playback could not start. Press Play to retry.';}});}}

function atFrame(d,step){if(!d)return null;const t=d.traces.find(t=>step>t.start&&step<=t.end);return t?.probabilities?.[Math.floor(step)-t.start-1]??null;}
function actual(d,step){return d?Number(d.success&&step>=d.steps):null;}
function draw(){
 $('seek').value=pos;$('step').textContent=`Action ${Math.floor(pos)} / ${maxStep}`;
 $('success-readout').textContent=loaded.map((d,i)=>{const p=atFrame(d,Math.floor(pos));return `${i?'RL '+selected?.checkpoint:'SFT'}: Wan p=${p==null?'—':p.toFixed(2)} · real=${d?(actual(d,pos)?'SUCCESS':'not successful'):'—'}${d&&pos>=d.steps?' (ended)':''}`;}).join('  |  ');
 keys.forEach(key=>{
  const canvas=$('plot-'+key),w=canvas.clientWidth,h=canvas.clientHeight,dpr=devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;const g=canvas.getContext('2d');g.scale(dpr,dpr);
  const vals=loaded.flatMap(d=>d?d.traces.map(t=>t[key]):[]).filter(Number.isFinite);
  if(!vals.length){g.fillStyle='#617780';g.font='11px system-ui';g.fillText('Measurements pending',40,h/2);$('value-'+key).textContent='';return;}
  const ymax=key==='reward'?1:Math.max(...vals,1e-12)*1.08,x=s=>40+s/maxStep*(w-48),bottom=h-15,y=v=>bottom-v/ymax*Math.max(10,h-24);
  g.fillStyle='#617780';g.font='9px system-ui';g.strokeStyle='#e4ebec';[0,1].forEach(f=>{g.beginPath();g.moveTo(40,y(ymax*f));g.lineTo(w-8,y(ymax*f));g.stroke();g.fillText((ymax*f).toPrecision(2),0,y(ymax*f)+3);});for(let s=0;s<=maxStep;s+=128)g.fillText(s,x(s),h-2);
  loaded.forEach((d,i)=>{if(!d)return;g.strokeStyle=i?'#bc512c':'#087f78';g.lineWidth=1.6;
   for(const t of d.traces){g.beginPath();if(key==='reward'){t.probabilities.forEach((p,j)=>{if(j===0)g.moveTo(x(t.start+j+1),y(p));else g.lineTo(x(t.start+j+1),y(p));});}else{g.moveTo(x(t.start),y(t[key]));g.lineTo(x(t.end),y(t[key]));}g.stroke();}
   if(key==='reward'){g.setLineDash([3,3]);g.beginPath();g.moveTo(x(0),y(0));g.lineTo(x(d.steps),y(0));if(d.success)g.lineTo(x(d.steps),y(1));g.stroke();g.setLineDash([]);}
  });
  g.strokeStyle='#142f37';g.lineWidth=1;g.beginPath();g.moveTo(x(pos),3);g.lineTo(x(pos),bottom);g.stroke();
  $('value-'+key).textContent=loaded.map((d,i)=>{const t=d?.traces.find(t=>pos>=t.start&&pos<t.end),v=key==='reward'?atFrame(d,Math.floor(pos)):t?.[key];return `${i?'RL':'SFT'} ${v==null?'—':Number(v).toPrecision(3)}`;}).join(' · ');
 });
}
function initialCase(){const candidates=CATALOG.cases.filter(c=>c.checkpoint==$('checkpoint').value&&(!$('change').value||c.change==$('change').value));return candidates.find(c=>['sft','rl'].every(a=>CATALOG.ready[episode(c,a)]?.signals))||candidates.find(c=>['sft','rl'].every(a=>CATALOG.ready[episode(c,a)]))||candidates[0];}
$('play').onclick=()=>playing?stopPlayback():startPlayback();$('seek').oninput=()=>seek(Number($('seek').value));
$('speed').onchange=()=>{for(const v of videos)v.playbackRate=Number($('speed').value);};
['checkpoint','change','task','available'].forEach(k=>$(k).onchange=()=>{filter();if(k==='checkpoint'||k==='change'){const c=initialCase();if(c)select(c);}});window.onresize=draw;
function tick(t){
 if(playing){
  // The longest video drives the action clock. Never seek it each animation frame.
  const ready=videos.filter(v=>Number.isFinite(v.duration));
  const master=ready.reduce((best,v)=>!best||v.duration>best.duration?v:best,null);
  if(master){
   pos=Math.min(maxStep,master.currentTime*20);
   if(t-lastSync>500&&!master.seeking){
    for(const v of ready){
     if(v===master||v.seeking)continue;
     const target=Math.min(pos/20,Math.max(0,v.duration-.001));
     if(Math.abs(v.currentTime-target)>.25)v.currentTime=target;
     if(pos/20>=v.duration-.025)v.pause();else resumeVideo(v);
    }
    lastSync=t;
   }
   draw();
   if(master.ended||pos>=maxStep){pos=maxStep;stopPlayback();draw();}
  }
 }
 last=t;requestAnimationFrame(tick);
}
filter();if(CATALOG.cases.length)select(initialCase()||CATALOG.cases[0]);requestAnimationFrame(tick);

async function refreshCatalog(){
 if(playing)return;
 try{
  const text=await fetch('catalog.js?t='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error(r.status);return r.text()});
  const next=JSON.parse(text.replace(/^const CATALOG = /,'').replace(/;\s*$/,''));
  const flags=c=>c?['sft','rl'].map(a=>JSON.stringify(CATALOG.ready[episode(c,a)]||null)).join('|'):'';
  const oldFlags=flags(selected),oldPos=pos;
  Object.assign(CATALOG,next);
  $('ready').textContent=Object.values(CATALOG.ready).filter(x=>x.signals).length+' / 429';
  $('updated').textContent='Published snapshot: '+CATALOG.updated+'. Checks for new completed episodes every minute while paused.';
  const current=selected&&CATALOG.cases.find(c=>c.id===selected.id&&c.checkpoint===selected.checkpoint);
  if(current&&oldFlags!==flags(current)){await select(current);seek(oldPos);}else{selected=current||selected;filter();}
 }catch(e){console.warn('Gallery update unavailable; retaining verified snapshot.',e);}
}
refreshCatalog();setInterval(refreshCatalog,60000);
