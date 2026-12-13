'use strict';
const q=s=>document.querySelector(s), h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const labels={lectura:'Lectura compartida',dialogo:'Diálogo participativo',charla:'Charla / debate',cineforo:'Cinefórum',taller:'Taller práctico',laboratorio:'Trabajo en grupo',proyeccion:'Proyección con invitado'};
const {events,places,circles}=window.INTELECT;
const datefmt=new Intl.DateTimeFormat('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Madrid'});
const dayfmt=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Madrid'});
const today=dayfmt.format(new Date());
const maplink=p=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p[0]+', '+p[1]+', Barcelona');
const link=(url,txt)=>'<a target="_blank" rel="noopener noreferrer" href="'+h(url)+'">'+h(txt)+'</a>';

const monthfmt=new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Madrid'});
const shortfmt=new Intl.DateTimeFormat('es-ES',{weekday:'short',timeZone:'Europe/Madrid'});
const parseDay=d=>new Date(d+'T12:00:00Z');
function shift(day,by){const d=parseDay(day);d.setUTCDate(d.getUTCDate()+by);return d.toISOString().slice(0,10);}
let week=0, dayFilter='';
const mapped=Object.values(places).filter(p=>Number.isFinite(p[3])&&Number.isFinite(p[4]));
function filters(){const words=clean(q('#search').value).split(/\s+/).filter(Boolean),format=q('#format').value,topic=q('#topic').value;return events.filter(e=>e[1]>=today&&(!format||e[6]===format)&&(!topic||e[7]===topic)&&words.every(t=>clean([...e.slice(0,13),...Object.values(e[13]??{}),...places[e[8]]].join(' ')).includes(t)));}
function render(){
 const pool=filters(), all=q('#period').value==='all', start=shift(today,week*7),finish=shift(start,6);
 const dates=Array.from({length:7},(_,i)=>shift(start,i));
 q('#week-prev').disabled=week===0;
 q('#week-title').textContent=all?'Todas las fechas':week===0?'Esta semana':week===1?'La próxima semana':'Agenda de la semana';
 q('#week-label').textContent=all?'Actividades anunciadas a partir de hoy.':datefmt.format(parseDay(start))+' a '+datefmt.format(parseDay(finish));
 q('#week-days').hidden=all;
 q('#week-days').innerHTML=dates.map((d,i)=>{const n=pool.filter(x=>x[1]===d).length;return '<button data-day="'+d+'" aria-pressed="'+(dayFilter===d)+'" aria-label="'+h(monthfmt.format(parseDay(d))+': '+n+' actividades')+'"><span>'+h(d===today?'Hoy':shortfmt.format(parseDay(d)))+'</span><strong>'+Number(d.slice(8))+'</strong><span>'+n+'</span></button>';}).join('');
 const selected=pool.filter(e=>all||(e[1]>=start&&e[1]<=finish&&(!dayFilter||e[1]===dayFilter)));
 q('#count').textContent=selected.length+(selected.length===1?' actividad':' actividades')+(dayFilter&&!all?' · toca el día otra vez para ver la semana':'');
 const groups=new Map();for(const e of selected){if(!groups.has(e[1]))groups.set(e[1],[]);groups.get(e[1]).push(e);}
 q('#events').innerHTML=Array.from(groups,([day,rows])=>'<h3 class="day-heading">'+h(monthfmt.format(parseDay(day)))+'</h3>'+rows.map(card).join('')).join('')||'<p>No hay actividades verificadas con estos filtros. Prueba otro día, otra semana o «Todas las fechas».</p>';
}
function card(e){const [id,day,t,end,title,group,type,area,p,lang,entry,why,url,detail={}]=e;const loc=places[p];
 const rows=[['Enfoque',detail.depth],['Preparación',detail.prep],['Participación',detail.social]].filter(x=>x[1]);
 return '<article class="event" id="event-'+h(id)+'"><div><div class="date">'+h(t+(end?'–'+end:''))+'</div><div class="small">'+h(loc[2])+'</div></div><div><div class="eyebrow">'+h(labels[type]+' · '+area)+((detail.age||detail.young)?' <span class="badge">'+h(detail.age||'18–30')+'</span>':'')+'</div><h3>'+h(title)+'</h3><div class="meta">'+h(group+' · '+loc[0]+(lang?' · '+lang:''))+'</div><p>'+h(why)+'</p>'+(rows.length?'<dl>'+rows.map(([k,v])=>'<div><dt>'+h(k)+'</dt><dd>'+h(v)+'</dd></div>').join('')+'</dl>':'')+(detail.syllabus?.length?'<details class="thematic"><summary>'+h(detail.syllabusLabel||'Programa y temas')+'</summary><ul>'+detail.syllabus.map(t=>'<li>'+h(t)+'</li>').join('')+'</ul></details>':'')+(detail.readUrl?'<p>'+link(detail.readUrl,detail.readLabel||'Lectura previa')+'</p>':'')+(detail.status?'<div class="small"><strong>'+h(detail.status)+'</strong></div>':'')+'<div class="small">'+h(entry)+'</div><div class="eventlinks">'+(detail.primaryLinkLabel?link(url,detail.primaryLinkLabel):link(url,'Ficha del organizador'))+(detail.booking?link(detail.booking,'Inscripción / entradas'):'')+(loc[1]?link(maplink(loc),'Cómo llegar'):'')+'<button data-ics="'+h(id)+'">Añadir al calendario</button></div></div></article>';}
function chooseWeek(i){week=Math.max(0,i);dayFilter='';q('#period').value='';render();}
function show(id){document.querySelectorAll('main section').forEach(x=>x.hidden=x.id!==id);document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tab===id)));if(id==='mapa') window.IntelectMap?.open();}
function escapeIcs(s){return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1');}
function utc(d,t){const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});const [hh,mm]=t.split(':').map(Number);const wall=Date.parse(d+'T'+t+':00Z');let instant=wall;for(let i=0;i<2;i++){const [h,m]=fmt.format(new Date(instant)).split(':').map(Number);const drift=((h*60+m-hh*60-mm+2160)%1440)-720;instant-=drift*60000;}return new Date(instant).toISOString().replace(/[-:]|\.\d{3}/g,'');}
function ics(id){const e=events.find(e=>e[0]===id);if(!e)return;const p=places[e[8]], desc=e[11]+' '+e[10]+' '+e[12];const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Intelect BCN//Agenda//ES','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+id+'@intelect-bcn','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),'DTSTART:'+utc(e[1],e[2]),...(e[3]?['DTEND:'+utc(e[1],e[3])]:[]),'SUMMARY:'+escapeIcs(e[4]),'LOCATION:'+escapeIcs(p[0]+(p[1]?', '+p[1]:'')+', Barcelona'),'DESCRIPTION:'+escapeIcs(desc),'URL:'+e[12],'END:VEVENT','END:VCALENDAR'];const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='intelect-'+id+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
document.querySelectorAll('[data-tab]').forEach(x=>x.addEventListener('click',()=>show(x.dataset.tab)));
q('#events').addEventListener('click',e=>{const b=e.target.closest('[data-ics]');if(b)ics(b.dataset.ics);});
['#search','#format','#period','#topic'].forEach(sel=>q(sel).addEventListener('input',()=>{dayFilter='';render();}));
q('#topic').insertAdjacentHTML('beforeend',Array.from(new Set(events.map(e=>e[7]))).sort((a,b)=>a.localeCompare(b,'es')).map(t=>'<option value="'+h(t)+'">'+h(t)+'</option>').join(''));
q('#week-days').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(!b)return;dayFilter=dayFilter===b.dataset.day?'':b.dataset.day;render();q('[data-day="'+b.dataset.day+'"]')?.focus();});
q('#week-prev').addEventListener('click',()=>chooseWeek(week-1));q('#week-today').addEventListener('click',()=>chooseWeek(0));q('#week-next').addEventListener('click',()=>chooseWeek(week+1));
function renderCircles(){
 const f=q('#source-kind').value, words=clean(q('#source-query').value).split(/\s+/).filter(Boolean);
 const selected=circles.filter(c=>(!f||c[5]===f)&&words.every(w=>clean(c.slice(0,6).join(' ')+(c[6]?.state??'')).includes(w)));
 q('#source-count').textContent=selected.length+' fuentes';
 q('#circles').innerHTML=selected.map(c=>'<article class="circle"><div class="small">'+h(c[1])+'</div><h3>'+h(c[0])+'</h3><p>'+h(c[2])+'</p>'+
 '<div class="source-links">'+link(c[3],'Fuente principal')+(c[4]?link(c[4],'Redes o canal'):'')+'</div>'+
 (c[6]?.state?'<p class="source-state">'+h(c[6].state)+'</p>':'')+'</article>').join('')||'<p>No hay fuentes que coincidan.</p>';
}
q('#source-kind').addEventListener('input',renderCircles);
q('#source-query').addEventListener('input',renderCircles);
let install;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e;q('#native-install').hidden=false;});
q('#native-install').addEventListener('click',()=>{if(install){install.prompt();install=null;q('#native-install').hidden=true;}});
renderCircles();render();
