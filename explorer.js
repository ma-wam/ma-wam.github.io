(async()=>{
 const root=document.querySelector('#imagination');if(!root)return;
 const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
 const tasks=[['simple_spread','MPE · Spread'],['simple_tag','MPE · Tag'],['simple_world','MPE · World'],['3m','SMAC · 3m'],['2s3z','SMAC · 2s3z'],['5m_vs_6m','SMAC · 5m vs 6m'],['8m','SMAC · 8m'],['2ant','MuJoCo · 2Ant'],['4ant','MuJoCo · 4Ant']];
 const palette=['#8054d3','#e58b39','#169e99','#db587e','#447ed3','#778d36','#b27531','#686fc4'];
 const mode='imagination';
 let lang='en',task='',data=null,idx=0,time=0,last=0,playing=true,visible=false,version=0,selected=null,cache={},cards=[],available=[],taskInfo={};
 const tr=(a,b)=>lang==='zh'?a:b,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),duration=()=>mode==='rollout'?.65:8.8,phase=()=>time<1.4?0:time<4.9?1:time<6.7?2:3;
 const taskText={simple_spread:['三个智能体分别靠近目标，协作完成覆盖。','Three agents coordinate to cover three targets.'],simple_tag:['协作追捕：彩色三角是追捕者，青色圆是逃跑者，灰色圆是障碍物。','Cooperative pursuit: colored triangles are pursuers, the cyan circle is the evader, and gray circles are obstacles.'],simple_world:['协作追捕任务，包含障碍物和场景地标。青色圆为未由该策略控制的对手，蓝色菱形是食物，绿色区域是森林。','Cooperative pursuit with obstacles and landmarks. The cyan circle is an opponent outside the controlled team; blue diamonds mark food and green regions mark forests.'],smac:['青色是己方，红色是敌方；血条和位置来自实际仿真状态。','Cyan units are allies; red units are enemies. Positions and health come from recorded simulator states.'],ant:['多个智能体共同控制一只 Ant 的不同关节。左图是实际身体运动的侧视示意，不是多个独立机器人。','Multiple agents control different joints of one Ant. The left panel is a side-view schematic of its actual body motion, not separate robots.']};
 function context(canvas){const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);c.fillStyle='#f9f8fd';c.fillRect(0,0,canvas.width,canvas.height);c.font='14px system-ui';return c}
 function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
 function frame(d,f){return f<.5?d.state:d.next_state}
 function mix(a,b,f){return a+(b-a)*f}
 function mpeExtent(d){
  if(d.renderExtent===undefined){let extent=data.displayExtent;for(const path of d.predicted_obs)for(const obs of path)for(const agent of obs)extent=Math.max(extent,Math.abs(agent[2])*1.12,Math.abs(agent[3])*1.12);d.renderExtent=extent}
  return d.renderExtent;
 }
 function world(canvas,d,f){const c=context(canvas),w=canvas.logicalWidth||canvas.width,h=canvas.logicalHeight||canvas.height;
  if(data.domain==='MPE'){
   const agents=d.state.agents.map((p,a)=>({x:mix(p.x,d.next_state.agents[a].x,f),y:mix(p.y,d.next_state.agents[a].y,f)}));
   const trails=agents.map((p,a)=>[...data.decisions.slice(Math.max(0,idx-16),idx+1).map(v=>v.state.agents[a]),p]);
   TaskRenderer.mpe(canvas,{task,state:d.state,agents,trails,extent:mpeExtent(d)});
  }else if(data.domain==='SMAC'){
   TaskRenderer.smac(canvas,{task,data,decision:d,index:idx,fraction:f});
  }else{
   const a=d.state,b=d.next_state,body=a.bodies.map((p,i)=>p.map((v,k)=>mix(v,b.bodies[i][k],f))),center=mix(a.qpos[0],b.qpos[0],f),sc=150,xy=p=>[w/2+(p[0]-center)*sc,h-55-p[2]*sc];c.strokeStyle='#d7d0e4';c.lineWidth=2;c.beginPath();c.moveTo(20,h-55);c.lineTo(w-20,h-55);c.stroke();
   body.forEach((p,i)=>{const parent=a.parents[i];if(i<2||parent<1)return;c.strokeStyle=palette[Math.floor((i-2)/3)%8];c.lineWidth=7;c.lineCap='round';c.beginPath();c.moveTo(...xy(body[parent]));c.lineTo(...xy(p));c.stroke();circle(c,...xy(p),5,'#5b417e')});circle(c,...xy(body[1]),18,'#8054d3');c.fillStyle='#6c6081';c.textAlign='left';c.fillText(tr('实际身体位置 · 侧视，镜头跟随','Recorded body positions · side view, tracking camera'),20,28);c.fillText('x = '+center.toFixed(2)+' m',20,50);
  }
 }
 function prediction(canvas,d,ci,t){const c=context(canvas),w=canvas.logicalWidth||canvas.width,h=canvas.logicalHeight||canvas.height,path=d.predicted_obs[ci],end=Math.min(Math.floor(t),path.length-1);
  if(data.domain==='MPE'){
   const next=Math.min(end+1,path.length-1),f=t-end;
   const agents=Array.from({length:data.n_agents},(_,a)=>({x:mix(path[end][a][2],path[next][a][2],f),y:mix(path[end][a][3],path[next][a][3],f)}));
   const trails=agents.map((p,a)=>[...path.slice(0,end+1).map(o=>({x:o[a][2],y:o[a][3]})),p]);
   TaskRenderer.mpe(canvas,{task,state:d.state,agents,trails,extent:mpeExtent(d),predicted:true});
  }else if(data.domain==='SMAC'&&data.layout.obs_own_health){
   const l=data.layout,field=l.id_prefix+l.move+l.enemy[0]*l.enemy[1]+l.ally[0]*l.ally[1],next=Math.min(end+1,path.length-1);
   const values=path[end].map((o,a)=>mix(o[field],path[next][a][field],t-end));
   TaskRenderer.health(canvas,{task,agents:d.state.agents,values,step:t,label:tr('预测己方血量','Predicted ally health')});
  }else if(data.forward_position_index!==undefined){
   const k=data.forward_position_index,seqs=d.predicted_obs.map(p=>p.map(o=>o.reduce((sum,a)=>sum+a[k],0)/data.n_agents)),vals=seqs.flat(),lo=Math.min(...vals),hi=Math.max(...vals),xy=(i,v)=>[22+i/data.horizon*(w-42),h-24-(v-lo)/Math.max(.001,hi-lo)*(h-52)];
   c.fillStyle='#78698b';c.font='11px system-ui';c.textAlign='left';c.fillText(tr('预测前进位置 x（米）','Predicted forward x (m)'),8,13);c.strokeStyle='#8054d3';c.lineWidth=2;c.setLineDash([5,3]);c.beginPath();for(let j=0;j<=end;j++){const p=xy(j,seqs[ci][j]);j?c.lineTo(...p):c.moveTo(...p)}c.stroke();c.setLineDash([]);circle(c,...xy(end,seqs[ci][end]),4,'#8054d3');c.fillText(seqs[ci][end].toFixed(3)+' m',8,h-5);
  }else{
   // Cumulative predicted reward is directly defined for every domain; no invented physical coordinates.
   const series=d.predicted_rewards.map(rs=>{let sum=0;return [0,...rs.map(r=>sum+=r)]}),vals=series.flat(),lo=Math.min(0,...vals),hi=Math.max(.1,...vals),xy=(i,v)=>[18+i/data.horizon*(w-36),h-22-(v-lo)/(hi-lo||1)*(h-42)];
   c.strokeStyle='#ddd5e9';c.lineWidth=1;c.beginPath();c.moveTo(...xy(0,0));c.lineTo(...xy(data.horizon,0));c.stroke();c.strokeStyle='#8054d3';c.lineWidth=3;c.setLineDash([5,3]);c.beginPath();for(let j=0;j<=end;j++){const p=xy(j,series[ci][j]);j?c.lineTo(...p):c.moveTo(...p)}c.stroke();c.setLineDash([]);circle(c,...xy(end,series[ci][end]),4,'#8054d3');c.fillStyle='#78698b';c.font='11px system-ui';c.textAlign='left';c.fillText(tr('累计预测回报','Predicted cumulative return'),12,14);c.fillText('0',15,h-5);c.textAlign='right';c.fillText(tr('未来 ','Step ')+data.horizon,w-12,h-5);
  }
 }
 function fitCanvas(canvas){
  const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;
  const width=720,height=canvas.hasAttribute('data-prediction-board')&&data?.domain==='SMAC'?210:720;
  const ratio=Math.max(1,window.devicePixelRatio||1),pixelWidth=Math.ceil(box.width*ratio),pixelHeight=Math.ceil(pixelWidth*height/width);
  canvas.logicalWidth=width;canvas.logicalHeight=height;
  if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){canvas.width=pixelWidth;canvas.height=pixelHeight}
  canvas.getContext('2d').setTransform(pixelWidth/width,0,0,pixelHeight/height,0,0);
 }
 function render(){if(!data)return;root.dataset.domain=data.domain;fitCanvas($('[data-board]'));fitCanvas($('[data-prediction-board]'));const d=data.decisions[idx],ph=phase(),imag=mode==='imagination',reveal=ph>=2,frac=imag?(ph===3?clamp((time-6.7)/1.3,0,1):0):clamp(time/.65,0,1),w=tr;
 all('[data-task]').forEach(b=>{const o=taskInfo[b.dataset.task]?.outcome;const label=tasks.find(t=>t[0]===b.dataset.task)[1];b.textContent=label+' · '+(o?.success===true?(b.dataset.task==='simple_spread'?w('全部覆盖','All covered'):w('获胜','Win')):o?.success===false?w('未获胜','No win'):o?.complete?w('整局','Full'):w('片段','Partial'))});$('[data-availability]').textContent=w('可切换 '+available.length+' 个任务：点击上方任务按钮。Spread 与星际为筛选出的成功案例，不代表平均成功率。',available.length+' tasks available. Spread and SMAC show selected successful examples, not aggregate success rates.');$('[data-title]').textContent=w('选择任务，看它如何先想再行动。','Choose a task. Watch it imagine, then act.');$('[data-lang]').textContent=lang==='zh'?'English':'中文';
 $('[data-mode-title]').textContent=w('模型预测','Model prediction');
 $('[data-meta]').textContent=data.quality+' · seed '+data.seed+' · '+data.n_agents+' '+w('智能体','agents');const desc=taskText[task]||taskText[data.domain==='SMAC'?'smac':'ant'];$('[data-description]').textContent=desc[lang==='zh'?0:1];
 const outcome=data.outcome;let ending;
 if(task==='simple_spread'&&outcome?.success===true)ending=w('成功覆盖：最终三个地标均有不同智能体在 0.1 距离内','All targets covered: three distinct agents within 0.1 units of their assigned landmarks at the final step');
 else if(outcome?.complete&&typeof outcome.success==='boolean')ending=outcome.success?w('成功：本局获胜','Success: this episode was won'):w('未获胜：本局已结束','No win: this episode has ended');
 else if(outcome?.complete)ending=w('完整回合已结束；该任务未提供二元成功标记','Full episode ended; this task provides no binary success flag');
 else ending=w('片段尚未记录到结局，不能判断成功或失败','The recording does not reach the ending; success or failure is unknown');
 $('[data-outcome]').textContent=ending;
 $('[data-outcome]').dataset.result=outcome?.success===true?'success':outcome?.complete?'complete':'partial';
 $('[data-ending]').textContent=outcome?.complete?w('直接看结局','Jump to ending'):w('看片段末尾','Jump to segment end');$('[data-next-task]').textContent=w('下一个任务 →','Next task →');
 $('[data-stages]').hidden=!imag;[...$('[data-stages]').children].forEach((el,i)=>{el.classList.toggle('active',i===ph);el.classList.toggle('done',i<ph);el.querySelector('span').textContent=[w('观察当前位置','Observe'),w('想象 8 种未来','Imagine 8 futures'),w('选择方案','Choose an option'),w('执行一步，再规划','Act once, replan')][i]});
 $('[data-story]').textContent=!imag?w('正在连续回放：每一步都执行模型选出的动作。','Continuous replay: every step executes the model-selected action.'):[w('先观察。此时环境还没有移动。','Observe first. The environment has not moved.'),w('模型正在预测 8 种候选行动的后果。','Predict the consequences of eight candidate action sequences.'),w('紫色框标出模型选中的方案。','The purple border marks the model-selected option.'),w('只执行选中方案的第一步，然后重新规划。','Execute only the first selected action, then replan.')][ph];
 $('[data-board-title]').textContent=w('实际仿真环境','Actual simulator');$('[data-count]').textContent=(idx+1)+' / '+data.decisions.length;$('[data-board-note]').textContent=data.domain==='MPE'?w('角色位置来自实际轨迹；实线显示近期移动。','Characters follow recorded positions; solid trails show recent movement.'):data.domain==='SMAC'?w('士兵脚下为实际位置；青色为友军，红色为敌军，血量来自记录。','Soldiers stand at recorded positions; health is recorded.'):w('身体与关节来自物理仿真；多个控制器共享同一身体。','Body and joint positions come from physics; controllers share one body.');
 $('[data-future-panel]').hidden=!imag;root.querySelector('.explorer-grid').classList.toggle('rollout-only',!imag);$('[data-future-title]').textContent=w('模型预测','Model prediction');$('[data-future-note]').textContent=data.domain==='SMAC'?w('兵种排列仅用于展示预测血量，不表示预测位置。血条范围为 0–1。','Predicted health, not positions. Bars: 0–1.'):data.forward_position_index!==undefined?w('曲线为世界模型预测的前进位置 x；对各智能体的预测取平均，不是关节动画。','Curves show predicted forward x, averaged over agent observations; they are not joint animations.'):data.domain==='MPE'?w('虚线是真实模型预测的受控智能体轨迹。点击可单独查看；青色对手不在预测图中。','Dashed paths are model predictions for controlled agents. Click to inspect; the uncontrolled opponent is omitted.'):w('曲线是真实模型逐步预测的累计回报，不是空间轨迹或仿真结果。','Curves show cumulative model-predicted returns, not spatial trajectories or simulator outcomes.');
 world($('[data-board]'),d,frac);
 const inspected=selected??(data.domain==='SMAC'||reveal?d.selected:0);$('[data-inspected-title]').textContent=w('方案 ','Option ')+(inspected+1);prediction($('[data-prediction-board]'),d,inspected,ph===0?0:clamp((time-1.4)/3.5,0,1)*data.horizon);
 if(imag)cards.forEach((o,i)=>{o.b.classList.toggle('winner',reveal&&i===d.selected);o.b.classList.toggle('inspected',selected===i);o.b.classList.toggle('dimmed',reveal&&i!==d.selected);o.label.textContent=w('方案 ','Option ')+(i+1);o.badge.textContent=reveal&&i===d.selected?'✓':'';o.score.textContent=reveal?(i===d.selected?w('已选中','Selected'):w('候选方案','Candidate')):w('预测中…','Predicting…');o.b.setAttribute('aria-pressed',String(i===(selected??(data.domain==='SMAC'||reveal?d.selected:0))))});
 $('[data-play]').textContent=playing?w('暂停','Pause'):w('播放','Play');$('[data-replay]').textContent=w('从头播放','Restart');$('[data-next]').textContent=w('下一步 →','Next →');$('[data-slider]').value=idx;$('[data-progress]').style.width=100*time/duration()+'%';
 $('[data-protocol]').textContent=(data.outcome?.complete?w('整局真实记录。','Complete recorded episode. '):w('未完成回合的片段。','Partial episode recording. '))+w('真实模型输出 · '+data.decisions.length+' 次连续决策 · 每次 8 个候选 · 预测未来 '+data.horizon+' 步。使用已有检查点；单局结果不代表平均成绩。','Actual model outputs · '+data.decisions.length+' continuous decisions · 8 candidates · '+data.horizon+' predicted steps. Existing checkpoints; a single example does not establish aggregate performance.');
 $('[data-detail-title]').textContent=w('任务说明、数据来源与预测误差','Task details, provenance and prediction error');let p=d.predicted_obs[d.selected][1],sum=0,n=0;p.forEach((row,a)=>row.forEach((v,k)=>{sum+=(v-d.next_obs[a][k])**2;n++}));$('[data-detail]').textContent=w('选中方案的一步观测 RMSE：','Selected candidate one-step observation RMSE: ')+Math.sqrt(sum/n).toFixed(4)+w('。此值直接比较原始观测向量，不同任务量纲不同。动画只在记录的真实状态间插值，预测从未当作真实执行结果。下载文件含模型哈希、动作、完整预测观测和奖励。','. Computed on raw observations; scales differ by task. Playback interpolates recorded states, and predictions are never substituted for execution. The download includes checkpoint hashes, actions, full predicted observations and rewards.');


 }
 async function load(id){const ticket=++version;task=id;data=null;playing=false;$('[data-player]').hidden=true;$('[data-status]').hidden=false;$('[data-status]').textContent=tr('正在载入真实轨迹…','Loading recorded trajectories…');all('[data-task]').forEach(b=>{b.classList.toggle('active',b.dataset.task===id);b.setAttribute('aria-pressed',String(b.dataset.task===id))});try{let d=cache[id]||await fetch('assets/imagination/'+id+'.json?v=successful-cases-20260927').then(r=>{if(!r.ok)throw Error(r.status);return r.json()});if(ticket!==version)return;if(d.domain==='MPE'){const pts=d.decisions.flatMap(x=>[x.state,x.next_state]).flatMap(s=>[...s.agents,...s.landmarks.filter(l=>!l.boundary)]);d.displayExtent=Math.max(1.3,...pts.map(p=>Math.max(Math.abs(p.x),Math.abs(p.y))))*1.12}else if(d.domain==='SMAC'){const pts=d.decisions.flatMap(x=>[...x.state.agents,...x.state.enemies,...x.next_state.agents,...x.next_state.enemies]);const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);d.displayBounds={xs,ys,cx:(Math.min(...xs)+Math.max(...xs))/2,cy:(Math.min(...ys)+Math.max(...ys))/2}}cache[id]=d;data=d;idx=0;time=0;last=0;selected=null;playing=true;$('[data-slider]').max=d.decisions.length-1;$('[data-download]').href='assets/imagination/'+id+'.json';$('[data-player]').hidden=false;$('[data-status]').hidden=true;render()}catch(e){if(ticket!==version)return;$('[data-status]').textContent=tr('加载失败，请重新点击任务重试。','Could not load this task. Click its button to retry.');console.error(e)}}
 try{await TaskRenderer.load()}catch(e){$('[data-status]').textContent=tr('角色素材加载失败，请刷新重试。','Could not load character artwork. Please refresh.');console.error(e);return}
 try{available=await fetch('assets/imagination/manifest.json?v=successful-cases-20260927').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(m=>{taskInfo=Object.fromEntries(m.tasks.map(t=>[t.task,t]));return m.tasks.filter(t=>t.available&&!['2ant','4ant'].includes(t.task)).map(t=>t.task)})}catch(e){$('[data-status]').textContent=tr('任务清单加载失败，请刷新重试。','Could not load task list. Please refresh.');console.error(e);return}
 for(const [id,label]of tasks){if(!available.includes(id))continue;const b=document.createElement('button');b.dataset.task=id;b.textContent=label;b.disabled=!available.includes(id);b.addEventListener('click',()=>load(id));$('[data-tasks]').appendChild(b)}
 for(let i=0;i<8;i++){let b=document.createElement('button');b.className='future-card';b.innerHTML='<div class="future-head"><span></span><b></b></div><div class="future-score"></div>';b.setAttribute('aria-label','Inspect candidate '+(i+1));$('[data-cards]').appendChild(b);cards.push({b,label:b.querySelector('span'),badge:b.querySelector('b'),score:b.querySelector('.future-score')});b.addEventListener('click',()=>{selected=i;playing=false;time=5.5;render()})}
 $('[data-lang]').addEventListener('click',()=>{lang=lang==='zh'?'en':'zh';render()});$('[data-play]').addEventListener('click',()=>{selected=null;playing=!playing;last=0;render()});$('[data-replay]').addEventListener('click',()=>{idx=0;time=0;last=0;selected=null;playing=true;render()});$('[data-ending]').addEventListener('click',()=>{if(data){idx=data.decisions.length-1;time=duration();playing=false;selected=null;render()}});$('[data-next-task]').addEventListener('click',()=>{load(available[(available.indexOf(task)+1)%available.length])});$('[data-next]').addEventListener('click',()=>{if(data){idx=Math.min(idx+1,data.decisions.length-1);time=0;selected=null;render()}});$('[data-slider]').addEventListener('input',e=>{idx=Number(e.target.value);time=0;selected=null;render()});
 root.addEventListener('previewresize',()=>{if(data)render()});
 new ResizeObserver(()=>{if(data)render()}).observe(root.querySelector('.explorer-grid'));
 new IntersectionObserver(es=>{visible=es[0].isIntersecting;last=0},{threshold:.05}).observe(root);
 function tick(now){if(data&&playing&&visible&&!document.hidden&&last){time+=Math.min((now-last)/1000,.1);if(time>=duration()){if(idx===data.decisions.length-1){time=duration();playing=false}else{time=0;idx++}selected=null}render()}last=now;requestAnimationFrame(tick)}requestAnimationFrame(tick);await load('8m');
})();
