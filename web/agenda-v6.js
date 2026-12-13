'use strict';
const q=s=>document.querySelector(s), h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const labels={lectura:'Lectura compartida',dialogo:'Diálogo participativo',charla:'Charla / debate',cineforo:'Cinefórum',taller:'Taller práctico',laboratorio:'Trabajo en grupo',proyeccion:'Proyección con invitado',congreso:'Congreso o feria'};
const {events,places,circles}=window.INTELECT;
const datefmt=new Intl.DateTimeFormat('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Madrid'});
const dayfmt=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Madrid'});
const today=dayfmt.format(new Date());
const maplink=p=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p[0]+', '+p[1]+', Barcelona');
const link=(url,txt)=>'<a target="_blank" rel="noopener noreferrer" href="'+h(url)+'">'+h(txt)+'</a>';

const monthfmt=new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Madrid'});
const monthName=new Intl.DateTimeFormat('es-ES',{month:'long',timeZone:'Europe/Madrid'});
const parseDay=d=>new Date(d+'T12:00:00Z');
const currentMonth=today.slice(0,7);
let shownMonth=currentMonth, dayFilter='';
const bounds=[currentMonth,...events.flatMap(e=>[e[1].slice(0,7),(e[13]?.endDate||e[1]).slice(0,7)])].sort();
function monthPlus(ym,n){
 const [y,m]=ym.split('-').map(Number);
 return new Date(Date.UTC(y,m-1+n,1,12)).toISOString().slice(0,7);
}
function datePlus(day,n){const d=parseDay(day);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
const upper=s=>s.charAt(0).toUpperCase()+s.slice(1);
function tone(area){
 const t=clean(area);
 if(/filosof|politic|histori|econom|ciudad|empresa/.test(t))return 'ideas';
 if(/ciencia|tecnolog|matematic|ingenier|\b ia\b/.test(' '+t)||t==='ia y datos')return 'ciencia';
 if(/arte|literatur|cine|music|fotograf/.test(t))return 'arte';
 return 'otros';
}
const localNow=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
function filterEvents(){
 const terms=clean(q('#search').value).split(/\s+/).filter(Boolean),format=q('#format').value,topic=q('#topic').value;
 return events.filter(e=>e[1]<monthPlus(shownMonth,1)+'-01'&&(e[13]?.endDate||e[1])>=shownMonth+'-01'&&(!format||e[6]===format)&&(!topic||e[7]===topic)&&terms.every(t=>clean([...e.slice(0,13),...Object.values(e[13]??{}),...(places[e[8]]??[])].join(' ')).includes(t)));
}
function dayMarkup(d,rows){
 const t=rows.length,n=Number(d.slice(8)),dw=parseDay(d).getUTCDay();
 const info=monthfmt.format(parseDay(d))+': '+t+' '+(t===1?'actividad':'actividades')+(d===today?', hoy':'');
 return '<button type="button" class="month-day'+(dw===6||dw===0?' weekend':'')+(d===today?' today':'')+(d<today?' past':'')+'" data-day="'+d+'" aria-pressed="'+(d===dayFilter)+'" '+(d===today?'aria-current="date" ':'')+'aria-label="'+h(info)+'"><span class="day-top"><span class="day-num">'+n+'</span>'+(t?'<span class="day-total" aria-hidden="true">'+t+'</span>':'')+'</span>'+
 rows.slice(0,2).map(e=>'<span aria-hidden="true" class="day-mini" data-tone="'+tone(e[7])+'" title="'+h((e[13]?.endDate?'':(e[2]?e[2]+' ':''))+e[4])+'">'+h((e[13]?.endDate?'':(e[2]?e[2]+' ':''))+e[4])+'</span>').join('')+
 (t>2?'<span class="day-more" aria-hidden="true">+'+(t-2)+' más</span>':'')+
 '<span class="day-dots" aria-hidden="true">'+rows.slice(0,4).map(e=>'<i class="day-dot" data-tone="'+tone(e[7])+'"></i>').join('')+'</span></button>';
}
function render(){
 const first=shownMonth+'-01', next=monthPlus(shownMonth,1)+'-01';
 const offset=(parseDay(first).getUTCDay()+6)%7, nd=Number(datePlus(next,-1).slice(8));
 const pool=filterEvents(), by=new Map(), agendaDays=new Map();
 for(const e of pool){const start=e[1]<first?first:e[1];const end=e[13]?.endDate||e[1];
  if(!agendaDays.has(start))agendaDays.set(start,[]);agendaDays.get(start).push(e);
  for(let d=start;d<=end&&d<next;d=datePlus(d,1)){if(!by.has(d))by.set(d,[]);by.get(d).push(e);}
 }
 q('#month-title').innerHTML=h(upper(monthName.format(parseDay(first))))+' <span>'+shownMonth.slice(0,4)+'</span>';
 q('#month-prev').disabled=shownMonth<=bounds[0];
 q('#month-next').disabled=shownMonth>=bounds.at(-1);
 q('#month-jump').value=shownMonth;
 const blank='<span class="month-spacer" aria-hidden="true"></span>';
 q('#month-grid').innerHTML=blank.repeat(offset)+Array.from({length:nd},(_,i)=>{const d=datePlus(first,i);return dayMarkup(d,by.get(d)??[]);}).join('')+blank.repeat((7-(nd+offset)%7)%7);
 const remaining=pool.filter(x=>(x[13]?.endDate||x[1])>today||((x[13]?.endDate||x[1])===today&&(!x[2]||x[13]?.endDate||(x[3]||x[2])>=localNow))).length;
 q('#month-stat').textContent=pool.length+' '+(pool.length===1?'actividad':'actividades')+' · '+remaining+' '+(remaining===1?'por venir':'por venir');
 const selected=dayFilter?[[dayFilter,by.get(dayFilter)??[]]]:[...agendaDays].sort((a,b)=>a[0].localeCompare(b[0]));
 const n=dayFilter?(by.get(dayFilter)?.length??0):pool.length;
 q('#clear-day').hidden=!dayFilter;
 q('#program-title').textContent=dayFilter?upper(monthfmt.format(parseDay(dayFilter))):'Todo el mes';
 q('#count').textContent=n+(n===1?' actividad':' actividades')+(dayFilter?' ese día':' en '+monthName.format(parseDay(first)))+'. Hora de Barcelona.';
 q('#events').innerHTML=n?selected.map(([d,rows])=>(dayFilter?'':'<h3 class="day-heading'+(d<today?' past':'')+'">'+h(monthfmt.format(parseDay(d)))+(d<today?'<span class="day-secondary">Ya pasó</span>':d===today?'<span class="day-secondary">Hoy</span>':'')+'</h3>')+rows.map(card).join('')).join(''):'<p>No hay actividades registradas '+(dayFilter?'para este día':'para este mes')+' con esos filtros.</p>';
}
window.IntelectCalendar={get month(){return shownMonth;},go(d){q('#search').value='';q('#format').value='';q('#topic').value='';chooseMonth(d.slice(0,7));dayFilter=d;render();show('agenda');q('#month-program').scrollIntoView?.({block:'start'});}};
function card(e){const [id,day,t,end,title,group,type,area,p,lang,entry,why,url,detail={}]=e;const loc=places[p];
 const rows=[['Enfoque',detail.depth],['Preparación',detail.prep],['Participación',detail.social]].filter(x=>x[1]);
 return '<article class="event" id="event-'+h(id)+'"><div><div class="date">'+h(detail.endDate?datefmt.format(parseDay(day))+' – '+datefmt.format(parseDay(detail.endDate)):(t?t+(end?'–'+end:''):'Consultar horario'))+'</div><div class="small">'+h(loc[2])+'</div></div><div><div class="eyebrow">'+h(labels[type]+' · '+area)+((detail.age||detail.young)?' <span class="badge">'+h(detail.age||'18–30')+'</span>':'')+'</div><h3>'+h(title)+'</h3><div class="meta">'+h(group+' · '+loc[0]+(lang?' · '+lang:''))+'</div><p>'+h(why)+'</p>'+(rows.length?'<dl>'+rows.map(([k,v])=>'<div><dt>'+h(k)+'</dt><dd>'+h(v)+'</dd></div>').join('')+'</dl>':'')+(detail.syllabus?.length?'<details class="thematic"><summary>'+h(detail.syllabusLabel||'Programa y temas')+'</summary><ul>'+detail.syllabus.map(t=>'<li>'+h(t)+'</li>').join('')+'</ul></details>':'')+(detail.readUrl?'<p>'+link(detail.readUrl,detail.readLabel||'Lectura previa')+'</p>':'')+(detail.status?'<div class="small"><strong>'+h(detail.status)+'</strong></div>':'')+'<div class="small">'+h(entry)+'</div><div class="eventlinks">'+(detail.primaryLinkLabel?link(url,detail.primaryLinkLabel):link(url,'Ficha del organizador'))+(detail.booking?link(detail.booking,'Inscripción / entradas'):'')+(loc[1]?link(maplink(loc),'Cómo llegar'):'')+'<button data-ics="'+h(id)+'">Añadir al calendario</button></div></div></article>';}
function chooseMonth(ym){
 if(ym<bounds[0]||ym>bounds.at(-1))return;
 shownMonth=ym;dayFilter='';render();
}
function chooseDay(d,focus=true){
 if(!d.startsWith(shownMonth))return;
 dayFilter=dayFilter===d?'':d;render();
 if(focus)q('[data-day="'+d+'"]')?.focus(); 
}
function show(id){document.querySelectorAll('main section').forEach(x=>x.hidden=x.id!==id);document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tab===id)));if(id==='mapa') window.IntelectMap?.open();if(id==='tecnologia')window.IntelectTech?.open();}
function escapeIcs(s){return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1');}
function utc(d,t){const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});const [hh,mm]=t.split(':').map(Number);const wall=Date.parse(d+'T'+t+':00Z');let instant=wall;for(let i=0;i<2;i++){const [h,m]=fmt.format(new Date(instant)).split(':').map(Number);const drift=((h*60+m-hh*60-mm+2160)%1440)-720;instant-=drift*60000;}return new Date(instant).toISOString().replace(/[-:]|\.\d{3}/g,'');}
function ics(id){const e=events.find(e=>e[0]===id);if(!e)return;const p=places[e[8]], desc=e[11]+' '+e[10]+' '+e[12];const multi=e[13]?.endDate;const dateOnly=!e[2]||!!multi;const times=dateOnly?['DTSTART;VALUE=DATE:'+e[1].replace(/-/g,''),'DTEND;VALUE=DATE:'+datePlus(multi||e[1],1).replace(/-/g,'')]:['DTSTART:'+utc(e[1],e[2]),...(e[3]?['DTEND:'+utc(e[1],e[3])]:[])];const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Intelect BCN//Agenda//ES','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+id+'@intelect-bcn','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),...times,'SUMMARY:'+escapeIcs(e[4]),'LOCATION:'+escapeIcs(p[0]+(p[1]?', '+p[1]:'')+', Barcelona'),'DESCRIPTION:'+escapeIcs(desc),'URL:'+e[12],'END:VEVENT','END:VCALENDAR'];const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='intelect-'+id+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
document.querySelectorAll('[data-tab]').forEach(x=>x.addEventListener('click',()=>show(x.dataset.tab)));
q('#events').addEventListener('click',e=>{const b=e.target.closest('[data-ics]');if(b)ics(b.dataset.ics);});
['#search','#format','#topic'].forEach(sel=>q(sel).addEventListener('input',render));
q('#topic').insertAdjacentHTML('beforeend',Array.from(new Set(events.map(e=>e[7]))).sort((a,b)=>a.localeCompare(b,'es')).map(t=>'<option value="'+h(t)+'">'+h(t)+'</option>').join(''));
q('#month-grid').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(b)chooseDay(b.dataset.day);});
q('#month-grid').addEventListener('keydown',e=>{
 const b=e.target.closest('[data-day]'), off={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
 if(!b||!off)return;const d=datePlus(b.dataset.day,off);
 const sel=q('[data-day="'+d+'"]');if(sel){e.preventDefault();sel.focus();}
});
q('#month-prev').addEventListener('click',()=>chooseMonth(monthPlus(shownMonth,-1)));
q('#month-next').addEventListener('click',()=>chooseMonth(monthPlus(shownMonth,1)));
q('#month-today').addEventListener('click',()=>chooseMonth(currentMonth));
q('#clear-day').addEventListener('click',()=>{dayFilter='';render();});
const monthOptions=[];
for(let m=bounds[0];m<=bounds.at(-1);m=monthPlus(m,1))monthOptions.push('<option value="'+m+'">'+h(upper(monthName.format(parseDay(m+'-01')))+' '+m.slice(0,4))+'</option>');
q('#month-jump').innerHTML=monthOptions.join('');
q('#month-jump').addEventListener('input',()=>chooseMonth(q('#month-jump').value));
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
