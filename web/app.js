'use strict';
const q=s=>document.querySelector(s), h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const labels={lectura:'Lectura compartida',dialogo:'Diálogo participativo',charla:'Charla / debate'};
const {events,places,circles}=window.INTELECT;
const datefmt=new Intl.DateTimeFormat('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Madrid'});
const dayfmt=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Madrid'});
const today=dayfmt.format(new Date());
const maplink=p=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p[0]+', '+p[1]+', Barcelona');
const link=(url,txt)=>'<a target="_blank" rel="noopener noreferrer" href="'+h(url)+'">'+h(txt)+'</a>';
let map;
function render(){
 const tokens=clean(q('#search').value).split(/\s+/).filter(Boolean);
 const f=q('#format').value;const days=Number(q('#period').value);
 const last=new Date(today+'T12:00:00Z');last.setUTCDate(last.getUTCDate()+Math.max(0,days-1));
 const selected=events.filter(e=>e[1]>=today&&(!days||e[1]<=last.toISOString().slice(0,10))&&(!f||e[6]===f)&&tokens.every(t=>clean([...e,...places[e[8]]].join(' ')).includes(t)));
 q('#count').textContent=selected.length+(selected.length===1?' actividad':' actividades');
 q('#events').innerHTML=selected.map(e=>{const [id,day,t,end,title,group,type,area,p,lang,entry,why,url]=e;const loc=places[p];return '<article class="event" id="event-'+h(id)+'"><div><div class="date">'+h(datefmt.format(new Date(day+'T12:00:00Z')))+'</div><div>'+h(t+(end?'–'+end:''))+'</div></div><div><div class="eyebrow">'+h(labels[type]+' · '+area)+'</div><h3>'+h(title)+'</h3><div class="meta">'+h(group+' · '+loc[0]+(lang?' · '+lang:''))+'</div><p>'+h(why)+'</p><div class="small">'+h(entry)+'</div><div class="eventlinks">'+link(url,'Ficha del organizador')+link(maplink(loc),'Cómo llegar')+'<button data-ics="'+h(id)+'">Añadir al calendario</button></div></div></article>'}).join('')||'<p>No hay actividades verificadas con estos filtros.</p>';
}
function show(id){document.querySelectorAll('main section').forEach(x=>x.hidden=x.id!==id);document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tab===id)));if(id==='mapa') showMap();}
function showMap(){if(!window.L){q('#map').hidden=true;return;}if(!map){
 const all=Object.values(places);map=L.map('map',{scrollWheelZoom:false}).fitBounds(all.map(p=>[p[3],p[4]]),{padding:[25,25]});
 const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
 layer.on('tileerror',()=>{q('#map').setAttribute('aria-label','Si el mapa no carga, las direcciones siguen disponibles debajo.');});
 for(const [key,p] of Object.entries(places)){const e=events.filter(v=>v[8]===key&&v[1]>=today);L.circleMarker([p[3],p[4]],{radius:8,color:'#124136',fillColor:'#d8f56a',fillOpacity:1,weight:3}).addTo(map).bindPopup('<strong>'+h(p[0])+'</strong><br>'+h(p[1])+'<br>'+e.length+' actividades · '+link(maplink(p),'Cómo llegar'));}
 }requestAnimationFrame(()=>map.invalidateSize());}
function escapeIcs(s){return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1');}
function utc(d,t){const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});const [hh,mm]=t.split(':').map(Number);const wall=Date.parse(d+'T'+t+':00Z');let instant=wall;for(let i=0;i<2;i++){const [h,m]=fmt.format(new Date(instant)).split(':').map(Number);const drift=((h*60+m-hh*60-mm+2160)%1440)-720;instant-=drift*60000;}return new Date(instant).toISOString().replace(/[-:]|\.\d{3}/g,'');}
function ics(id){const e=events.find(e=>e[0]===id);if(!e)return;const p=places[e[8]], desc=e[11]+' '+e[10]+' '+e[12];const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Intelect BCN//Agenda//ES','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+id+'@intelect-bcn','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),'DTSTART:'+utc(e[1],e[2]),...(e[3]?['DTEND:'+utc(e[1],e[3])]:[]),'SUMMARY:'+escapeIcs(e[4]),'LOCATION:'+escapeIcs(p[0]+', '+p[1]+', Barcelona'),'DESCRIPTION:'+escapeIcs(desc),'URL:'+e[12],'END:VEVENT','END:VCALENDAR'];const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='intelect-'+id+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
document.querySelectorAll('[data-tab]').forEach(x=>x.addEventListener('click',()=>show(x.dataset.tab)));
q('#events').addEventListener('click',e=>{const b=e.target.closest('[data-ics]');if(b)ics(b.dataset.ics);});
['#search','#format','#period'].forEach(sel=>q(sel).addEventListener('input',render));
q('#places').innerHTML=Object.entries(places).map(([k,p])=>'<div class="place"><div><strong>'+h(p[0])+'</strong><div class="small">'+h(p[2]+' · '+p[1])+'</div><div class="small">'+events.filter(e=>e[8]===k&&e[1]>=today).map(e=>h(e[4])).join(' · ')+'</div></div>'+link(maplink(p),'Cómo llegar')+'</div>').join('');
q('#circles').innerHTML=circles.map(c=>'<article class="circle"><div class="small">'+h(c[1])+'</div><h3>'+h(c[0])+'</h3><p>'+h(c[2])+'</p>'+link(c[3],'Ver grupo')+'</article>').join('');
render();