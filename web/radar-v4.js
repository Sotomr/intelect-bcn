'use strict';
(()=>{
const el=s=>document.querySelector(s), {youthRadar:radar,events}=window.INTELECT;
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const src=(url,label)=>/^https:\/\//.test(url??'')?'<a target="_blank" rel="noopener noreferrer" href="'+safe(url)+'">'+safe(label)+'</a>':'';
const type={impulsado:'Impulsado por jóvenes',publico:'Dirigido a jóvenes',abierto:'Grupo abierto / edad no verificada',pista:'Pista para descubrir grupos'};
const when=new Intl.DateTimeFormat('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Madrid'});
const today=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Madrid'}).format(new Date());
const localHM=new Intl.DateTimeFormat('sv-SE',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Madrid'}).format(new Date());
const related=new Map(radar.map(x=>[x.id,x]));
const eventBy=new Map(events.map(x=>[x[0],x]));
function next(g){return (g.eventIds??[]).map(id=>eventBy.get(id)).filter(e=>e&&(e[1]>today||(e[1]===today&&e[2]>=localHM))).sort((a,b)=>(a[1]+a[2]).localeCompare(b[1]+b[2]));}
function card(g,dates){return '<article class="circle radar-card" id="radar-'+safe(g.id)+'">'+
 '<span class="badge '+(g.kind==='impulsado'?'':'muted')+'">'+safe(type[g.kind])+'</span>'+
 '<h3>'+safe(g.name)+'</h3><span class="small">'+safe(g.field)+'</span><p>'+safe(g.summary)+'</p>'+
 '<p class="status '+(dates.length?'next':'')+'">'+safe(dates.length?'Fechas publicadas · consulta plazas':g.state||'Sin próxima fecha verificada')+'</p>'+
 (dates.length?'<ul>'+dates.slice(0,3).map(e=>'<li>'+safe(when.format(new Date(e[1]+'T12:00Z'))+' · '+e[2])+' · '+src(e[12],e[4])+'</li>').join('')+'</ul>':'')+
 '<div class="source-links">'+src(g.url,'Fuente del grupo')+src(g.channel,'Canal público')+((g.evidence&&g.evidence!==g.url)?src(g.evidence,'Contexto o prueba'):'')+'</div>'+
 (g.related?.length?'<div class="related">Pistas relacionadas: '+g.related.map(id=>'<a href="#radar-'+safe(id)+'" data-radar-jump="'+safe(id)+'">'+safe(related.get(id)?.name??id)+'</a>').join('')+'</div>':'')+'</article>';}
function render(){
 const f=el('#radar-kind').value, q=clean(el('#radar-search').value).split(/\s+/).filter(Boolean), dateOnly=el('#radar-next').checked;
 const hits=radar.map(g=>({g,n:next(g)})).filter(({g,n})=>(!f||f===g.kind)&&(!dateOnly||n.length)&&q.every(k=>clean([g.name,g.field,g.summary,type[g.kind],g.tag,g.state,...n.map(e=>e[4])].join(' ')).includes(k)));
 el('#radar-count').textContent=hits.length+' '+(hits.length===1?'ficha':'fichas')+' · '+hits.filter(x=>x.n.length).length+' con próxima fecha publicada';
 el('#radar-cards').innerHTML=hits.map(({g,n})=>card(g,n)).join('')||'<p>No hay resultados con esos filtros.</p>';
}
for(const s of ['#radar-kind','#radar-search','#radar-next'])el(s).addEventListener('input',render);
document.querySelector('[data-tab=radar]').addEventListener('click',render);
el('#radar-cards').addEventListener('click',e=>{const b=e.target.closest('[data-radar-jump]');if(!b)return; if(!document.getElementById('radar-'+b.dataset.radarJump)){el('#radar-kind').value='';el('#radar-search').value='';el('#radar-next').checked=false;render();}});
render();
if(location.hash==='#radar'||location.hash.startsWith('#radar-'))show('radar');
})();
