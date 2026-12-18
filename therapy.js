/* Private pen-first therapy workspace. Drawing coordinates are independent of screen size. */
(() => {
  'use strict';
  const root=document.getElementById('therapyPage');
  if(!root)return;
  const AREAS=['Saúde e disposição','Desenvolvimento intelectual','Equilíbrio emocional','Realização profissional','Recursos financeiros','Contribuição social','Família','Relacionamento amoroso','Vida social','Criatividade e lazer','Plenitude e felicidade','Espiritualidade'];
  const FIELDS=['Situação','Pensamentos','Emoções','Comportamento'];
  const COLORS=[['Grafite','#263446'],['Azul','#397ac6'],['Verde','#34996b'],['Amarelo','#eab849'],['Laranja','#ed8d47'],['Vermelho','#cf5268'],['Roxo','#9363b8'],['Rosa','#dd78ac']];
  const docs=new Map(),surfaces=new Map();
  let owner=null,epoch=0,loaded=false,loading=null,mode='wheel',wheelId=null,area=0;
  let color=COLORS[1][1],tool='pen',size=5,focus=null,active=null,creating=false,frameRequest=0;
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stamp=d=>new Date(d).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const changed=d=>d.generation>d.saved;
  function status(text,error=false){const el=root.querySelector('[data-status]');el.textContent=text;el.dataset.error=String(error)}
  function toolbar(){return `<div class="therapy-toolbar" aria-label="Ferramentas de escrita">${COLORS.map(([name,value])=>`<button type="button" class="therapy-swatch" style="--ink:${value}" data-color="${value}" aria-label="Cor ${name}" aria-pressed="${value===color}"></button>`).join('')}<button type="button" class="btn therapy-tool" data-tool="pen" aria-pressed="${tool==='pen'}">Caneta</button><button type="button" class="btn therapy-tool" data-tool="eraser" aria-pressed="${tool==='eraser'}">Borracha</button><label>Traço <input type="range" min="2" max="36" value="${size}" aria-label="Espessura do traço" data-size></label><button type="button" class="btn" data-action="undo">Desfazer</button></div>`}
  root.innerHTML=`<h1>Terapia</h1><p class="lead">Um espaço para observar sua vida e registrar o que sente, no seu tempo.</p><div class="therapy-layout"><nav class="therapy-menu" aria-label="Terapia"><button type="button" class="btn" data-mode="wheel" aria-current="page">Roda da vida</button><button type="button" class="btn" data-mode="situation">Situação, pensamentos, emoções e comportamento</button></nav><div class="therapy-content"><div role="status" aria-live="polite" class="therapy-status" data-status>Abra a aba para carregar seus registros.</div><div class="therapy-error-actions" data-errors hidden><button class="btn" type="button" data-action="retry">Tentar salvar novamente</button><button class="btn" type="button" data-action="reload">Recarregar registros</button><button class="btn" type="button" data-action="backup">Baixar cópia dos desenhos</button></div><div data-main-tools>${toolbar()}</div><section class="therapy-panel" data-panel="wheel"></section><section class="therapy-panel" data-panel="situation" hidden></section></div></div><dialog class="therapy-dialog" aria-label="Escrita ampliada"><div class="therapy-dialog-head"><h2 data-dialog-title></h2><button type="button" class="btn" data-action="close">Fechar</button></div><div data-dialog-tools></div><div data-dialog-paper></div></dialog>`;
  const dialog=root.querySelector('dialog');
  function refreshTools(){root.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===color)));root.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));root.querySelectorAll('[data-size]').forEach(i=>{i.value=size});root.querySelectorAll('canvas').forEach(c=>c.style.cursor=tool==='eraser'?'cell':'crosshair')}
  function board(key,title,wheel=false){return `<div class="therapy-paper ${wheel?'therapy-wheel':'therapy-paper-note'}"><canvas width="900" height="${wheel?900:600}" data-board="${key}" tabindex="0" aria-label="${escape(title)} — escrita à mão"></canvas>${wheel?wheelSvg():''}</div>`}
  function wheelSvg(){
    const cx=450,cy=450,r=320;
    let shapes='';
    for(let n=1;n<=10;n++)shapes+=`<circle cx="450" cy="450" r="${r*n/10}" fill="none" stroke="#748496" stroke-width="${n===10?2:1}" opacity=".65"/>`;
    for(let i=0;i<12;i++){
      const a=-Math.PI/2+i*Math.PI/6,b=a+Math.PI/12;
      shapes+=`<line x1="${cx}" y1="${cy}" x2="${cx+r*Math.cos(a)}" y2="${cy+r*Math.sin(a)}" stroke="#526477" stroke-width="1.6"/>`;
      const words=AREAS[i].split(' '),lines=[];let line='';for(const word of words){if((line+' '+word).trim().length>17){lines.push(line);line=word}else line=(line+' '+word).trim()}if(line)lines.push(line);
      const x=cx+389*Math.cos(b),y=cy+389*Math.sin(b)-(lines.length-1)*10;
      shapes+=`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" fill="#263446" font-size="17" font-family="system-ui" font-weight="600">${lines.map((t,j)=>`<tspan x="${x}" dy="${j?21:0}">${escape(t)}</tspan>`).join('')}</text>`;
    }
    shapes+='<text x="443" y="456" text-anchor="end" font-family="system-ui" font-size="13" fill="#263446">0</text>';
    for(let n=1;n<=10;n++)shapes+=`<text x="455" y="${450-n*32+13}" font-family="system-ui" font-size="13" fill="#263446" stroke="white" stroke-width="3" paint-order="stroke">${n}</text>`;
    return `<svg viewBox="0 0 900 900" aria-hidden="true">${shapes}</svg>`;
  }
  function render(){
    finishStroke();surfaces.clear();focus=null;
    if(dialog.open)dialog.close();root.querySelector('[data-dialog-paper]').innerHTML='';
    const wheels=[...docs.values()].filter(d=>d.kind==='wheel');
    if(!docs.has(wheelId))wheelId=wheels[0]?.id||null;
    const wheel=root.querySelector('[data-panel="wheel"]');
    wheel.innerHTML=`<h2>Roda da vida</h2><p class="therapy-help">Pinte cada área do centro (0) até a nota que representa seu momento (10). Use as cores e a espessura do traço. A borracha apaga a tinta e preserva a roda.</p><div class="therapy-session-bar"><button type="button" class="btn primary" data-new="wheel" ${!loaded||creating?'disabled':''}>Nova roda</button>${wheels.length?`<label>Registro <select class="field" data-wheel-select aria-label="Registro da roda da vida">${wheels.map(d=>`<option value="${d.id}" ${d.id===wheelId?'selected':''}>${stamp(d.created_at)}</option>`).join('')}</select></label>`:''}</div>${wheelId?`<div class="therapy-board-head"><span class="therapy-help">12 áreas · escala de 0 a 10</span><button type="button" class="btn" data-expand="${wheelId}:wheel">Ampliar roda</button></div>${board(wheelId+':wheel','Roda da vida',true)}<h3 class="therapy-note-heading">Por que dei essa nota?</h3><p class="therapy-help">Escolha uma área e escreva sua explicação com a caneta.</p><div class="therapy-area-list" aria-label="Área da vida">${AREAS.map((label,i)=>`<button class="btn" type="button" data-area="${i}" aria-pressed="${i===area}">${label}</button>`).join('')}</div><div data-area-note></div>`:`<div class="therapy-empty">${loaded?'Crie sua primeira roda para colorir e escrever.':'Carregando suas rodas…'}</div>`}`;
    if(wheelId)renderArea();
    const situations=[...docs.values()].filter(d=>d.kind==='situation');
    root.querySelector('[data-panel="situation"]').innerHTML=`<h2>Situação, pensamentos, emoções e comportamento</h2><p class="therapy-help">Uma linha para cada situação. Escreva à mão nos quatro campos; toque em Ampliar para ter mais espaço.</p><button type="button" class="btn primary" data-new="situation" ${!loaded||creating?'disabled':''}>Nova situação</button>${situations.length?`<div class="therapy-table-scroll" tabindex="0" aria-label="Tabela de registros, role para os lados"><table class="therapy-table"><thead><tr>${FIELDS.map(f=>`<th scope="col">${f}</th>`).join('')}</tr></thead><tbody>${situations.map(d=>`<tr>${FIELDS.map((f,i)=>`<td><div class="therapy-board-head"><span class="therapy-entry-date">${stamp(d.created_at)}</span><button type="button" class="btn" data-expand="${d.id}:field${i}" aria-label="Ampliar ${f} de ${stamp(d.created_at)}">Ampliar ${f.toLowerCase()}</button></div>${board(d.id+':field'+i,f)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:`<div class="therapy-empty">${loaded?'Adicione uma situação para começar seu registro à mão.':'Carregando seus registros…'}</div>`}`;
    mount();setMode(mode);refreshTools();
  }
  function renderArea(){
    finishStroke();root.querySelector('[data-area-note]').innerHTML=`<div class="therapy-board-head"><h3 class="therapy-note-heading">${AREAS[area]}</h3><button type="button" class="btn" data-expand="${wheelId}:area${area}">Ampliar explicação</button></div>${board(wheelId+':area'+area,'Explicação: '+AREAS[area])}`;
    root.querySelectorAll('[data-area]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.area)===area)));mount();
  }
  function setMode(next){mode=next;root.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==mode);root.querySelectorAll('[data-mode]').forEach(b=>{if(b.dataset.mode===mode)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}
  function strokes(key){const [id,name]=key.split(':');const d=docs.get(id);if(!d)return [];if(!Array.isArray(d.drawing[name]))d.drawing[name]=[];return d.drawing[name]}
  function mount(){
    for(const [canvas] of surfaces)if(!canvas.isConnected)surfaces.delete(canvas);
    root.querySelectorAll('canvas[data-board]').forEach(canvas=>{
      if(surfaces.has(canvas))return;surfaces.set(canvas,canvas.dataset.board);
      canvas.addEventListener('contextmenu',e=>e.preventDefault());
      canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
      canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);
      canvas.addEventListener('focus',()=>setFocus(canvas.dataset.board));draw(canvas);
    });
  }
  function setFocus(key){focus=key;root.querySelectorAll('[data-board]').forEach(c=>c.parentElement.classList.toggle('therapy-focused',c.dataset.board===key))}
  function draw(canvas){
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();
    if(canvas.dataset.board.endsWith(':wheel')){ctx.beginPath();ctx.arc(450,450,320,0,Math.PI*2);ctx.clip()}
    for(const stroke of strokes(canvas.dataset.board)){
      const pts=stroke.points;if(!Array.isArray(pts)||!pts.length)continue;
      ctx.globalCompositeOperation=stroke.tool==='eraser'?'destination-out':'source-over';ctx.strokeStyle=stroke.color;ctx.fillStyle=stroke.color;ctx.lineCap='round';ctx.lineJoin='round';
      const width=stroke.width*(stroke.tool==='eraser'?2.5:1);
      if(pts.length===1){ctx.beginPath();ctx.arc(pts[0].x*900,pts[0].y*canvas.height,width/2,0,Math.PI*2);ctx.fill()}
      else for(let i=1;i<pts.length;i++){ctx.lineWidth=width*(.6+.4*(pts[i].p||.5));ctx.beginPath();ctx.moveTo(pts[i-1].x*900,pts[i-1].y*canvas.height);ctx.lineTo(pts[i].x*900,pts[i].y*canvas.height);ctx.stroke()}
    }ctx.restore();
  }
  function redraw(key){for(const [canvas,k] of surfaces)if(k===key)draw(canvas)}
  function point(e,c){const r=c.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)),p:Math.max(.1,Math.min(1,e.pressure||.5))}}
  function effectiveTool(e){return e.pointerType==='pen'&&(e.button===5||e.button===2||(e.buttons&34))?'eraser':tool}
  function down(e){
    if(!loaded||!owner||owner!==currentUserId||active||e.pointerType==='touch'||(e.pointerType==='mouse'&&e.button!==0))return;
    const c=e.currentTarget,key=c.dataset.board;const d=docs.get(key.split(':')[0]);if(!d||d.conflict)return;
    e.preventDefault();setFocus(key);c.focus({preventScroll:true});c.setPointerCapture(e.pointerId);
    const stroke={tool:effectiveTool(e),color,width:size,points:[point(e,c)]};strokes(key).push(stroke);active={key,canvas:c,pointer:e.pointerId,stroke};redraw(key);
  }
  function move(e){
    if(!active||active.canvas!==e.currentTarget||active.pointer!==e.pointerId)return;e.preventDefault();
    const nextTool=effectiveTool(e);if(active.stroke.tool!==nextTool){const previous=active.stroke.points.at(-1);active.stroke={tool:nextTool,color,width:size,points:[previous]};strokes(active.key).push(active.stroke)}
    const events=e.getCoalescedEvents?.();for(const sample of events?.length?events:[e]){const p=point(sample,active.canvas),prev=active.stroke.points.at(-1);if(Math.hypot(p.x-prev.x,p.y-prev.y)>.0008)active.stroke.points.push(p)}
    if(!frameRequest)frameRequest=requestAnimationFrame(()=>{frameRequest=0;if(active)redraw(active.key)});
  }
  function up(e){if(active&&active.canvas===e.currentTarget&&active.pointer===e.pointerId){e.preventDefault();finishStroke()}}
  function finishStroke(){if(!active)return;const old=active;active=null;try{if(old.canvas.hasPointerCapture(old.pointer))old.canvas.releasePointerCapture(old.pointer)}catch{}redraw(old.key);mark(docs.get(old.key.split(':')[0]))}
  function mark(d){if(!d)return;d.generation++;status('Alterações pendentes de salvamento…');clearTimeout(d.timer);d.timer=setTimeout(()=>save(d),550)}
  function showErrors(){root.querySelector('[data-errors]').hidden=![...docs.values()].some(d=>d.error||d.conflict)}
  async function save(d){
    clearTimeout(d.timer);if(d.saving)return d.saving;if(!changed(d)||d.conflict||owner!==currentUserId||d.owner!==owner)return !changed(d);
    const generation=d.generation,payload=JSON.parse(JSON.stringify(d.drawing)),requestEpoch=epoch,requestOwner=owner;
    status('Salvando na sua conta…');
    d.saving=(async()=>{
      try{
        const {data,error}=await sb.from('therapy_documents').update({drawing:payload,revision:d.revision+1,updated_at:new Date().toISOString()}).eq('id',d.id).eq('user_id',requestOwner).eq('revision',d.revision).select('revision').maybeSingle();
        if(requestEpoch!==epoch||currentUserId!==requestOwner)return false;if(error)throw error;
        if(!data){d.conflict=true;throw new Error('Outro dispositivo alterou este registro. Baixe uma cópia antes de recarregar.')}
        d.revision=data.revision;d.saved=generation;d.error=null;
        const pending=[...docs.values()].some(x=>changed(x));status(pending?'Salvando alterações…':'Salvo na sua conta.');return true;
      }catch(e){if(requestEpoch===epoch){d.error=true;status(d.conflict?e.message:'Não foi possível salvar. Seus traços continuam nesta tela; tente novamente antes de sair.',true)}return false}
      finally{d.saving=null;if(requestEpoch===epoch){showErrors();if(changed(d)&&!d.error&&!d.conflict)d.timer=setTimeout(()=>save(d),100)}}
    })();return d.saving;
  }
  function adopt(row){return{...row,drawing:row.drawing&&typeof row.drawing==='object'?row.drawing:{},owner,generation:0,saved:0,saving:null,timer:null,error:null,conflict:false}}
  async function load(force=false){
    if(!currentUserId){status('Entre na sua conta para acessar a terapia.');return}
    if(owner!==currentUserId)reset(currentUserId);
    if(loaded&&!force)return;if(loading)return loading;
    const requestEpoch=epoch,requestOwner=owner;status('Carregando seus registros…');
    loading=(async()=>{
      try{
        const {data,error}=await sb.from('therapy_documents').select('id,kind,drawing,revision,created_at,updated_at').eq('user_id',requestOwner).order('created_at',{ascending:false});
        if(requestEpoch!==epoch||currentUserId!==requestOwner)return;if(error)throw error;docs.clear();for(const row of data||[])docs.set(row.id,adopt(row));loaded=true;render();showErrors();status('Registros carregados. Escreva com a caneta; o salvamento é automático.');
      }catch{if(requestEpoch===epoch){status('Não foi possível carregar seus registros. Use Recarregar registros para tentar novamente.',true);root.querySelector('[data-errors]').hidden=false}}
      finally{if(requestEpoch===epoch)loading=null}
    })();return loading;
  }
  function reset(next=null){
    epoch++;for(const d of docs.values())clearTimeout(d.timer);active=null;docs.clear();surfaces.clear();owner=next;loaded=false;loading=null;wheelId=null;focus=null;creating=false;render();showErrors();
  }
  async function create(kind){
    if(!loaded||creating||!owner||owner!==currentUserId)return;
    finishStroke();creating=true;root.querySelectorAll('[data-new]').forEach(b=>b.disabled=true);const requestEpoch=epoch;
    try{
      const {data,error}=await sb.from('therapy_documents').insert({user_id:owner,kind,drawing:{}}).select('id,kind,drawing,revision,created_at,updated_at').single();
      if(requestEpoch!==epoch)return;if(error)throw error;
      const previous=[...docs.entries()];docs.clear();docs.set(data.id,adopt(data));for(const [id,d]of previous)docs.set(id,d);
      if(kind==='wheel')wheelId=data.id;mode=kind;render();status('Novo registro criado. Pronto para escrever.');
    }catch{if(requestEpoch===epoch)status('Não foi possível criar o registro. Tente novamente.',true)}
    finally{if(requestEpoch===epoch){creating=false;root.querySelectorAll('[data-new]').forEach(b=>b.disabled=false)}}
  }
  function titleFor(key){const name=key.split(':')[1];return name==='wheel'?'Roda da vida':name.startsWith('area')?AREAS[Number(name.slice(4))]:FIELDS[Number(name.slice(5))]}
  function expand(key){finishStroke();root.querySelector('[data-dialog-title]').textContent=titleFor(key);root.querySelector('[data-dialog-tools]').innerHTML=toolbar();root.querySelector('[data-dialog-paper]').innerHTML=board(key,titleFor(key),key.endsWith(':wheel'));dialog.showModal();mount();setFocus(key)}
  function backup(){
    finishStroke();const data=[...docs.values()].map(d=>({id:d.id,kind:d.kind,created_at:d.created_at,drawing:d.drawing}));
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,registros:data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='terapia-desenhos-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.mode){finishStroke();setMode(b.dataset.mode)}
    else if(b.dataset.color){color=b.dataset.color;tool='pen';refreshTools()}
    else if(b.dataset.tool){tool=b.dataset.tool;refreshTools()}
    else if(b.dataset.new)await create(b.dataset.new);
    else if(b.dataset.area){area=Number(b.dataset.area);renderArea()}
    else if(b.dataset.expand)expand(b.dataset.expand);
    else if(b.dataset.action==='undo'){finishStroke();if(focus){const d=docs.get(focus.split(':')[0]);if(d&&!d.conflict&&strokes(focus).length){strokes(focus).pop();redraw(focus);mark(d)}}else status('Toque primeiro no desenho que deseja desfazer.')}
    else if(b.dataset.action==='close'){finishStroke();dialog.close()}
    else if(b.dataset.action==='retry'){for(const d of docs.values())if(changed(d)&&!d.conflict)await save(d)}
    else if(b.dataset.action==='reload'){
      finishStroke();if([...docs.values()].some(changed)&&!confirm('Há desenhos ainda não salvos. Baixe uma cópia antes de recarregar. Descartar essas alterações e carregar a versão da conta?'))return;await load(true);
    }else if(b.dataset.action==='backup')backup();
  });
  root.addEventListener('input',e=>{if(e.target.matches('[data-size]')){size=Number(e.target.value);refreshTools()}});
  root.addEventListener('change',e=>{if(e.target.matches('[data-wheel-select]')){finishStroke();wheelId=e.target.value;render()}});
  dialog.addEventListener('cancel',()=>finishStroke());dialog.addEventListener('close',()=>{finishStroke();root.querySelector('[data-dialog-paper]').innerHTML='';mount()});
  window.addEventListener('beforeunload',e=>{if(active||[...docs.values()].some(changed)){e.preventDefault();e.returnValue=''}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){finishStroke();for(const d of docs.values())if(changed(d))save(d)}});
  window.addEventListener('online',()=>{for(const d of docs.values())if(changed(d)&&!d.conflict)save(d)});
  sb.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT')reset();else if(event==='SIGNED_IN'&&owner&&session?.user?.id!==owner)reset(session?.user?.id||null);});
  window.loadTherapy=()=>load();
  render();
})();