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
 const active=()=>sources.filter(s=>s.enabled);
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
 function search(parent,q,m){
  if(!active().length)return;
  const area=el('div','sourceList'),state=el('small','','正在查询片源…');
  area.append(state);parent.append(area);
  const groups=new Map();
  let pending=active().length,errors=0;
  active().forEach(async s=>{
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
 function manage(){
  const dlg=el('dialog','sources');
  dlg.innerHTML=`<button class="close" aria-label="关闭">×</button><h2>片源管理</h2>
  <p>夜幕片库始终启用。添加的片源仅保存在当前浏览器，启用后会收到搜索词和打开的片名。</p>
  <form><select aria-label="片源类型"><option value="mac">MacCMS JSON</option><option value="m3u">M3U 频道列表</option><option value="box">TVBox JSON · 导入兼容站点</option><option value="jelly">Jellyfin 服务器</option></select>
  <input placeholder="片源名称" maxlength="45" required>
  <input type="url" placeholder="HTTPS 地址" required autocomplete="off">
  <input type="password" placeholder="Jellyfin 用户令牌 · 仅本页有效" hidden autocomplete="off">
  <button class="primary">保存片源</button></form><small role="status"></small><div class="savedSources"></div>
  <p>仅添加可信、有使用权且允许跨域访问的 HTTPS 接口。地址以明文保存在此设备，请勿填写含密钥的地址。TVBox 仅提取 type 1 的 JSON 站点，默认停用。Jellyfin 使用直放，刷新后需重新填写令牌。</p>`;
  const [kind,name,url,token,save]=dlg.querySelector('form').elements;
  const msg=dlg.querySelector('small'),list=dlg.querySelector('.savedSources');
  kind.onchange=()=>{token.hidden=kind.value!=='jelly';token.required=!token.hidden};
  function draw(){
   list.replaceChildren();
   for(const s of sources){
    const row=el('div','sourceEntry'),status=el('small','');
    row.append(el('strong','',s.name+' · '+new URL(s.url).host),
     btn(s.enabled?'停用':'启用','secondary',()=>{s.enabled=!s.enabled;persist()}),
     btn('检测','secondary',async()=>{
      status.textContent='检测中…';
      try{const rows=await find(s,'');status.textContent='已连接 · 返回 '+rows.length+' 条线路'}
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
    const address=secure(url.value.trim()).href;
    let items=[{name:name.value.trim(),kind:kind.value,url:address,enabled:true}];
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
    persist();msg.textContent='已保存，重新搜索或打开详情即可使用';
    name.value=url.value=token.value='';
   }catch{msg.textContent='保存失败，请检查 HTTPS 地址、配置格式与跨域权限'}
   finally{save.disabled=false}
  };
  draw();document.body.append(dlg);dlg.showModal();
 }
 document.querySelector('header').insertBefore(btn('片源','sourceButton',manage),$('search'));
 return {search};
})();
