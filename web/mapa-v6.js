'use strict';
window.IntelectMap=(()=>{
const el=s=>document.querySelector(s), {events,places}=window.INTELECT;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const zone='Europe/Madrid', days=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}), pretty=new Intl.DateTimeFormat('es-ES',{timeZone:zone,weekday:'short',day:'numeric',month:'short'});
const date=()=>days.format(new Date()), fmt=d=>pretty.format(new Date(d+'T12:00:00Z'));
function plus(d,n){const p=new Date(d+'T12:00:00Z');p.setUTCDate(p.getUTCDate()+n);return p.toISOString().slice(0,10);}
const formats={lectura:'Lectura compartida',dialogo:'Diálogo participativo',charla:'Charla / debate',cineforo:'Cinefórum',taller:'Taller práctico',laboratorio:'Trabajo en grupo',congreso:'Congreso o feria',proyeccion:'Proyección con invitado',proyeccion:'Proyección con invitado'};
const home=[41.3918,2.1645];
let map,layer,locationMarker,active='',area=false,fitted=false,markers=new Map(), firstTileError=false,lastMonth='';
const note=txt=>el('#map-note').textContent=txt;
const groups=()=>{const d=date(), p=el('#map-period').value, topics=el('#map-topic').value, format=el('#map-format').value, words=norm(el('#map-search').value).split(/\s+/).filter(Boolean); const month=window.IntelectCalendar?.month||d.slice(0,7); const monthView=p==='month'; const end=p==='today'?d:'9999';const rows=new Map();
 for(const e of events){const loc=places[e[8]];if(!loc||(monthView?(e[1].slice(0,7)>month||(e[13]?.endDate||e[1]).slice(0,7)<month):(e[1]<d||e[1]>end))||(topics&&e[7]!==topics)||(format&&e[6]!==format))continue;
 if(!words.every(w=>norm([e[4],e[5],e[7],e[11],...Object.values(e[13]??{}),...loc].join(' ')).includes(w)))continue;
 if(!rows.has(e[8]))rows.set(e[8],[]);rows.get(e[8]).push(e);}return rows;};
const hasCoords=p=>Number.isFinite(p?.[3])&&Number.isFinite(p?.[4]);
const route=p=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(p[0]+', '+p[1]+', Barcelona');
const ext=(url,t)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(t)+'</a>';
const eventList=(rows,limit)=>'<ul>'+rows.slice(0,limit).map(e=>'<li>'+esc(fmt(e[1])+(e[13]?.endDate?' – '+fmt(e[13].endDate):(e[2]?' · '+e[2]:'')))+' · '+ext(e[12],e[4])+'</li>').join('')+'</ul>'+(rows.length>limit?'<p class="small">+'+(rows.length-limit)+' más en esta sede</p>':'');
const icon=(n,selected)=>L.divIcon({className:'map-pin'+(selected?' is-active':''),html:String(n),iconSize:[32,32],iconAnchor:[16,16],popupAnchor:[0,-14]});
function updateList(rows=groups()){
 const b=map?.getBounds();
 const nomap=[...rows].filter(([k])=>!hasCoords(places[k]));
 const shown=[...rows].filter(([k])=>hasCoords(places[k])&&(!area||!b||b.contains([places[k][3],places[k][4]])));
 const n=shown.reduce((x,[,r])=>x+r.length,0);
 el('#map-count').textContent=n+' '+(n===1?'actividad':'actividades')+' · '+shown.length+' '+(shown.length===1?'sede':'sedes');
 el('#places').innerHTML=shown.map(([k,r])=>{const p=places[k];return '<article class="map-row'+(active===k?' is-active':'')+'" id="map-place-'+esc(k)+'"><button class="pin-place" type="button" data-place="'+esc(k)+'">'+esc(p[0])+'</button><p class="small">'+esc(p[2]+' · '+p[1])+'</p>'+eventList(r,3)+'<div class="map-actions">'+ext(route(p),'Cómo llegar')+'<button type="button" data-focus="'+esc(k)+'" class="map-row-select">Ver en el mapa</button></div></article>'}).join('')||'<p class="none small">No hay puntos con estos filtros. Prueba otras fechas o desactiva la búsqueda en zona.</p>';
 el('#pending-places').innerHTML=nomap.length?'<details><summary>También en agenda: '+nomap.reduce((n,[,r])=>n+r.length,0)+' actividades sin punto verificado</summary>'+nomap.map(([k,r])=>'<p class="small">'+esc(places[k][0])+': '+r.map(e=>ext(e[12],e[4])).join(' · ')+'</p>').join('')+'</details>':'';
}
function updateMarkers({fit=false}={}){
 const rows=groups();
 if(map){
   layer.clearLayers();markers.clear();
   if(!rows.has(active))active='';
   for(const [k,r] of rows){
    const p=places[k];if(!hasCoords(p))continue;
    const mark=L.marker([p[3],p[4]],{icon:icon(r.length,k===active),title:p[0],alt:p[0]});
    mark.addTo(layer).bindPopup('<div class="map-popup"><strong>'+esc(p[0])+'</strong><p class="small">'+esc(p[1])+'</p>'+eventList(r,3)+ext(route(p),'Cómo llegar')+'</div>',{maxWidth:300});
    mark.on('click',()=>select(k,false));markers.set(k,{mark,r});
   }
   if(fit) fitAll();
 }updateList(rows);
}
function fitAll(){
 if(!map) return;
 const pts=[...markers.values()].map(x=>x.mark.getLatLng());
 if(!pts.length)map.setView(home,12,{animate:false});else map.fitBounds(pts,{padding:[45,45],maxZoom:15,animate:false});
}
function select(k,nav){
 const old=markers.get(active), cur=markers.get(k);
 if(!cur)return;
 if(old)old.mark.setIcon(icon(old.r.length,false));
 active=k;cur.mark.setIcon(icon(cur.r.length,true));
 if(nav){map.setView(cur.mark.getLatLng(),Math.max(14,map.getZoom()),{animate:false});cur.mark.openPopup();}
 updateList();
 if(!nav&&window.matchMedia('(min-width:771px)').matches)document.getElementById('map-place-'+k)?.scrollIntoView?.({block:'nearest'});
}
function open(){
 if(!window.L){note('No se pudo cargar el mapa; puedes usar la lista y las indicaciones.');updateList();return;}
 if(!map){
  map=L.map('map',{scrollWheelZoom:false,zoomControl:true,maxZoom:19,minZoom:9}).setView(home,12);
  const a=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  a.on('tileerror',()=>{if(!firstTileError){firstTileError=true;note('Si faltan calles en el mapa, la lista y las indicaciones siguen disponibles.');}});
  a.on('tileload',()=>{if(firstTileError){firstTileError=false;if(el('#map-note').textContent.startsWith('Si faltan'))note('');}});
  layer=L.layerGroup().addTo(map);
  map.on('moveend',()=>{if(area)updateList();});
  updateMarkers();
 }
 const key=window.IntelectCalendar?.month||date().slice(0,7); const monthOpt=el('#map-period option[value=month]'); if(monthOpt)monthOpt.textContent=new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:zone}).format(new Date(key+'-01T12:00Z')); if(key!==lastMonth){lastMonth=key;area=false;el('#map-area').setAttribute('aria-pressed','false');el('#map-area').textContent='Buscar en esta zona';updateMarkers();fitted=false;}
 requestAnimationFrame(()=>{map.invalidateSize();if(!fitted){fitAll();fitted=true;}});
}
function locate(){
 if(!map||!navigator.geolocation){note('Tu navegador no ofrece ubicación aquí.');return;}
 note('Buscando tu ubicación…'); navigator.geolocation.getCurrentPosition(({coords})=>{
 const x=[coords.latitude,coords.longitude]; if(locationMarker)locationMarker.remove();
 locationMarker=L.circleMarker(x,{radius:8,color:'white',weight:3,fillColor:'#3077d3',fillOpacity:1}).addTo(map);
 map.setView(x,Math.max(14,map.getZoom()),{animate:false});note('Ubicación centrada; no se guarda en Intelect.');
 },()=>note('No he podido obtener la ubicación. Puedes buscar por barrio.'),{timeout:8000,maximumAge:60000});
}
el('#map-topic').insertAdjacentHTML('beforeend',[...new Set(events.map(e=>e[7]))].sort().map(v=>'<option>'+esc(v)+'</option>').join(''));
el('#map-format').insertAdjacentHTML('beforeend',Object.entries(formats).map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join(''));
for(const sel of ['#map-search','#map-period','#map-topic','#map-format'])el(sel).addEventListener('input',()=>{active='';updateMarkers({fit:!area});});
el('#map-fit').addEventListener('click',()=>{area=false;el('#map-area').setAttribute('aria-pressed','false');el('#map-area').textContent='Buscar en esta zona';fitAll();updateList();});
el('#map-area').addEventListener('click',()=>{area=!area;el('#map-area').setAttribute('aria-pressed',String(area));el('#map-area').textContent=area?'Solo esta zona · Quitar':'Buscar en esta zona';updateList();});
el('#map-location').addEventListener('click',locate);
el('#places').addEventListener('click',e=>{const t=e.target.closest('[data-place],[data-focus]');if(t)select(t.dataset.place??t.dataset.focus,true);});
return {open};
})();
if(location.hash==='#mapa') show('mapa');
