const $=id=>document.getElementById(id), API='https://api.themoviedb.org/3', IMG='https://image.tmdb.org/t/p/w500';
let movie=null,genres=[],providerCatalog=[],contentType='movie',
saved=JSON.parse(localStorage.cr_saved||'[]'),seen=JSON.parse(localStorage.cr_seen||'[]'),watched=JSON.parse(localStorage.cr_watched||'[]'),
savedSeries=JSON.parse(localStorage.cr_saved_series||'[]'),seenSeries=JSON.parse(localStorage.cr_seen_series||'[]'),watchedSeries=JSON.parse(localStorage.cr_watched_series||'[]');
let selectedProviders=JSON.parse(localStorage.cr_provider_ids||'[]');
const cfg=()=>({tmdb:localStorage.cr_tmdb||'',omdb:localStorage.cr_omdb||'',country:localStorage.cr_country||'AR'});
const headers=()=>({Authorization:'Bearer '+cfg().tmdb,'Content-Type':'application/json;charset=utf-8'});
const providerMode=()=> $('provider-mode')?.value||'any';
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');setTimeout(()=>$('toast').classList.remove('show'),2500)}
function ready(){if(!cfg().tmdb){openSettings();toast('Conectá primero tu token gratuito de TMDB');return false}return true}
async function api(path){let r=await fetch(API+path,{headers:headers()});if(!r.ok)throw Error('Error TMDB '+r.status+'. Revisá el token en Configuración.');return r.json()}
function openSettings(){$('tmdb').value=cfg().tmdb;$('omdb').value=cfg().omdb;$('country').value=cfg().country;$('modal').classList.remove('hidden')}
async function loadGenres(){try{let d=await api(`/genre/${contentType}/list?language=es-AR`);genres=d.genres||[];$('genre').innerHTML='<option value="">Cualquiera</option>'+genres.map(g=>`<option value="${g.id}">${esc(g.name)}</option>`).join('')}catch(e){if(cfg().tmdb)toast(e.message)}}
async function loadProviderCatalog(){
  try{
    const d=await api(`/watch/providers/${contentType}?watch_region=${cfg().country}&language=es-AR`);
    providerCatalog=(d.results||[]).filter(p=>p.provider_id&&p.provider_name).sort((a,b)=>a.provider_name.localeCompare(b.provider_name,'es'));
    renderProviderOptions();
  }catch(e){$('provider-options').innerHTML='<span class="muted">No se pudieron cargar las plataformas. Revisá tu conexión o token.</span>'}
}
function renderProviderOptions(){
  if(!providerCatalog.length){$('provider-options').innerHTML='<span class="muted">TMDB no informó plataformas de suscripción para este país.</span>';return}
  $('provider-options').innerHTML=providerCatalog.map(p=>`<label class="provider-option"><input type="checkbox" value="${p.provider_id}" ${selectedProviders.includes(p.provider_id)?'checked':''}><img src="${p.logo_path?'https://image.tmdb.org/t/p/w92'+p.logo_path:''}" alt=""><span>${esc(p.provider_name)}</span></label>`).join('');
  $('provider-options').querySelectorAll('input').forEach(input=>input.addEventListener('change',()=>{
    selectedProviders=[...$('provider-options').querySelectorAll('input:checked')].map(x=>Number(x.value));
    localStorage.cr_provider_ids=JSON.stringify(selectedProviders);
    if(selectedProviders.length)$('provider-mode').value='selected';localStorage.cr_provider_mode='selected';
  }));
}
function updateProviderMode(){
  $('provider-picker').classList.toggle('hidden',providerMode()!=='selected');
}
async function getScore(m){let imdb=m.imdb_id;if(contentType==='tv'&&!imdb){try{let ext=await api(`/tv/${m.id}/external_ids`);imdb=ext.imdb_id}catch(e){}}if(cfg().omdb&&imdb){try{let r=await fetch(`https://www.omdbapi.com/?i=${encodeURIComponent(imdb)}&apikey=${encodeURIComponent(cfg().omdb)}`),d=await r.json();if(d.Response==='True'&&d.imdbRating!=='N/A')return{score:+d.imdbRating,votes:d.imdbVotes+' votos IMDb'}}catch(e){}}return{score:+(m.vote_average||0),votes:(m.vote_count||0).toLocaleString('es-AR')+' votos TMDB'}}
async function getSubscriptionProviders(id){
  const d=await api(`/${contentType}/${id}/watch/providers`);
  const c=d.results?.[cfg().country];
  return {country:c||null,flatrate:c?.flatrate||[]};
}
async function random(){
  if(!ready())return;
  $('random').disabled=true;$('random').textContent='BUSCANDO…';
  try{
    let decade=$('decade').value,mode=providerMode(),dateKey=contentType==='movie'?'primary_release_date':'first_air_date',
    p=new URLSearchParams({language:'es-AR',sort_by:'popularity.desc',include_adult:'false',vote_count_gte:'50',page:String(1+Math.floor(Math.random()*5))});
    if(contentType==='movie')p.set('region',cfg().country);
    if($('genre').value)p.set('with_genres',$('genre').value);
    if(decade){p.set(dateKey+'.gte',decade+'-01-01');if(decade!=='2020')p.set(dateKey+'.lte',(Number(decade)+9)+'-12-31')}
    if(mode!=='all'){p.set('watch_region',cfg().country);p.set('with_watch_monetization_types','flatrate')}
    if(mode==='selected'){
      if(!selectedProviders.length){toast('Elegí al menos una plataforma o seleccioná “Cualquier suscripción”.');return}
      p.set('with_watch_providers',selectedProviders.join('|'));
    }
    let d=await api(`/discover/${contentType}?`+p),list=(d.results||[]).filter(x=>x.poster_path&&x.overview&&(!$('hide-seen').checked||!(contentType==='movie'?seen:seenSeries).includes(x.id)));
    for(let i=list.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
    let chosen=null,providerData=null;
    for(let x of list.slice(0,25)){
      let m=await api(`/${contentType}/${x.id}?language=es-AR`),rating=await getScore(m);
      if(rating.score<+$('rating').value)continue;
      if(mode!=='all'){
        let availability=await getSubscriptionProviders(x.id),flat=availability.flatrate;
        if(!flat.length)continue;
        if(mode==='selected'&&!flat.some(pr=>selectedProviders.includes(pr.provider_id)))continue;
        providerData=availability;
      }else{providerData=await getSubscriptionProviders(x.id)}
      m._score=rating;m._providers=providerData;chosen=m;break;
    }
    if(!chosen){toast(mode==='all'?'No encontramos títulos con esos filtros. Probá ampliar la búsqueda.':'No encontramos títulos incluidos en esas suscripciones con los filtros elegidos. Probá otra plataforma o ampliá los filtros.');return}
    movie=chosen;
    if(contentType==='movie'){seen=[...new Set([...seen,movie.id])].slice(-500);localStorage.cr_seen=JSON.stringify(seen)}
    else{seenSeries=[...new Set([...seenSeries,movie.id])].slice(-500);localStorage.cr_seen_series=JSON.stringify(seenSeries)}
    render();$('result').classList.remove('hidden');$('trailer-area').classList.add('hidden');$('frame').src='';$('result').scrollIntoView({behavior:'smooth'});providers();
  }catch(e){toast(e.message)}finally{$('random').disabled=false;$('random').textContent='✦  SORPRÉNDEME  ⚄'}
}
function render(){
  let m=movie,isTv=contentType==='tv',title=m.name||m.title||m.original_name||m.original_title;
  $('poster').src=m.poster_path?IMG+m.poster_path:'';$('poster').classList.toggle('hidden',!m.poster_path);$('poster-fallback').classList.toggle('hidden',!!m.poster_path);
  $('title').textContent=title;
  $('facts').textContent=[((isTv?m.first_air_date:m.release_date)||'').slice(0,4),isTv?(m.number_of_seasons?m.number_of_seasons+' temporadas':''):(m.runtime?m.runtime+' min':''),m.vote_average?'TMDB '+m.vote_average.toFixed(1):''].filter(Boolean).join(' · ');
  $('genres').textContent=(m.genres||[]).map(g=>g.name).join(' · ')+(isTv&&m.number_of_episodes?' · '+m.number_of_episodes+' episodios':'');
  $('score').textContent=m._score?.score.toFixed(1)||'—';$('votes').textContent=m._score?.votes||'';
  $('overview').textContent=m.overview||'Sinopsis no disponible.';
  const currentSaved=isTv?savedSeries:saved,currentWatched=isTv?watchedSeries:watched;
  $('save').textContent=currentSaved.some(x=>x.id===m.id)?'✓ GUARDADA':'＋ MI LISTA';
  $('country-label').textContent=({AR:'ARGENTINA',US:'ESTADOS UNIDOS',ES:'ESPAÑA',MX:'MÉXICO',BR:'BRASIL'})[cfg().country]||cfg().country;
  const personal=currentWatched.find(x=>x.id===m.id);$('my-rating').value=String(personal?.rating||8);
  $('personal-rating-status').textContent=personal?`Ya lo viste. Tu calificación: ${personal.rating}/10. Podés actualizarla.`:'Todavía no lo marcaste como visto.';
  $('mark-watched').textContent=personal?'✓ ACTUALIZAR MI CALIFICACIÓN':'✓ GUARDAR COMO VISTO';
}
function providerSearchUrl(provider,title,justwatchUrl){
  const name=String(provider?.provider_name||'').toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const q=encodeURIComponent(title||'');
  const id=Number(provider?.provider_id);
  if(id===8||name.includes('netflix'))return `https://www.netflix.com/search?q=${q}`;
  if(id===119||name.includes('prime video')||name.includes('amazon video'))return `https://www.primevideo.com/search/ref=atv_nb_sr?phrase=${q}`;
  if(id===337||name.includes('disney'))return `https://www.disneyplus.com/search?q=${q}`;
  if(id===1899||id===384||name==='max'||name.includes('hbo max'))return `https://www.max.com/search?q=${q}`;
  if(id===350||name.includes('apple tv'))return `https://tv.apple.com/search?term=${q}`;
  if(id===531||name.includes('paramount'))return `https://www.paramountplus.com/search/?query=${q}`;
  if(id===11||name==='mubi')return `https://mubi.com/en/search?query=${q}`;
  if(id===283||name.includes('crunchyroll'))return `https://www.crunchyroll.com/search?q=${q}`;
  return justwatchUrl||'https://www.justwatch.com/';
}
function providers(){
  $('providers').textContent='Consultando plataformas…';
  Promise.resolve(movie?._providers||getSubscriptionProviders(movie.id)).then(data=>{
    const c=data.country,flat=data.flatrate||[];
    if(!flat.length){$('providers').textContent='No hay suscripciones informadas para este título en esta región.';return}
    const title=movie.name||movie.title||movie.original_name||movie.original_title||'';
    const fallback=c?.link||'https://www.justwatch.com/';
    const links=flat.map(p=>{
      const destination=providerSearchUrl(p,title,fallback);
      const label=destination===fallback?'Ver opciones en JustWatch':`Buscar en ${p.provider_name}`;
      return `<a class="provider" href="${esc(destination)}" target="_blank" rel="noopener noreferrer" title="${esc(label)}"><img src="https://image.tmdb.org/t/p/w92${p.logo_path}" alt=""><span>${esc(p.provider_name)}</span></a>`;
    }).join('');
    $('providers').innerHTML=links+`<a class="provider provider-fallback" href="${esc(fallback)}" target="_blank" rel="noopener noreferrer" title="Ver todas las opciones de este título en JustWatch"><span>↗</span><span>Ver opciones en JustWatch</span></a>`;
  }).catch(()=>{$('providers').textContent='No se pudo consultar la disponibilidad.'});
}
async function trailer(){if(!movie)return;try{let d=await api(`/${contentType}/${movie.id}/videos?language=es-AR`),v=d.results.find(x=>x.site==='YouTube'&&x.type==='Trailer'&&x.official)||d.results.find(x=>x.site==='YouTube'&&x.type==='Trailer');if(!v){d=await api(`/${contentType}/${movie.id}/videos?language=en-US`);v=d.results.find(x=>x.site==='YouTube'&&x.type==='Trailer')}if(!v){toast('No encontramos tráiler para esta película.');return}$('frame').src='https://www.youtube-nocookie.com/embed/'+v.key;$('trailer-area').classList.remove('hidden');$('trailer-area').scrollIntoView({behavior:'smooth'})}catch(e){toast('No se pudo cargar el tráiler.')}}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function drawSaved(){
  const list=contentType==='movie'?saved:savedSeries;
  $('count').textContent=list.length;
  $('saved-grid').innerHTML=list.length?list.map(m=>`<div class="saveditem" data-id="${m.id}"><img src="${m.poster?IMG+m.poster:''}" alt=""><strong>${esc(m.title)}</strong><small>${m.year||''} · ★ ${Number(m.score||0).toFixed(1)}</small></div>`).join(''):`<p class="muted">Todavía no guardaste ${contentType==='movie'?'películas':'series'}.</p>`;
}
function drawWatched(){
  const list=contentType==='movie'?watched:watchedSeries;
  $('watched-count').textContent=`${list.length} ${list.length===1?(contentType==='movie'?'película':'serie'):(contentType==='movie'?'películas':'series')}`;
  $('watched-grid').innerHTML=list.length?list.slice().sort((a,b)=>b.rating-a.rating).map(m=>`<div class="saveditem watcheditem" data-id="${m.id}"><img src="${m.poster?IMG+m.poster:''}" alt=""><strong>${esc(m.title)}</strong><small>${m.year||''} · ★ Tu nota: ${m.rating}/10</small></div>`).join(''):`<p class="muted">Todavía no calificaste ${contentType==='movie'?'películas':'series'}.</p>`;
}
$('random').onclick=random;$('again').onclick=random;$('trailer').onclick=trailer;
$('save').onclick=()=>{if(!movie)return;let isTv=contentType==='tv',list=isTv?savedSeries:saved,key=isTv?'cr_saved_series':'cr_saved',title=movie.name||movie.title,year=((isTv?movie.first_air_date:movie.release_date)||'').slice(0,4),exists=list.some(x=>x.id===movie.id);list=exists?list.filter(x=>x.id!==movie.id):[...list,{id:movie.id,title,year,poster:movie.poster_path,score:movie._score?.score||movie.vote_average}];if(isTv)savedSeries=list;else saved=list;localStorage[key]=JSON.stringify(list);drawSaved();render();toast(exists?'Quitado de tu lista':'Guardado en tu lista')};
$('mark-watched').onclick=()=>{
  if(!movie)return;const isTv=contentType==='tv',rating=Number($('my-rating').value),entry={id:movie.id,title:movie.name||movie.title||movie.original_name,year:((isTv?movie.first_air_date:movie.release_date)||'').slice(0,4),poster:movie.poster_path,rating};
  if(isTv){watchedSeries=[...watchedSeries.filter(x=>x.id!==movie.id),entry];localStorage.cr_watched_series=JSON.stringify(watchedSeries)}
  else{watched=[...watched.filter(x=>x.id!==movie.id),entry];localStorage.cr_watched=JSON.stringify(watched)}
  drawWatched();render();toast('Título guardado en tu historial');
};
$('settings-open').onclick=openSettings;$('close').onclick=()=>$('modal').classList.add('hidden');$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').classList.add('hidden')};
$('save-settings').onclick=async()=>{localStorage.cr_tmdb=$('tmdb').value.trim();localStorage.cr_omdb=$('omdb').value.trim();localStorage.cr_country=$('country').value;$('modal').classList.add('hidden');await loadGenres();await loadProviderCatalog();toast('Configuración guardada')};
$('provider-mode').value=localStorage.cr_provider_mode||'any';
$('provider-mode').onchange=()=>{localStorage.cr_provider_mode=providerMode();updateProviderMode()};
$('provider-any').onclick=()=>{selectedProviders=[];localStorage.cr_provider_ids='[]';$('provider-mode').value='any';localStorage.cr_provider_mode='any';renderProviderOptions();updateProviderMode()};
$('clear').onclick=()=>{$('genre').value='';$('decade').value='';$('rating').value='0';$('hide-seen').checked=true;selectedProviders=[];localStorage.cr_provider_ids='[]';$('provider-mode').value='any';localStorage.cr_provider_mode='any';renderProviderOptions();updateProviderMode()};
$('clear-saved').onclick=()=>{if(confirm('¿Vaciar toda tu lista de '+(contentType==='movie'?'películas':'series')+'?')){if(contentType==='movie'){saved=[];localStorage.cr_saved='[]'}else{savedSeries=[];localStorage.cr_saved_series='[]'}drawSaved();if(movie)render()}};
$('saved-grid').onclick=async e=>{let el=e.target.closest('.saveditem');if(!el||!ready())return;try{movie=await api(`/${contentType}/${el.dataset.id}?language=es-AR`);movie._score=await getScore(movie);movie._providers=await getSubscriptionProviders(movie.id);render();$('result').classList.remove('hidden');providers();$('result').scrollIntoView({behavior:'smooth'})}catch(err){toast(err.message)}};
$('watched-grid').onclick=async e=>{let el=e.target.closest('.saveditem');if(!el||!ready())return;try{movie=await api(`/${contentType}/${el.dataset.id}?language=es-AR`);movie._score=await getScore(movie);movie._providers=await getSubscriptionProviders(movie.id);render();$('result').classList.remove('hidden');providers();$('result').scrollIntoView({behavior:'smooth'})}catch(err){toast(err.message)}};
function switchType(type){
  contentType=type==='tv'?'tv':'movie';movie=null;
  $('mode-movies').classList.toggle('active',contentType==='movie');$('mode-series').classList.toggle('active',contentType==='tv');
  $('filters-heading').textContent=contentType==='movie'?'✦  AFINÁ LA BÚSQUEDA DE PELÍCULAS':'✦  AFINÁ LA BÚSQUEDA DE SERIES';
  $('random').textContent=contentType==='movie'?'✦  SORPRÉNDEME  ⚄':'✦  SORPRENDEME CON UNA SERIE  ⚄';
  $('result').classList.add('hidden');$('trailer-area').classList.add('hidden');$('frame').src='';
  $('saved').querySelector('h2').innerHTML=(contentType==='movie'?'Mi lista':'Mis series')+'<span>.</span>';
  $('watched').querySelector('h2').innerHTML=(contentType==='movie'?'Películas vistas':'Series vistas')+'<span>.</span>';
  loadGenres();loadProviderCatalog();drawSaved();drawWatched();
}
$('mode-movies').onclick=()=>switchType('movie');$('mode-series').onclick=()=>switchType('tv');
$('provider-mode').value=localStorage.cr_provider_mode||'any';updateProviderMode();drawSaved();drawWatched();
if(cfg().tmdb){loadGenres();loadProviderCatalog()}
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
