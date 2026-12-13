'use strict';
window.IntelectTech=(()=>{
 const q=s=>document.querySelector(s), {events,places,techSources}=window.INTELECT;
 const esc=x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
 const norm=x=>String(x).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
 const locale='Europe/Madrid', days=new Intl.DateTimeFormat('sv-SE',{timeZone:locale,year:'numeric',month:'2-digit',day:'2-digit'}), pretty=new Intl.DateTimeFormat('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:locale}), months=new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:locale});
 const today=days.format(new Date()), ym=today.slice(0,7);
 const tech=events.filter(e=>e[13]?.tech);
 const starts=[ym,...tech.flatMap(e=>[e[1].slice(0,7),(e[13]?.endDate||e[1]).slice(0,7)])].sort();
 let month=ym, channel='', synced='';
 const tdate=d=>new Date(d+'T12:00Z'), fmt=d=>pretty.format(tdate(d)), when=m=>months.format(tdate(m+'-01'));
 const plus=(m,n)=>{const [yr,mon]=m.split('-').map(Number);return new Date(Date.UTC(yr,mon-1+n,1,12)).toISOString().slice(0,7);};
 const link=(u,t)=>/^https:\/\//.test(u??'')?'<a target="_blank" rel="noopener noreferrer" href="'+esc(u)+'">'+esc(t)+'</a>':'';
 function choose(m){if(m<starts[0]||m>starts.at(-1))return;month=m;q('#tech-period').value='month';render();}
 function render(){
  const all=q('#tech-period').value==='all', lane=q('#tech-lane').value, format=q('#tech-format').value, words=norm(q('#tech-search').value).split(/\s+/).filter(Boolean);
  const hits=tech.filter(e=> (!lane||lane===e[7])&&(!format||format===e[6])&&(all?(e[13]?.endDate||e[1])>=today:e[1].slice(0,7)<=month&&(e[13]?.endDate||e[1]).slice(0,7)>=month)&&words.every(t=>norm([e[4],e[5],e[7],e[11],places[e[8]][0],places[e[8]][2],...Object.values(e[13]??{})].join(' ')).includes(t)));
  q('#tech-prev').disabled=!all&&month<=starts[0];q('#tech-next').disabled=!all&&month>=starts.at(-1);
  q('#tech-period option[value=month]').textContent=when(month);
  q('#tech-count').textContent=hits.length+' '+(hits.length===1?'actividad':'actividades')+' · '+(all?'próximas fechas':when(month));
  const groups=new Map();
  for(const e of hits){const d=all?e[1]:e[1].slice(0,7)<month?month+'-01':e[1];if(!groups.has(d))groups.set(d,[]);groups.get(d).push(e);}
  q('#tech-events').innerHTML=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([d,r])=>'<h3 class="tech-day">'+esc(fmt(d))+'</h3>'+r.map(e=>card(e,all?e[1]:d)).join('')).join('')||'<p class="small">No hay actividades registradas con esos filtros.</p>';
 }
 function card(e,day){
  const [id,d,t,end,title,org,format,area,place,language,price,why,url,detail={}]=e;
  const time=detail.endDate?fmt(d)+' – '+fmt(detail.endDate):t?t+(end?'–'+end:''):'Consultar horario';
  const p=places[place], state=detail.status??(d<today&&!detail.endDate?'Ya pasó':'');
  return '<article class="tech-event"><div><div class="tech-date">'+esc(time)+'</div><div class="small">'+esc(p[2])+'</div></div><div><span class="pill">'+esc(area)+'</span>'+(detail.level?'<span class="pill">'+esc(detail.level)+'</span>':'')+(state?'<span class="pill state">'+esc(state)+'</span>':'')+'<h3>'+esc(title)+'</h3><div class="meta">'+esc(org+' · '+p[0]+(language?' · '+language:''))+'</div><p>'+esc(why)+'</p><div class="small">'+esc(price)+'</div><div class="eventlinks">'+link(url,'Programa / organizador')+(detail.booking?link(detail.booking,'Inscripción'):'')+'<button type="button" data-tech-day="'+esc(day)+'">Ver ese día en el calendario</button></div></div></article>';
 }
 function drawSources(){
  q('#tech-sources').innerHTML=techSources.filter(s=>!channel||s.group===channel).map(s=>'<article class="circle"><div class="small">'+esc(s.theme)+'</div><h3>'+esc(s.name)+'</h3><p>'+esc(s.summary)+'</p><div class="source-links">'+link(s.url,'Fuente oficial o agenda')+link(s.channel,'Canal adicional')+'</div>'+(s.state?'<p class="source-state">'+esc(s.state)+'</p>':'')+'</article>').join('');
 }
 function open(){const m=window.IntelectCalendar?.month||ym;if(m!==synced){synced=m;month=m;}render();}
 for(const s of ['#tech-search','#tech-lane','#tech-period','#tech-format'])q(s).addEventListener('input',render);
 q('#tech-prev').addEventListener('click',()=>choose(plus(month,-1)));
 q('#tech-next').addEventListener('click',()=>choose(plus(month,1)));
 q('#tech-now').addEventListener('click',()=>choose(ym));
 q('#tech-events').addEventListener('click',e=>{const b=e.target.closest('[data-tech-day]');if(b)window.IntelectCalendar.go(b.dataset.techDay);});
 for(const b of document.querySelectorAll('[data-tech-source]'))b.addEventListener('click',()=>{channel=b.dataset.techSource;for(const c of document.querySelectorAll('[data-tech-source]'))c.setAttribute('aria-pressed',String(c===b));drawSources();});
 render();drawSources();
 return{open};
})();
if(location.hash==='#tecnologia')show('tecnologia');
