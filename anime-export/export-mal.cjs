// Fetch public MAL HTML with a resumable cache; do not execute page scripts.
const fs = require('node:fs');
const { weightedRating } = require('./weighted-rating.cjs');
const path = require('node:path');
const execFile = require('node:util').promisify(require('node:child_process').execFile);
let nextRequest = 0;
const {JSDOM} = require('jsdom');
const out = __dirname;
const cache = '/tmp/mal-top1000-cache';
fs.mkdirSync(cache, {recursive:true});
const clean = s => (s || '').replace(/\s+/g,' ').trim();
const txt = e => clean(e?.textContent);
const num = s => {const m = (s || '').replace(/,/g,'').match(/[\d.]+/); return m ? Number(m[0]) : null;};
const doc = s => new JSDOM(s,{url:'https://myanimelist.net/'}).window.document;
const sleep = ms => new Promise(r=>setTimeout(r,ms));
async function fetchPage(url, name) {
  const file = path.join(cache,name+'.json');
  if(fs.existsSync(file)) return JSON.parse(fs.readFileSync(file,'utf8'));
  for(let attempt=0;attempt<4;attempt++) {
    try {
      const wait = Math.max(0,nextRequest-Date.now()); nextRequest = Date.now()+wait+600; await sleep(wait);
      const {stdout:html} = await execFile('curl',['-f','-L','--connect-timeout','15','--max-time','45','-sS',url],{encoding:'utf8',maxBuffer:8e6});
      if(!html.includes('MyAnimeList.net') || /<title>[^<]*(?:Access Denied|Just a moment)/i.test(html)) throw Error('Unexpected HTML');
      const data = {url,retrieved_at:new Date().toISOString(),html};
      fs.writeFileSync(file,JSON.stringify(data));
      await sleep(450);
      return data;
    } catch(e) {if(attempt===3) throw e; await sleep(2000*(attempt+1));}
  }
}
function link(a) {return {name:txt(a),url:a.href};}
function parseDetail(page, ranking) {
  const d=doc(page.html), fields={};
  for(const s of d.querySelectorAll('.dark_text')) {
    const label=txt(s).replace(/:$/,'');
    if(!s.parentElement || fields[label]) continue;
    const p=s.parentElement.cloneNode(true);
    p.querySelectorAll('.dark_text,script,style,sup,[style*="display: none"]').forEach(n=>n.remove());
    fields[label]={text:txt(p),links:[...p.querySelectorAll('a[href]')].map(link)};
  }
  const val=k=>fields[k]?.text || null;
  const links=(...keys)=>keys.flatMap(k=>(fields[k]?.links||[]).filter(x=>!x.url.includes('dbchanges.php')));
  const relations=[];
  function addRel(a, relation) {const m=a.href.match(/\/(anime|manga)\/(\d+)/); if(m) relations.push({relation:clean(relation).replace(/:$/,''),type:m[1],mal_id:+m[2],title:txt(a),url:a.href});}
  for(const e of d.querySelectorAll('.related-entries .entry')) {const a=e.querySelector('.title a'); if(a) addRel(a,txt(e.querySelector('.relation')).replace(/\s*\([^)]*\)\s*$/,''));}
  for(const tr of d.querySelectorAll('.related-entries .entries-table tr,table.anime_detail_related_anime tr')) {const cells=tr.querySelectorAll('td'); if(cells.length>1) for(const a of cells[1].querySelectorAll('a')) addRel(a,txt(cells[0]));}
  let background=''; const heading=d.querySelector('#background');
  if(heading) for(let n=heading.parentElement.nextSibling;n;n=n.nextSibling) {if(n.nodeType===1 && ['DIV','TABLE','H2','BR'].includes(n.tagName)) break; background+=' '+n.textContent;}
  const themes=selector=>[...d.querySelectorAll(selector.split(',').map(s=>s.trim()+' td').join(','))].filter(td=>td.querySelector('input[id^="spotify_url_"]') || td.querySelector('.theme-song-index')).map(txt);
  const image=d.querySelector('img[itemprop="image"]');
  const title=txt(d.querySelector('h1.title-name'));
  if(!title || !val('Type')) throw Error('Missing core detail fields for '+ranking.mal_id);
  const synopsis=txt(d.querySelector('[itemprop="description"]'));
  return {mal_id:ranking.mal_id,url:page.url,retrieved_at:page.retrieved_at,title,title_english:val('English'),title_japanese:val('Japanese'),title_synonyms:val('Synonyms')?.split(/,\s*/) || [],image_url:image?.getAttribute('data-src')||image?.getAttribute('src')||null,
    trailers:[...d.querySelectorAll('.video-promotion a[href]')].map(a=>({title:txt(a.querySelector('.title')),url:a.href})),synopsis:synopsis||null,background:clean(background)||null,
    type:val('Type'),episodes:num(val('Episodes')),status:val('Status'),aired:val('Aired'),premiered:val('Premiered'),broadcast:val('Broadcast'),duration:val('Duration'),rating:val('Rating'),source:val('Source'),
    producers:links('Producers'),licensors:links('Licensors'),studios:links('Studios'),genres:links('Genres','Genre'),themes:links('Themes','Theme'),demographics:links('Demographics','Demographic'),
    score:num(txt(d.querySelector('[itemprop="ratingValue"]'))),scored_by:num(txt(d.querySelector('[itemprop="ratingCount"]'))),rank:num(val('Ranked')),popularity:num(val('Popularity')),members:num(val('Members')),favorites:num(val('Favorites')),
    relations,opening_themes:themes('.theme-songs.opnening, .theme-songs.opening'),ending_themes:themes('.theme-songs.ending'),ranking_snapshot:ranking};
}
function group(anime) {
  const parent=new Map(), nodes=new Map(), edges=[];
  function root(k){if(!parent.has(k))parent.set(k,k); if(parent.get(k)!==k)parent.set(k,root(parent.get(k))); return parent.get(k);}
  function join(a,b){parent.set(root(b),root(a));}
  const allowed=new Set(['Sequel','Prequel','Parent Story','Side Story','Full Story','Summary','Alternative Version','Alternative Setting','Spin-off','Adaptation']);
  for(const a of anime) {
    const key='anime:'+a.mal_id;root(key);nodes.set(key,{type:'anime',mal_id:a.mal_id,title:a.title,url:a.url});
    for(const r of a.relations) if(allowed.has(r.relation)) {
      const target=r.type+':'+r.mal_id;nodes.set(target,{type:r.type,mal_id:r.mal_id,title:r.title,url:r.url});join(key,target);edges.push({from:key,to:target,relation:r.relation});
    }
  }
  const overrides=JSON.parse(fs.readFileSync(path.join(out,'franchise-overrides.json'),'utf8')).rules;
  const included=new Set(anime.map(a=>a.mal_id));
  for(const rule of overrides){const ids=rule.anime_ids.filter(id=>included.has(id));for(const id of ids.slice(1)){const from='anime:'+ids[0],to='anime:'+id;join(from,to);edges.push({from,to,relation:'Curated franchise membership',franchise:rule.name,basis:'Reviewed explicit franchise branding in MAL titles; see franchise-overrides.json'});}}
  const groups=new Map();
  for(const a of anime){const k=root('anime:'+a.mal_id); if(!groups.has(k))groups.set(k,[]);groups.get(k).push(a);}
  const selected=new Set(anime.map(a=>'anime:'+a.mal_id));
  return [...groups.entries()].map(([k,entries])=>{
    entries.sort((a,b)=>a.ranking_snapshot.rank-b.ranking_snapshot.rank);
    const related=[...nodes.entries()].filter(([n])=>root(n)===k&&!selected.has(n)).map(([,v])=>v);
    const manga=related.filter(n=>n.type==='manga').sort((a,b)=>a.mal_id-b.mal_id);
    const representative=entries[0];
    const override=overrides.find(rule=>rule.anime_ids.some(id=>included.has(id)&&root('anime:'+id)===k));
    return {...weightedRating(entries),franchise_id:'mal-group-'+Math.min(...entries.map(a=>a.mal_id)),name:override?.name||(entries.length>1?manga[0]?.title:null)||representative.title,name_basis:override?'reviewed franchise label':(entries.length>1&&manga.length?'lowest-ID linked source manga':'highest-ranked included anime'),anime_count:entries.length,best_rank:representative.ranking_snapshot.rank,anime_ids:entries.map(a=>a.mal_id),anime:entries,related_outside_selection:related,grouping_evidence:edges.filter(e=>root(e.from)===k)};
  }).sort((a,b)=>(b.weighted_score ?? -1)-(a.weighted_score ?? -1)||a.best_rank-b.best_rank);
}
(async()=>{
  const ranking=[];
  for(let offset=0;offset<1000;offset+=50){
    const p=await fetchPage('https://myanimelist.net/topanime.php'+(offset?'?limit='+offset:''),'ranking-'+offset);
    const d=doc(p.html);
    const rows=[...d.querySelectorAll('tr.ranking-list')]; if(rows.length!==50)throw Error('Expected 50 ranking rows at '+offset);
    for(const row of rows){const a=row.querySelector('h3 a');const id=+a.href.match(/\/anime\/(\d+)/)[1];ranking.push({mal_id:id,title:txt(a),url:a.href,rank:num(txt(row.querySelector('.rank'))),score:num(txt(row.querySelector('.score-label'))),information:txt(row.querySelector('.information')),retrieved_at:p.retrieved_at});}
    console.log('Ranking',ranking.length);
  }
  if(new Set(ranking.map(a=>a.mal_id)).size!==1000)throw Error('Duplicate ranking entries');
  const anime=[], errors=[];
  let cursor=0;
  async function worker(){while(cursor<ranking.length){const r=ranking[cursor++];try {anime.push(parseDetail(await fetchPage(r.url,'anime-'+r.mal_id),r));}catch(e){errors.push({mal_id:r.mal_id,url:r.url,error:e.message});}
    if((anime.length+errors.length)%25===0)console.log('Details',anime.length,'errors',errors.length);
  }}
  await Promise.all([worker(),worker(),worker()]);
  anime.sort((a,b)=>a.ranking_snapshot.rank-b.ranking_snapshot.rank);
  const metadata={source:'https://myanimelist.net/topanime.php',retrieved_at:new Date().toISOString(),scope:'First 1000 entries of the All Anime ranking',requested_count:1000,count:anime.length,complete:errors.length===0,errors,notes:['Values are fetched over time, not an atomic snapshot. Ranking-page and detail-page scores/ranks may differ.','Missing scalar values are null; absent list fields are empty arrays. Aired dates and duration retain source text.','Trailers and themes include those exposed on each main detail page.']};
  fs.writeFileSync(path.join(out,'anime.json'),JSON.stringify({metadata,anime},null,2)+'\n');
  const franchises=group(anime);
  fs.writeFileSync(path.join(out,'franchises.json'),JSON.stringify({metadata:{...metadata,franchise_count:franchises.length,grouping_method:'Connected components using explicit MAL series relationships and shared adaptation targets; unselected linked works can bridge selected entries. Other and Character relationships excluded. Reviewed explicit franchise overrides supplement the graph; no fuzzy title matching. Only selected anime have full records.',limitation:'Inferred groups with reviewed overrides, not official franchise IDs. Incomplete relation paths can split a franchise; alternative settings can combine continuities. Group names are representative labels.'},franchises},null,2)+'\n');
  console.log('DONE',JSON.stringify({anime:anime.length,franchises:franchises.length,errors}));
})().catch(e=>{console.error(e);process.exitCode=1;});
