// Only query fixed metadata services. Video bytes go directly to the player.
async function json(url,headers={}){
 const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(6500),cf:{cacheTtl:21600}});
 if(!r.ok)throw Error('upstream');
 return r.json();
}
const normalize=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export async function onRequestGet({request,env}){
 const id=new URL(request.url).searchParams.get('movie');
 if(!/^\d{1,10}$/.test(id||''))return Response.json({error:'movie'},{status:400});
 const headers={};
 const tmdb=new URL('https://api.themoviedb.org/3/movie/'+id);
 if(env.TMDB_READ_TOKEN)headers.Authorization='Bearer '+env.TMDB_READ_TOKEN;
 else if(env.TMDB_API_KEY)tmdb.searchParams.set('api_key',env.TMDB_API_KEY);
 else return Response.json({error:'config'},{status:503});
 const reply=items=>Response.json({items},{headers:{'Cache-Control':'public, max-age=3600'}});
 try{
  const film=await json(tmdb,headers);
  const year=film.release_date?.slice(0,4),title=normalize(film.original_title||'');
  if(!title||!/^\d{4}$/.test(year||'')||!film.runtime||film.adult)return reply([]);
  const params=new URLSearchParams({q:'collection:feature_films AND licenseurl:*publicdomain* AND year:'+year+' AND title:("'+title+'")','fl[]':'identifier,title,year',rows:30,output:'json'});
  const {response}=await json('https://archive.org/advancedsearch.php?'+params);
  const candidates=response.docs.filter(d=>String(d.year)===year&&/^[a-z0-9_.-]+$/i.test(d.identifier)&&
   [title,title+' '+year].includes(normalize(d.title))).slice(0,3);
  const results=await Promise.allSettled(candidates.map(async d=>{
   const {metadata,files}=await json('https://archive.org/metadata/'+d.identifier);
   if(!/^https?:\/\/creativecommons\.org\/(licenses\/publicdomain|publicdomain\/(mark|zero))\//i.test(metadata.licenseurl)||metadata['access-restricted-item']==='true')return [];
   return files.filter(f=>/\.mp4$/i.test(f.name)&&!f.private&&Math.abs(Number(f.length)/60-film.runtime)<=Math.max(1,film.runtime*.05))
    .map(f=>({url:'https://archive.org/download/'+d.identifier+'/'+encodeURIComponent(f.name),minutes:Math.round(f.length/60),bytes:Number(f.size),id:d.identifier}));
  }));
  if(results.length&&results.every(r=>r.status==='rejected'))throw Error('metadata');
  return reply(results.flatMap(r=>r.value||[]).sort((a,b)=>a.bytes-b.bytes).slice(0,8));
 }catch{return Response.json({error:'unavailable'},{status:502})}
}
