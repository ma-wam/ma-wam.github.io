const menu=document.querySelector('.menu'),links=document.querySelector('.links');menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));links.classList.toggle('open',open)});links.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{menu.setAttribute('aria-expanded','false');links.classList.remove('open')}));document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.setAttribute('aria-expanded','false');links.classList.remove('open')}});const bar=document.querySelector('.progress');function progress(){const height=document.documentElement.scrollHeight-innerHeight;bar.style.width=(height>0?scrollY/height*100:0)+'%'}addEventListener('scroll',progress,{passive:true});progress();const sections=document.querySelectorAll('main section[id]');const observer=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){document.querySelectorAll('.links a').forEach(a=>{if(a.hash==='#'+entry.target.id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})}})},{rootMargin:'-15% 0px -65% 0px'});sections.forEach(s=>observer.observe(s));document.querySelector('.copy')?.addEventListener('click',async()=>{const text=document.querySelector('#bibtex').textContent;const status=document.querySelector('.status');try{await navigator.clipboard.writeText(text);status.textContent='Citation copied.'}catch{const range=document.createRange();range.selectNodeContents(document.querySelector('#bibtex'));const selection=getSelection();selection.removeAllRanges();selection.addRange(range);status.textContent='Citation selected. Press Ctrl+C or Command+C to copy.'}});

// Video lightbox, matching the homepage's click-to-expand interaction.
(() => {
  const videos=[...document.querySelectorAll('.video-card video')];
  if(!videos.length)return;
  const dialog=document.createElement('dialog');
  dialog.className='video-lightbox';dialog.setAttribute('aria-label','Expanded video');
  const close=document.createElement('button');close.className='video-lightbox-close';close.type='button';close.textContent='×';close.setAttribute('aria-label','Close expanded video');
  const player=document.createElement('video');player.controls=true;player.playsInline=true;
  const title=document.createElement('p');title.className='video-lightbox-title';
  dialog.append(close,player,title);document.body.append(dialog);
  let source=null,wasPlaying=false,opener=null;
  function open(video,trigger){
    source=video;opener=trigger;wasPlaying=!video.paused;
    const time=video.currentTime;video.pause();
    player.muted=video.muted;player.volume=video.volume;player.loop=video.loop;player.playbackRate=video.playbackRate;
    player.onloadedmetadata=()=>{player.currentTime=Math.min(time,Number.isFinite(player.duration)?player.duration:time);if(wasPlaying)player.play().catch(()=>{})};
    player.src=video.currentSrc||video.querySelector('source').src;
    title.textContent=video.closest('.video-card').querySelector('h3').textContent;
    dialog.showModal();document.body.classList.add('video-lightbox-open');close.focus();
  }
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{
    const time=player.currentTime;player.pause();player.onloadedmetadata=null;
    if(source){if(Number.isFinite(time))source.currentTime=time;source.muted=player.muted;source.volume=player.volume;if(wasPlaying)source.play().catch(()=>{})}
    player.removeAttribute('src');player.load();document.body.classList.remove('video-lightbox-open');opener?.focus();source=null;
  });
  videos.forEach(video=>{
    const button=document.createElement('button');button.className='video-expand';button.type='button';button.textContent='⤢ Expand';button.setAttribute('aria-label','Enlarge '+video.closest('.video-card').querySelector('h3').textContent);
    video.after(button);button.addEventListener('click',()=>open(video,button));
    video.addEventListener('click',e=>{const rect=video.getBoundingClientRect();if(e.clientY>=rect.bottom-48)return;e.preventDefault();open(video,button)});
  });
})();

// Enlarge the live Imagination canvas itself, preserving animation and controls.
(() => {
  const root=document.querySelector('#imagination');if(!root)return;
  const dialog=document.createElement('dialog');dialog.className='canvas-lightbox';dialog.setAttribute('aria-label','Expanded simulation');
  const close=document.createElement('button');close.type='button';close.className='video-lightbox-close';close.textContent='×';close.setAttribute('aria-label','Close expanded simulation');
  const holder=document.createElement('div');holder.className='canvas-lightbox-content';dialog.append(close,holder);root.append(dialog);
  let active=null,placeholder=null;
  const redraw=()=>root.dispatchEvent(new Event('previewresize'));
  function open(canvas){
    if(active)return;active=canvas;placeholder=document.createComment('canvas original position');canvas.before(placeholder);
    dialog.style.setProperty('--canvas-ratio',String((canvas.logicalWidth||canvas.width)/(canvas.logicalHeight||canvas.height)));
    holder.append(canvas);dialog.showModal();document.body.classList.add('video-lightbox-open');close.focus();requestAnimationFrame(redraw);
  }
  close.addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{if(active){placeholder.replaceWith(active);active.focus();active=null;placeholder=null}document.body.classList.remove('video-lightbox-open');requestAnimationFrame(redraw)});
  root.querySelectorAll('canvas').forEach(canvas=>{
    canvas.tabIndex=0;canvas.setAttribute('role','button');canvas.setAttribute('aria-label',(canvas.getAttribute('aria-label')||'Simulation preview')+' — click to enlarge');
    const expand=document.createElement('button');expand.type='button';expand.className='canvas-expand';expand.textContent='⤢';expand.setAttribute('aria-label','Expand simulation');expand.title='Click to enlarge';
    canvas.before(expand);expand.addEventListener('click',()=>{if(!dialog.open)open(canvas)});
    canvas.addEventListener('click',()=>{if(!dialog.open)open(canvas)});
    canvas.addEventListener('keydown',e=>{if(!dialog.open&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(canvas)}});
  });
  window.addEventListener('resize',()=>{if(dialog.open)redraw()});
})();
