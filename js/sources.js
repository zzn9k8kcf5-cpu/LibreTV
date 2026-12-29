// Browser-only sources. Never send server credentials to the cinema backend.
const Sources=(()=>{
 const store='night.sources.v1',tokens=new Map();
 let sources=[];
 try{sources=JSON.parse(localStorage.getItem(store)||'[]')}catch{}
 const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
 function secure(raw,base){
  const u=new URL(raw,base);
  if(u.protocol!=='https:'||u.username||u.password)throw Error('请使用 HTTPS 地址');
  return u;
 }
 async function read(url,params={},token='',text=false){
  const u=secure(url);
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500);
  try{
   const r=await fetch(u,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',
    redirect:token?'error':'follow',headers:token?{'X-Emby-Token':token}:{}});
   if(!r.ok)throw Error('HTTP '+r.status);
   const body=await r.text();
   return text?body:JSON.parse(body);
  }finally{clearTimeout(timer)}
 }
 const active=()=>sources.filter(s=>s.enabled&&s.kind!=="hg");
 function parse(s,query,body){
  const rows=[];
  let name='';
  if(!body.trimStart().startsWith('#EXTM3U')||body.includes('#EXT-X-STREAM-INF')||body.includes('#EXT-X-TARGETDURATION'))throw Error('需要 M3U 频道列表');
  for(const line of body.split(/\r?\n/).map(l=>l.trim())){
   if(line.startsWith('#EXTINF:'))name=line.slice(line.lastIndexOf(',')+1).trim();
   else if(line&&!line.startsWith('#')){
    if(name&&norm(name).includes(norm(query))){
     try{rows.push({title:name,episode:'直播',url:secure(line,s.url).href,source:s.name})}catch{}
    }
    name='';
   }
  }
  return rows;
 }
 async function find(s,q){
  if(s.kind==='m3u')return parse(s,q,await read(s.url,{},'',true));
  if(s.kind==='jelly'){
   const token=tokens.get(s.url);
   if(!token)throw Error('请在片源管理重新输入令牌');
   const base=s.url.replace(/\/$/,'');
   const me=await read(base+'/Users/Me',{},token);
   const d=await read(base+'/Users/'+encodeURIComponent(me.Id)+'/Items',{
    Recursive:true,IncludeItemTypes:'Movie,Episode',SearchTerm:q,Limit:100,Fields:'ProviderIds'
   },token);
   return d.Items.map(i=>{
    const u=secure(base+'/Videos/'+encodeURIComponent(i.Id)+'/stream');
    u.searchParams.set('static','true');u.searchParams.set('api_key',token);
    return {source:s.name,title:i.SeriesName||i.Name,year:i.ProductionYear,
     filmId:i.Type==='Movie'?i.ProviderIds?.Tmdb:null,
     episode:i.Type==='Movie'?'正片':'S'+(i.ParentIndexNumber??'?')+'E'+(i.IndexNumber??i.Name),url:u.href};
   });
  }
  const d=await read(s.url,{ac:'videolist',wd:q});
  if(!Array.isArray(d.list))throw Error('接口格式不兼容');
  let list=d.list.slice(0,40);
  const ids=list.filter(i=>!i.vod_play_url).map(i=>i.vod_id).filter(Boolean);
  if(ids.length)list=list.concat((await read(s.url,{ac:'detail',ids:ids.join(',')})).list||[]);
  const rows=[];
  for(const i of list){
   const labels=String(i.vod_play_from||'').split('$$$');
   String(i.vod_play_url||'').split('$$$').forEach((group,n)=>{
    const parts=group.split('#');
    parts.forEach((ep,j)=>{
     const k=ep.indexOf('$'),url=ep.slice(k+1).trim();
     if(!url.startsWith('https://'))return;
     try{rows.push({source:s.name+' · '+(labels[n]||n+1),title:i.vod_name,
      year:i.vod_year,filmId:i.tmdb_id,episode:k>0?ep.slice(0,k):(parts.length===1?'正片':'第'+(j+1)+'集'),
      url:secure(url).href})}catch{}
    });
   });
  }
  return rows;
 }
 function picker(box,title,rows){
  const group=el('div','sourcePick'),ep=el('select'),line=el('select');
  ep.setAttribute('aria-label','选集');line.setAttribute('aria-label','线路');
  for(const e of new Set(rows.map(r=>r.episode)))ep.add(new Option(e,e));
  let choices;
  function refresh(){
   choices=[...new Map(rows.filter(r=>r.episode===ep.value).map(r=>[r.url,r])).values()];
   line.replaceChildren();
   choices.forEach((r,i)=>line.add(new Option(r.source,String(i))));
  }
  ep.onchange=refresh;refresh();
  const play=btn('▶ 立即播放','primary',()=>{
   const i=line.selectedIndex;
   openScreen([...choices.slice(i),...choices.slice(0,i)].map(r=>r.url),title+' · '+ep.value);
  });
  group.append(ep,line,play);box.append(group);
 }
 async function addon(address){
  const u=secure(address);
  if(!u.pathname.endsWith('/manifest.json'))throw Error('manifest');
  const d=await read(u);
  const types=new Set();
  for(const r of d.resources||[]){
   if((r.name||r)!=='stream')continue;
   const prefixes=r.idPrefixes??d.idPrefixes;
   if(prefixes?.length&&!prefixes.some(p=>'tt'.startsWith(p)))continue;
   for(const t of r.types||d.types||[])if(['movie','series'].includes(t))types.add(t);
  }
  if(!types.size)throw Error('unsupported');
  return {name:String(d.name||u.hostname),types:[...types]};
 }
 async function stremio(parent,m,plugins){
  const type=m.type==='tv'?'series':'movie';
  const supported=plugins.filter(p=>p.types.includes(type));
  const area=el('div','sourceList'),state=el('small','','Stremio · 查询 IMDb 编号…');
  area.append(state);parent.append(area);
  if(!supported.length){state.textContent='Stremio · 已启用插件不支持此类型';return}
  try{
   const meta=await read(location.origin+'/tmdb',{lookup:m.type,id:m.id});
   if(!/^tt\d+$/.test(meta.imdb||'')){state.textContent='Stremio · 缺少 IMDb 编号';return}
   const lines=el('div','');
   const season=el('select'),episode=el('select');
   let version=0;
   async function refresh(){
    const current=++version;
    lines.replaceChildren();
    state.textContent='Stremio · 正在匹配线路…';
    const label=type==='series'?'S'+season.value+'E'+episode.value:'正片';
    const id=meta.imdb+(type==='series'?':'+season.value+':'+episode.value:'');
    const rows=[],messages=[];
    await Promise.all(supported.map(async s=>{
     try{
      const u=secure(s.url);
      u.pathname=u.pathname.replace(/manifest\.json$/,'stream/'+type+'/'+id+'.json');
      const {streams}=await read(u);
      if(!Array.isArray(streams))throw Error();
      let count=0;
      for(const stream of streams){
       if(typeof stream.url!=='string'||!stream.url.startsWith('https://')||stream.behaviorHints?.proxyHeaders)continue;
       try{
        rows.push({source:s.name+' · '+String(stream.name||stream.title||count+1).slice(0,60),episode:label,url:secure(stream.url).href});
        count++;
       }catch{}
      }
      messages.push(s.name+' '+(count?count+' 条直链':streams.length?'仅有不兼容线路':'无结果'));
     }catch{messages.push(s.name+' 连接失败')}
    }));
    if(current!==version)return;
    state.textContent='Stremio · '+messages.join(' / ');
    if(rows.length)picker(lines,m.title,rows);
   }
   if(type==='series'){
    if(!meta.seasons?.length){state.textContent='Stremio · 暂无分集信息';return}
    const controls=el('div','sourcePick');
    season.setAttribute('aria-label','季');episode.setAttribute('aria-label','集');
    for(const [n] of meta.seasons)season.add(new Option('第 '+n+' 季',n));
    function fill(){
     episode.replaceChildren();
     const count=meta.seasons.find(([n])=>n===Number(season.value))[1];
     for(let i=1;i<=count;i++)episode.add(new Option('第 '+i+' 集',i));
    }
    fill();season.onchange=()=>{fill();refresh()};episode.onchange=refresh;
    controls.append(season,episode);area.append(controls);
   }
   area.append(lines);await refresh();
  }catch{state.textContent='Stremio · 影片编号查询失败，请稍后重试'}
 }
 function search(parent,q,m){
  HPP.search(parent,q,m,sources,picker);
  const plugins=active().filter(s=>s.kind==='stremio');
  if(m&&plugins.length)stremio(parent,m,plugins);
  const regular=active().filter(s=>s.kind!=='stremio');
  if(!regular.length)return;
  const area=el('div','sourceList'),state=el('small','','正在查询片源…');
  area.append(state);parent.append(area);
  const groups=new Map();
  let pending=regular.length,errors=0;
  regular.forEach(async s=>{
   try{
    const rows=await find(s,q);
    for(const r of rows){
     if(!r.title)continue;
     if(m){
      if(r.filmId&&m.type==='movie'){if(String(m.id)!==String(r.filmId))continue}
      else if(![m.title,m.original_title].map(norm).includes(norm(r.title))||
       (m.type==='movie'&&r.year&&m.date&&String(r.year)!==m.date.slice(0,4)))continue;
     }
     const id=norm(r.title)+'|'+(r.year||'');
     if(!groups.has(id))groups.set(id,[]);
     groups.get(id).push(r);
    }
   }catch{errors++}
   if(--pending)return;
   if(!area.isConnected)return;
   state.textContent='自定义片源 · '+groups.size+' 个匹配'+(errors?' · '+errors+' 个接口异常，请在片源管理检测':'');
   for(const rows of [...groups.values()].slice(0,100)){
    const r=rows[0],title=r.title+' '+(r.year||'');
    area.append(el('strong','',title));
    picker(area,title,rows);
   }
  });
 }
 const hgURL='https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/subs/vod.json';
 function inspectHG(code){
  const deps=[...new Set(Array.from(code.matchAll(/\bhg\.(\w+)/g),m=>m[1]))].sort();
  if(!/export\s+(?:const\s+meta|default)/.test(code))return '未识别的脚本格式';
  return '需要 HPP 运行环境 · '+(deps.join(' / ')||'自定义脚本');
 }
 async function hgList(address){
  const data=await read(address);
  if(!Array.isArray(data.plugins)||!data.plugins.length)throw Error('empty');
  const base=secure(address);
  if(/\/CoderL98\/hghub-plugins(?:@main|\/main)\/subs\//i.test(base.pathname))
    base.pathname=base.pathname.replace(/subs\/[^/]+$/,'');
  const items=[];
  for(const p of data.plugins){
   if(!p?.id||typeof p.url!=='string'||p.mature||p.adult||p.flags?.includes?.('mature'))continue;
   const u=secure(p.url,base);
   if(u.origin!==base.origin||!u.pathname.endsWith('.js'))continue;
   items.push({id:String(p.id),name:String(p.name||p.id),version:String(p.version||''),url:u.href});
  }
  if(!items.length)throw Error('empty');
  return items;
 }
 function renderHG(row,s,persist,remove){
  const summary=el('strong','',s.name+' · '+s.plugins.length+' 个插件');
  const note=el('small','','实验支持部分固定版本。启用后在搜索结果或影片详情展开插件才会发送查询。');
  const results=el('details','');
  results.append(el('summary','','查看插件与兼容性'));
  const checks=[];
  for(const p of s.plugins){
   const entry=el('div','sourceEntry'),label=el('strong','',p.name+'  '+p.version);
   const status=el('small','',p.check||'未检测');
   const check=btn('检测','secondary',async()=>{
    check.disabled=true;status.textContent='读取中…';
    try{
     const code=await read(p.url,{},'',true);
     status.textContent=p.check=inspectHG(code);
    }catch{status.textContent='读取失败，请检查网络或跨域权限'}
    finally{check.disabled=false}
   });
   checks.push(check);entry.append(label,check,status);const profile=HPP.profile(p);
   if(profile){
    entry.append(el('small','',profile[2]),btn(p.on?'停用试用':'启用试用','secondary',()=>{
     p.on=!p.on;persist();
    }));
   }
   results.append(entry);
  }
  const refresh=btn('刷新订阅','secondary',async()=>{
   refresh.disabled=true;
   try{
    const updated=await hgList(s.url);
    for(const p of updated)p.on=s.plugins.some(old=>old.on&&old.url===p.url&&p.version===old.version);
    s.plugins=updated;persist();
   }catch{note.textContent='刷新失败，保留上次清单'}
   finally{refresh.disabled=false}
  });
  const scan=btn('检测全部','secondary',async()=>{
   results.open=true;scan.disabled=true;
   for(let i=0;i<checks.length&&row.isConnected;i+=3)
    await Promise.all(checks.slice(i,i+3).map(b=>b.onclick()));
   scan.disabled=false;
  });
  row.append(summary,note,refresh,scan,btn('移除','secondary',remove),results);
 }

 const hgPreset={kind:'hg',name:'HGhub 影视订阅',enabled:false,url:hgURL,plugins:[
 {
  "id": "4kav",
  "name": "4k-av",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/4kav.js",
  "check": "需要 HPP 运行环境 · PluginError / endpoint / html / http"
 },
 {
  "id": "anfuns",
  "name": "anfuns",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/anfuns.js",
  "check": "需要 HPP 运行环境 · PluginError / endpoint / html / http"
 },
 {
  "id": "aowu",
  "name": "嗷呜动漫",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/aowu.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / cookies / crypto / endpoint / html / http"
 },
 {
  "id": "apple",
  "name": "小苹果",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/apple.js",
  "check": "需要 HPP 运行环境 · PluginError / endpoint / http"
 },
 {
  "id": "duanjutt",
  "name": "短剧天堂",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/duanjutt.js",
  "check": "需要 HPP 运行环境 · PluginError / endpoint / html / http"
 },
 {
  "id": "hdmoli",
  "name": "hdmoli",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/hdmoli.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / endpoint / html / http"
 },
 {
  "id": "hjkk",
  "name": "韩剧看看",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/hjkk.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / endpoint / html / http"
 },
 {
  "id": "jdys",
  "name": "绝对影视",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/jdys.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / crypto / endpoint / html / http"
 },
 {
  "id": "jpyy",
  "name": "金牌影视",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/jpyy.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / crypto / endpoint / http"
 },
 {
  "id": "saohuo",
  "name": "烧火电影",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/saohuo.js",
  "check": "需要 HPP 运行环境 · PluginError / endpoint / html / http"
 },
 {
  "id": "tiantian",
  "name": "天天影视",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/tiantian.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / crypto / endpoint / http"
 },
 {
  "id": "wwgz",
  "name": "农民影视",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/wwgz.js",
  "check": "需要 HPP 运行环境 · PluginError / endpoint / html / http"
 },
 {
  "id": "xiaohys",
  "name": "小红影视",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/xiaohys.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / crypto / endpoint / html / http"
 },
 {
  "id": "xingya",
  "name": "星芽短剧",
  "version": "1.0.1",
  "url": "https://raw.githubusercontent.com/CoderL98/hghub-plugins/main/plugins/xingya.js",
  "check": "需要 HPP 运行环境 · PluginError / codec / endpoint / http / settings / storage"
 }
]};
 const removed='night.hg.hidden';
 try{ if(!localStorage.getItem(removed)&&!sources.some(s=>s.url===hgURL))sources.push(hgPreset);}catch{sources.push(hgPreset)}
 function manage(){
  const dlg=el('dialog','sources');
  dlg.innerHTML=`<button class="close" aria-label="关闭">×</button><h2>片源管理</h2>
  <p>夜幕片库始终启用。添加的片源仅保存在当前浏览器，启用后会收到搜索词和打开的片名。</p>
  <form><select aria-label="片源类型"><option value="hg">HGhub 插件订阅</option><option value="stremio">Stremio 插件 · manifest.json</option><option value="mac">MacCMS JSON</option><option value="m3u">M3U 频道列表</option><option value="box">TVBox JSON · 导入兼容站点</option><option value="jelly">Jellyfin 服务器</option></select>
  <input placeholder="片源名称" maxlength="45" required>
  <input type="url" placeholder="HTTPS 地址" required autocomplete="off">
  <input type="password" placeholder="Jellyfin 用户令牌 · 仅本页有效" hidden autocomplete="off">
  <button class="primary">保存片源</button></form><small role="status"></small><div class="savedSources"></div>
  <p>Stremio 在打开详情时发送 IMDb 编号，仅支持 HTTPS 直链。仅添加可信、有使用权且允许跨域访问的 HTTPS 接口。地址以明文保存在此设备，请勿填写含密钥的地址。TVBox 仅提取 type 1 的 JSON 站点，默认停用。Jellyfin 使用直放，刷新后需重新填写令牌。</p>`;
  const [kind,name,url,token,save]=dlg.querySelector('form').elements;
  const msg=dlg.querySelector('small'),list=dlg.querySelector('.savedSources');
  kind.onchange=()=>{token.hidden=kind.value!=='jelly';token.required=!token.hidden;
   name.required=kind.value!=='stremio';
   name.placeholder=name.required?'片源名称':'插件名称（自动读取）';
   url.placeholder=name.required?'HTTPS 地址':'https://…/manifest.json';
  };
  const originalChange=kind.onchange;
  kind.onchange=()=>{
   originalChange();
   if(kind.value==='hg'){
    name.required=false;name.placeholder='订阅名称（选填）';
    url.value=hgURL;save.textContent='导入插件清单';
   }else{
    if(url.value===hgURL)url.value='';
    save.textContent='保存片源';
   }
  };
  kind.value='stremio';kind.onchange();
  function draw(){
   list.replaceChildren();
   for(const s of sources){
    const row=el('div','sourceEntry'),status=el('small','');
    if(s.kind==='hg'){
     renderHG(row,s,persist,()=>{
      if(s.url===hgURL)localStorage.setItem(removed,'1');
      sources=sources.filter(x=>x!==s);persist();
     });
     list.append(row);continue;
    }
    row.append(el('strong','',s.name+' · '+new URL(s.url).host),
     btn(s.enabled?'停用':'启用','secondary',()=>{s.enabled=!s.enabled;persist()}),
     btn('检测','secondary',async()=>{
      status.textContent='检测中…';
      try{
       if(s.kind==='stremio'){status.textContent='支持 '+(await addon(s.url)).types.join(' / ');return}
       const rows=await find(s,'');status.textContent='已连接 · 返回 '+rows.length+' 条线路'}
      catch(e){status.textContent=e.message.startsWith('HTTP')?e.message:'连接失败，请检查地址、跨域权限或令牌'}
     }),
     btn('移除','secondary',()=>{tokens.delete(s.url);sources=sources.filter(x=>x!==s);persist()}));
    if(s.kind==='jelly')row.append(btn('更新令牌','secondary',()=>{
     kind.value='jelly';kind.onchange();name.value=s.name;url.value=s.url;token.focus();
    }));
    if(s.kind==='m3u'&&s.enabled)row.append(btn('频道列表','secondary',()=>{
     dlg.close();browse('available');const holder=el('section');main.prepend(holder);
     find(s,'').then(rows=>{
      const filter=el('input');filter.placeholder='筛选频道';
      const panel=el('div','sourceList');holder.append(filter,panel);
      filter.oninput=()=>panel.replaceChildren(...rows.filter(r=>norm(r.title).includes(norm(filter.value))).slice(0,100).map(r=>btn(r.title,'secondary',()=>openScreen(r.url,r.title))));
      filter.oninput();
     }).catch(()=>holder.textContent='无法加载频道列表');
    }));
    row.append(status);list.append(row);
   }
  }
  function persist(){localStorage.setItem(store,JSON.stringify(sources));draw()}
  dlg.querySelector('.close').onclick=()=>dlg.close();
  dlg.onclose=()=>dlg.remove();
  dlg.querySelector('form').onsubmit=async e=>{
   e.preventDefault();save.disabled=true;
   try{
    const address=secure(url.value.trim().replace(/^stremio:\/\//i,'https://')).href;
    let items=[{name:name.value.trim(),kind:kind.value,url:address,enabled:true}];
    if(kind.value==='hg'){
     items[0].plugins=await hgList(address);
     items[0].enabled=false;
     items[0].name=items[0].name||'HGhub 影视订阅';
     if(address===hgURL)localStorage.removeItem(removed);
    }
    if(kind.value==='stremio'){
     const manifest=await addon(address);
     items[0].name=name.value.trim()||manifest.name;
     items[0].types=manifest.types;
    }
    if(kind.value==='box'){
     items=[];
     for(const site of (await read(address)).sites){
      if(Number(site.type)!==1||!site.api?.startsWith('https://'))continue;
      items.push({name:String(site.name||name.value),url:secure(site.api).href,kind:'mac',enabled:false});
     }
     if(!items.length)throw Error();
    }
    if(kind.value==='jelly')tokens.set(address,token.value.trim());
    for(const item of items){
     const index=sources.findIndex(x=>x.url===item.url);
     if(index<0)sources.push(item);
     else if(kind.value!=='box')sources[index]=item;
    }
    persist();msg.textContent=kind.value==='hg'?'已导入清单，请展开查看兼容性':'已保存，重新搜索或打开详情即可使用';
    name.value=url.value=token.value='';
   }catch(err){msg.textContent=err.message==='unsupported'?'此插件不提供兼容 IMDb 的电影或剧集播放接口':'保存失败，请检查 HTTPS 地址、配置格式与跨域权限'}
   finally{save.disabled=false}
  };
  draw();document.body.append(dlg);dlg.showModal();
 }
 document.querySelector('header').insertBefore(btn('片源','sourceButton',manage),$('search'));
 return {search};
})();
