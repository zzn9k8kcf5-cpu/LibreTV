function openScreen(url,title){
 const dialog=document.createElement('dialog');
 dialog.className='screen';
 dialog.innerHTML=`<article>
 <video playsinline></video><output aria-live="polite"></output>
 <div class="rail upper"><b></b></div>
 <div class="rail lower">
 <input type="range" aria-label="播放进度" min="0" max="1000" value="0">
 <time></time>
 <select aria-label="倍速"><option value=".5">0.5×</option><option value=".75">0.75×</option><option selected value="1">倍速</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>
 </div></article>`;
 const get=s=>dialog.querySelector(s);
 const stage=get('article'),v=get('video'),top=get('.upper'),bar=get('.lower');
 const seek=get('input'),rate=get('select'),out=get('output');
 get('b').textContent=title;
 dialog.setAttribute('aria-label',title);
 let timer;
 function reveal(){
  clearTimeout(timer);
  stage.classList.remove('quiet');
  if(!v.paused)timer=setTimeout(()=>stage.classList.add('quiet'),3500);
 }
 function icon(button,label,path){
  button.setAttribute('aria-label',label);
  button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
 }
 function control(parent,label,path,action,first=false){
  const b=document.createElement('button');
  icon(b,label,path);
  b.onclick=action;
  if(first)parent.prepend(b);else parent.append(b);
  return b;
 }
 control(top,'返回详情','M15 4L7 12L15 20',()=>dialog.close(),true);
 if(document.pictureInPictureEnabled&&v.requestPictureInPicture)
  control(top,'画中画','M21 10V4H3V19H9 M12 12H22V20H12Z',async()=>{
   try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else await v.requestPictureInPicture()}
   catch{out.textContent='当前无法开启画中画'}
  });
 if(v.webkitShowPlaybackTargetPicker)
  control(top,'隔空播放','M6 17H2V4H22V17H18 M6 22L12 15L18 22Z',()=>v.webkitShowPlaybackTargetPicker());
 const sound=control(top,'静音','',()=>{v.muted=!v.muted});
 function volume(){
  icon(sound,v.muted?'取消静音':'静音','M3 9H7L12 5V19L7 15H3Z '+(v.muted?'M16 9L22 15M22 9L16 15':'M16 9Q19 12 16 15M19 6Q25 12 19 18'));
 }
 v.onvolumechange=volume;volume();
 function jump(delta){
  if(Number.isFinite(v.duration))v.currentTime=Math.max(0,Math.min(v.duration,v.currentTime+delta));
 }
 for(const n of [10,-10]){
  const b=control(bar,n>0?'快进10秒':'快退10秒','M4 4V9H9 M4 9A9 9 0 1 1 4 16',()=>jump(n),true);
  if(n>0)b.firstChild.style.transform='scaleX(-1)';
  b.style.position='relative';
  const num=document.createElement('small');
  num.style.cssText='position:absolute;font-size:10px;top:19px';
  num.textContent='10';b.append(num);
 }
 function start(){out.textContent='';v.play().catch(()=>{if(!v.error)out.textContent='轻点播放继续'})}
 const toggle=control(bar,'播放','',()=>v.paused?start():v.pause());
 bar.insertBefore(toggle,bar.children[1]);
 function sync(){
  icon(toggle,v.paused?'播放':'暂停',v.paused?'M6 3L20 12L6 21Z':'M7 4H9V20H7Z M15 4H17V20H15Z');
  toggle.firstChild.style.fill='currentColor';
  reveal();
 }
 v.onplay=v.onpause=sync;
 v.onplaying=()=>{out.textContent='';reveal()};
 v.onwaiting=()=>out.textContent='缓冲中…';
 const links=Array.isArray(url)?url:[url];
 let lineIndex=0,startTimer;
 function tryLine(){
  clearTimeout(startTimer);
  v.src=links[lineIndex];start();
  if(lineIndex+1<links.length)startTimer=setTimeout(()=>{
   if(!v.paused&&v.readyState<2)nextLine();
  },14000);
 }
 function nextLine(){
  clearTimeout(startTimer);
  if(!dialog.open)return;
  if(lineIndex+1<links.length){
   lineIndex++;
   tryLine();
   out.textContent='已切换备用线路';
   return;
  }
  out.textContent='播放失败，请返回后重试';reveal()}
 v.onerror=nextLine;
 v.addEventListener('playing',()=>clearTimeout(startTimer));
 const fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
 function update(){
  const d=Number.isFinite(v.duration)?v.duration:0;
  seek.value=d?v.currentTime/d*1000:0;
  seek.style.setProperty('--pos',seek.value/10+'%');
  get('time').textContent=fmt(v.currentTime)+' / '+fmt(d);
 }
 v.ontimeupdate=v.ondurationchange=update;
 seek.oninput=()=>{if(Number.isFinite(v.duration))v.currentTime=v.duration*seek.value/1000;update();reveal()};
 rate.onchange=()=>{v.playbackRate=Number(rate.value);reveal()};
 control(bar,'切换全屏','M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15',async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else if(stage.requestFullscreen)await stage.requestFullscreen();
   else if(stage.webkitRequestFullscreen)stage.webkitRequestFullscreen();
   else v.webkitEnterFullscreen();
  }catch{if(v.webkitEnterFullscreen)v.webkitEnterFullscreen();else out.textContent='当前浏览器仅支持网页全屏'}
 });
 const hint=document.createElement('output');
 hint.style.color='#91bdff';
 stage.append(hint);
 let brightness=1;
 let finger,hold,tap,previous,original,fade;
 function flash(text,zone=1){
  clearTimeout(fade);
  hint.style.left=[20,50,80][zone]+'%';
  hint.textContent=text;
  fade=setTimeout(()=>hint.textContent='',750);
 }
 function release(){
  clearTimeout(hold);
  finger=null;
  if(original!=null){
   v.playbackRate=original;
   original=null;
   hint.textContent='';
  }
 }
 function cancel(){
  release();
  clearTimeout(tap);
  previous=null;
 }
 // Keep iPad long presses off Safari's native video surface.
 const pad=document.createElement('div');
 pad.setAttribute('aria-hidden','true');
 pad.style.cssText='position:absolute;inset:0;touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent';
 v.after(pad);
 for(const type of ['touchstart','gesturestart','contextmenu','selectstart']){
  pad.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{passive:false});
 }
 pad.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return cancel();
  const rect=v.getBoundingClientRect();
  const zone=Math.min(2,Math.floor(3*(e.clientX-rect.left)/rect.width));
  const left=e.clientX-rect.left<rect.width/2;
  finger={id:e.pointerId,x:e.clientX,y:e.clientY,zone,left,
   base:left?brightness:(v.muted?0:v.volume),span:rect.height*.55};
  pad.setPointerCapture(e.pointerId);
  hold=setTimeout(()=>{
   if(v.paused)return;
   original=v.playbackRate;
   v.playbackRate=2;
   clearTimeout(fade);
   hint.style.left='50%';
   hint.textContent='▶▶  2× 加速中';
  },400);
 };
 pad.onpointermove=e=>{
  if(finger?.id!==e.pointerId||original!=null)return;
  const dy=finger.y-e.clientY,dx=e.clientX-finger.x;
  if(!finger.sliding){
   if(Math.hypot(dx,dy)<12)return;
   if(Math.abs(dy)<Math.abs(dx)*1.2)return cancel();
   clearTimeout(hold);
   clearTimeout(tap);
   previous=null;
   finger.sliding=true;
  }
  const level=finger.base+dy/finger.span;
  if(finger.left){
   brightness=Math.max(.15,Math.min(1.6,level));
   v.style.filter='brightness('+brightness+')';
   flash('画面亮度 '+Math.round(brightness*100)+'%');
  }else{
   const target=Math.max(0,Math.min(1,level));
   try{v.volume=target}catch{}
   if(Math.abs(v.volume-target)>.001||finger.blocked){
    finger.blocked=true;
    flash('请用设备音量键调节');
    return;
   }
   if(target>0)v.muted=false;
   flash('音量 '+Math.round(v.volume*100)+'%');
  }
 };
 pad.onpointercancel=cancel;
 pad.onlostpointercapture=e=>{if(finger?.id===e.pointerId)cancel()};
 pad.onpointerup=e=>{
  if(finger?.id!==e.pointerId)return;
  if(finger.sliding||original!=null)return cancel();
  const {zone}=finger;
  release();
  clearTimeout(tap);
  if(previous===zone){
   previous=null;
   if(zone===1){
    if(v.paused){start();flash('继续播放')}
    else{v.pause();flash('已暂停')}
   }else{
    jump(zone===0?-10:10);
    flash(zone===0?'−10 秒':'+10 秒',zone);
   }
   return;
  }
  previous=zone;
  tap=setTimeout(()=>{
   previous=null;
   if(stage.classList.contains('quiet'))reveal();
   else if(!v.paused)stage.classList.add('quiet');
  },310);
 };
 window.addEventListener('blur',cancel);
 document.addEventListener('visibilitychange',cancel);
 v.addEventListener('pause',cancel);
 stage.onpointermove=e=>{if(e.pointerType==='mouse')reveal()};
 stage.onfocusin=reveal;
 for(const row of [top,bar])row.onpointerdown=()=>{cancel();reveal()};
 dialog.onclose=()=>{
  cancel();clearTimeout(fade);window.removeEventListener("blur",cancel);document.removeEventListener("visibilitychange",cancel);
  clearTimeout(startTimer);clearTimeout(timer);v.onerror=null;v.pause();v.removeAttribute('src');v.load();dialog.remove();
 };
 document.body.append(dialog);
 dialog.showModal();
 sync();update();tryLine();
}
