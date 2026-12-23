
const scriptConfig=document.currentScript?.dataset.trama;
if(!scriptConfig)throw new Error('Dados da vitrine não encontrados.');
window.__TRAMA_DATA__=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(scriptConfig),c=>c.charCodeAt(0))));
const LOJA=window.__TRAMA_DATA__.LOJA;
const AVISOS=window.__TRAMA_DATA__.AVISOS;
const P=window.__TRAMA_DATA__.P;
const byId=Object.fromEntries(P.map((p,i)=>{p.i=i;return[p.id,p]}));

/* ===== Utilidades ===== */
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const RM=matchMedia('(prefers-reduced-motion: reduce)');
const G=window.gsap;
const BRL=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const money=n=>BRL.format(n).replace(/ /g,' ');
const off=p=>p.was?Math.round((1-p.p/p.was)*100):0;
const lum=h=>{const n=parseInt(h.slice(1),16);return(.2126*(n>>16)+.7152*(n>>8&255)+.0722*(n&255))/255};
function hue(hex){
  const n=parseInt(hex.slice(1),16),r=(n>>16)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
  if(d<.1)return 215;
  let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h=Math.round(h*60);return h<0?h+360:h;
}
const gH=(p,ci=0)=>`--h:${hue(p.cores[ci||0][1])}`;
const ICON={
  heart:'<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.4-7 10-7 10z"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'
};

/* ===== Ilustração das peças: vetor com volume, sombra e dobras ===== */
const LS='M80 26Q100 40 120 26L148 36L184 112Q186 118 181 121L164 131Q160 133 158 129L148 104L148 214Q148 220 142 220L58 220Q52 220 52 214L52 104L42 129Q40 133 36 131L19 121Q14 118 16 112L52 36Z';
const TEE='M78 26Q100 46 122 26L150 34L186 66Q190 70 187 75L166 96Q163 99 160 96L148 86L148 218Q148 224 142 224L58 224Q52 224 52 218L52 86L40 96Q37 99 34 96L13 75Q10 70 14 66L50 34Z';
const SIDE_T=['M52 86H66Q62 150 64 224H52Z','M148 86H134Q138 150 136 224H148Z'];
const SIDE_L=['M52 104H66Q62 160 64 220H52Z','M148 104H134Q138 160 136 220H148Z','M52 36L16 112L28 119L56 58Z','M148 36L184 112L172 119L144 58Z'];
const SH={
 tee:{d:TEE,inner:'M78 26Q100 46 122 26Q100 36 78 26Z',rib:['M77.5 25Q100 47.5 122.5 25'],folds:SIDE_T,hi:['M62 42Q84 42 98 62Q84 100 64 126Z'],det:['M52 212H148']},
 shirt:{d:TEE,inner:'M80 26Q100 50 120 26Q100 40 80 26Z',folds:SIDE_T,hi:['M62 42Q84 42 98 62Q84 100 64 126Z'],det:['M78 25L100 54L122 25','M70 33L90 64L100 54','M130 33L110 64L100 54','M100 54V224','M112 98H134V122H112Z'],dots:[[100,74],[100,102],[100,130],[100,158],[100,186]]},
 hoodie:{pre:'M70 34Q66 6 100 4Q134 6 130 34Q116 54 100 54Q84 54 70 34Z',d:LS,inner:'M84 28Q100 52 116 28Q100 20 84 28Z',folds:SIDE_L,hi:['M60 46Q80 40 94 54Q80 100 62 134Z'],det:['M94 46V82','M106 46V82','M72 150H128L136 192H62Z','M52 206H148']},
 crew:{d:LS,inner:'M80 26Q100 40 120 26Q100 34 80 26Z',rib:['M79 25.5Q100 41 121 25.5'],folds:SIDE_L,hi:['M60 46Q80 40 94 54Q80 100 62 134Z'],det:['M52 206H148','M20 118L40 130','M180 118L160 130']},
 pants:{d:'M58 16H142L146 40L152 226Q152 230 148 230L112 230Q108 230 107 226L100 96L93 226Q92 230 88 230L52 230Q48 230 48 226L54 40Z',folds:['M54 40H68L62 228H48Z','M146 40H132L138 228H152Z','M98 100L92 230H100Z','M102 100L108 230H100Z'],hi:['M72 46Q84 50 86 72L80 150Q72 124 70 84Z'],det:['M56 30H144','M60 32Q76 38 82 64','M140 32Q124 38 118 64','M100 30V64Q101 72 108 74','M48.3 218H92.6','M107.4 218H151.7']},
 cargo:{d:'M58 16H142L146 40L152 226Q152 230 148 230L112 230Q108 230 107 226L100 96L93 226Q92 230 88 230L52 230Q48 230 48 226L54 40Z',folds:['M54 40H68L62 228H48Z','M146 40H132L138 228H152Z','M98 100L92 230H100Z','M102 100L108 230H100Z'],hi:['M72 46Q84 50 86 72L80 150Q72 124 70 84Z'],det:['M56 30H144','M100 30V64','M53 122H75V160H53Z','M125 122H147V160H125Z','M53 131H75','M125 131H147','M48.3 218H92.6','M107.4 218H151.7']},
 wide:{d:'M58 16H142L148 40L166 230Q166 234 162 234L112 234Q108 234 107 230L100 100L93 230Q92 234 88 234L38 234Q34 234 34 230L52 40Z',folds:['M52 40H68L52 232H34Z','M148 40H132L148 232H166Z','M98 104L92 234H100Z','M102 104L108 234H100Z'],hi:['M72 46Q84 50 86 74L78 160Q70 128 68 86Z'],det:['M56 30H144','M62 32Q78 38 82 66','M138 32Q122 38 118 66','M100 30V66','M35 222H93.4','M106.6 222H165.2']},
 shorts:{dy:20,d:'M58 40H142L146 62L152 168Q152 172 148 172L110 172Q106 172 105 168L100 112L95 168Q94 172 90 172L52 172Q48 172 48 168L54 62Z',folds:['M54 62H68L62 170H48Z','M146 62H132L138 170H152Z','M98 116L94 172H100Z','M102 116L106 172H100Z'],hi:['M72 68Q84 72 86 92L80 150Q72 128 70 96Z'],det:['M56 54H144','M95 54Q92 70 96 84','M105 54Q108 70 104 84','M60 56Q76 62 80 88','M140 56Q124 62 120 88','M48.5 160H95.4','M104.6 160H151.5'],fy:196},
 dress:{d:'M82 14L90 14L96 52Q100 58 104 52L110 14L118 14L124 74L158 228Q158 232 154 232L46 232Q42 232 42 228L76 74Z',folds:['M76 74H88L70 232H42Z','M124 74H112L130 232H158Z','M96 80L92 232H100Z'],hi:['M84 76Q96 90 94 150Q86 190 74 224L66 224Q80 160 84 76Z'],det:['M76 74Q100 80 124 74','M100 80V232','M43 222H157']},
 slip:{d:'M82 14L88 14L95 50Q100 56 105 50L112 14L118 14L122 70L146 224Q146 230 140 230L60 230Q54 230 54 224L78 70Z',folds:['M78 70H88L66 230H54Z','M122 70H112L134 230H146Z'],hi:['M88 72Q100 84 94 150Q88 190 80 226L70 226Q86 160 88 72Z','M106 80Q116 120 124 200L118 200Q110 140 106 80Z'],det:['M78 70Q100 76 122 70','M55 220H145']},
 wind:{d:LS,inner:'M82 26Q100 44 118 26Q100 32 82 26Z',rib:['M80 26Q100 42 120 26'],folds:SIDE_L,hi:['M60 46Q80 40 94 54Q80 100 62 134Z','M20 114L36 122'],det:['M100 44V214','M52 92H148','M66 152H84','M116 152H134','M52 204H148']},
 bomber:{d:LS,inner:'M82 26Q100 44 118 26Q100 32 82 26Z',rib:['M80 26Q100 42 120 26','M52 211H148','M19 118L40 129','M181 118L160 129'],folds:SIDE_L,hi:['M60 46Q80 40 94 54Q80 100 62 134Z'],det:['M100 44V214','M62 142L82 158','M138 142L118 158']}
};
let uid=0;
function art(type,hex,alt,stripe){
  const n=++uid,S=SH[type],cp='cp'+n,pt='pt'+n,dl=lum(hex)<.45?'255,255,255':'0,0,0';
  let fill=hex,defs='';
  if(stripe){
    const a=alt||'#fff';
    defs=stripe==='h'
      ?`<pattern id="${pt}" width="200" height="20" patternUnits="userSpaceOnUse"><rect width="200" height="20" fill="${hex}"/><rect width="200" height="7" fill="${a}"/></pattern>`
      :`<pattern id="${pt}" width="16" height="240" patternUnits="userSpaceOnUse"><rect width="16" height="240" fill="${hex}"/><rect width="5" height="240" fill="${a}"/></pattern>`;
    fill=`url(#${pt})`;
  }
  const dy=S.dy||0;
  return `<svg viewBox="0 0 200 240" aria-hidden="true" focusable="false"><defs>${defs}<clipPath id="${cp}">${S.pre?`<path d="${S.pre}"/>`:''}<path d="${S.d}"/></clipPath></defs>`
   +`<ellipse cx="100" cy="${S.fy||236}" rx="62" ry="4.5" fill="#000" opacity=".2" filter="url(#fb2)"/>`
   +`<g transform="translate(0 ${dy})">`
   +(S.pre?`<path d="${S.pre}" fill="${fill}"/>`:'')
   +`<path d="${S.d}" fill="${fill}"/>`
   +`<g clip-path="url(#${cp})"><path d="${S.d}" fill="url(#gH)"/><path d="${S.d}" fill="url(#gV)"/>`
   +(S.pre?`<path d="${S.pre}" fill="url(#gV)"/>`:'')
   +`<g filter="url(#fb)" fill="#000" opacity=".17">${S.folds.map(d=>`<path d="${d}"/>`).join('')}</g>`
   +`<g filter="url(#fb)" fill="#fff" opacity=".2">${S.hi.map(d=>`<path d="${d}"/>`).join('')}</g>`
   +(S.inner?`<path d="${S.inner}" fill="#000" opacity=".42"/>`:'')
   +`</g>`
   +(S.pre?`<path d="${S.pre}" fill="none" stroke="var(--rim)" stroke-width=".8"/>`:'')
   +`<path d="${S.d}" fill="none" stroke="var(--rim)" stroke-width=".8"/>`
   +`<g fill="none" stroke="rgba(${dl},.3)" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${S.det.map(d=>`<path d="${d}"/>`).join('')}</g>`
   +(S.rib?`<g fill="none" stroke="rgba(${dl},.16)" stroke-width="5" stroke-linecap="round">${S.rib.map(d=>`<path d="${d}"/>`).join('')}</g>`:'')
   +(S.dots||[]).map(c=>`<circle cx="${c[0]}" cy="${c[1]}" r="2.4" fill="rgba(${dl},.34)"/>`).join('')
   +`</g></svg>`;
}
const PHOTO={'TR-101':'photo-1521572163474-6864f9cf17ab','TR-102':'photo-1576566588028-4147f3842f27','TR-103':'photo-1503342217505-b0a15ec3261c','TR-111':'photo-1598033129183-c4f50c736f10','TR-112':'photo-1596755094514-f87e34085b2c','TR-121':'photo-1556821840-3a63f95609a7','TR-122':'photo-1551488831-00ddcb6c6bd3','TR-131':'photo-1509631179647-0177331693ae','TR-132':'photo-1515886657613-9f3515b0c78f','TR-133':'photo-1542272604-787c3835535d','TR-141':'photo-1490481651871-ab68de25d43d','TR-142':'photo-1525507119028-ed4c629a60a3','TR-151':'photo-1539109136881-3be0616acf4b','TR-152':'photo-1485230895905-ec40ba36b9bc','TR-161':'photo-1548126032-079a0fb0099d','TR-162':'photo-1591047139829-d91aecb6caea'}; const artOf=(p,ci)=>{const url=p.images?.[ci]||p.images?.[0];if(url)return '<img class="product-photo" src="'+url+'" alt="'+p.n+'" loading="lazy" decoding="async">';const photo=PHOTO[p.id]||'photo-1490481651871-ab68de25d43d';return '<img class="product-photo" src="https://images.unsplash.com/'+photo+'?auto=format&fit=crop&w=900&q=85" alt="'+p.n+'" loading="lazy" decoding="async">'};

/* ===== Molas e folhas arrastáveis (movimento que acompanha o dedo e pode ser interrompido) ===== */
const project=(v,d=.998)=>(v/1000)*d/(1-d);
const rubber=(o,dim,c=.55)=>(o*dim*c)/(dim+c*Math.abs(o));
function spring(s,target,{response=.4,damping=1,on,done}){
  cancelAnimationFrame(s.raf);
  const w=2*Math.PI/response,k=w*w,c=2*damping*w;let last=performance.now();
  const tick=now=>{
    const dt=Math.min((now-last)/1000,.05);last=now;
    const n=Math.max(1,Math.ceil(dt/.004)),h=dt/n;
    for(let i=0;i<n;i++){s.v+=(-k*(s.x-target)-c*s.v)*h;s.x+=s.v*h}
    if(Math.abs(s.x-target)<.4&&Math.abs(s.v)<8){s.x=target;s.v=0;s.raf=0;on(target);done&&done();return}
    on(s.x);s.raf=requestAnimationFrame(tick);
  };
  s.raf=requestAnimationFrame(tick);
}
let locks=0;
function lock(d){locks+=d;document.documentElement.style.overflow=locks>0?'hidden':'';$('#page').inert=locks>0;syncBar()}

class Sheet{
  constructor({root,panel,scrim,axis,grab,onClose}){
    Object.assign(this,{root,panel,scrim,axis,onClose});
    this.s={x:0,v:0,raf:0};this.shown=false;this.isOpen=false;this.opener=null;
    scrim.addEventListener('click',()=>this.close());
    panel.addEventListener('click',e=>{if(e.target.closest('[data-close]'))this.close()});
    if(grab)this.drag(grab);
  }
  dim(){return(this.axis==='y'?this.panel.offsetHeight:this.panel.offsetWidth)||1}
  put(p){
    this.s.x=p;
    this.panel.style.transform=this.axis==='y'?`translate3d(0,${p}px,0)`:`translate3d(${p}px,0,0)`;
    this.scrim.style.opacity=String(Math.max(0,Math.min(1,1-p/this.dim())));
  }
  fade(to){
    this.panel.style.transition=this.scrim.style.transition='opacity .16s';
    this.panel.style.opacity=this.scrim.style.opacity=String(to);
    if(!to)setTimeout(()=>{if(!this.isOpen)this.finish()},170);
  }
  open(opener){
    if(opener)this.opener=opener;
    if(!this.shown){
      this.shown=true;this.root.hidden=false;this.scrim.hidden=false;lock(1);
      this.panel.style.transition=this.scrim.style.transition='';this.panel.style.opacity='';
      if(RM.matches){this.put(0);this.panel.style.opacity=this.scrim.style.opacity='0';this.panel.offsetWidth}
      else this.put(this.dim());
    }
    this.isOpen=true;
    requestAnimationFrame(()=>this.panel.querySelector('[data-close]')?.focus({preventScroll:true}));
    if(RM.matches){this.fade(1);return}
    spring(this.s,0,{response:.45,damping:.9,on:p=>this.put(p)});
  }
  close(){
    if(!this.shown||!this.isOpen)return;
    this.isOpen=false;
    if(RM.matches){this.fade(0);return}
    spring(this.s,this.dim(),{response:.36,damping:1,on:p=>this.put(p),done:()=>this.finish()});
  }
  finish(){
    this.shown=false;this.root.hidden=true;this.scrim.hidden=true;lock(-1);
    this.panel.style.transform='';this.panel.style.opacity='';this.panel.style.transition='';
    this.opener&&this.opener.isConnected&&this.opener.focus({preventScroll:true});
    this.onClose&&this.onClose();
  }
  drag(grab){
    let id=null,start=0,p0=0,hist=[];
    const c=e=>this.axis==='y'?e.clientY:e.clientX;
    grab.addEventListener('pointerdown',e=>{
      if(RM.matches||e.button>0||e.target.closest('button'))return;
      cancelAnimationFrame(this.s.raf);this.s.raf=0;
      id=e.pointerId;grab.setPointerCapture(id);
      start=c(e);p0=this.s.x;hist=[{t:e.timeStamp,v:start}];
    });
    grab.addEventListener('pointermove',e=>{
      if(e.pointerId!==id)return;
      hist.push({t:e.timeStamp,v:c(e)});if(hist.length>6)hist.shift();
      let p=p0+(c(e)-start);if(p<0)p=-rubber(-p,160);
      this.put(p);
    });
    const end=e=>{
      if(e.pointerId!==id)return;id=null;
      const a=hist[0],b=hist[hist.length-1];
      let v=b.t>a.t?(b.v-a.v)/(b.t-a.t)*1000:0;
      if(e.timeStamp-b.t>90)v=0;
      const d=this.dim(),closeIt=this.s.x+project(v)>d*.5,flick=Math.abs(v)>350;
      this.s.v=v;this.isOpen=!closeIt;
      spring(this.s,closeIt?d:0,{response:flick?.32:.38,damping:flick?.82:1,on:p=>this.put(p),done:closeIt?()=>this.finish():null});
    };
    grab.addEventListener('pointerup',end);grab.addEventListener('pointercancel',end);
  }
}
let galE=null;
const prodSheet=new Sheet({root:$('#rootP'),panel:$('#panelP'),scrim:$('#scrimP'),axis:'y',grab:$('#grabP'),onClose:()=>{galE&&galE.destroy();galE=null}});
const cartSheet=new Sheet({root:$('#drawer'),panel:$('#drawer'),scrim:$('#scrimC'),axis:'x',grab:$('#grabC')});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if(cartSheet.isOpen)cartSheet.close();else if(prodSheet.isOpen)prodSheet.close();
});

/* ===== Carrosséis (Embla; sem a biblioteca, vira rolagem com encaixe) ===== */
const hasE=typeof window.EmblaCarousel==='function';
if(!hasE)document.documentElement.classList.add('no-embla');
const embla=(node,opts={})=>{
  if(hasE)return window.EmblaCarousel(node,opts);
  if(!node)return null;
  const container=node.querySelector('.embla__container');
  if(!container)return null;
  let selected=0;const listeners=new Set();let scrollFrame=0;
  const slides=[...container.children];
  const update=()=>{
    scrollFrame=0;const width=node.clientWidth||1;const next=Math.max(0,Math.min(slides.length-1,Math.round(node.scrollLeft/width)));
    if(next!==selected){selected=next;listeners.forEach((fn)=>fn())}
  };
  node.addEventListener('scroll',()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(update)},{passive:true});
  const scrollTo=(index)=>{const bounded=Math.max(0,Math.min(slides.length-1,index));node.scrollTo({left:bounded*(node.clientWidth||0),behavior:'smooth'})};
  return {on:(event,fn)=>{if(event==='select')listeners.add(fn)},selectedScrollSnap:()=>selected,scrollTo,scrollNext:()=>scrollTo(selected+1<slides.length?selected+1:(opts.loop?0:selected)),destroy:()=>{listeners.clear();if(scrollFrame)cancelAnimationFrame(scrollFrame)}};
};

/* ===== Estado ===== */
let cat='Tudo',sort='rel',cur=null,curSize=null,curCi=0;
const store={get(k,d){const localKey=k==='trama-sacola'?'cart':k==='trama-fav'?'favorites':null;if(localKey&&window.__TRAMA_DATA__.local[localKey])return window.__TRAMA_DATA__.local[localKey];try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{parent.postMessage({type:'store-local-write',key:k,value:v},'*')}catch(e){}try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let cart=store.get('trama-sacola',[]).filter(l=>byId[l.id]&&byId[l.id].cores[l.ci]&&byId[l.id].tam.includes(l.size)&&l.q>0);
const favs=new Set(store.get('trama-fav',[]));
const save=()=>store.set('trama-sacola',cart);

/* ===== Peças ===== */
function tile(p,o={}){
  const pc=off(p),fav=favs.has(p.id);
  return `<article class="tile ${o.big?'big':''}" data-id="${p.id}">
    <div class="media" style="${gH(p)}">
      <button class="open" data-open="${p.id}" aria-label="Ver ${p.n}">${artOf(p,0)}</button>
      ${pc?`<span class="tag sale">−${pc}%</span>`:p.tag?`<span class="tag">${p.tag}</span>`:''}
      <button class="fav" data-fav="${p.id}" aria-pressed="${fav}" aria-label="Favoritar ${p.n}">${ICON.heart}</button>
      <button class="plus" data-open="${p.id}" aria-label="Escolher tamanho de ${p.n}">${ICON.plus}</button>
    </div>
    <div class="info"><button class="name" data-open="${p.id}">${p.n}</button>
      <div class="row"><span class="price ${p.was?'sale':''}">${p.was?`<s>${money(p.was)}</s>`:''}<b>${money(p.p)}</b></span>
      <span class="dots">${p.cores.slice(0,4).map(c=>`<i style="--c:${c[1]}"></i>`).join('')}</span></div></div>
  </article>`;
}
let sales=P.filter(p=>p.was).sort((a,b)=>off(b)-off(a));
const maxOff=Math.max(...P.map(off));
const novos=P.filter(p=>p.tag==='Novo');
const cats=['Tudo',...new Set(P.map(p=>p.c))];

function buildStatic(){
  $('#annT').textContent=AVISOS[0];
  $('#catC').innerHTML=cats.slice(1).map(c=>{const p=P.find(x=>x.c===c);return `<button class="cat embla__slide" data-go="#catalogo" data-cat="${c}" style="${gH(p)};flex:none"><span class="cat-c">${artOf(p,0)}</span><span>${c}</span></button>`}).join('');
  renderOffers();
  $('#ngrid').innerHTML=novos.map((p,i)=>tile(p,{big:i===0})).join('');
  const ep=P.find(p=>p.featured)||P[0];$('#edArt').innerHTML=ep?artOf(ep,0):'';if(ep){$('#ed .s-label').textContent=ep.c;$('#ed .ed-t').textContent=ep.n;const eb=$('#ed .s-cta');eb.dataset.cat=ep.c;eb.textContent='Ver destaque'}else $('#ed').hidden=true;
  $('#chips').innerHTML=cats.map(c=>`<button class="chip" data-chip="${c}" aria-pressed="${c===cat}">${c}</button>`).join('');
}
function renderOffers(){
  sales=P.filter(p=>p.was).sort((a,b)=>off(b)-off(a));
  $('#ofertas').hidden=!sales.length;
  $('#flashC').innerHTML=sales.slice(0,8).map(p=>`<div class="embla__slide" style="flex:none">${tile(p)}</div>`).join('');
  const hasDeadline=sales.some(p=>p.promoEndsAt&&Number.isFinite(Date.parse(p.promoEndsAt)));
  $('.cd-row').hidden=!hasDeadline;
  $('.cd-bar').hidden=true;
  $('.flash .sec-k').textContent='OFERTAS ATIVAS';
  $('.flash .sec-t').textContent='Em promoção';
  $('.cd-note').textContent='até o fim da oferta mais próxima';
}
function catalog(animate){
  let list=P.filter(p=>cat==='Tudo'||p.c===cat);
  if(sort==='asc')list.sort((a,b)=>a.p-b.p);
  else if(sort==='hi')list.sort((a,b)=>b.p-a.p);
  else if(sort==='desc')list.sort((a,b)=>off(b)-off(a)||a.i-b.i);
  $('#cgrid').innerHTML=list.map(p=>tile(p)).join('');
  $('#ccount2').textContent=list.length+(list.length===1?' peça':' peças');
  $$('#chips .chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.chip===cat));
  if(animate&&G&&!RM.matches)G.from('#cgrid .tile',{y:26,opacity:0,duration:.7,ease:'power3.out',stagger:.045,clearProps:'transform,opacity'});
}

/* ===== Capa ===== */
const SLIDES=window.__TRAMA_DATA__.SLIDES;
let heroE=null,heroIdx=0,heroEl=0,heroSeen=true;
const HERO_MS=5000;
function buildHero(){
  $('#heroC').innerHTML=SLIDES.map((s,i)=>`<div class="embla__slide"><div class="slide${s.image&&s.imageAsBackground?' has-background':''}${s.image&&!s.imageAsBackground?' has-photo':''}" style="--sb:${s.bg};--sc:${s.fg};">
    <span class="s-ghost" aria-hidden="true">${s.ghost}</span>
    ${s.image&&s.imageAsBackground?`<img class="s-background" src="${s.image}" alt="">`:''}
    ${s.image&&!s.imageAsBackground?`<img class="s-photo s-anim" src="${s.image}" alt="">`:''}
    ${s.image?'':`<div class="s-art" aria-hidden="true">${s.art.map(a=>artOf(byId[a[0]],a[1])).join('')}</div>`}
    <div class="wrap s-in">
      <div><p class="s-label s-anim">${s.label}</p><h2 class="s-title s-anim">${s.title}</h2><p class="s-sub s-anim">${s.sub}</p></div>
      <button class="s-cta s-anim" data-go="${s.go}" ${s.cat?`data-cat="${s.cat}"`:''}>${s.cta}<i><svg viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4"/></svg></i></button>
    </div></div></div>`).join('');
  $('#hbars').innerHTML=SLIDES.map((s,i)=>`<button data-slide="${i}" aria-label="Ir para o destaque ${i+1}"><i></i></button>`).join('');
  heroE=embla($('#heroE'),{loop:true,duration:26});
  if(heroE){
    heroE.on('select',()=>{heroIdx=heroE.selectedScrollSnap();heroEl=0;$('#hcount').textContent=`0${heroIdx+1} / 0${SLIDES.length}`;animSlide(heroIdx)});
  }
  try{new IntersectionObserver(e=>{heroSeen=e[0].isIntersecting}).observe($('#hero'))}catch(err){}
  if(heroE&&SLIDES.length>1)setInterval(()=>{if(!document.hidden&&locks===0)heroE.scrollNext()},HERO_MS);
  let last=performance.now();
  const loop=t=>{
    const dt=t-last;last=t;
    if(heroE&&SLIDES.length>1&&heroSeen&&!document.hidden)heroEl+=Math.min(dt,60);
    const bars=$$('#hbars button');
    bars.forEach((b,i)=>b.firstElementChild.style.setProperty('--p',i<heroIdx?1:i===heroIdx?(RM.matches||!heroE?1:Math.min(1,heroEl/HERO_MS)):0));
    if(heroE&&SLIDES.length>1&&heroEl>=HERO_MS)heroEl=0;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  animSlide(0);
}
function animSlide(i){
  if(!G||RM.matches)return;
  const s=$$('#heroC .slide')[i];if(!s)return;
  G.fromTo($$('.s-anim',s),{y:34,opacity:0},{y:0,opacity:1,duration:.95,ease:'power3.out',stagger:.09,clearProps:'transform'});
  G.fromTo($$('.s-art svg',s),{y:60,opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:1.2,ease:'power3.out',stagger:.14,clearProps:'transform,opacity'});
  G.fromTo($('.s-ghost',s),{xPercent:-10,opacity:0},{xPercent:0,opacity:1,duration:1.5,ease:'power2.out',clearProps:'transform,opacity'});
}
$('#hbars').addEventListener('click',e=>{const b=e.target.closest('[data-slide]');if(b&&heroE){heroE.scrollTo(+b.dataset.slide)}});

/* ===== Contagem regressiva até a meia-noite ===== */
function cdTick(){
  const now=Date.now();
  const expired=sales.filter(p=>p.promoEndsAt&&Date.parse(p.promoEndsAt)<=now);
  if(expired.length){expired.forEach(p=>{p.p=p.was;delete p.was;delete p.promoEndsAt});renderOffers();catalog(false)}
  const ends=sales.map(p=>p.promoEndsAt?Date.parse(p.promoEndsAt):NaN).filter(t=>Number.isFinite(t)&&t>now);
  if(!ends.length)return;
  const s=Math.max(0,Math.floor((Math.min(...ends)-now)/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),ss=s%60;
  const pad=x=>String(x).padStart(2,'0');
  $('#cdH').textContent=pad(h);$('#cdM').textContent=pad(m);$('#cdS').textContent=pad(ss);
}

/* ===== Ficha da peça ===== */
function medidas(p){
  const top=['tee','shirt','hoodie','crew','wind','bomber'].includes(p.t),bot=['pants','cargo','wide','shorts'].includes(p.t);
  let h,rows;
  if(top){h=['Peito','Comprimento'];const b=['tee','shirt'].includes(p.t)?100:108;rows=p.tam.map((s,i)=>[s,b+6*i,68+2*i])}
  else if(bot){h=['Cintura','Comprimento'];const sh=p.t==='shorts';rows=p.tam.map((s,i)=>[s,74+4*i,(sh?48:100)+i])}
  else{h=['Busto','Comprimento'];rows=p.tam.map((s,i)=>[s,88+4*i,112+3*i])}
  return `<table><caption>Medidas da peça, em centímetros.</caption><thead><tr><th>Tam.</th><th>${h[0]}</th><th>${h[1]}</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table>`;
}
function openProduct(id,opener){
  const p=byId[id];cur=p;curSize=null;curCi=0;
  const pc=off(p);
  $('#pbody').innerHTML=`<div class="gal" id="galW"><div class="embla" id="gal"><div class="embla__container">
      <div class="embla__slide"><div class="g-s" id="g1"></div></div>
      <div class="embla__slide"><div class="g-s zoom" id="g2"></div></div>
      <div class="embla__slide"><div class="g-s all" id="g3"></div></div>
    </div></div><div class="gdots" id="gdots"><i class="on"></i><i></i><i></i></div></div>
    <div class="pinfo">
      <div class="ph"><h2 class="ptitle" id="ptitle">${p.n}</h2>
        <p class="pprice ${p.was?'sale':''}">${p.was?`<s>${money(p.was)}</s>`:''}<b>${money(p.p)}</b>${pc?`<span class="tag sale">−${pc}%</span>`:''}</p>
        <p class="pinst">ou 6x de ${money(p.p/6)} sem juros</p></div>
      <div><div class="flabel"><span>Cor</span><span id="pcor"></span></div>
        <div class="swatches" role="group" aria-label="Cor">${p.cores.map((c,i)=>`<button class="sw" data-sw="${i}" style="--c:${c[1]}" aria-label="${c[0]}"></button>`).join('')}</div></div>
      <div id="sizeBox"><div class="flabel"><span>Tamanho</span><span id="psz"></span></div>
        <div class="sizes" id="sizes" role="group" aria-label="Tamanho">${p.tam.map(s=>`<button class="size" data-sz="${s}" ${p.outByColor[curCi]?.includes(s)?'disabled aria-label="Tamanho '+s+' esgotado"':''}>${s}</button>`).join('')}</div>
        <p class="size-err" id="sizeErr" role="alert"></p></div>
      <details class="med"><summary>Guia de medidas</summary>${medidas(p)}</details>
      <p class="pcomp">${p.comp} Lavar do avesso, em água fria.</p>
    </div>`;
  $('#g3').style.cssText=gH(p);
  paint();
  $('#pbody').scrollTop=0;
  prodSheet.open(opener);
  galE=embla($('#gal'),{});
  if(galE)galE.on('select',()=>$$('#gdots i').forEach((d,i)=>d.classList.toggle('on',i===galE.selectedScrollSnap())));
}
function paint(){
  const p=cur,c=p.cores[curCi],h=gH(p,curCi);
  ['#g1','#g2'].forEach(s=>{$(s).style.cssText=h;$(s).innerHTML=artOf(p,curCi)});
  $('#g3').innerHTML=p.cores.map((cc,i)=>`<button class="g-c" data-sw="${i}" aria-pressed="${i===curCi}" aria-label="${cc[0]}">${artOf(p,i)}<span>${cc[0]}</span></button>`).join('');
  $('#pcor').textContent=c[0];$('#psz').textContent=curSize||'';
  $$('#pbody .sw').forEach((b,i)=>b.setAttribute('aria-pressed',i===curCi));
  $$('#pbody .size').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sz===curSize));
  $('#pbS').textContent=p.was?money(p.was):'Preço';$('#pbP').textContent=money(p.p);
  const a=$('#padd');a.classList.toggle('off',!curSize);
  a.textContent=curSize?'Adicionar à sacola':'Escolha o tamanho';
}
$('#pbody').addEventListener('click',e=>{
  const sw=e.target.closest('[data-sw]');
  if(sw){curCi=+sw.dataset.sw;paint();return}
  const sz=e.target.closest('[data-sz]');
  if(sz&&!sz.disabled){curSize=sz.dataset.sz;$('#sizeErr').textContent='';paint()}
});
$('#padd').addEventListener('click',()=>{
  if(!cur)return;
  if(!curSize){
    $('#sizeErr').textContent='Escolha um tamanho para continuar.';
    $('#sizeBox').scrollIntoView({block:'center',behavior:RM.matches?'auto':'smooth'});
    if(G&&!RM.matches)G.fromTo('#sizes',{x:-8},{x:0,duration:.6,ease:'elastic.out(1,.3)',clearProps:'transform'});
    return;
  }
  const p=cur,s=curSize;
  addItem(p.id,curCi,s);prodSheet.close();toast(`${p.n} · ${s} na sacola`);
});

/* ===== Sacola ===== */
const subtotal=()=>cart.reduce((s,l)=>s+byId[l.id].p*l.q,0);
const total=()=>subtotal()*(1-(window.__TRAMA_COUPON?.percent||0)/100);
const count=()=>cart.reduce((s,l)=>s+l.q,0);
function addItem(id,ci,size){
  const l=cart.find(x=>x.id===id&&x.ci===ci&&x.size===size);
  if(l)l.q=Math.min(l.q+1,20);else cart.push({id,ci,size,q:1});
  save();renderCart();
  if(G&&!RM.matches){G.fromTo('#cnt',{scale:1.7},{scale:1,duration:.7,ease:'elastic.out(1,.4)'})}
}
const freteTxt=()=>'Frete: a combinar por aqui';
function buildMsg(){
  const ln=cart.map((l,i)=>{const p=byId[l.id],c=p.cores[l.ci];return `${i+1}) ${p.n}\n   Tam ${l.size} · ${c[0]} · ${l.q}x\n   Ref. ${p.id} · ${money(p.p)} cada · ${money(p.p*l.q)}`}).join('\n\n');
  const nome=$('#nome').value.trim(),ent=document.querySelector('input[name="ent"]:checked').value,end=$('#end').value.trim(),obs=$('#obs').value.trim();
  return [`*Pedido ${LOJA.nome}*`,'Olá! Quero fazer este pedido:','',ln,'',
    `${window.__TRAMA_COUPON?`Cupom ${window.__TRAMA_COUPON.code}: −${window.__TRAMA_COUPON.percent}%\n`:''}*Total: ${money(total())}*`,freteTxt(),'',
    `Nome: ${nome||'—'}`,ent==='entrega'?`Receber em casa: ${end||'—'}`:'Retirar na loja','Pagamento a combinar por aqui.',obs?`Obs.: ${obs}`:'']
    .filter((x,i,a)=>x!==''||(a[i-1]!==''&&i>0)).join('\n').trim();
}
let refocus=null;
function renderCart(){
  const n=count(),has=n>0;
  $('#cnt').textContent=n;$('#cnt').dataset.n=n;
  $('#ccount').textContent=has?n+(n>1?' peças':' peça'):'';
  $('#lines').innerHTML=cart.map((l,i)=>{
    const p=byId[l.id],c=p.cores[l.ci];
    return `<div class="line"><div class="line-img" style="${gH(p,l.ci)}">${artOf(p,l.ci)}</div>
      <div class="line-main">
        <div class="line-top"><span class="line-name">${p.n}</span><span class="line-sum">${money(p.p*l.q)}</span></div>
        <div class="line-meta">Tam ${l.size} · ${c[0]} · ${p.id}</div>
        <div class="line-ctl">
          <div class="qty"><button data-act="dec" data-k="${i}" ${l.q<=1?'disabled':''} aria-label="Diminuir">−</button><span>${l.q}</span><button data-act="inc" data-k="${i}" ${l.q>=20?'disabled':''} aria-label="Aumentar">+</button></div>
          <button class="rm" data-act="rm" data-k="${i}">Remover</button>
        </div></div></div>`;
  }).join('');
  $('#empty').hidden=has;$('#form').hidden=!has;$('#buy').hidden=!has;
  $('#sum').innerHTML=`<div><span>Subtotal</span><span>${money(subtotal())}</span></div><div><span>Frete</span><span>A combinar</span></div>`;
  $('#tot').textContent=money(total());
  $('#demo').hidden=!LOJA.whatsapp.startsWith('5500000000');
  syncBar();updateMsg();
  if(refocus){const b=$(`#lines [data-act="${refocus[0]}"][data-k="${refocus[1]}"]`)||$('#lines [data-act]');b&&!b.disabled&&b.focus({preventScroll:true});refocus=null}
}
function syncBar(){
  const n=count(),show=n>0&&!locks;
  const b=$('#bagbar');$('#bbN').textContent=n+(n===1?' peça':' peças');$('#bbT').textContent=money(total());
  document.body.classList.toggle('has-bag',n>0);
  b.tabIndex=show?0:-1;
  if(G&&!RM.matches)G.to(b,{yPercent:show?0:140,duration:.55,ease:show?'back.out(1.5)':'power3.in',overwrite:true});
  else b.classList.toggle('on',show);
}
function updateMsg(){
  if(!cart.length){$('#send').setAttribute('aria-disabled','true');$('#send').href='#';return}
  const m=buildMsg();$('#msgText').textContent=m;
  const a=$('#send');a.removeAttribute('aria-disabled');
  a.href=`https://wa.me/${LOJA.whatsapp}?text=${encodeURIComponent(m)}`;
}
$('#lines').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const k=+b.dataset.k,l=cart[k];if(!l)return;
  refocus=[b.dataset.act==='rm'?'inc':b.dataset.act,Math.min(k,cart.length-1)];
  if(b.dataset.act==='inc')l.q=Math.min(l.q+1,20);
  else if(b.dataset.act==='dec')l.q=Math.max(1,l.q-1);
  else{cart.splice(k,1);refocus=null}
  save();renderCart();
});
$('#clear').addEventListener('click',()=>{cart=[];save();renderCart()});
$$('input[name="ent"]').forEach(r=>r.addEventListener('change',()=>{
  $('#endFld').hidden=document.querySelector('input[name="ent"]:checked').value!=='entrega';updateMsg();
}));
['#nome','#end','#obs'].forEach(s=>$(s).addEventListener('input',()=>{
  $(s).removeAttribute('aria-invalid');if(s==='#nome')$('#errNome').textContent='';if(s==='#end')$('#errEnd').textContent='';updateMsg();
}));
$('#send').addEventListener('click',e=>{
  if(!cart.length){e.preventDefault();return}
  const ent=document.querySelector('input[name="ent"]:checked').value;
  let bad=null;
  if(!$('#nome').value.trim()){$('#nome').setAttribute('aria-invalid','true');$('#errNome').textContent='Informe seu nome para o atendimento te chamar.';bad=$('#nome')}
  if(ent==='entrega'&&!$('#end').value.trim()){$('#end').setAttribute('aria-invalid','true');$('#errEnd').textContent='Informe o endereço para calcular o frete.';bad=bad||$('#end')}
  if(bad){e.preventDefault();bad.scrollIntoView({block:'center',behavior:RM.matches?'auto':'smooth'});bad.focus({preventScroll:true})}
});
$('#copy').addEventListener('click',async()=>{
  const b=$('#copy'),t=buildMsg();
  try{await navigator.clipboard.writeText(t);b.textContent='Mensagem copiada'}
  catch(err){const r=document.createRange();r.selectNodeContents($('#msgText'));const s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Selecione e copie'}
  setTimeout(()=>{b.textContent='Copiar mensagem'},1800);
});
$('#bagBtn').addEventListener('click',e=>cartSheet.open(e.currentTarget));
$('#bagbar').addEventListener('click',e=>cartSheet.open(e.currentTarget));

/* ===== Aviso ===== */
let toastTimer=0,toastHideTimer=0;
function dismissToast(done){
  const t=$('#toast');t.classList.remove('on');clearTimeout(toastHideTimer);
  toastHideTimer=setTimeout(()=>{if(!t.classList.contains('on'))t.hidden=true;if(done)done()},440);
}
function toast(msg,action=true){
  const t=$('#toast');$('#toastT').textContent=msg;$('#toastB').hidden=!action;
  clearTimeout(toastTimer);clearTimeout(toastHideTimer);
  if(t.hidden)t.hidden=false;
  requestAnimationFrame(()=>t.classList.add('on'));
  toastTimer=setTimeout(()=>dismissToast(),3200);
}
$('#toastB').addEventListener('click',()=>dismissToast(()=>cartSheet.open($('#bagBtn'))));

/* ===== Cliques gerais ===== */
function go(sel){const el=$(sel);if(el)el.scrollIntoView({behavior:RM.matches?'auto':'smooth',block:'start'})}
document.addEventListener('click',e=>{
  const fav=e.target.closest('[data-fav]');
  if(fav){
    const id=fav.dataset.fav;favs.has(id)?favs.delete(id):favs.add(id);store.set('trama-fav',[...favs]);
    $$(`[data-fav="${id}"]`).forEach(b=>b.setAttribute('aria-pressed',favs.has(id)));
    if(G&&!RM.matches&&favs.has(id))G.fromTo(fav.firstElementChild,{scale:.6},{scale:1.12,duration:.6,ease:'elastic.out(1,.4)'});
    return;
  }
  const o=e.target.closest('[data-open]');
  if(o){openProduct(o.dataset.open,o);return}
  const ch=e.target.closest('[data-chip]');
  if(ch){cat=ch.dataset.chip;catalog(true);return}
  const g=e.target.closest('[data-go]');
  if(g){
    if(g.dataset.cat){cat=g.dataset.cat;catalog(true)}
    if(g.dataset.sort){sort=g.dataset.sort;$('#sort').value=sort;catalog(true)}
    go(g.dataset.go);
  }
});
$('#sort').addEventListener('change',e=>{sort=e.target.value;catalog(true)});

/* ===== Animações de entrada e rolagem ===== */
function setupMotion(){
  if(!G||RM.matches)return;
  // revelar ao rolar: só o que está abaixo da primeira tela começa escondido
  const targets=$$('.rv,.sec-h,.tile,.ed-in,.foot-i').filter(el=>!el.closest('#cgrid')&&!el.closest('#flashC'));
  const hide=targets.filter(el=>el.getBoundingClientRect().top>innerHeight*.98);
  hide.forEach(el=>el.classList.add('rvh'));
  try{
    const io=new IntersectionObserver(es=>{
      const vis=es.filter(x=>x.isIntersecting);
      vis.forEach((x,i)=>{io.unobserve(x.target);G.to(x.target,{y:0,opacity:1,duration:.85,delay:i*.07,ease:'power3.out',onComplete:()=>{x.target.classList.remove('rvh');G.set(x.target,{clearProps:'transform,opacity'})}})});
    },{rootMargin:'0px 0px -8% 0px',threshold:.05});
    hide.forEach(el=>io.observe(el));
  }catch(err){hide.forEach(el=>el.classList.remove('rvh'))}
  // paralaxe do banner
  if(window.ScrollTrigger){
    G.registerPlugin(window.ScrollTrigger);
    G.fromTo('#edArt',{yPercent:12},{yPercent:-10,ease:'none',scrollTrigger:{trigger:'#ed',start:'top bottom',end:'bottom top',scrub:.6}});
  }
}

/* ===== Início ===== */
document.title='Loja '+LOJA.nome;
$('#logo').innerHTML=window.__TRAMA_DATA__.LOJA.logo?'<img src="'+window.__TRAMA_DATA__.LOJA.logo+'" alt="'+LOJA.nome+'">':LOJA.nome;
const footLogo=$('#footLogo');if(LOJA.logo){footLogo.src=LOJA.logo;footLogo.alt=LOJA.nome;footLogo.hidden=false;}
const tc=window.__TRAMA_DATA__;$('.foot-s').textContent=[tc.settings.address,tc.settings.hours,tc.settings.exchange,tc.settings.shipping].filter(Boolean).join(' · ')||'Preços em reais (R$). Estoque confirmado na conversa.';
if(!tc.BAG_ENABLED){$('#bagBtn').hidden=true;$('#bagbar').hidden=true;}
$$('input[name="ent"]').forEach(r=>{const label=r.closest('label');if(label)label.hidden=r.value==='retirada'?!tc.settings.acceptsPickup:!tc.settings.acceptsDelivery;});
if(tc.links.length){const list=document.createElement('div');list.className='foot-links';tc.links.forEach(x=>{const a=document.createElement('a');a.href=x.url;a.textContent=x.label;a.target='_blank';a.rel='noopener noreferrer';list.append(a)});$('.foot-g').append(list);}
buildStatic();catalog(false);buildHero();renderCart();
if(!matchMedia('(min-width:900px)').matches)embla($('#catE'),{dragFree:true,align:'start',containScroll:'trimSnaps'});
embla($('#flashE'),{dragFree:true,align:'start',containScroll:'trimSnaps'});
cdTick();setInterval(cdTick,1000);
(()=>{ // aviso do topo: uma frase por vez, troca suave
  let k=0;const el=$('#annT');
  if(RM.matches||AVISOS.length<2)return;
  setInterval(()=>{
    el.classList.add('out');
    setTimeout(()=>{k=(k+1)%AVISOS.length;el.textContent=AVISOS[k];el.style.transition='none';el.style.transform='translateY(8px)';el.offsetWidth;el.style.transition='';el.style.transform='';el.classList.remove('out')},360);
  },3800);
})();
setupMotion();
if(window.__TRAMA_DATA__.COUPONS_ENABLED){
  $('#sum').insertAdjacentHTML('afterend','<div class="fld" id="storeCoupon"><label for="couponCode">Cupom de desconto</label><div style="display:flex;gap:8px"><input class="inp" id="couponCode" maxlength="24" placeholder="Digite seu cupom"><button class="btn-line" id="couponApply" type="button">Aplicar</button></div><p class="err" id="couponError" role="status"></p></div>');
  let couponRequest=0,checkedSubtotal=-1;const askCoupon=()=>{const code=$('#couponCode').value.trim().toUpperCase();if(!code)return $('#couponError').textContent='Digite um cupom.';const requestId=++couponRequest,subtotalCents=Math.round(subtotal()*100);checkedSubtotal=subtotalCents;$('#couponError').textContent='Verificando…';parent.postMessage({type:'validate-coupon',requestId,code,subtotalCents},'*')};
  $('#couponApply').addEventListener('click',()=>{if(window.__TRAMA_COUPON){window.__TRAMA_COUPON=null;$('#couponCode').disabled=false;$('#couponCode').value='';$('#couponApply').textContent='Aplicar';$('#couponError').textContent='';renderCart()}else askCoupon()});
  $('#couponCode').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();askCoupon()}});
  window.addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='coupon-result'||e.data.requestId!==couponRequest)return;const result=e.data.result;if(result?.valid){window.__TRAMA_COUPON={code:result.code,percent:result.percent};$('#couponCode').value=result.code;$('#couponCode').disabled=true;$('#couponApply').textContent='Remover';$('#couponError').textContent='Cupom aplicado.'}else{window.__TRAMA_COUPON=null;$('#couponCode').disabled=false;$('#couponApply').textContent='Aplicar';$('#couponError').textContent='Cupom inválido ou não aplicável.'}renderCart()});
  let couponTimer=0;new MutationObserver(()=>{const subtotalCents=Math.round(subtotal()*100);if(window.__TRAMA_COUPON&&subtotalCents!==checkedSubtotal){clearTimeout(couponTimer);couponTimer=setTimeout(()=>{checkedSubtotal=subtotalCents;couponRequest++;parent.postMessage({type:'validate-coupon',requestId:couponRequest,code:window.__TRAMA_COUPON.code,subtotalCents},'*')},120)} }).observe($('#lines'),{childList:true});
}
if(window.__TRAMA_DATA__.FEEDBACK_ENABLED){
  const box=document.createElement('section');box.className='fld';box.innerHTML='<b>Como foi sua experiência?</b><div id="fbStars" class="row" role="group" aria-label="Avaliação">'+[1,2,3,4,5].map(n=>'<button type="button" class="btn-line" data-rating="'+n+'" aria-label="'+n+' estrelas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/></svg></button>').join('')+'</div><textarea class="inp" id="fbComment" maxlength="1000" rows="2" placeholder="Comentário (opcional)"></textarea><input class="inp" id="fbContact" maxlength="160" placeholder="Contato (opcional)"><button class="btn-line" id="fbSend" type="button">Enviar avaliação</button><p class="err" id="fbMessage" role="status"></p>';
  $('.foot-g').append(box);let rating=0,feedbackRequest=0;$('#fbStars').addEventListener('click',e=>{const b=e.target.closest('[data-rating]');if(!b)return;rating=Number(b.dataset.rating);$$('#fbStars [data-rating]').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.rating)===rating)))});
  $('#fbSend').addEventListener('click',()=>{if(!rating){$('#fbMessage').textContent='Escolha uma nota de 1 a 5.';return}feedbackRequest++;$('#fbMessage').textContent='Enviando…';parent.postMessage({type:'submit-feedback',requestId:feedbackRequest,rating,comment:$('#fbComment').value,contact:$('#fbContact').value},'*')});
  window.addEventListener('message',e=>{if(e.source!==parent||e.data?.type!=='feedback-result'||e.data.requestId!==feedbackRequest)return;$('#fbMessage').textContent=e.data.ok?'Obrigado pelo seu feedback!':'Não foi possível enviar agora.';if(e.data.ok)$('#fbSend').disabled=true});
}
if(window.__TRAMA_DATA__.ACCESS_TARGET==='catalog')document.querySelector('#catalogo')?.scrollIntoView();
if(window.__TRAMA_DATA__.ACCESS_TARGET==='promo')document.querySelector('#ofertas')?.scrollIntoView();
