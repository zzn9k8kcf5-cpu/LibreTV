// Only run reviewed versions, in an opaque-origin frame with per-site network permissions.
const HPP=(()=>{
 const supported={
  '4kav':['a54495d44d915209231baade49bcc1b274e8284f484ffa66c4ce6fbd49499268','https://4kmp.com','实测 403 · 暂不可用'],
  hjkk:['aad4684da771d0fad24153a0e229f14a1b3ac9aad700377d17e987f9fc339481','https://www.hanjukankan.com','搜索页已变为文件浏览器 · 暂不可用'],
  wwgz:['7c7873bf3e5c85b68422b2f44487025289b95a9c82ce41cce2dfba5bb5454598','https://vip.wwgz.cn:5200 https://api.nmvod.me:520','上游缺少搜索模板 · 暂不可用']
 };
 function profile(p){
  return Object.hasOwn(supported,p.id)&&p.url==='https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/'+p.id+'.js'?supported[p.id]:null;
 }
 async function request(url){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r;
 }
 function runtime(create,hosts){
  function wrap(n){
   if(!n)return null;
   return {first:q=>wrap(n.querySelector(q)),select:q=>Array.from(n.querySelectorAll(q),wrap),
    text:()=>n.textContent.trim(),attr:k=>n.getAttribute(k),tag:n.localName};
  }
  const hg={
   PluginError:class extends Error{constructor(code,message){super(message);this.code=code}},
   html:{parse:s=>wrap(new DOMParser().parseFromString(s,'text/html'))},
   codec:{base64Decode:s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),utf8Decode:b=>new TextDecoder().decode(b)},
   http:{async fetch({url,method='GET',body}){
    if(!hosts.includes(new URL(url).origin))throw Error();
    const r=await fetch(url,{method,body:body?.form?new URLSearchParams(body.form):undefined,
     redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
    return {ok:r.ok,status:r.status,data:await r.text()};
   }}
  };
  const plugin=create(hg);
  window.onmessage=async e=>{
   if(e.source!==parent||!e.ports[0])return;
   const {action,params}=e.data;
   try{
    const api=action==='search'?plugin.search:plugin.media;
    e.ports[0].postMessage({result:await api[action](params,{})});
   }catch{e.ports[0].postMessage({error:true})}
  };
 }
 async function invoke(p,action,params){
  const [hash,hosts]=profile(p);
  const bytes=await (await request(p.url)).arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==hash)throw Error('插件版本已更改，等待复核');
  const code=new TextDecoder().decode(bytes).replace('export default function','function create');
  const frame=document.createElement('iframe');
  frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');
  const channel=new MessageChannel();
  let timer;
  try{
   return await new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(Error('插件超时')),16000);
    channel.port1.onmessage=({data})=>data.error?reject(Error('上游、跨域或解析失败')):resolve(data.result);
    frame.onload=()=>frame.contentWindow.postMessage({action,params},'*',[channel.port2]);
    frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; connect-src '+hosts+'; base-uri \'none\'; form-action \'none\'"><script type="module">'+code+'\n('+runtime.toString()+')(create,'+JSON.stringify(hosts.split(' '))+');<\/script>';
    document.body.append(frame);
   });
  }finally{clearTimeout(timer);channel.port1.close();frame.remove()}
 }
 const archive={name:'Internet Archive · 公版电影'};
 async function ia(action,{query,id,episodeId}){
  if(action==='search'){
   const title=query.replace(/[^\p{L}\p{N} ]/gu,' ').trim().slice(0,100);
   if(!title)return {items:[]};
   const params=new URLSearchParams({q:'collection:feature_films AND licenseurl:*publicdomain* AND title:("'+title+'")','fl[]':'identifier,title,year',rows:12,output:'json'});
   const data=await (await request('https://archive.org/advancedsearch.php?'+params)).json();
   return {items:data.response.docs.map(i=>({id:i.identifier,title:i.title,year:i.year}))};
  }
  if(action==='getDetail'){
   const data=await (await request('https://archive.org/metadata/'+encodeURIComponent(id))).json();
   if(!/^https?:\/\/creativecommons.org\/(licenses\/publicdomain|publicdomain\/)/i.test(data.metadata.licenseurl))throw Error('未确认公版标记');
   const files=data.files.filter(f=>/\.mp4$/i.test(f.name)&&!f.private&&Number(f.length)>60);
   files.sort((a,b)=>Number(b.length)-Number(a.length));
   return {playlists:[{episodes:files.map(f=>({id:f.name,label:f.name+' · '+Math.round(f.length/60)+' 分钟'}))}]};
  }
  return {streams:[{url:'https://archive.org/download/'+encodeURIComponent(id)+'/'+encodeURIComponent(episodeId)}]};
 }
 function search(parent,q,m,sources,picker){
  const plugins=sources.filter(s=>s.kind==='hg').flatMap(s=>s.plugins.filter(p=>p.on&&profile(p)));
  if(!m||m.type==='movie')plugins.unshift(archive);
  for(const p of plugins){
   const area=el('details','sourceList'),summary=el('summary','',p.name+' · 点击查询');
   area.style.display='block';
   area.append(summary);parent.append(area);
   const call=(action,args)=>p===archive?ia(action,args):invoke(p,action,args);
   let busy=false;
   area.ontoggle=async()=>{
    if(!area.open||busy)return;
    busy=true;summary.textContent=p.name+' · 查询中…';
    try{
     const query=p===archive&&m?m.original_title||q:q;
     const {items}=await call('search',{query});
     summary.textContent=p.name+' · '+items.length+' 条候选，点击片名查看分集';
     if(!items.length)summary.textContent=p.name+' · 未匹配或站点结构已变更';
     for(const item of items.slice(0,30)){
      const body=el('div',''),title=String(item.title);
      const load=btn(title+' '+(item.year||''),'secondary',async()=>{
       body.textContent='正在读取…';
       try{
        const detail=await call('getDetail',{id:item.id});
        const select=el('select'),result=el('div',''),choices=[];
        select.setAttribute('aria-label','分集或版本');
        for(const group of detail.playlists||[])for(const ep of group.episodes||[]){
         select.add(new Option([group.label,ep.label].filter(Boolean).join(' · '),choices.length));
         choices.push({id:item.id,mediaId:item.id,playlistId:group.id,episodeId:ep.id});
        }
        if(!choices.length)throw Error('没有兼容的分集或 MP4');
        body.replaceChildren(select,result);
        select.onchange=async()=>{
         const index=select.selectedIndex;
         result.textContent='正在匹配线路…';
         try{
          const {streams}=await call('resolvePlayback',choices[index]);
          if(select.selectedIndex!==index)return;
          const rows=streams.filter(s=>/^https:\/\//i.test(s.url)&&!s.drm).map((s,i)=>({url:s.url,episode:'正片',source:p.name+' '+(i+1)}));
          result.replaceChildren();
          if(rows.length)picker(result,title,rows);
          else result.textContent='没有兼容的 HTTPS 直链';
         }catch{result.textContent='无法解析此集'}
        };
        select.onchange();
       }catch(e){body.textContent=e.message}
      });
      area.append(load,body);
     }
    }catch(e){busy=false;summary.textContent=p.name+' · '+e.message+'，收起后重试'}
   };
  }
 }
 return {profile,search};
})();
