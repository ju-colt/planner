// ---------- Quran helpers ----------
const RU_FIX={94:"Аш-Шарх",92:"Аль-Лайль"};
const S=n=>{const x=SURAS[n-1];return{n,ru:RU_FIX[n]||x[0],ar:x[1],ayahs:x[2],first:x[3]}};
const TOTAL=6236;
const aid=(s,a)=>SURAS[s-1][3]+a-1;
function bs(arr,id,lo,hi){while(lo<hi){const m=(lo+hi+1)>>1;if(arr[m]<=id)lo=m;else hi=m-1;}return lo;}
const pageOf=id=>bs(PAGE_START,id,1,604);
const juzOf=id=>bs(JUZ_START,id,1,30);
function suraOfId(id){let lo=1,hi=114;while(lo<hi){const m=(lo+hi+1)>>1;if(SURAS[m-1][3]<=id)lo=m;else hi=m-1;}return lo;}
const AR_DIG="٠١٢٣٤٥٦٧٨٩";
const arNum=n=>String(n).replace(/\d/g,d=>AR_DIG[d]);
const juzColor=j=>`hsl(${(j*137.508+12)%360} 52% 50%)`;

// ---------- dates ----------
const WD=["воскресенье","понедельник","вторник","среда","четверг","пятница","суббота"];
const MON=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const MONS=["янв","фев","мар","апр","мая","июн","июл","авг","сен","окт","ноя","дек"];
const pad=n=>String(n).padStart(2,"0");
const keyOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseKey=k=>{const[y,m,d]=k.split("-").map(Number);return new Date(y,m-1,d)};
const today=()=>keyOf(new Date());
const short=k=>{const d=parseKey(k);return `${d.getDate()} ${MONS[d.getMonth()]}`};
const isoWd=k=>{const w=parseKey(k).getDay();return w===0?7:w};
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);

// ---------- ranges ----------
function addRange(list,f,t){const all=(list||[]).concat([[f,t]]).sort((a,b)=>a[0]-b[0]);const out=[];for(const r of all){const last=out[out.length-1];if(last&&r[0]<=last[1]+1)last[1]=Math.max(last[1],r[1]);else out.push([r[0],r[1]]);}return out;}
const countR=list=>(list||[]).reduce((a,r)=>a+r[1]-r[0]+1,0);
const fmtR=list=>(list||[]).map(r=>r[0]===r[1]?r[0]:`${r[0]}–${r[1]}`).join(", ");
const ay=(f,t)=>f===t?`аят ${f}`:`аяты ${f}–${t}`;

// ---------- state ----------
let state=null, db=null, docRef=null, dirty=false, writing=false, pendingWrite=false, loadTimer=null;
const ui={view:"today",learner:null,sel:{},editing:{},mushaf:{page:595,hlFor:"ju",target:null},err:null,les:{},gpOpen:{},lesAll:{},lesDel:null};
try{const p=+localStorage.getItem("hifz-page");if(p>=1&&p<=604)ui.mushaf.page=p}catch(e){}

const L=id=>state.learners[id];
const MUSHAF_IMG=p=>`https://raw.githubusercontent.com/GovarJabbar/Quran-PNG/master/${String(p).padStart(3,"0")}.png`;
const MUSHAF_IMG2=p=>`https://cdn.jsdelivr.net/gh/GovarJabbar/Quran-PNG@master/${String(p).padStart(3,"0")}.png`;
try{ui.mmode=localStorage.getItem("hifz-mmode")||"img"}catch(e){ui.mmode="img"}
let swX=null;
R.addEventListener("touchstart",e=>{const im=e.target.closest&&e.target.closest("#mimg");swX=im?e.touches[0].clientX:null;},{passive:true});
R.addEventListener("touchend",e=>{if(swX===null)return;const dx=e.changedTouches[0].clientX-swX;swX=null;if(Math.abs(dx)<60)return;openPage(ui.mushaf.page+(dx>0?1:-1));render();},{passive:true});
const G=(l,f,m)=>l&&l.male?m:f;
const ids=()=>state?Object.keys(state.learners).sort((a,b)=>(L(a).sort||0)-(L(b).sort||0)):[];

function learnedPagesOf(l,s){const r=l.learned[s];if(!r)return[];const ps=new Set();for(const[f,t]of r){for(let p=pageOf(aid(s,f));p<=pageOf(aid(s,t));p++)ps.add(p);}return[...ps];}
function totalPages(l){const ps=new Set();for(const s in l.learned)learnedPagesOf(l,+s).forEach(p=>ps.add(p));return ps.size;}
function totalAyahs(l){let n=0;for(const s in l.learned)n+=countR(l.learned[s]);return n;}
function fullSuras(l){let n=0;for(const s in l.learned)if(countR(l.learned[s])>=S(+s).ayahs)n++;return n;}
const isFull=(l,s)=>countR(l.learned[s])>=S(s).ayahs;
function weakAyCount(l,s){return((l.weakAy||{})[s]||[]).length;}
function statusOf(l,s){const c=countR(l.learned[s]);const full=c>=S(s).ayahs;if(full&&!l.weak[s]&&!(l.mur||{})[s]&&!weakAyCount(l,s))return"solid";if(c>0||l.weak[s]||(l.task&&l.task.s===s))return"work";return"ahead";}
const SCOPE30=[];for(let s=78;s<=114;s++)SCOPE30.push(s);
const ALL=[];for(let s=1;s<=114;s++)ALL.push(s);
const scopeOf=l=>l.scope==="juz30"?SCOPE30:ALL;
const scopeAyahs=l=>scopeOf(l).reduce((a,s)=>a+S(s).ayahs,0);

function oldChunkPages(pages){const j=pages/20;return j<5?20:j<10?30:j<15?40:j<20?50:60;}
function repetition(l){
  const order=(l.order||[]).filter(s=>countR(l.learned[s])>0);
  const recent=[],seen=new Set();
  for(let i=order.length-1;i>=0;i--){const s=order[i],ps=learnedPagesOf(l,s);if(seen.size>=(l.recentPages||10)&&ps.some(p=>!seen.has(p)))break;recent.unshift(s);ps.forEach(p=>seen.add(p));}
  const old=order.slice(0,order.length-recent.length);
  let oldToday=[];
  if(old.length){const chunk=oldChunkPages(totalPages(l));const start=(l.oldPos||0)%old.length;const ps=new Set();
    for(let k=0;k<old.length&&ps.size<chunk;k++){const s=old[(start+k)%old.length];oldToday.push(s);learnedPagesOf(l,s).forEach(p=>ps.add(p));}}
  return{recent,old,oldToday,recentPages:seen.size};
}
function groupLabel(list,l){
  if(!list.length)return"";
  const sorted=[...list].sort((a,b)=>a-b);const groups=[];
  for(const s of sorted){const g=groups[groups.length-1];if(g&&s===g[1]+1)g[1]=s;else groups.push([s,s]);}
  return groups.map(([a,b])=>{
    const part=s=>{const r=l.learned[s];return isFull(l,s)?S(s).ru:`${S(s).ru} ${fmtR(r)}`;};
    return a===b?part(a):`${part(a)} → ${part(b)}`;}).join(" · ");
}

function nextPortion(l,fromS,fromT){
  let s=fromS,t=fromT,guard=0;
  while(guard++<230){
    if(s<1||s>114)return null;
    const n=S(s).ayahs;const learned=l.learned[s]||[];
    let f=t+1;
    while(f<=n&&learned.some(r=>f>=r[0]&&f<=r[1]))f++;
    if(f<=n){let e=Math.min(n,f+l.perDay-1);for(let k=f;k<=e;k++){if(learned.some(r=>k>=r[0]&&k<=r[1])){e=k-1;break;}}if(n-e===1&&!learned.some(r=>n>=r[0]&&n<=r[1]))e=n;return{s,f,t:e};}
    s=s+(l.dir||-1);t=0;
  }
  return null;
}
function suggestNext(l){
  if(l.task)return{s:l.task.s,f:l.task.f,t:l.task.t};
  const order=l.order||[];const last=order[order.length-1];
  if(last){const r=l.learned[last]||[];const end=r.length?r[r.length-1][1]:0;return nextPortion(l,last,end)||{s:1,f:1,t:Math.min(l.perDay,7)};}
  return nextPortion(l,114,0);
}

// ---------- persistence ----------
function setStatus(msg,err){const el=$id("status");if(!msg){el.hidden=true;return;}el.hidden=false;el.textContent=msg;el.className="status"+(err?" err":"");}
let saveTimer=null;
function save(){dirty=true;clearTimeout(saveTimer);saveTimer=setTimeout(flush,350);}
async function flush(){
  if(writing){pendingWrite=true;return;}
  writing=true;dirty=false;
  try{await API.save(JSON.parse(JSON.stringify(state)));setStatus(API.note?API.note():"");}
  catch(e){setStatus("Не удалось сохранить: "+(e&&e.message||"ошибка")+". Изменения пока только на этом устройстве.",true);}
  writing=false;if(pendingWrite){pendingWrite=false;flush();}
}
function logEv(l,ev){l.log=(l.log||[]);l.log.push(ev);if(l.log.length>300)l.log=l.log.slice(-300);}
function dayRec(l,k){l.days=l.days||{};if(!l.days[k])l.days[k]={};const keys=Object.keys(l.days).sort();if(keys.length>120)for(const old of keys.slice(0,keys.length-120))delete l.days[old];return l.days[k];}

// ---------- toast ----------
let toastT=null;
function toast(msg){const t=$id("toast");t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,4200);}

// ---------- actions ----------
const act={
  passed(id){const l=L(id),t=l.task;if(!t)return;const k=today();
    l.learned[t.s]=addRange(l.learned[t.s],t.f,t.t);
    if(!(l.order||[]).includes(t.s)){l.order=(l.order||[]).concat([t.s]);}
    const d=dayRec(l,k);d.got=(d.got||[]).concat([[t.s,t.f,t.t]]);d.fixed=false;
    logEv(l,{d:k,s:t.s,f:t.f,t:t.t,r:"ok"});
    const nx=nextPortion(l,t.s,t.t);
    l.task=nx?{s:nx.s,f:nx.f,t:nx.t,at:k,fails:0}:null;
    save();render();
    toast(`${S(t.s).ru}, ${ay(t.f,t.t)} — в выученном.${nx?` Следующее: ${S(nx.s).ru}, ${ay(nx.f,nx.t)}.`:""}`);
  },
  failed(id){const l=L(id),t=l.task;if(!t)return;t.fails=(t.fails||0)+1;logEv(l,{d:today(),s:t.s,f:t.f,t:t.t,r:"fail"});save();render();
    toast(t.fails>=2?"Остаётся на завтра. Попробуй учить по одному аяту: прочитала — по памяти — проверила.":"Остаётся на завтра. Отмечено «"+G(l,"не сдала","не сдал")+"».");},
  setTask(id,s,f,t){const l=L(id);l.task={s,f,t,at:today(),fails:0};ui.editing[id]=false;save();render();toast(`Задано: ${S(s).ru}, ${ay(f,t)}`);},
  clearTask(id){L(id).task=null;ui.editing[id]=false;save();render();},
  toggleRep(id,v){const l=L(id);const d=dayRec(l,today());const was=!!d.rep;d.rep=v;
    if(v&&!was){const r=repetition(l);if(r.old.length)l.oldPos=((l.oldPos||0)+r.oldToday.length)%r.old.length;d.oldDone=r.oldToday;}
    if(!v&&was&&d.oldDone){const r=repetition(l);if(r.old.length)l.oldPos=(((l.oldPos||0)-d.oldDone.length)%r.old.length+r.old.length)%r.old.length;delete d.oldDone;}
    save();render();},
  toggleFixed(id,v){dayRec(L(id),today()).fixed=v;save();render();},
  addLearned(id,s,f,t){const l=L(id);l.learned[s]=addRange(l.learned[s],f,t);if(!(l.order||[]).includes(s))l.order=(l.order||[]).concat([s]);logEv(l,{d:today(),s,f,t,r:"add"});save();render();toast(`${S(s).ru}, ${ay(f,t)} — отмечено выученным.`);},
  markFull(id,s){act.addLearned(id,s,1,S(s).ayahs);},
  toggleWeak(id,s){const l=L(id);if(l.weak[s])delete l.weak[s];else l.weak[s]=true;save();render();},
  toggleMur(id,s){const l=L(id);l.mur=l.mur||{};if(l.mur[s])delete l.mur[s];else l.mur[s]=true;save();render();toast(l.mur[s]?`${S(s).ru} — в списке на мураджаа.`:`${S(s).ru} убрана из мураджаа.`);},
  toggleWeakAy(id,s,n){const l=L(id);l.weakAy=l.weakAy||{};const arr=l.weakAy[s]||[];const i=arr.indexOf(n);
    if(i>=0)arr.splice(i,1);else{arr.push(n);arr.sort((a,b)=>a-b);}
    if(arr.length)l.weakAy[s]=arr;else delete l.weakAy[s];save();render();
    toast(i>=0?`${S(s).ru} ${n}: отметка снята.`:`${S(s).ru} ${n} — слабый аят у ${l.name}. Нажми ещё раз, чтобы снять.`);},
  clearWeakAy(id,s){const l=L(id);if(l.weakAy)delete l.weakAy[s];save();render();},
  wipe(id,s){const l=L(id);delete l.learned[s];delete l.weak[s];if(l.mur)delete l.mur[s];if(l.weakAy)delete l.weakAy[s];l.order=(l.order||[]).filter(x=>x!==s);save();render();toast(`${S(s).ru}: отметки стёрты.`);},
  perDay(id,v){const l=L(id);l.perDay=Math.max(1,Math.min(40,v|0||1));save();render();},
  toggleErr(id,s,n,w){const l=L(id);l.errs=l.errs||[];const k=s+":"+n+":"+w,i=l.errs.indexOf(k);
    if(i>=0){l.errs.splice(i,1);if(l.errNotes)delete l.errNotes[k];}else l.errs.push(k);save();render();},
  errNote(id,k,v){const l=L(id);l.errNotes=l.errNotes||{};v=String(v||"").trim().slice(0,200);if(v)l.errNotes[k]=v;else delete l.errNotes[k];save();},
  fixErr(id,k){const l=L(id);l.errs=(l.errs||[]).filter(x=>x!==k);if(l.errNotes)delete l.errNotes[k];save();render();toast("Машаа Аллах, исправлено. Слово убрано из списка.");},
  saveLesson(id){const l=L(id),d=lesDraft(id);
    if(!d.h&&!d.r){toast("Поставь хотя бы одну оценку звёздами.");return;}
    l.lessons=(l.lessons||[]).concat([{d:today(),t:String(d.t==null?lastGot(l):d.t).trim().slice(0,120),h:d.h||0,r:d.r||0,rt:String(d.rt||"").trim().slice(0,120)}]).slice(-200);
    ui.les[id]=null;ui.gpOpen[id]=false;save();render();toast("Урок оценён. Средние баллы — во вкладке «Прогресс».");},
  delLesson(id,i){const l=L(id);if(!l.lessons||!l.lessons[i])return;l.lessons.splice(i,1);ui.lesDel=null;save();render();toast("Оценка урока удалена.");},
};

// ---------- rendering ----------
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function suraOptions(sel){let h="";for(let n=1;n<=114;n++)h+=`<option value="${n}"${n===sel?" selected":""}>${n}. ${esc(S(n).ru)} (${S(n).ayahs})</option>`;return h;}

function taskForm(id,kind,pref){
  const p=pref||{s:114,f:1,t:1};
  return `<form class="form" data-form="${kind}" data-id="${id}">
    <label>Сура<select id="${kind}-s-${id}" name="s">${suraOptions(p.s)}</select></label>
    <label>С аята<input id="${kind}-f-${id}" name="f" type="number" min="1" value="${p.f}"></label>
    <label>По аят<input id="${kind}-t-${id}" name="t" type="number" min="1" value="${p.t}"></label>
    <button class="btn primary" type="submit">${kind==="add"?"Отметить":"Задать"}</button>
  </form>`;
}

function methodBlock(){
  return `<details><summary>Как учить: первый метод</summary>
  <ol class="method">
    <li>Прочитай аят из мусхафа <b>как можно меньше раз</b>, вслух.</li>
    <li>Сразу повтори по памяти. Запнулась — сначала напрягись и вспомни сама, потом подглядывай.</li>
    <li>Проверь по мусхафу. Есть ошибки или паузы — ещё раз по памяти.</li>
    <li>Выучила следующий аят — соедини со всеми предыдущими: по памяти, потом проверка.</li>
    <li>Отрывок выучен, когда читаешь его <b>быстро, без ошибок и пауз</b>. Тогда жми «Сдала» («Сдал»).</li>
    <li>Сразу закрепи: больше по памяти, чем с мусхафа (3–4 раза наизусть, 1–2 по мусхафу), и так после каждой молитвы.</li>
  </ol>
  <p class="note">Число повторов не фиксируй: каждый аят разный. Ставь таймер и старайся уложиться быстрее, чем вчера.</p>
  </details>`;
}

function learnerToday(id){
  const l=L(id),k=today(),wd=isoWd(k),d=(l.days||{})[k]||{};
  const rest=wd===(l.restDay||5), lesson=(l.lessonDays||[]).includes(wd);
  const r=repetition(l);
  const weak=Object.keys(l.weak||{}).map(Number).filter(s=>countR(l.learned[s])>0);
  const mur=Object.keys(l.mur||{}).map(Number).sort((a,b)=>b-a);
  const wAy=Object.keys(l.weakAy||{}).map(Number).sort((a,b)=>b-a);
  const repDone=!!d.rep, got=d.got||[];
  let h=`<section class="learner"><div class="lhead"><h2>${esc(l.name)}</h2></div><div class="card">`;
  if(rest)h+=`<div class="callout rest">Пятница: без нового отрывка. Повтори выученное и пройди слабые места.</div>`;
  else if(lesson&&l.lessonLabel){
    const since=lastLessonGot(l,k);
    h+=`<div class="callout">${esc(l.lessonLabel)}${since.length?`. Сдать: ${since.map(g=>`${esc(S(g[0]).ru)} ${g[1]===g[2]?g[1]:g[1]+"–"+g[2]}`).join(", ")}`:""}.</div>`;}
  // step 1: repetition
  h+=`<div class="step ${repDone?"done":""}"><div class="num">${repDone?"✓":"1"}</div><div class="step-body">
     <div class="label">Сначала повторить</div>`;
  if(!r.recent.length)h+=`<div class="note">Пока нечего повторять: выученного ещё нет.</div>`;
  else{
    h+=`<div><b>Недавнее</b> · ${r.recentPages} стр.: ${esc(groupLabel(r.recent,l))}</div>`;
    if(r.oldToday.length)h+=`<div><b>Давнее на сегодня</b>: ${esc(groupLabel(r.oldToday,l))}</div>`;
    if(mur.length)h+=`<div><b>Мураджаа</b>:</div><div class="chips">${mur.map(s=>`<span class="chip mur">${esc(S(s).ru)}</span>`).join("")}</div>`;
    if(weak.length)h+=`<div><b>Слабые суры</b>:</div><div class="chips">${weak.map(s=>`<span class="chip weak">${esc(S(s).ru)}</span>`).join("")}</div>`;
    if(wAy.length)h+=`<div><b>Слабые аяты</b>:</div><div class="chips">${wAy.map(s=>`<button class="chip weak" data-act="open" data-page="${pageOf(aid(s,l.weakAy[s][0]))}" data-s="${s}" data-a="${l.weakAy[s][0]}" data-for="${id}">${esc(S(s).ru)} ${l.weakAy[s].join(", ")}</button>`).join("")}</div>`;
    h+=`<div class="note">По памяти, сверяйся с мусхафом только где сомневаешься. Можно разбить на части после молитв.</div>`;
    h+=`<label class="check"><input type="checkbox" id="rep-${id}" data-act="rep" data-id="${id}" ${repDone?"checked":""}> ${G(l,"Повторила","Повторил")}</label>`;
  }
  h+=`</div></div>`;
  // step 2: new
  const t=l.task;const gotToday=got.length>0;
  h+=`<div class="step ${gotToday?"done":""}"><div class="num">${gotToday?"✓":"2"}</div><div class="step-body">`;
  if(gotToday){
    h+=`<div class="label">Выучено сегодня</div><div>${got.map(g=>`<b>${esc(S(g[0]).ru)}</b>, ${ay(g[1],g[2])}`).join("; ")}</div>
    <div class="callout okc">Закрепи до завтрашнего утра: по 3–4 раза наизусть и 1–2 раза по мусхафу после каждой молитвы.</div>
    <label class="check"><input type="checkbox" id="fix-${id}" data-act="fix" data-id="${id}" ${d.fixed?"checked":""}> ${G(l,"Закрепила","Закрепил")}</label>`;
    if(t)h+=`<div class="note">Следующее, на завтра: ${esc(S(t.s).ru)}, ${ay(t.f,t.t)}.</div>`;
  }else{
    h+=`<div class="label">${rest?"Ждёт до субботы":"Учит сейчас"}</div>`;
    h+=taskBlock(id);
  }
  h+=`</div></div>`;
  h+=methodBlock();
  h+=`</div>${errCard(id)}${gradePanel(id)}</section>`;
  return h;
}
function lastLessonGot(l,k){const days=l.days||{};const keys=Object.keys(days).filter(x=>x<k).sort().reverse();const out=[];
  for(const x of keys){(days[x].got||[]).slice().reverse().forEach(g=>out.unshift(g));if((l.lessonDays||[]).includes(isoWd(x)))break;}
  return out;}

function taskBlock(id){
  const l=L(id),t=l.task;
  if(ui.editing[id]||!t){
    return `${t?"":`<div class="note">Задание не задано.</div>`}${taskForm(id,"task",suggestNext(l))}${t?`<button class="link" data-act="cancelEdit" data-id="${id}">Отменить</button>`:""}`;
  }
  const s=S(t.s),pg=pageOf(aid(t.s,t.f)),whole=t.f===1&&t.t===s.ayahs;
  return `<div class="task-title">${t.s}. ${esc(s.ru)} <span class="ar">${esc(s.ar)}</span></div>
   <div class="meta"><strong>${whole?`целиком, ${s.ayahs} аятов`:ay(t.f,t.t)}</strong><span>стр. ${pg}</span><span>задано ${short(t.at)}</span>${t.fails?`<span>${G(l,"не сдала","не сдал")} ${t.fails} ${t.fails===1?"раз":"раза"}</span>`:""}</div>
   <div class="btns"><button class="btn ok" data-act="pass" data-id="${id}">${G(l,"Сдала","Сдал")}</button><button class="btn no" data-act="fail" data-id="${id}">${G(l,"Не сдала","Не сдал")}</button>
   <button class="btn" data-act="open" data-page="${pg}" data-s="${t.s}" data-a="${t.f}" data-for="${id}">В мусхафе</button></div>
   <button class="link" data-act="edit" data-id="${id}">Изменить задание</button>`;
}

function viewToday(){
  const k=today(),d=parseKey(k);
  const pending=ids().filter(id=>L(id).task&&!((L(id).days||{})[k]||{}).got).length;
  let h=``;
  h+=ids().map(learnerToday).join("");
  return h;
}

// ---------- arch window ----------
const JEWEL_COOL=["#2457A6","#1E8A5A","#1F8E97","#6D3A9C"],JEWEL_WARM=["#B3263E","#C9831C","#A8862A","#8E2A5C"];
const ARCH=(()=>{
  const segs=[[[40,250],[40,150],[122,116],[170,76]],[[170,76],[186,62],[196,48],[200,26]],[[200,26],[204,48],[214,62],[230,76]],[[230,76],[278,116],[360,150],[360,250]]];
  const poly=[[40,548],[40,250]];
  for(const[p0,p1,p2,p3]of segs)for(let k=1;k<=24;k++){const t=k/24,u=1-t;poly.push([0,1].map(d=>u*u*u*p0[d]+3*u*u*t*p1[d]+3*u*t*t*p2[d]+t*t*t*p3[d]));}
  poly.push([360,548]);
  const d="M40 548L40 250"+segs.map(s=>`C${s[1].join(" ")} ${s[2].join(" ")} ${s[3].join(" ")}`).join("")+"L360 548Z";
  const pip=p=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[xi,yi]=poly[i],[xj,yj]=poly[j];if(((yi>p[1])!==(yj>p[1]))&&p[0]<(xj-xi)*(p[1]-yi)/(yj-yi)+xi)c=!c;}return c;};
  return{d,pip};
})();
function starPoly(cx,cy,a){const pts=[],ro=a*Math.SQRT2,ri=a/Math.cos(Math.PI/8);for(let k=0;k<16;k++){const ang=k*Math.PI/8,r=k%2?ri:ro;pts.push([cx+r*Math.cos(ang),cy+r*Math.sin(ang)]);}return pts;}
function crossPoly(cx,cy,a){const b=(Math.SQRT1_2-.5)*2*a,dd=b;const P=[[-a,-a],[-b,-a],[0,-a+dd],[b,-a],[a,-a],[a,-b],[a-dd,0],[a,b],[a,a],[b,a],[0,a-dd],[-b,a],[-a,a],[-a,b],[-a+dd,0],[-a,-b]];return P.map(([x,y])=>[cx+x,cy+y]);}
const LAYOUT={};
function archCells(s){
  const a=s/2,cells=[];
  for(let j=0;j<=Math.ceil(560/s)+1;j++)for(let i=-Math.ceil(200/s)-1;i<=Math.ceil(200/s)+1;i++){
    const cx=200+i*s,cy=548-j*s;if(cy<0)continue;
    const star=((i+j)%2+2)%2===0,poly=star?starPoly(cx,cy,a):crossPoly(cx,cy,a);
    const probe=[[cx,cy]].concat(poly.filter((_,k)=>star?k%2===0:k%4===0));
    const frac=probe.filter(p=>ARCH.pip(p)).length/probe.length;
    if(frac===0&&!poly.some(p=>ARCH.pip(p)))continue;
    const w=star?a*1.55:a*1.25,h=star?a*1.6:a*1.3;
    const fits=[[cx-w/2,cy-h/2],[cx+w/2,cy-h/2],[cx-w/2,cy+h/2],[cx+w/2,cy+h/2]].every(p=>ARCH.pip(p))&&ARCH.pip([cx,cy-a*1.05]);
    cells.push({c:[cx,cy],poly,star,frac:fits?frac:Math.min(frac,.5),w,h});}
  return cells;
}
function heartLayout(n){
  if(LAYOUT[n])return LAYOUT[n];
  let lo=10,hi=110;for(let it=0;it<26;it++){const mid=(lo+hi)/2;if(archCells(mid).filter(c=>c.frac>=.6).length>=n)lo=mid;else hi=mid;}
  const all=archCells(lo);
  const ranked=all.map((c,i)=>[c,i]).filter(([c])=>c.frac>=.6).sort((x,y)=>y[0].frac-x[0].frac||Math.abs(x[0].c[0]-200)-Math.abs(y[0].c[0]-200)||y[0].c[1]-x[0].c[1]);
  const chosen=new Set(ranked.slice(0,n).map(([,i])=>i));
  const slots=all.filter((_,i)=>chosen.has(i)).sort((x,y)=>x.c[1]-y.c[1]||x.c[0]-y.c[0]);
  const deco=all.filter((_,i)=>!chosen.has(i));
  return(LAYOUT[n]={slots,deco,s:lo});
}
function arW(t){try{const c=arW.c||(arW.c=document.createElement("canvas").getContext("2d"));c.font='100px "Amiri","Amiri Quran","Traditional Arabic",serif';return c.measureText(t).width/100*1.06;}catch(e){return t.length*.62;}}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{try{render();}catch(e){}});
function heartSVG(id){
  const l=L(id),list=scopeOf(l),n=list.length,{slots,deco,s:sz}=heartLayout(n),big=n<60;
  const P=poly=>"M"+poly.map(p=>p[0].toFixed(1)+" "+p[1].toFixed(1)).join("L")+"Z";
  const lead=Math.max(1.4,sz*0.075).toFixed(1);
  let glass="",marks="";
  slots.forEach((cell,i)=>{const s=list[i],c=countR(l.learned[s]),j=juzOf(S(s).first),full=isFull(l,s);
    const wk=l.weak[s]||weakAyCount(l,s);
    const fill=wk?"var(--weakfill)":c>0?"var(--learn)":"var(--glass)",op=c>0&&!full&&!wk?.5:1,ink=wk||(c>0&&full)?"#fff":"var(--ink)";
    const[x,y]=cell.c,ar=S(s).ar,a2=sz/2,k=sz/60;
    const fn=Math.max(4,9*k),availW=(cell.star?1.7:1.12)*a2-2;
    const fa=Math.min(15*k,availW/arW(ar),(cell.star?1.5:1.2)*a2-fn*1.05);
    const lines=[[`${s}`,`font:600 ${fn.toFixed(1)}px var(--f-body)`,fn]];if(fa>=3.5)lines.push([ar,`font:${fa.toFixed(1)}px var(--f-ar)`,fa]);
    const hT=lines.reduce((a,b)=>a+b[2]*1.05,0);let yy=y-hT/2;
    const txt=lines.map(([t,st,z])=>{yy+=z*1.05;return `<text x="${x.toFixed(1)}" y="${(yy-z*.22).toFixed(1)}" text-anchor="middle" fill="${ink}" style="${st}">${esc(t)}</text>`;}).join("");
    glass+=`<g class="hcell" data-act="sel" data-id="${id}" data-s="${s}" role="button" aria-label="${s}. ${esc(S(s).ru)}"><path d="${P(cell.poly)}" fill="${fill}" fill-opacity="${op}" stroke="var(--frame)" stroke-width="${lead}" stroke-linejoin="round"/>${txt}</g>`;
    const sel=ui.sel[id]===s,mur=(l.mur||{})[s];
    if(mur)marks+=`<path d="${P(cell.poly)}" fill="none" stroke="var(--mur)" stroke-width="${(Math.max(2.6,sz*.075)).toFixed(1)}" pointer-events="none" stroke-linejoin="round"/>`;
    if(sel)marks+=`<path d="${P(cell.poly)}" fill="none" stroke="var(--ink)" stroke-width="2" pointer-events="none" stroke-linejoin="round"/>`;});
  const decoG=deco.map(c=>`<path d="${P(c.poly)}" fill="var(--glass-dec)" stroke="var(--frame)" stroke-width="${lead}" stroke-linejoin="round"/>`).join("");
  const cid="arch-"+id;
  return `<div class="hscroll${big?"":" wide"}"><svg viewBox="16 0 368 572" role="img" aria-label="Витраж хифза: ${n} сур">
   <defs><clipPath id="${cid}"><path d="${ARCH.d}"/></clipPath>
   <linearGradient id="sheen-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".06"/></linearGradient></defs>
   <path d="M200 4 C206 12 210 17 210 22 A10 10 0 0 1 190 22 C190 17 194 12 200 4Z" fill="var(--frame)"/>
   <path d="${ARCH.d}" fill="var(--glass-dec)"/>
   <g clip-path="url(#${cid})">${decoG}${glass}${marks}<rect x="0" y="0" width="400" height="560" fill="url(#sheen-${id})" pointer-events="none"/></g>
   <path d="${ARCH.d}" fill="none" stroke="var(--frame)" stroke-width="12" stroke-linejoin="round" pointer-events="none"/>
   <path d="${ARCH.d}" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-linejoin="round" pointer-events="none" opacity=".55"/>
   <rect x="22" y="548" width="356" height="16" rx="3" fill="var(--frame)"/></svg></div>${big?"":`<p class="note" style="text-align:center">На телефоне витраж листается вбок.</p>`}`;
}

function suraInfo(id){
  const l=L(id),s=ui.sel[id];if(!s)return`<p class="note">Нажми на стёклышко в витраже или на номер суры, чтобы отметить мураджаа, слабую суру или посмотреть подробности.</p>`;
  const x=S(s),c=countR(l.learned[s]),st=statusOf(l,s),pg=pageOf(x.first);
  const stTxt=st==="solid"?"выучена твёрдо":(l.mur||{})[s]&&c>=x.ayahs?"выучена, на мураджаа":c>=x.ayahs?"выучена, нужно укрепить":c>0?`выучено ${fmtR(l.learned[s])} из ${x.ayahs}`:(l.task&&l.task.s===s?"учит сейчас":"ещё не выучена");
  const wa=(l.weakAy||{})[s]||[];
  return `<div class="info"><div class="task-title" style="font-size:19px">${s}. ${esc(x.ru)} <span class="ar">${esc(x.ar)}</span></div>
   <div class="meta"><span>джуз ${juzOf(x.first)}</span><span>${x.ayahs} аятов</span><span>стр. ${pg}</span><strong>${stTxt}</strong></div>
   <div class="btns">${c<x.ayahs?`<button class="btn" data-act="full" data-id="${id}" data-s="${s}">Выучена целиком</button>`:""}
   ${c>0?`<button class="btn" data-act="mur" data-id="${id}" data-s="${s}">${(l.mur||{})[s]?"Убрать из мураджаа":"На мураджаа"}</button>`:""}
   ${c>0?`<button class="btn" data-act="weak" data-id="${id}" data-s="${s}">${l.weak[s]?"Уже не слабая":"Слабая сура"}</button>`:""}
   <button class="btn" data-act="open" data-page="${pg}" data-s="${s}" data-a="1" data-for="${id}">В мусхафе</button>
   ${c>0||l.weak[s]?`<button class="link" data-act="wipe" data-id="${id}" data-s="${s}">Стереть отметки</button>`:""}</div>
   <div class="note">${wa.length?`Слабые аяты: <b>${wa.join(", ")}</b>. `:""}Слабые аяты отмечаются нажатием на аят в мусхафе.${wa.length?` <button class="link" data-act="clearAy" data-id="${id}" data-s="${s}">Снять все</button>`:""}</div></div>`;
}

function viewLearners(){
  if(!ui.learner&&ids().length===1)ui.learner=ids()[0];
  if(!ui.learner){
    return `<div class="list">${ids().map(id=>{const l=L(id),t=l.task,a=totalAyahs(l);
      return `<button class="card lcard" data-act="learner" data-id="${id}"><div class="row"><h2>${esc(l.name)}</h2><span class="note">${a} аятов · ${fullSuras(l)} сур${Object.keys(l.mur||{}).length?` · мураджаа: ${Object.keys(l.mur).length}`:""}</span></div>
      <div class="meta">${t?`<span>учит: <strong>${esc(S(t.s).ru)}, ${ay(t.f,t.t)}</strong></span>`:"<span>задание не задано</span>"}<span>${l.perDay} ${l.perDay===1?"аят":l.perDay<5?"аята":"аятов"} в день</span></div></button>`;}).join("")}</div>`;
  }
  const id=ui.learner,l=L(id),a=totalAyahs(l);
  const sc=scopeOf(l),solid=sc.filter(s=>statusOf(l,s)==="solid").length,work=sc.filter(s=>statusOf(l,s)==="work").length;
  const scA=scopeAyahs(l),inScope=sc.reduce((n,s)=>n+countR(l.learned[s]),0);
  let cells="";for(const s of scopeOf(l))cells+=`<button class="cell ${statusOf(l,s)}${(l.mur||{})[s]?" mur":(l.weak[s]||weakAyCount(l,s))?" weakc":""}${ui.sel[id]===s?" sel":""}" data-act="sel" data-id="${id}" data-s="${s}" aria-label="${s}. ${esc(S(s).ru)}">${s}</button>`;
  let legend="";for(let j=1;j<=30;j++)legend+=`<span style="background:${juzColor(j)}">${j}</span>`;
  return `${ids().length>1?`<button class="link back" data-act="learners">← Все</button>`:""}
   <div class="row"><h2 style="font-size:28px">${esc(l.name)}</h2><div class="stats"><div class="stat"><b>${a}</b><span>аятов · ${(inScope/scA*100).toFixed(1).replace(".",",")}% ${l.scope==="juz30"?"30 джуза":"Корана"}</span></div><div class="stat"><b>${fullSuras(l)}</b><span>сур целиком</span></div></div></div>
   <div class="card"><div class="label">Учит сейчас</div>${taskBlock(id)}</div>
   ${errCard(id)}${lessonsCard(id)}
   <div class="card heart"><h3>Витраж хифза${l.scope==="juz30"?": 30 джуз":""}</h3>${heartSVG(id)}
   <div class="keys" style="justify-content:center"><span><i style="background:var(--learn);border-color:transparent"></i>выучена</span><span><i style="background:var(--learn);opacity:.5;border-color:transparent"></i>частично</span><span><i style="background:var(--weakfill);border-color:transparent"></i>слабая или слабые аяты</span><span><i style="border:2px solid var(--mur)"></i>мураджаа</span></div></div>
   <div class="card" id="sura-info">${suraInfo(id)}</div>
   <div class="card"><h3>Карта сур</h3><div class="keys"><span><i style="background:var(--ok);border-color:var(--ok)"></i>${solid} твёрдо</span><span><i style="background:var(--warn-soft)"></i>${work} учит или укрепить</span><span><i></i>${sc.length-solid-work} впереди</span><span><i style="box-shadow:inset 0 -3px 0 var(--mur)"></i>мураджаа</span></div>
   <div class="grid">${cells}</div></div>
   <div class="card"><h3>${G(l,"Выучила","Выучил")} новый отрывок</h3><p class="note">Если ${G(l,"выучила","выучил")} что-то вне плана или с устазой.</p>${taskForm(id,"add",{s:ui.sel[id]||(l.task?l.task.s:114),f:1,t:ui.sel[id]?S(ui.sel[id]).ayahs:1})}</div>
   <div class="card"><h3>Настройки</h3><label class="row" style="align-items:center"><span>Аятов в день</span><input type="number" id="perday-${id}" data-act="perday" data-id="${id}" min="1" max="40" value="${l.perDay}" style="width:90px"></label>
   <p class="note">Новые задания после «${G(l,"Сдала","Сдал")}» берутся этим размером.</p></div>`;
}

// ---------- errors in words, lesson grades, fireworks (по мотивам приложения Седы) ----------
const MARK_ONLY=/^[ؐ-ًؚ-ٰٟۖ-ۭ\s]+$/;
function ayWords(l,s,n,txt){
  const bad=l?new Set((l.errs||[]).filter(k=>k.startsWith(s+":"+n+":")).map(k=>+k.split(":")[2])):null;
  if(!bad||!bad.size)return esc(txt);
  return txt.split(" ").map((w,i)=>bad.has(i)?`<span class="ewbad">${esc(w)}</span>`:esc(w)).join(" ");
}
function errBox(){
  const e=ui.err,id=ui.mushaf.hlFor,l=L(id),words=(QTEXT[aid(e.s,e.n)-1]||"").split(" ");
  const bad=i=>(l.errs||[]).includes(e.s+":"+e.n+":"+i),k=e.w!=null?e.s+":"+e.n+":"+e.w:null;
  const wa=((l.weakAy||{})[e.s]||[]).includes(e.n);
  return `<div class="errbox" dir="ltr" lang="ru"><div class="eh"><b>${esc(S(e.s).ru)}, аят ${e.n}</b><button class="link" data-act="errclose">Готово</button></div>
   <div class="note">Нажми на слово, где была ошибка. Чтобы снять, нажми на него ещё раз.</div>
   <div class="ewords" dir="rtl" lang="ar">${words.map((w,i)=>MARK_ONLY.test(w)?`<span class="ewm">${esc(w)}</span>`:`<button class="ew${bad(i)?" bad":""}${e.w===i?" sel":""}" data-act="errw" data-w="${i}">${esc(w)}</button>`).join("")}</div>
   ${k&&bad(e.w)?`<input type="text" class="errnote" data-act="errnote" data-k="${k}" value="${esc((l.errNotes||{})[k]||"")}" placeholder="Заметка: огласовка, буква, пропуск…" aria-label="Заметка к слову">`:""}
   <div class="btns"><button class="btn${wa?" on":""}" data-act="weakay" data-s="${e.s}" data-n="${e.n}" aria-pressed="${wa}">${wa?"Снять «слабый аят»":"Отметить аят слабым"}</button></div></div>`;
}
function errCard(id){
  const l=L(id),rows=(l.errs||[]).map(k=>{const[s,n,w]=k.split(":").map(Number);return{k,s,n,w};}).filter(e=>e.s>=1&&e.s<=114&&e.n>=1&&e.n<=S(e.s).ayahs).sort((a,b)=>b.s-a.s||a.n-b.n||a.w-b.w);
  if(!rows.length)return "";
  return `<div class="card errcard"><h3>Над чем поработать</h3><p class="note">Слова, где были ошибки. Прочитай слово отдельно, потом весь аят.</p>${rows.map(e=>{
    const word=(QTEXT[aid(e.s,e.n)-1]||"").split(" ")[e.w]||"",note=(l.errNotes||{})[e.k]||"";
    return `<div class="enrow"><button class="enw" data-act="open" data-page="${pageOf(aid(e.s,e.n))}" data-s="${e.s}" data-a="${e.n}" data-w="${e.w}" data-for="${id}" aria-label="Открыть в мусхафе"><span class="ar" lang="ar" dir="rtl">${esc(word)}</span><small>${esc(S(e.s).ru)}, ${e.n}</small></button><div class="ennote">${note?esc(note):`<span class="dim">без заметки</span>`}</div><button class="link" data-act="errfix" data-id="${id}" data-k="${e.k}">${G(l,"Исправила","Исправил")}</button></div>`;}).join("")}</div>`;
}
const GL={h:"Хифз",r:"Повтор"};
const pl=(n,a,b,c)=>{const m=n%100,d=n%10;return m>10&&m<20?c:d===1?a:d>=2&&d<=4?b:c;};
function lastGot(l){const ks=Object.keys(l.days||{}).sort().reverse();for(const k of ks){const g=l.days[k].got||[];if(g.length){const x=g[g.length-1];return `${S(x[0]).ru}, ${x[1]===x[2]?x[1]:x[1]+"–"+x[2]}`;}}
  return l.task?`${S(l.task.s).ru}, ${l.task.f===l.task.t?l.task.f:l.task.f+"–"+l.task.t}`:"";}
function lesDraft(id){return ui.les[id]||(ui.les[id]={h:0,r:0,t:null,rt:""});}
function starsRow(id,f,v){let b="";for(let k=1;k<=5;k++)b+=`<button type="button" class="sb${v>=k?" on":""}" data-act="lesst" data-id="${id}" data-f="${f}" data-v="${k}" aria-label="${GL[f]}: ${k} из 5">★</button>`;
  return `<div class="gr"><span class="gl">${GL[f]}</span><span class="gs">${b}</span></div>`;}
function gradePanel(id){const d=lesDraft(id),l=L(id);
  return `<details class="card gpanel"${ui.gpOpen[id]?" open":""}><summary>Оценить урок</summary><div class="gbody">
   <label class="gl2">${G(l,"Что сдавала","Что сдавал")}<input type="text" data-act="lesin" data-id="${id}" data-f="t" value="${esc(d.t==null?lastGot(l):d.t)}" placeholder="Например: Ан-Наба, 1–10"></label>
   ${starsRow(id,"h",d.h)}
   <label class="gl2">Что повторяли<input type="text" data-act="lesin" data-id="${id}" data-f="rt" value="${esc(d.rt)}" placeholder="Например: от Аш-Шамс до Ан-Нас"></label>
   ${starsRow(id,"r",d.r)}
   <div class="btns"><button class="btn primary" data-act="lessave" data-id="${id}">Сохранить оценку</button></div></div></details>`;}
const starsTxt=v=>`<span class="st" aria-label="${v} из 5">${"★".repeat(v)}<s>${"★".repeat(5-v)}</s></span>`;
function lessonsCard(id){
  const l=L(id),ls=l.lessons||[];if(!ls.length)return "";
  const last=ls.slice(-5),avg=f=>{const v=last.map(x=>x[f]).filter(Boolean);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0;};
  const bar=f=>{const a=avg(f);return `<div class="gbar"><span class="gl">${GL[f]}</span><span class="gtrack"><i style="width:${(a/5*100).toFixed(0)}%"></i></span><b>${a?a.toFixed(1).replace(".",","):"—"}</b></div>`;};
  const all=!!ui.lesAll[id],idx=ls.map((_,i)=>i).reverse(),shown=all?idx:idx.slice(0,5);
  return `<div class="card lescard"><h3>Успеваемость</h3><p class="note">Средний балл за ${last.length===1?"последний урок":"последние "+last.length+" "+pl(last.length,"урок","урока","уроков")}, из 5.</p>${bar("h")}${bar("r")}
   <div class="leslist">${shown.map(i=>{const x=ls[i],del=ui.lesDel&&ui.lesDel.id===id&&ui.lesDel.i===i;
     return `<div class="les"><div class="lt"><span>${esc(x.t||"Урок")}</span><small>${short(x.d)}</small></div><div class="lg">${x.h?`<span>Хифз ${starsTxt(x.h)}</span>`:""}${x.r?`<span>Повтор${x.rt?` <small>(${esc(x.rt)})</small>`:""} ${starsTxt(x.r)}</span>`:""}</div><button class="link" data-act="lesdel" data-id="${id}" data-i="${i}">${del?"точно удалить?":"удалить"}</button></div>`;}).join("")}</div>
   ${ls.length>5?`<button class="link" data-act="lesall" data-id="${id}">${all?"Свернуть":"Все уроки ("+ls.length+")"}</button>`:""}</div>`;
}
function ayChips(p){
  const l=ui.mushaf.hlFor&&state.learners[ui.mushaf.hlFor];if(!l)return "";
  const a=PAGE_START[p],b=PAGE_START[p+1]-1,t=l.task;let h="",cur=0;
  for(let id=a;id<=b;id++){const s=suraOfId(id),n=id-SURAS[s-1][3]+1;
    if(s!==cur){cur=s;h+=`<span class="sl">${esc(S(s).ru)}</span>`;}
    let cls="achip";if(((l.weakAy||{})[s]||[]).includes(n))cls+=" weakay";else if(t&&t.s===s&&n>=t.f&&n<=t.t)cls+=" target";else if((l.learned[s]||[]).some(r=>n>=r[0]&&n<=r[1]))cls+=" hl";
    h+=`<button class="${cls}" data-act="aychip" data-s="${s}" data-n="${n}" aria-label="${esc(S(s).ru)}, аят ${n}">${n}</button>`;}
  return `<div class="card achcard"><div class="note">Слабые аяты на этой странице: нажми на номер, ещё раз, чтобы снять. Слова с ошибками отмечаются в режиме «Текст».</div><div class="achips">${h}</div></div>`;
}
function fireworks(r){try{
  if(!r||(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches))return;
  const W=340,H=300,dpr=Math.min(2,window.devicePixelRatio||1),c=document.createElement("canvas");c.width=W*dpr;c.height=H*dpr;
  Object.assign(c.style,{position:"absolute",left:(window.scrollX+Math.max(0,(document.documentElement.clientWidth-W)/2))+"px",top:(r.top+window.scrollY+r.height/2-H*.62)+"px",width:W+"px",height:H+"px",pointerEvents:"none",zIndex:"2147483000"});
  document.body.appendChild(c);const x=c.getContext("2d");x.scale(dpr,dpr);
  const day=R.host&&R.host.classList.contains("day"),cols=day?["#877658","#66391C","#4C4530"]:["#CAB99D","#EDE6D6","#877658"];
  const ps=[],t0=performance.now(),bursts=[[0,.5,.42],[260,.28,.3],[520,.72,.34]];let bi=0;
  const burst=(fx,fy)=>{const cx=W*fx,cy=H*fy,col=cols[bi%cols.length];for(let i=0;i<46;i++){const a=Math.PI*2*i/46,v=1.4+Math.random()*2.6;ps.push({x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:1,c:col});}};
  const tick=now=>{const dt=now-t0;while(bi<bursts.length&&dt>=bursts[bi][0]){burst(bursts[bi][1],bursts[bi][2]);bi++;}
    x.clearRect(0,0,W,H);for(const p of ps){p.x+=p.vx;p.y+=p.vy;p.vy+=.035;p.vx*=.985;p.l-=.014;x.globalAlpha=Math.max(p.l,0);x.fillStyle=p.c;x.beginPath();x.arc(p.x,p.y,2.8,0,7);x.fill();}
    for(let i=ps.length-1;i>=0;i--)if(ps[i].l<=0)ps.splice(i,1);
    if(bi<bursts.length||ps.length)requestAnimationFrame(tick);else c.remove();};
  requestAnimationFrame(tick);setTimeout(()=>c.remove(),4000);
}catch(e){}}

function pageHTML(p){
  const a=PAGE_START[p],b=PAGE_START[p+1]-1;
  const hlL=ui.mushaf.hlFor&&state&&state.learners[ui.mushaf.hlFor];
  let h="",curS=0;const jz=juzOf(a);
  const surasOn=new Set();
  for(let id=a;id<=b;id++){const s=suraOfId(id),n=id-SURAS[s-1][3]+1;surasOn.add(s);
    if(n===1){if(h)h+="";h+=`<span class="shead">سُورَةُ ${esc(S(s).ar)}</span>`;if(s!==1&&s!==9)h+=`<span class="bism">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</span>`;}
    let cls="ay";
    if(hlL){const t=hlL.task;if(((hlL.weakAy||{})[s]||[]).includes(n))cls+=" weakay";else if(t&&t.s===s&&n>=t.f&&n<=t.t)cls+=" target";else if((hlL.learned[s]||[]).some(r=>n>=r[0]&&n<=r[1]))cls+=" hl";}
    const open=ui.err&&ui.err.s===s&&ui.err.n===n;if(open)cls+=" open";
    h+=`<span class="${cls}" data-act="ayah" data-s="${s}" data-n="${n}" role="button" tabindex="0">${ayWords(hlL,s,n,QTEXT[id-1])} <span class="end">۝${arNum(n)}</span></span> `;
    if(open&&hlL)h+=errBox();}
  const names=[...surasOn].map(s=>S(s).ar);
  return{html:h,juz:jz,names,label:[...surasOn].map(s=>{const f=Math.max(a,SURAS[s-1][3])-SURAS[s-1][3]+1,t=Math.min(b,SURAS[s-1][3]+S(s).ayahs-1)-SURAS[s-1][3]+1;return `${S(s).ru} ${s}:${f}–${t}`}).join(" · ")};
}

function viewMushaf(){
  const m=ui.mushaf;if(!(m.hlFor&&state.learners[m.hlFor]))m.hlFor=ids()[0]||null;
  const p=m.page,img=ui.mmode!=="text",pg=pageHTML(p,img);
  const firstS=suraOfId(PAGE_START[p]);
  const who=m.hlFor&&state.learners[m.hlFor];
  const modeSeg=`<div class="seg" role="group" aria-label="Вид мусхафа"><button data-act="mmode" data-mode="img" aria-pressed="${img}">Мединский мусхаф</button><button data-act="mmode" data-mode="text" aria-pressed="${!img}">Текст и слабые аяты</button></div>`;
  if(img){
    [p-1,p+1].forEach(q=>{if(q>=1&&q<=604){const im=new Image();im.src=MUSHAF_IMG(q);}});
    return `${modeSeg}
   <div class="chips">${ids().filter(id=>L(id).task).map(id=>{const t=L(id).task,pg2=pageOf(aid(t.s,t.f));return `<button class="chip" data-act="open" data-page="${pg2}" data-s="${t.s}" data-a="${t.f}" data-for="${id}">${esc(L(id).name)}: ${esc(S(t.s).ru)} ${t.f}–${t.t} · стр. ${pg2}</button>`;}).join("")}</div>
   <form class="mform" data-form="mushaf">
     <label>Страница<input id="m-page" name="p" type="number" min="1" max="604" value="${p}"></label>
     <label>Сура<select id="m-s" name="s">${suraOptions(firstS)}</select></label>
     <label>Аят<input id="m-a" name="a" type="number" min="1" value="1"></label>
     <button class="btn" type="submit">Открыть</button>
   </form>
   <div class="row"><span class="note"><b>Стр. ${p} из 604</b> · джуз ${pg.juz} · ${esc(pg.label)}</span></div>
   ${m.target?`<div class="note" style="color:var(--accent)">Открыто: ${esc(S(m.target.s).ru)} ${m.target.s}:${m.target.a}</div>`:""}
   <div class="pager"><button class="btn" data-act="pg" data-d="1">← Следующая</button><button class="btn" data-act="pg" data-d="-1">Предыдущая →</button></div>
   <div class="sheet mimg" id="mimg"><img src="${MUSHAF_IMG(p)}" alt="Мусхаф, страница ${p}" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${MUSHAF_IMG2(p)}'}"><div class="pno">${arNum(p)}</div></div>
   ${ayChips(p)}
   <p class="note" style="text-align:center">Листать можно кнопками или свайпом по странице.</p>
   <div class="pager"><button class="btn" data-act="pg" data-d="1">← Следующая</button><button class="btn" data-act="pg" data-d="-1">Предыдущая →</button></div>`;}
  return `${modeSeg}<div class="seg" role="group" aria-label="Чей мусхаф">${ids().map(id=>`<button data-act="hlfor" data-id="${id}" aria-pressed="${m.hlFor===id}">${esc(L(id).name)}</button>`).join("")}</div>
   <div class="callout">${who?`Подсвечено задание и выученное у ${esc(who.name)}. Нажми на аят: там можно отметить слова с ошибками и сам аят слабым.`:"Выбери имя, чтобы подсветить задание и отмечать слабые аяты."}</div>
   <form class="mform" data-form="mushaf">
     <label>Страница<input id="m-page" name="p" type="number" min="1" max="604" value="${p}"></label>
     <label>Сура<select id="m-s" name="s">${suraOptions(firstS)}</select></label>
     <label>Аят<input id="m-a" name="a" type="number" min="1" value="1"></label>
     <button class="btn" type="submit">Открыть</button>
   </form>
   <div class="row"><span class="note"><b>Стр. ${p} из 604</b> · джуз ${pg.juz} · ${esc(pg.label)}</span></div>
   ${m.target?`<div class="note" style="color:var(--accent)">Открыто: ${esc(S(m.target.s).ru)} ${m.target.s}:${m.target.a}</div>`:""}
   <div class="pager"><button class="btn" data-act="pg" data-d="1">← Следующая</button><button class="btn" data-act="pg" data-d="-1">Предыдущая →</button></div>
   <div class="sheet"><div class="sheet-in"><div class="sheet-top"><span>${esc(pg.names.map(n=>"سورة "+n).join(" · "))}</span><span>الجزء ${arNum(pg.juz)}</span></div>
   <div class="qtext" lang="ar">${pg.html}</div><div class="pno">${arNum(p)}</div></div></div>
   <div class="keys"><span><i style="background:var(--hl)"></i>текущее задание</span><span><i style="border:0;border-bottom:2px dotted var(--ok);border-radius:0"></i>уже выучено</span><span><i style="background:var(--warn-soft);border-color:var(--warn)"></i>слабый аят</span><span><i style="border:0;border-bottom:2px solid var(--warn);border-radius:0"></i>слово с ошибкой</span></div>
   <div class="pager"><button class="btn" data-act="pg" data-d="1">← Следующая</button><button class="btn" data-act="pg" data-d="-1">Предыдущая →</button></div>`;
}

function render(){
  const v=$id("view");
  R.querySelectorAll(".tab").forEach(t=>t.setAttribute("aria-selected",String(t.dataset.view===ui.view)));
  {const mv=$id("mapsView");mv.hidden=ui.view!=="maps";v.hidden=ui.view==="maps";if(ui.view==="maps"){ensureMaps();return;}}
  if(false&&!state){v.innerHTML=`<div class="card"><h2>Журнал не подключился в этом окне</h2><p class="note">Твои отметки сохранены, здесь их просто не видно: в этом окне журнал не получил доступ к хранилищу. Чаще всего это значит, что здесь не выполнен вход в Claude. Войди в аккаунт и нажми «Обновить».</p><button class="btn primary" data-act="reload">Обновить</button></div>`;return;}
  if(!state){v.innerHTML=`<div class="card"><h2>Журнал загружается</h2><p class="note">Как только данные придут, здесь появятся задания на сегодня.</p></div>`;return;}
  if(!ids().length){v.innerHTML=`<div class="card"><h2>Журнал пока пуст</h2><p class="note">Создай журнал, потом отметь выученные суры на вкладке «Прогресс».</p><button class="btn primary" data-act="create">Создать журнал</button></div>`;return;}
  const k=today();const pend=ids().filter(id=>L(id).task&&!((L(id).days||{})[k]||{}).got).length;
  const b=$id("todayBadge");b.textContent=pend;b.hidden=!pend;
  const y=window.scrollY;
  v.innerHTML=`<div style="display:flex;flex-direction:column;gap:18px">${ui.view==="today"?viewToday():ui.view==="learners"?viewLearners():viewMushaf()}</div>`;
  window.scrollTo(0,y);
}

// ---------- events ----------
function go(view){ui.view=view;try{localStorage.setItem("hifz-view",view)}catch(e){}render();}
R.querySelectorAll(".tab").forEach(t=>t.addEventListener("click",()=>{if(t.dataset.view==="learners")ui.learner=null;go(t.dataset.view);window.scrollTo(0,0);}));

function openPage(p,s,a){
  p=Math.max(1,Math.min(604,p|0||1));ui.mushaf.page=p;ui.mushaf.target=s?{s,a:a||1}:null;
  try{localStorage.setItem("hifz-page",p)}catch(e){}
}

R.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.dataset&&e.target.dataset.act==="ayah"){e.preventDefault();e.target.click();}});
R.addEventListener("click",e=>{
  const el=e.target.closest("[data-act]");if(!el||el.tagName==="INPUT"||el.tagName==="SELECT")return;
  const a=el.dataset.act,id=el.dataset.id,s=+el.dataset.s;
  switch(a){
    case"pass":{const r=el.getBoundingClientRect();act.passed(id);fireworks(r);break;}
    case"fail":act.failed(id);break;
    case"edit":ui.editing[id]=true;render();break;
    case"cancelEdit":ui.editing[id]=false;render();break;
    case"learner":ui.learner=id;render();R.host.scrollIntoView();break;
    case"learners":ui.learner=null;render();break;
    case"sel":ui.sel[id]=ui.sel[id]===s?null:s;render();break;
    case"full":act.markFull(id,s);break;
    case"weak":act.toggleWeak(id,s);break;
    case"wipe":act.wipe(id,s);break;
    case"open":{const f=el.dataset.for;if(f)ui.mushaf.hlFor=f;if(el.dataset.w!=null){ui.mmode="text";ui.err={s:+el.dataset.s,n:+el.dataset.a,w:+el.dataset.w};}else ui.err=null;openPage(+el.dataset.page,+el.dataset.s,+el.dataset.a);go("mushaf");R.host.scrollIntoView();break;}
    case"pg":ui.err=null;openPage(ui.mushaf.page+(+el.dataset.d));render();break;
    case"mmode":ui.mmode=el.dataset.mode;try{localStorage.setItem("hifz-mmode",ui.mmode)}catch(e){}render();break;
    case"hlfor":ui.mushaf.hlFor=id;render();break;
    case"ayah":{const w=ui.mushaf.hlFor,n=+el.dataset.n;if(!(w&&state.learners[w])){toast("Сначала выбери имя над мусхафом.");break;}
      ui.err=ui.err&&ui.err.s===s&&ui.err.n===n?null:{s,n,w:null};render();break;}
    case"aychip":{const w=ui.mushaf.hlFor;if(w&&state.learners[w])act.toggleWeakAy(w,s,+el.dataset.n);break;}
    case"weakay":{const w=ui.mushaf.hlFor;if(w&&state.learners[w])act.toggleWeakAy(w,s,+el.dataset.n);break;}
    case"errclose":ui.err=null;render();break;
    case"errw":{const e=ui.err,w=ui.mushaf.hlFor;if(!e||!w)break;const i=+el.dataset.w,l=L(w),bad=(l.errs||[]).includes(e.s+":"+e.n+":"+i);
      if(!bad){e.w=i;act.toggleErr(w,e.s,e.n,i);}else if(e.w===i){e.w=null;act.toggleErr(w,e.s,e.n,i);}else{e.w=i;render();}break;}
    case"errfix":act.fixErr(id,el.dataset.k);break;
    case"lesst":{const d=lesDraft(id),f=el.dataset.f,v=+el.dataset.v;d[f]=d[f]===v?0:v;ui.gpOpen[id]=true;render();break;}
    case"lessave":act.saveLesson(id);break;
    case"lesall":ui.lesAll[id]=!ui.lesAll[id];render();break;
    case"lesdel":{const i=+el.dataset.i;if(ui.lesDel&&ui.lesDel.id===id&&ui.lesDel.i===i)act.delLesson(id,i);else{ui.lesDel={id,i};render();}break;}
    case"mur":act.toggleMur(id,s);break;
    case"clearAy":act.clearWeakAy(id,s);break;
    case"reload":location.reload();break;
    case"create":state={learners:{ju:blank("Джу",5,0,"all"),sara:blank("Сара",2,1,"juz30"),sanhan:Object.assign(blank("Санхан",2,2,"juz30"),{male:true})}};save();render();break;
  }
});
function blank(name,perDay,sort,scope){return{name,perDay,sort,scope,dir:-1,restDay:5,lessonDays:[],learned:{},order:[],weak:{},mur:{},weakAy:{},task:null,days:{},oldPos:0,log:[]};}
R.addEventListener("change",e=>{
  const el=e.target;const a=el.dataset&&el.dataset.act;if(!a)return;const id=el.dataset.id;
  if(a==="rep")act.toggleRep(id,el.checked);
  else if(a==="fix")act.toggleFixed(id,el.checked);
  else if(a==="perday")act.perDay(id,+el.value);
  else if(a==="errnote"&&ui.mushaf.hlFor)act.errNote(ui.mushaf.hlFor,el.dataset.k,el.value);
});
R.addEventListener("input",e=>{const el=e.target;if(el.dataset&&el.dataset.act==="lesin"){lesDraft(el.dataset.id)[el.dataset.f]=el.value;ui.gpOpen[el.dataset.id]=true;}});
R.addEventListener("keydown",e=>{const el=e.target;if(e.key==="Enter"&&el.dataset&&el.dataset.act==="errnote"){e.preventDefault();el.blur();}});
R.addEventListener("change",e=>{
  const f=e.target.form;if(!f||!f.dataset.form||e.target.name!=="s")return;
  const s=+e.target.value;
  if(f.dataset.form==="mushaf"){f.elements.p.value=pageOf(SURAS[s-1][3]);f.elements.a.value=1;f.dataset.last="s";return;}
  const l=L(f.dataset.id);const learned=l.learned[s]||[];let st=1;while(learned.some(r=>st>=r[0]&&st<=r[1]))st++;
  if(f.dataset.form==="add"){f.elements.f.value=1;f.elements.t.value=S(s).ayahs;}
  else{st=Math.min(st,S(s).ayahs);f.elements.f.value=st;f.elements.t.value=Math.min(S(s).ayahs,st+l.perDay-1);}
});
R.addEventListener("input",e=>{const f=e.target.form;if(f&&f.dataset.form==="mushaf")f.dataset.last=e.target.name==="p"?"p":"s";});
R.addEventListener("submit",e=>{
  const f=e.target;if(!f.dataset.form)return;e.preventDefault();
  if(f.dataset.form==="mushaf"){
    const s=+f.elements.s.value,aN=Math.max(1,Math.min(S(s).ayahs,+f.elements.a.value||1));
    if(f.dataset.last==="p")openPage(+f.elements.p.value);else openPage(pageOf(aid(s,aN)),s,aN);
    render();return;}
  const id=f.dataset.id,s=+f.elements.s.value,n=S(s).ayahs;let a1=+f.elements.f.value,a2=+f.elements.t.value;
  if(!(a1>=1&&a2>=a1&&a2<=n)){toast(`В суре ${S(s).ru} ${n} аятов. Проверь «с аята» и «по аят».`);return;}
  if(f.dataset.form==="task")act.setTask(id,s,a1,a2);else act.addLearned(id,s,a1,a2);
});

// ---------- maps ----------
const MAP_NUMS=Array.from({length:37},(_,i)=>78+i);
let mapsData=null,mapFrame=null;
function mapHTML(n){
  const M=window.JPHifzMaps;if(!M)return "";
  let h=M[n]||"";
  const day=API.theme&&API.theme()==="day";
  if(h)h=h.replace("<html>",day?'<html data-theme="light">':'<html data-theme="dark">').replace("</body>",(day?MAP_SKIN_DAY:MAP_SKIN)+"</body>");
  return h;
}
const MAP_SKIN_DAY='<style>html:root[data-theme="light"]{--bg:transparent;--surface:rgba(255,252,246,.55);--soft:rgba(234,226,211,.75);--ink:#25140C;--muted:#6E6150;--line:rgba(37,20,12,.14);--gold:#877658;--lapis:#66391C;--hl:#66391C;--hlbg:rgba(202,185,157,.45);--c1:#877658;--c2:#66391C;--c3:#4C4530;--c4:#8A5530;--c5:#5C4A38;--c6:#7A3A22;--c7:#5E6440}html,body{background:transparent!important}<\/style>';
const MAP_SKIN='<style>html:root[data-theme="dark"]{--bg:transparent;--surface:rgba(27,18,12,.45);--soft:rgba(27,18,12,.6);--ink:#EDE6D6;--muted:#B3A68E;--line:rgba(237,230,214,.13);--gold:#CAB99D;--lapis:#CAB99D;--hl:#D9B48A;--hlbg:rgba(102,57,28,.5);--c1:#CAB99D;--c2:#B07A4E;--c3:#9C9468;--c4:#C29068;--c5:#A89878;--c6:#B8775A;--c7:#8E9470}html,body{background:transparent!important}<\/style>';
function openMap(n){
  const host=$id("mapHost");if(!host)return;
  ui.map=n;try{localStorage.setItem("hifz-map",n)}catch(e){}
  R.querySelectorAll(".mapchip").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.map===n)));
  host.innerHTML="";mapFrame=null;
  if(!window.JPHifzMaps){host.innerHTML='<div class="callout">Загружаю карту…</div>';API.loadMaps().then(()=>{if(ui.map===n)openMap(n)}).catch(()=>{host.innerHTML='<div class="callout">Карта не загрузилась. Проверь интернет и нажми на суру ещё раз.</div>';});return;}
  const h=mapHTML(n);
  if(!h){host.innerHTML='<div class="callout">Эта карта не загрузилась. Обнови страницу.</div>';return;}
  const f=document.createElement("iframe");f.className="mapframe";f.title="Карта суры «"+SURAS[n-1][0]+"»";f.style.height="600px";f.srcdoc=h;host.appendChild(f);mapFrame=f;
}
window.addEventListener("message",e=>{
  const d=e.data;if(!d||!d.hifzMap||!mapFrame||e.source!==mapFrame.contentWindow)return;
  if(typeof d.h==="number"&&d.h>0)mapFrame.style.height=d.h+"px";
  if(typeof d.go==="number"){const y=mapFrame.getBoundingClientRect().top+window.scrollY+d.go-8;window.scrollTo({top:Math.max(0,y),behavior:"smooth"});}
});
function ensureMaps(){
  const mv=$id("mapsView");
  if(mv.dataset.ready)return;
  mv.dataset.ready="1";
  const have=new Set(MAP_NUMS),miss=[];for(let n=78;n<=114;n++)if(!have.has(n))miss.push(n);
  mv.innerHTML=`<div style="display:flex;flex-direction:column;gap:18px"><div class="card" style="gap:14px"><h2>Карты сур</h2><p class="note" style="margin:0">Выбери суру, и ниже откроется её карта: смысл, аяты по частям, слова и глаголы.</p><div class="mapchips" role="group" aria-label="Суры">${MAP_NUMS.map(n=>`<button class="mapchip" data-map="${n}" aria-pressed="false"><i>${n}</i>${esc(SURAS[n-1][0])}</button>`).join("")}</div>${miss.length?`<details><summary>Каких карт пока нет (${miss.length})</summary><p class="note" style="margin:8px 0 0">${miss.map(n=>esc(SURAS[n-1][0])+" "+n).join(" · ")}</p></details>`:""}</div><div id="mapHost"></div></div>`;
  mv.addEventListener("click",e=>{const b=e.target.closest(".mapchip");if(!b)return;openMap(+b.dataset.map);const h=$id("mapHost");if(h)window.scrollTo({top:h.getBoundingClientRect().top+window.scrollY-12,behavior:"smooth"});});
  let last=0;try{last=+localStorage.getItem("hifz-map")||0}catch(e){}
  const restore=()=>{if(have.has(last))openMap(last)};
  restore();
}

