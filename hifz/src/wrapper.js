/* Журнал хифза — модуль для планера Джу.
 * Этот файл — шаблон сборки: build.py вставляет сюда стили, текст Корана
 * и логику журнала (метки с двойными @) и пишет готовый hifz/hifz.js.
 *
 * Планер подключает hifz.js и вызывает:
 *   JPHifz.mount(hostElement, api)  — показать журнал в элементе (shadow DOM, стили планера не мешают)
 *   JPHifz.update(state)            — подсунуть свежие данные после синхронизации
 * api: { get(): state|null|undefined, save(state): Promise, note(): string, loadMaps(): Promise } */
(function(){
'use strict';
if(window.JPHifz)return;
@@DATA@@
const CSS=@@CSS@@;
const MARKUP=`<div class="wrap">
  <nav class="tabs" role="tablist" aria-label="Разделы журнала">
    <button class="tab" role="tab" data-view="today">Сегодня <span class="badge" id="todayBadge"></span></button>
    <button class="tab" role="tab" data-view="learners">Прогресс</button>
    <button class="tab" role="tab" data-view="mushaf">Мусхаф</button>
    <button class="tab" role="tab" data-view="maps">Карты</button>
  </nav>
  <div id="status" class="status" hidden></div>
  <main id="view"></main>
  <section id="mapsView" hidden></section>
</div>
<div class="toast" id="toast" hidden role="status" aria-live="polite"></div>`;

function boot(R,API){
const $id=x=>R.getElementById(x);
@@CORE@@
// ---------- данные от планера ----------
function adopt(st){
  if(dirty||writing)return;
  const ae=R.activeElement;if(ae&&(ae.tagName==="INPUT"||ae.tagName==="SELECT")&&ae.type!=="checkbox")return;
  state=st?JSON.parse(JSON.stringify(st)):{learners:{}};
  if(!state.learners)state.learners={};
  for(const id in state.learners){const l=state.learners[id];l.learned=l.learned||{};l.weak=l.weak||{};l.mur=l.mur||{};l.weakAy=l.weakAy||{};l.days=l.days||{};l.order=l.order||[];}
  if(!ui.mushaf.hlFor||!state.learners[ui.mushaf.hlFor])ui.mushaf.hlFor=ids()[0]||null;
  setStatus(API.note?API.note():"");
  render();
}
try{const v=localStorage.getItem("hifz-view");if(["today","learners","mushaf","maps"].includes(v))ui.view=v;}catch(e){}
const init=API.get();
if(init===undefined)render();else adopt(init);
return{adopt,render,status:()=>setStatus(API.note?API.note():""),retheme:()=>{if(ui.view==="maps"&&ui.map)openMap(ui.map)}};
}

let inst=null,hostEl=null,API0=null;
function theme(t){if(hostEl)hostEl.classList.toggle("day",t==="day");if(inst)inst.retheme();}
function mount(host,api){
  hostEl=host;API0=api;host.classList.toggle("day",!!(api.theme&&api.theme()==="day"));
  if(!document.getElementById("jp-hz-fonts")){
    const l=document.createElement("link");l.id="jp-hz-fonts";l.rel="stylesheet";
    l.href="https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Amiri:wght@400;700&display=swap";
    document.head.appendChild(l);
  }
  if(!host.shadowRoot){
    const R=host.attachShadow({mode:"open"});
    R.innerHTML="<style>"+CSS+"</style>"+MARKUP;
    inst=boot(R,api);
  }else if(inst){inst.adopt(api.get());}
}
function update(st){if(inst)inst.adopt(st);}
function status(){if(inst)inst.status();}
window.JPHifz={mount,update,status,theme,version:"@@VERSION@@"};
})();
