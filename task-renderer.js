/* Presentation follows the existing paper videos. Coordinates and values remain
   from the explorer record; predicted SMAC health is shown as a roster, not a map. */
window.TaskRenderer = (() => {
  const sprites=new Map();
  const colors = { spread: ['#39cff0','#ffcf43','#fa50a6'], chase: ['#ff536d','#ff7955','#fa4195'] };
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  function dot(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
  function polygon(c,x,y,r,n,color,inner=1){c.beginPath();for(let i=0;i<n;i++){const a=-Math.PI/2+i*Math.PI*2/n,rr=i%2?r*inner:r;const xx=x+Math.cos(a)*rr,yy=y+Math.sin(a)*rr;i?c.lineTo(xx,yy):c.moveTo(xx,yy)}c.closePath();c.fillStyle=color;c.fill();c.stroke()}
  function board(c,w,h,grid){c.clearRect(0,0,w,h);c.fillStyle='#fff';c.fillRect(0,0,w,h);if(grid){c.strokeStyle='#e8ebef';c.lineWidth=1;for(let i=1;i<5;i++){c.beginPath();c.moveTo(12+(w-24)*i/5,12);c.lineTo(12+(w-24)*i/5,h-12);c.moveTo(12,12+(h-24)*i/5);c.lineTo(w-12,12+(h-24)*i/5);c.stroke()}}c.strokeStyle=grid?'#0b9f76':'#dfe5eb';c.lineWidth=grid?3:1;c.strokeRect(12,12,w-24,h-24)}
  function marker(c,x,y,r,color,triangle){dot(c,x,y,r*1.8,color+'14');c.strokeStyle='#1c1c22';c.lineWidth=Math.max(2,r*.18);c.lineJoin='round';if(triangle)polygon(c,x,y,r*1.25,3,color);else{dot(c,x,y,r,color);c.stroke()}}
  function mpe(canvas,{task,state,agents,trails,extent,predicted=false}){
    const c=canvas.getContext('2d'),w=canvas.logicalWidth||canvas.width,h=canvas.logicalHeight||canvas.height,small=w<600;
    board(c,w,h,true);const sc=(Math.min(w,h)-64)/(extent*2),xy=p=>[w/2+p.x*sc,h/2-p.y*sc],spread=task==='simple_spread',r=small?11:17;
    state.landmarks.filter(l=>!l.boundary).forEach((p,i)=>{const [x,y]=xy(p);c.lineWidth=2;
      if(spread){dot(c,x,y,r*1.75,'#ffcf4320');c.strokeStyle='#f9d75d';polygon(c,x,y,r*1.5,10,'#ffdc76',.43)}
      else if(task==='simple_world'&&i>=3){dot(c,x,y,p.radius*sc,'#39c58026');dot(c,x,y,p.radius*sc*.45,'#39c58055')}
      else if(task==='simple_world'&&(i===1||i===2)){c.strokeStyle='#83b8ff';polygon(c,x,y,r*1.1,4,'#83b8ff');dot(c,x,y,r*1.9,'#83b8ff18')}
      else {dot(c,x,y,Math.max(5,p.radius*sc),'#d7dbe1');dot(c,x,y,Math.max(3,p.radius*sc*.5),'#c1c7d0')}
    });
    const colorFor=a=>spread?colors.spread[a%3]:a<3?colors.chase[a]:'#39cff0';
    trails.forEach((points,a)=>{c.strokeStyle=colorFor(a);c.lineWidth=small?2.5:3.5;c.lineCap='round';c.lineJoin='round';c.globalAlpha=predicted?.72:.5;c.setLineDash(predicted?[7,5]:[]);c.beginPath();points.forEach((p,i)=>{const q=xy(p);i?c.lineTo(...q):c.moveTo(...q)});c.stroke();c.setLineDash([]);c.globalAlpha=1});
    agents.forEach((p,a)=>{const [x,y]=xy(p);marker(c,x,y,r,colorFor(a),!spread&&a<3)});
  }
  async function load(){await Promise.all(['ally','enemy'].flatMap(side=>['marine','stalker','zealot'].flatMap(type=>Array.from({length:8},(_,i)=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{sprites.set(`${side}_${type}_${i}`,image);resolve()};image.onerror=()=>reject(new Error('Could not load unit artwork'));image.src=`assets/explorer-units/${side}_${type}_${i}.png`}))))) }
  function unitType(p,task){return task==='2s3z'?(p.max_health===80?'stalker':'zealot'):'marine'}
  function unit(c,p,x,y,size,side,task,frame,ratio,faceRight=true){
    const color=side==='ally'?'#26bddd':'#ff5b45',img=sprites.get(`${side}_${unitType(p,task)}_${frame%8}`);
    c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.translate(x,y);c.fillStyle=color+'25';c.strokeStyle=color+'88';c.lineWidth=1.5;c.beginPath();c.ellipse(0,5,size*.32,size*.11,0,0,Math.PI*2);c.fill();c.stroke();
    if(img){const width=size*img.naturalWidth/img.naturalHeight;c.save();if(faceRight)c.scale(-1,1);c.drawImage(img,-width/2,-size+9,width,size);c.restore()}
    const bw=size*.68;c.fillStyle='#e4e8ed';c.fillRect(-bw/2,-size-5,bw,4);c.fillStyle=color;c.fillRect(-bw/2,-size-5,bw*clamp(ratio,0,1),4);c.restore();
  }
  const battlefieldUnitSize = h => Math.max(52,Math.min(90,h*.115));
  function smac(canvas,{task,data,decision,index,fraction}){
    const c=canvas.getContext('2d'),w=canvas.logicalWidth||canvas.width,h=canvas.logicalHeight||canvas.height;board(c,w,h,false);
    const {xs,ys,cx,cy}=data.displayBounds,sc=Math.min((w-120)/Math.max(1,Math.max(...xs)-Math.min(...xs)),Math.max(35,h-110)/Math.max(1,Math.max(...ys)-Math.min(...ys))),xy=p=>[w/2+(p.x-cx)*sc,h/2+18-(p.y-cy)*sc];
    const lerp=(a,b)=>a+(b-a)*fraction,units=[];
    for(const [key,side] of [['agents','ally'],['enemies','enemy']])decision.state[key].forEach((p,i)=>{const q=decision.next_state[key][i],hp=lerp(p.health,q.health);const [x,y]=xy({x:lerp(p.x,q.x),y:lerp(p.y,q.y)});if(hp<=0)return;
      units.push({p,task,x,y,side,i,hp,faceRight:side==='ally',moving:Math.hypot(q.x-p.x,q.y-p.y)>.03});
    });
    // Sprite ground anchors stay at recorded positions; no layout offsets or leaders.
    // A nearby pair must not shrink every soldier on the battlefield.
    const size=battlefieldUnitSize(h);
    units.sort((a,b)=>a.y-b.y).forEach(u=>{const frame=u.moving&&fraction>0&&fraction<1?Math.floor(fraction*16)%8:0;unit(c,u.p,u.x,u.y,size,u.side,task,frame,u.hp/u.p.max_health,u.faceRight);c.fillStyle=u.side==='ally'?'#167e93':'#b34132';c.font='11px system-ui';c.textAlign='center';c.fillText((u.side==='ally'?'A':'E')+(u.i+1),u.x,u.y+23)});
    c.font='13px system-ui';c.textAlign='left';c.fillStyle='#168ca6';c.fillText('ALLY',26,36);c.textAlign='right';c.fillStyle='#dc5442';c.fillText('ENEMY',w-26,36);
  }
  function health(canvas,{task,agents,values,step,label}){
    const c=canvas.getContext('2d'),w=canvas.logicalWidth||canvas.width,h=canvas.logicalHeight||canvas.height;board(c,w,h,false);
    const cols=agents.length,cw=(w-32)/cols,size=Math.min(90,h-110,cw*.95),unitY=58+size;
    c.fillStyle='#617180';c.font='16px system-ui';c.textAlign='left';c.fillText(label,22,35);c.textAlign='right';c.fillText('t + '+step.toFixed(1),w-22,35);
    agents.forEach((p,i)=>{const x=16+cw*(i%cols+.5),y=unitY;unit(c,p,x,y,size,'ally',task,0,values[i]);c.fillStyle='#43515f';c.font='14px system-ui';c.textAlign='center';c.fillText('A'+(i+1),x,y+40)});
  }
  function relative(canvas,{task,data,decision,path,step,observer,label,unknownLabel="Position unknown"}){
    const c=canvas.getContext('2d'),w=canvas.logicalWidth||canvas.width,h=canvas.logicalHeight||canvas.height;
    board(c,w,h,true);
    const l=data.layout,e=l.id_prefix+l.move,a=e+l.enemy[0]*l.enemy[1],own=a+l.ally[0]*l.ally[1];
    const k=Math.min(Math.max(1,Math.floor(step)),path.length-1);
    const obs=path[k][observer];
    const scale=(Math.min(w,h)-160)/2.4,cx=w/2,cy=h/2+12;
    const entries=[{p:decision.state.agents[observer],side:'ally',id:observer,x:0,y:0,hp:obs[own]}];
    decision.state.agents.forEach((p,id)=>{if(id===observer)return;const slot=id<observer?id:id-1,b=a+slot*l.ally[1];if(obs[b]>.5&&obs[b+4]>0)entries.push({p,side:'ally',id,x:obs[b+2],y:obs[b+3],hp:obs[b+4]})});
    decision.state.enemies.forEach((p,id)=>{const b=e+id*l.enemy[1];if(obs[b+1]>.01&&obs[b+1]<1&&obs[b+4]>0)entries.push({p,side:'enemy',id,x:obs[b+2],y:obs[b+3],hp:obs[b+4]})});
    const shown=entries.filter(u=>Number.isFinite(u.x+u.y+u.hp)&&u.hp>0);
    const unknown=[];
    for(const [key,side] of [['agents','ally'],['enemies','enemy']])decision.state[key].forEach((p,id)=>{if(!shown.some(u=>u.side===side&&u.id===id))unknown.push((side==='ally'?'A':'E')+(id+1))});
    const centerX=shown.length?(Math.min(...shown.map(u=>u.x))+Math.max(...shown.map(u=>u.x)))/2:0;
    const centerY=shown.length?(Math.min(...shown.map(u=>u.y))+Math.max(...shown.map(u=>u.y)))/2:0;
    const spanX=shown.length?Math.max(...shown.map(u=>u.x))-Math.min(...shown.map(u=>u.x)):0,spanY=shown.length?Math.max(...shown.map(u=>u.y))-Math.min(...shown.map(u=>u.y)):0;
    const fittedScale=Math.min(scale,(w-180)/Math.max(.01,spanX),(h-210)/Math.max(.01,spanY));
    shown.sort((u,v)=>v.y-u.y).forEach(u=>{const x=cx+(u.x-centerX)*fittedScale,y=cy-(u.y-centerY)*fittedScale;c.save();unit(c,u.p,x,y,battlefieldUnitSize(h),u.side,task,0,u.hp,u.side==='ally');c.restore();c.fillStyle=u.side==='ally'?'#167e93':'#b34132';c.font='13px system-ui';c.textAlign='center';c.fillText((u.side==='ally'?'A':'E')+(u.id+1),x,y+31)});
    c.fillStyle='#43515f';c.font='15px system-ui';c.textAlign='left';c.fillText(label+' A'+(observer+1),24,37);c.textAlign='right';c.fillText('t + '+step.toFixed(1),w-24,37);
    c.textAlign='left';c.font='13px system-ui';c.fillText(unknownLabel+': '+(unknown.join(', ')||'—'),24,h-22);
    return {shown:shown.map(u=>(u.side==='ally'?'A':'E')+(u.id+1)),unknown};
  }
  return {load,mpe,smac,health,relative};
})();
