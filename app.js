'use strict';
const $=i=>document.getElementById(i);
function h(t,p,...k){const e=document.createElement(t);for(const[a,v]of Object.entries(p||{})){if(a.startsWith('on'))e.addEventListener(a.slice(2),v);else if(a==='class')e.className=v;else if(a==='style')e.style.cssText=v;else if(v!==false&&v!=null)e.setAttribute(a,v)}for(const c of k.flat())if(c!=null&&c!==false)e.append(c instanceof Node?c:String(c));return e}
const sv=(t,a,x)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const k in a)e.setAttribute(k,a[k]);if(x!=null)e.textContent=x;return e};
const ic=n=>h('i',{class:'ti ti-'+n});
const eur=n=>(n<0?'−':'')+Math.abs(Math.round(n))+' €';
const sg=n=>(n<0?'−':'+')+Math.abs(Math.round(n))+' €';
const S={flt:'all',af:'all',gm:'cum',fv:'ads',set:{},me:null,plans:null,bill:'m',next:0,blocked:false,push:false,sel:0,add:false,promo:false,gid:''};
const LB=['Historique du vendeur','Note du vendeur','Prix vs marché','Photos','Description','Paiement et envoi'];
const lvl=s=>s>=75?['Fiable','ok','shield-check']:s>=40?['À vérifier','wn','shield-half']:['Risque d’arnaque','dg','alert-triangle'];
const ago=t=>{const s=Math.max(0,Date.now()/1000-t);return s<90?'à l’instant':s<3600?Math.round(s/60)+' min':s<86400?Math.round(s/3600)+' h':Math.round(s/86400)+' j'};
const dd=t=>{const d=new Date(t*1000);return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')};
const MN=['Janv','Févr','Mars','Avr','Mai','Juin','Juil','Août','Sept','Oct','Nov','Déc'];
const pill=(txt,k)=>h('span',{class:'pill b-'+k+' t-'+k},txt);
const fmt=n=>n===0?'0':n.toFixed(2).replace('.',',');

let tt;function toast(m){const t=$('ts');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2600)}
let bt;function banner(i,t,x,c){$('bic').className='ti ti-'+i;$('bti').textContent=t;$('bt').textContent=x;$('bhd').className='t-'+c;const b=$('ban');b.classList.add('show');clearTimeout(bt);bt=setTimeout(()=>b.classList.remove('show'),3800)}
function openOv(id){const e=$(id);clearTimeout(e._t);e.classList.remove('out','on');void e.offsetWidth;e.classList.add('on')}
function closeOv(id,ms=300){const e=$(id);if(!e.classList.contains('on'))return;e.classList.add('out');e._t=setTimeout(()=>e.classList.remove('on','out'),ms)}
async function api(path,method='GET',body){
  const r=await fetch('/api'+path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const d=await r.json().catch(()=>({}));
  if(r.status===401&&!['/login','/signup','/login/google'].includes(path)){showLogin();throw new Error('Non connecté')}
  if(r.status===402){toast(d.detail||'Limite de ton offre atteinte');openPlans();throw new Error(d.detail||'Limite atteinte')}
  if(!r.ok)throw new Error(d.detail||'Erreur '+r.status);
  return d;
}
const tgl=(on,fn)=>h('div',{class:'tg'+(on?' on':''),onclick(e){const t=e.currentTarget;t.classList.toggle('on');fn(t.classList.contains('on'))}},h('i'));
async function putSet(o){try{const v={};for(const[k,x]of Object.entries(o))v[k]=String(x);S.set=await api('/settings','PUT',{values:v})}catch(e){toast(e.message)}}

/* ---------- Connexion ---------- */
let lmode='login',gDone=false;
function showLogin(){openOv('login');initGoogle()}
function initGoogle(){
  if(gDone||!S.gid)return;
  if(!(window.google&&google.accounts))return setTimeout(initGoogle,400);
  gDone=true;
  google.accounts.id.initialize({client_id:S.gid,callback:async r=>{try{await api('/login/google','POST',{credential:r.credential});boot()}catch(e){$('le').textContent=e.message}}});
  google.accounts.id.renderButton($('gbtn'),{theme:'outline',size:'large',width:260,text:'continue_with',locale:'fr'});
}
async function pub(){try{S.gid=(await (await fetch('/api/public')).json()).google_client_id||'';$('gwrap').style.display=S.gid?'':'none';initGoogle()}catch(e){}}
$('lt').onclick=e=>{const m=e.target.dataset.l;if(!m)return;lmode=m;[...$('lt').children].forEach(x=>x.classList.toggle('on',x===e.target));$('nm').style.display=m==='signup'?'':'none';$('lgo').textContent=m==='signup'?'Créer mon compte':'Se connecter';$('le').textContent=''};
$('lgo').onclick=async()=>{try{await api(lmode==='signup'?'/signup':'/login','POST',{email:$('em').value,password:$('pw').value,name:$('nm').value});$('pw').value='';$('le').textContent='';boot()}catch(e){$('le').textContent=e.message}};
$('pw').addEventListener('keydown',e=>{if(e.key==='Enter')$('lgo').click()});

/* ---------- Offres ---------- */
async function openPlans(){
  if(!S.plans){try{S.plans=await api('/plans')}catch(e){return}}
  renderPlans();openOv('plans');
}
function renderPlans(){
  const b=$('pb');b.replaceChildren();
  b.append(h('div',{class:'seg'},...[['m','Mensuel'],['y','Annuel −20 %']].map(([k,l])=>h('div',{class:S.bill===k?'on':'',onclick:()=>{S.bill=k;renderPlans()}},l))));
  S.plans.forEach((p,i)=>{
    const cur=S.me&&S.me.plan===p.id,price=S.bill==='y'?p.y:p.m;
    b.append(h('div',{class:'pcard rise'+(p.popular&&!cur?' pop':'')+(cur?' cur':''),style:'animation-delay:'+i*.07+'s'},
      h('div',{class:'row',style:'justify-content:space-between'},h('b',{style:'font-size:16px'},p.name),cur?pill('Offre actuelle','ok'):p.popular?pill('Populaire','ac'):null),
      h('div',{class:'sub'},p.tag),
      h('div',{style:'margin:8px 0 2px;font-size:26px;font-weight:500'},fmt(price)+' €',h('span',{class:'sub',style:'font-size:13px;font-weight:400'},p.m?' /mois':'')),
      h('div',{class:'sub',style:'margin-bottom:10px'},!p.m?'Gratuit pour toujours':S.bill==='y'?'Facturé '+fmt(p.y*12)+' €/an (au lieu de '+fmt(p.m*12)+' €)':'Sans engagement'),
      h('button',{class:'btn'+(p.popular&&!cur?' pri':''),style:'margin-top:0',disabled:cur||null,onclick:()=>choose(p)},cur?'Offre actuelle':p.id==='free'?'Revenir au gratuit':'Passer en '+p.name),
      h('ul',{class:'ft'},p.features.map(([t,on])=>h('li',{class:on?'on':'off'},ic(on?'check':'minus'),h('span',null,t))))));
  });
}
async function choose(p){
  try{
    const r=(S.me.plan!=='free'||p.id==='free')?await api('/billing/portal','POST'):await api('/billing/checkout','POST',{plan:p.id,period:S.bill});
    location.href=r.url;
  }catch(e){toast(e.message)}
}
$('pback').onclick=()=>closeOv('plans');
const PROMOS=[['Passe en Pro','Scan toutes les 60 s, baisse de prix illimitée et export CSV.'],['Ne rate plus aucune affaire','Starter : Telegram et graphique de prix dès 4,99 €/mois.'],['Vends mieux avec Elite','Recherches illimitées et scan toutes les 30 s.']];
let promoIdx=0;
function schedulePromo(){
  if(!S.me||!['free','starter'].includes(S.me.plan))return;
  if(Date.now()-(+localStorage.getItem('promoAt')||0)<6*3600e3)return;
  setTimeout(()=>{S.promo=true;if(cur===0&&S.flt!=='fav')loadDeals()},9000);
}
function promoCard(){
  const p=PROMOS[promoIdx%PROMOS.length];
  return h('div',{class:'cd promo rise'},pill('Offre','ac'),h('div',{class:'t13',style:'margin-top:4px'},p[0]),h('div',{class:'sub',style:'margin:2px 0 8px;color:inherit'},p[1]),
    h('button',{class:'pri',style:'height:30px;font-size:12px',onclick:openPlans},'Voir les offres'),
    h('div',{class:'x','aria-label':'Fermer',onclick:()=>{S.promo=false;promoIdx++;localStorage.setItem('promoAt',Date.now());loadDeals();toast('Offre masquée')}},ic('x')));
}

/* ---------- Accueil ---------- */
function dealCard(x){
  const sc=x.score||0,lv=lvl(sc),risky=sc<40;
  const pk=risky?['Risque','dg']:x.kind==='drop'?['Baisse −'+Math.round((x.old_price-x.price)/x.old_price*100)+' %','wn']:x.kind==='top'?['Top','ok']:['Bonne','ac'];
  const heart=h('button',{class:'rb'+(x.fav?' on':''),'aria-label':'Favori',onclick:async e=>{e.stopPropagation();try{const r=await api('/deals/'+x.id+'/fav','PATCH',{fav:!x.fav});x.fav=!x.fav;if(S.flt==='fav'&&!x.fav)return loadDeals();heart.classList.toggle('on',x.fav);heart.firstChild.className='ti ti-heart'+(x.fav?'-filled':'');toast(x.fav?'Ajouté aux favoris':'Retiré des favoris')}catch(er){}}},ic(x.fav?'heart-filled':'heart'));
  const img=x.photos&&x.photos[0]?h('img',{class:'im',src:x.photos[0],loading:'lazy',referrerpolicy:'no-referrer',alt:''}):h('div',{class:'im'},ic('shirt'));
  const price=x.kind==='drop'?[h('s',{class:'sub'},Math.round(x.old_price)+' €'),' → '+Math.round(x.price)+' € · ']:[Math.round(x.price)+' € → ~'+Math.round(x.est||x.price)+' € · '];
  const c=h('div',{class:'cd rise',style:'cursor:pointer',onclick:()=>openArt(x.id)},
    h('div',{class:'row'},img,h('div',{class:'fx'},h('div',{class:'t13'},x.title),
      h('div',{class:'row',style:'gap:6px;margin-top:2px;flex-wrap:wrap'},pill(pk[0],pk[1]),h('span',{class:'sub t-'+lv[1],style:'display:inline-flex;align-items:center;gap:2px'},ic(lv[2]),sc),h('span',{class:'sub'},ago(x.first_seen))),
      h('div',{style:'font-size:12px;margin-top:3px'},price,h('span',{class:risky?'sub':'ok',style:risky?'text-decoration:line-through':''},sg(x.margin||0)))),heart));
  if(risky)c.style.borderColor='var(--dg)';
  if(S.flt==='fav'){const dlt=x.price-(x.saved||x.price);
    c.append(h('div',{class:'row',style:'justify-content:space-between;font-size:12px;padding-top:8px;margin-top:8px;border-top:.5px solid var(--bd)'},
      h('span',{class:dlt<0?'ok':dlt>0?'t-dg':'sub'},dlt===0?'Prix stable':sg(dlt)+' depuis l’ajout'),
      h('div',{class:'row',onclick:e=>e.stopPropagation()},h('span',{class:'sub'},'Alerte baisse'),tgl(!!x.favalert,async on=>{try{await api('/deals/'+x.id+'/alert','PATCH',{alert:on})}catch(e){loadDeals()}}))));}
  return c;
}
async function loadDeals(){
  const box=$('dl'),fav=S.flt==='fav';let d;
  try{d=fav&&S.fv==='sel'?await api('/sellers'):await api('/deals?f='+S.flt)}catch(e){return}
  box.replaceChildren();
  if(fav)box.append(h('div',{class:'seg'},...[['ads','Annonces'],['sel','Vendeurs']].map(([k,l])=>h('div',{class:S.fv===k?'on':'',onclick:()=>{S.fv=k;loadDeals()}},l))));
  if(fav&&S.fv==='sel'){
    if(!d.length)box.append(h('p',{class:'sub pad'},'Aucun vendeur suivi. Touche « Suivre » sur la page d’une annonce.'));
    d.forEach(x=>box.append(h('div',{class:'cd rise'},h('div',{class:'row'},h('div',{class:'im av'},(x.seller||'?')[0].toUpperCase()),h('div',{class:'fx'},h('b',{class:'t13'},x.seller||'Vendeur'),h('div',{class:'sub'},x.reviews?'★ '+Number(x.rating).toFixed(1)+' · '+x.reviews+' avis':'Aucun avis'))),
      h('div',{class:'row',style:'justify-content:space-between;font-size:12px;padding-top:8px;margin-top:8px;border-top:.5px solid var(--bd)'},h('span',null,'Alerte nouvelles annonces'),tgl(!!x.alert,on=>api('/sellers/'+x.seller_id+'/alert','PATCH',{alert:on}))),
      h('button',{class:'btn',onclick:async()=>{await api('/sellers/'+x.seller_id+'/follow','POST',{follow:false});loadDeals();toast('Vendeur non suivi')}},'Ne plus suivre'))));
    return;
  }
  if(!d.length){box.append(h('p',{class:'sub pad'},fav?'Aucune annonce en favori. Touche un cœur sur une annonce.':'Aucune bonne affaire pour l’instant. Le scan tourne : elles apparaîtront ici.'));return}
  d.forEach((x,i)=>{const c=dealCard(x);c.style.animationDelay=Math.min(i,8)*.05+'s';box.append(c);if(i===1&&S.promo&&!fav)box.append(promoCard())});
  if(d.length===1&&S.promo&&!fav)box.append(promoCard());
}
$('flt').addEventListener('click',e=>{const t=e.target.closest('[data-f]');if(!t)return;S.flt=t.dataset.f;[...$('flt').children].forEach(x=>x.classList.toggle('on',x===t));loadDeals()});

/* ---------- Page annonce ---------- */
function hist(d){
  const pts=d.history.length?d.history:[{price:d.price,ts:Date.now()/1000}];
  const W=300,H=130,L=16,R=16,T=22,B=22,pw=W-L-R,ph=H-T-B,ps=pts.map(p=>p.price),est=d.est||Math.max(...ps);
  const lo=Math.min(...ps)*.85,hi=Math.max(...ps,est)*1.05,Y=v=>T+ph-(v-lo)/(hi-lo)*ph,n=pts.length,X=i=>L+(n>1?i/(n-1):.5)*pw;
  const svg=sv('svg',{viewBox:`0 0 ${W} ${H}`,width:'100%',role:'img','aria-label':'Évolution du prix'});
  if(d.est)svg.append(sv('line',{x1:L,y1:Y(est),x2:W-R,y2:Y(est),stroke:'var(--ok)','stroke-dasharray':'4 3'}),sv('text',{x:W-R,y:Y(est)-4,'text-anchor':'end','font-size':11,fill:'var(--ok)'},'Revente ~'+Math.round(est)+' €'));
  svg.append(sv('polyline',{points:pts.map((p,i)=>X(i)+','+Y(p.price)).join(' '),fill:'none',stroke:'var(--ac)','stroke-width':2}));
  pts.forEach((p,i)=>svg.append(sv('circle',{cx:X(i),cy:Y(p.price),r:4,fill:'var(--ac)'}),sv('text',{x:X(i),y:Y(p.price)-9,'text-anchor':'middle','font-size':11,'font-weight':500,fill:'var(--tx)'},Math.round(p.price)+' €'),sv('text',{x:X(i),y:H-6,'text-anchor':'middle','font-size':11,fill:'var(--tx2)'},dd(p.ts))));
  return svg;
}
async function openArt(id){
  let d;try{d=await api('/deals/'+id)}catch(e){return}
  const b=$('artb');b.replaceChildren();
  const sc=d.score||0,lv=lvl(sc),ph=d.photos||[];
  const car=h('div',{class:'car'},ph.length?ph.map(u=>h('img',{src:u,loading:'lazy',referrerpolicy:'no-referrer',alt:''})):h('div',{class:'nop'},ic('photo-off'),'Pas de photo'));
  const cnt=h('span',{class:'pill cnt b-n'},ph.length?'1/'+ph.length:'');
  car.addEventListener('scroll',()=>{cnt.textContent=(Math.round(car.scrollLeft/car.clientWidth)+1)+'/'+ph.length});
  const heart=h('button',{class:'rb'+(d.fav?' on':''),'aria-label':'Favori',onclick:async()=>{try{await api('/deals/'+d.id+'/fav','PATCH',{fav:!d.fav});d.fav=!d.fav;heart.classList.toggle('on',d.fav);heart.firstChild.className='ti ti-heart'+(d.fav?'-filled':'')}catch(e){}}},ic(d.fav?'heart-filled':'heart'));
  b.append(h('div',{class:'pw'},car,cnt,heart));
  if(sc<40)b.append(h('div',{class:'cd b-dg t-dg row',style:'align-items:flex-start'},ic('alert-triangle'),h('div',null,h('b',{class:'t13'},'Risque d’arnaque élevé'),h('div',{class:'sub t-dg'},'Ne paie jamais en dehors de Vinted et ne passe pas par WhatsApp. On te déconseille cet achat.'))));
  b.append(h('div',{style:'font-size:16px;font-weight:500'},d.title),
    h('div',{class:'row',style:'gap:8px;margin:2px 0 6px'},h('span',{style:'font-size:22px;font-weight:500'},Math.round(d.price)+' €'),d.old_price?h('s',{class:'sub'},Math.round(d.old_price)+' €'):null,sc>=40&&d.margin!=null?h('span',{class:'ok'},'marge '+sg(d.margin)):null),
    h('div',{class:'row',style:'gap:5px;flex-wrap:wrap;margin-bottom:10px'},[d.brand,d.size&&'Taille '+d.size,d.cond,'Vu '+ago(d.first_seen)].filter(Boolean).map(x=>h('span',{class:'chip'},x))));
  const rc=h('div',{class:'cd'},h('div',{class:'row',style:'margin-bottom:8px'},h('div',{class:'im b-'+lv[1]+' t-'+lv[1],style:'width:40px;height:40px;font-size:22px'},ic(lv[2])),h('div',{class:'fx'},h('b',{class:'t13'},'Fiabilité de l’annonce'),h('div',{class:'sub t-'+lv[1]},lv[0])),h('b',{class:'t-'+lv[1],style:'font-size:24px'},sc)),
    h('div',{style:'height:6px;background:var(--sec);border-radius:3px;margin-bottom:8px'},h('div',{style:`height:6px;border-radius:3px;width:${sc}%;background:var(--${lv[1]})`})));
  (d.checks||[]).forEach((c,i)=>rc.append(h('div',{class:'chk'},h('i',{class:'ti ti-'+(c[0]==='ok'?'circle-check':c[0]==='warn'?'alert-circle':'circle-x')+' t-'+(c[0]==='ok'?'ok':c[0]==='warn'?'wn':'dg')}),h('div',null,h('b',null,LB[i]),h('div',{class:'sub'},c[1])))));
  b.append(rc);
  if(d.descr)b.append(h('div',{class:'cd'},h('b',{class:'t13'},'Description'),h('div',{class:'sub',style:'font-size:13px;line-height:1.5;margin-top:4px'},d.descr)));
  if(d.chart_ok){const df=d.history.length>1?d.history[d.history.length-1].price-d.history[0].price:0;
    b.append(h('div',{class:'cd'},h('div',{class:'row',style:'justify-content:space-between'},h('b',{class:'t13'},'Évolution du prix'),pill(df===0?'Stable':sg(df)+' depuis la 1re vue',df<0?'ok':df>0?'dg':'n')),hist(d)))}
  else b.append(h('div',{class:'cd row'},ic('lock'),h('div',{class:'fx'},h('b',{class:'t13'},'Graphique de prix'),h('div',{class:'sub'},'Disponible à partir de l’offre Starter.')),h('button',{onclick:openPlans},'Voir')));
  const fb=h('button',{style:'white-space:nowrap'});
  const paint=f=>{fb.replaceChildren(ic(f?'user-check':'user-plus'),f?' Suivi':' Suivre');fb.className=f?'b-ok t-ok':''};paint(d.seller_followed);
  fb.onclick=async()=>{if(!d.seller_id)return toast('Vendeur inconnu');try{await api('/sellers/'+d.seller_id+'/follow','POST',{follow:!d.seller_followed,seller:d.seller});d.seller_followed=!d.seller_followed;paint(d.seller_followed);toast(d.seller_followed?'Vendeur suivi : tu seras alerté de ses nouvelles annonces':'Vendeur non suivi')}catch(e){}};
  b.append(h('div',{class:'cd row'},h('div',{class:'im av'},(d.seller||'?')[0].toUpperCase()),h('div',{class:'fx'},h('b',{class:'t13'},d.seller||'Vendeur'),h('div',{class:'sub'},d.reviews?'★ '+Number(d.rating).toFixed(1)+' · '+d.reviews+' avis':'Aucun avis')),fb));
  if(sc>=40&&d.margin!=null)b.append(h('div',{class:'cd'},h('b',{class:'t13'},'Calcul de la marge'),
    ...[['Prix de l’annonce',Math.round(d.price)+' €'],['Revente estimée','~'+Math.round(d.est)+' €'],['Frais estimés',eur(d.est-d.price-d.margin)]].map(a=>h('div',{class:'mr'},h('span',null,a[0]),h('span',null,a[1]))),
    h('div',{class:'mr',style:'font-weight:500;border-top:.5px solid var(--bd);margin-top:4px;padding-top:6px'},h('span',null,'Marge'),h('span',{class:'ok'},sg(d.margin)))));
  b.append(h('a',{class:'btn pri',href:d.url,target:'_blank',rel:'noopener'},'Ouvrir sur Vinted ',ic('external-link')));
  [...b.children].forEach((c,i)=>{c.style.animation='up .5s cubic-bezier(.22,1,.36,1) both';c.style.animationDelay=(.1+Math.min(i,7)*.05)+'s'});
  b.scrollTop=0;openOv('art');
}
$('aback').onclick=()=>closeOv('art');

/* ---------- Recherches ---------- */
async function loadSearches(){
  let r;try{r=await api('/searches')}catch(e){return}
  const lim=S.me.limits.searches;$('slim').textContent=r.length+(lim==null?'':' / '+lim)+' recherches · offre '+S.me.plan_name;
  const box=$('srl');box.replaceChildren();
  r.forEach((x,i)=>box.append(h('div',{class:'cd row rise',style:'animation-delay:'+Math.min(i,8)*.05+'s'},h('div',{class:'fx'},h('b',{class:'t13'},x.query),h('div',{class:'sub'},x.max_price?'max '+Math.round(x.max_price)+' €':'sans prix max')),
    tgl(!!x.active,on=>api('/searches/'+x.id,'PATCH',{active:on})),h('button',{class:'ib','aria-label':'Supprimer',onclick:async()=>{await api('/searches/'+x.id,'DELETE');loadSearches()}},ic('trash')))));
  if(!r.length)box.append(h('p',{class:'sub pad'},'Aucune recherche. Ajoutes-en une ci-dessous.'));
}
$('add').onclick=async()=>{const q=$('ns').value.trim(),p=parseFloat($('np').value);if(!q)return toast('Saisis un mot-clé d’abord');try{await api('/searches','POST',{query:q,max_price:isNaN(p)?null:p});$('ns').value='';$('np').value='';loadSearches();toast('Recherche ajoutée')}catch(e){}};

/* ---------- Achats ---------- */
async function loadItems(){
  let items;try{items=await api('/items')}catch(e){return}
  const box=$('ac');box.replaceChildren();
  const stale=items.filter(x=>x.stale),gain=items.filter(x=>x.status==='sold').reduce((a,x)=>a+x.profit,0),stock=items.filter(x=>x.status!=='sold').reduce((a,x)=>a+x.buy,0);
  const bb=$('bga');bb.textContent=stale.length;bb.style.display=stale.length?'flex':'none';
  if(stale.length)box.append(h('div',{class:'cd b-wn t-wn row',style:'align-items:flex-start'},ic('clock-exclamation'),h('div',null,h('b',{class:'t13'},stale.length+' article'+(stale.length>1?'s':'')+' en ligne depuis plus de '+S.set.stale_days+' jours'),h('div',{class:'sub t-wn'},'Déjà vendu ? Marque-le vendu. Sinon, une baisse de prix est conseillée.'))));
  box.append(h('div',{class:'row',style:'margin-bottom:10px'},h('div',{class:'mm'},h('p',{class:'sub'},'Bénéfice réalisé'),h('p',{class:'ok',style:'font-size:18px'},sg(gain))),h('div',{class:'mm'},h('p',{class:'sub'},'Argent en stock'),h('p',{style:'font-size:18px;font-weight:500'},eur(stock)))));
  box.append(h('button',{class:'btn',style:'margin:0 0 10px',onclick:()=>{S.add=!S.add;loadItems()}},ic('plus'),' Ajouter un achat'));
  if(S.add)box.append(h('div',{class:'cd'},h('input',{id:'xt',placeholder:'Article (ex : Nike Tech Fleece M)'}),h('input',{id:'xs',placeholder:'Taille / état'}),h('input',{id:'xb',type:'number',inputmode:'decimal',placeholder:'Prix d’achat en €'}),h('input',{id:'xa',type:'number',inputmode:'decimal',placeholder:'Prix affiché en €'}),h('div',{class:'err',id:'xe'}),
    h('button',{class:'btn pri',onclick:async()=>{const t=$('xt').value.trim(),b2=parseFloat($('xb').value),a=parseFloat($('xa').value);if(!t||isNaN(b2)){$('xe').textContent='Article et prix d’achat obligatoires';return}try{await api('/items','POST',{title:t,size:$('xs').value,buy:b2,ask:isNaN(a)?null:a});S.add=false;loadItems();toast('Achat ajouté')}catch(e){}}},'Enregistrer')));
  const chips=h('div',{class:'chips'});[['all','Tous'],['sold','Vendus'],['listed','En vente'],['stale','Invendus']].forEach(([k,l])=>chips.append(h('span',{class:'f'+(S.af===k?' on':''),onclick:()=>{S.af=k;loadItems()}},l)));box.append(chips);
  items.filter(x=>S.af==='all'||(S.af==='sold'&&x.status==='sold')||(S.af==='listed'&&x.status==='listed'&&!x.stale)||(S.af==='stale'&&x.stale)).forEach((x,i)=>{
    const st=x.status==='sold'?['Vendu','ok']:x.stale?['Invendu','wn']:['En vente','ac'];
    const c=h('div',{class:'cd rise'},h('div',{class:'row'},h('div',{class:'im',style:'width:56px;height:56px;font-size:26px'},ic('shirt')),h('div',{class:'fx'},h('b',{style:'font-size:14px'},x.title),h('div',null,pill(st[0],st[1]))),h('button',{class:'ib','aria-label':'Supprimer',onclick:async()=>{if(confirm('Supprimer cet article ?')){await api('/items/'+x.id,'DELETE');loadItems()}}},ic('trash'))),
      h('div',{class:'cols'},...(x.status==='sold'?[['Acheté',x.buy+' €'],['Vendu',x.sell+' €'],['Bénéfice',sg(x.profit),'ok']]:[['Acheté',x.buy+' €'],['Prix affiché',(x.ask||'—')+' €'],['Bénéfice visé',x.ask?'~'+sg(x.ask-x.buy-4):'—']]).map(a=>h('div',null,h('p',{class:'sub'},a[0]),h('p',{class:a[2]||'',style:'font-size:15px;font-weight:500'},a[1])))),
      h('div',{class:'row',style:'gap:5px;flex-wrap:wrap'},x.size&&h('span',{class:'chip'},x.size),h('span',{class:'chip'},x.status==='sold'?'Vendu en '+x.days+' j':x.days===0?'Prix modifié aujourd’hui':'En ligne depuis '+x.days+' j')));
    if(x.stale&&x.ask){const th=parseInt(S.set.stale_days),f=x.days>=th*2?.8:.9,np=Math.round(x.ask*f);
      c.append(h('div',{class:'b-wn t-wn',style:'margin-top:10px;padding:10px;border-radius:var(--r)'},h('b',{class:'t13'},`Baisse conseillée : ${x.ask} € → ${np} € (−${Math.round((1-f)*100)} %)`),h('div',{class:'sub t-wn',style:'margin:2px 0 8px'},'Nouveau bénéfice visé ~'+sg(np-x.buy-4)+(x.days>=th*2?' · pense aussi à republier l’annonce':'')),
        h('div',{class:'row'},h('button',{class:'pri fx',onclick:async()=>{await api('/items/'+x.id+'/ask','PATCH',{ask:np});loadItems();toast('Nouveau prix noté : '+np+' € (à modifier sur Vinted)')}},'Noter le nouveau prix'),h('button',{onclick:async()=>{await api('/items/'+x.id+'/ignore','PATCH');loadItems()}},'Ignorer'))))}
    if(x.status!=='sold'){
      if(S.sel===x.id){const inp=h('input',{type:'number',inputmode:'decimal',placeholder:'Prix de vente en €'}),er=h('div',{class:'err'});
        c.append(h('div',{style:'margin-top:10px'},inp,er,h('button',{class:'btn pri',onclick:async()=>{const v=parseFloat(inp.value);if(isNaN(v)||v<=0){er.textContent='Entre un prix valide';return}await api('/items/'+x.id+'/sold','POST',{price:v});S.sel=0;loadItems()}},'Valider la vente')))}
      else c.append(h('button',{class:'btn',onclick:()=>{S.sel=x.id;loadItems()}},'Marquer comme vendu'));
    }
    c.style.animationDelay=Math.min(i,8)*.05+'s';box.append(c);
  });
}

/* ---------- Stats ---------- */
async function loadStats(){
  let d;try{d=await api('/stats')}catch(e){return}
  const box=$('sc');box.replaceChildren();
  const tot=d.sales.reduce((a,x)=>a+x.profit,0),ca=d.sales.reduce((a,x)=>a+x.sell,0),nm=new Date().getMonth(),ny=new Date().getFullYear();
  const mo=d.sales.filter(x=>{const t=new Date(x.ts*1000);return t.getMonth()===nm&&t.getFullYear()===ny}).reduce((a,x)=>a+x.profit,0);
  box.append(h('div',{class:'cd',style:'text-align:center;padding:16px 10px'},h('p',{class:'sub',style:'margin:0'},'Argent gagné'),h('p',{class:'ok',style:'margin:2px 0;font-size:34px'},sg(tot)),h('p',{class:'sub',style:'margin:0'},'Ce mois-ci : '+sg(mo))),
    h('div',{class:'row',style:'margin-bottom:8px'},...[['Chiffre d’affaires',eur(ca)],['Investi',eur(d.invested)]].map(a=>h('div',{class:'mm'},h('p',{class:'sub'},a[0]),h('p',{style:'font-size:16px;font-weight:500'},a[1])))),
    h('div',{class:'row',style:'margin-bottom:8px'},h('div',{class:'mm'},h('p',{class:'sub'},'Nombre de ventes'),h('p',{style:'font-size:16px;font-weight:500'},d.sales.length)),h('div',{class:'mm'},h('p',{class:'sub'},'Bénéfice'),h('p',{class:'ok',style:'font-size:16px'},sg(tot)))));
  const info=h('p',{class:'sub',style:'min-height:30px;margin:6px 0 0'},'Touche un point ou une barre pour voir le détail'),gc=h('div'),seg=h('div',{class:'row',style:'gap:4px'});
  const draw=()=>{gc.replaceChildren(chart(d.sales,info));seg.replaceChildren(...[['cum','Cumulé'],['mon','Par mois']].map(([k,l])=>h('span',{class:'f'+(S.gm===k?' on':''),onclick:()=>{S.gm=k;draw()}},l)))};
  box.append(h('div',{class:'cd'},h('div',{class:'row',style:'justify-content:space-between;margin-bottom:6px'},h('b',{class:'t13'},'Bénéfice'),seg),gc,info));draw();
}
function chart(sales,info){
  const W=300,H=150,L=12,R=12,T=20,B=24,pw=W-L-R,ph=H-T-B,svg=sv('svg',{viewBox:`0 0 ${W} ${H}`,width:'100%',role:'img','aria-label':'Graphique du bénéfice'});
  svg.append(sv('line',{x1:L,y1:T+ph,x2:W-R,y2:T+ph,stroke:'var(--bd2)'}));
  if(!sales.length){svg.append(sv('text',{x:W/2,y:H/2,'text-anchor':'middle','font-size':12,fill:'var(--tx2)'},'Aucune vente pour l’instant'));return svg}
  if(S.gm==='cum'){let run=0;const pts=sales.map(s=>({s,c:run+=s.profit})),mx=Math.max(1,run),n=pts.length;pts.forEach((p,i)=>{p.x=L+(n>1?i/(n-1):.5)*pw;p.y=T+ph-Math.max(0,p.c)/mx*ph});
    if(n>1)svg.append(sv('polyline',{points:pts.map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'var(--ok)','stroke-width':2}));
    pts.forEach(p=>{const c=sv('circle',{cx:p.x,cy:p.y,r:4.5,fill:'var(--ok)'});c.style.cursor='pointer';c.addEventListener('click',()=>info.textContent=dd(p.s.ts)+' · '+p.s.title+' : '+sg(p.s.profit)+' · cumul '+eur(p.c));svg.append(c,sv('text',{x:p.x,y:H-8,'text-anchor':'middle','font-size':11,fill:'var(--tx2)'},dd(p.s.ts)))});
    svg.append(sv('text',{x:Math.min(pts[n-1].x,W-24),y:Math.max(11,pts[n-1].y-9),'text-anchor':'middle','font-size':12,'font-weight':500,fill:'var(--ok)'},eur(pts[n-1].c)));
  }else{const now=new Date(),ms=[];for(let i=3;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);ms.push({m:d.getMonth(),y:d.getFullYear(),v:0})}
    sales.forEach(s=>{const t=new Date(s.ts*1000),k=ms.find(m=>m.m===t.getMonth()&&m.y===t.getFullYear());if(k)k.v+=s.profit});
    const mx=Math.max(1,...ms.map(m=>m.v)),bw=48,gap=(pw-ms.length*bw)/(ms.length-1);
    ms.forEach((m,i)=>{const hh=Math.max(3,m.v/mx*ph),x=L+i*(bw+gap),y=T+ph-hh,r=sv('rect',{x,y,width:bw,height:hh,rx:4,fill:'var(--ac)'});r.style.cursor='pointer';r.addEventListener('click',()=>info.textContent=MN[m.m]+' : '+sg(m.v)+' de bénéfice');
      svg.append(r,sv('text',{x:x+bw/2,y:y-4,'text-anchor':'middle','font-size':12,'font-weight':500,fill:'var(--tx)'},eur(m.v)),sv('text',{x:x+bw/2,y:H-8,'text-anchor':'middle','font-size':11,fill:'var(--tx2)'},MN[m.m]))})}
  return svg;
}

/* ---------- Réglages ---------- */
function urlB64(s){const p='='.repeat((4-s.length%4)%4),b=(s+p).replace(/-/g,'+').replace(/_/g,'/'),r=atob(b);return Uint8Array.from([...r].map(c=>c.charCodeAt(0)))}
async function enablePush(){
  if(!('serviceWorker' in navigator)||!('PushManager' in window))return toast('Push indisponible ici (iPhone : ajoute le site à l’écran d’accueil)');
  if(await Notification.requestPermission()!=='granted')return toast('Permission refusée');
  try{const{key}=await api('/push/key');if(!key)return toast('Push non configuré côté serveur');const reg=await navigator.serviceWorker.ready;
    const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlB64(key)});await api('/push/subscribe','POST',sub.toJSON());toast('Notifications activées sur cet appareil')}catch(e){toast(e.message)}
}
async function renderSettings(){
  try{S.me=await api('/me')}catch(e){return}
  const s=S.set,m=S.me,L=m.limits,box=$('st');box.replaceChildren();
  const row=(t,sub,ctl)=>h('div',{class:'row',style:'justify-content:space-between;padding:9px 0;border-top:.5px solid var(--bd)'},h('div',null,h('div',{style:'font-size:13px'},t),sub&&h('div',{class:'sub'},sub)),ctl);
  const num=k=>h('input',{type:'number',value:s[k],style:'width:80px;margin:0;text-align:right',onchange:e=>putSet({[k]:e.target.value})});
  const up=m.plan==='free'||m.plan==='starter',iv=h('b',null,Math.max(+s.interval,L.min_interval)+' s');
  const msg={free:'Scan toutes les 10 min, 2 recherches. Passe en Pro : scan 60 s, baisse de prix illimitée.',starter:'Passe en Pro pour scanner toutes les 60 s et suivre les baisses sans limite.',pro:'Tu as accès au scan 60 s. Elite ajoute les recherches illimitées.',elite:'Tu as l’offre la plus complète.'}[m.plan];
  box.append(
    h('div',{class:'cd row'},h('div',{class:'im av',style:'width:38px;height:38px;font-size:14px'},(m.name||'?')[0].toUpperCase()),h('div',{class:'fx'},h('b',{class:'t13'},'Compte'),h('div',{class:'sub'},m.email)),h('button',{onclick:async()=>{await api('/logout','POST');S.me=null;showLogin()}},'Se déconnecter')),
    h('div',{class:'cd'},h('div',{class:'row'},h('div',{class:'im b-ac t-ac',style:'width:38px;height:38px;font-size:20px'},ic('crown')),h('div',{class:'fx'},h('b',{class:'t13'},'Mon abonnement'),h('div',{class:'sub'},'Offre '+m.plan_name)),pill(m.plan_name,'ac')),
      h('div',{class:'sub',style:'margin:8px 0 10px'},msg),
      h('button',{class:'btn'+(up?' pri':''),style:'margin:0',onclick:up?openPlans:async()=>{try{location.href=(await api('/billing/portal','POST')).url}catch(e){toast(e.message)}}},ic(up?'rocket':'settings'),up?' Améliorer mon offre':' Gérer mon abonnement')),
    h('div',{class:'cd'},h('div',{class:'row',style:'justify-content:space-between'},h('div',null,h('b',{class:'t13'},'Alerte invendus'),h('div',{class:'sub'},'Prévenir si l’article n’est pas marqué vendu après :')),tgl(s.stale_on==='1',on=>{putSet({stale_on:on?1:0});loadItems()})),
      h('div',{class:'chips',style:'margin:10px 0 6px'},...[7,14,21,30].map(d=>h('span',{class:'f'+(String(d)===s.stale_days?' on':''),onclick:async()=>{await putSet({stale_days:d});renderSettings()}},d+' j'))),
      h('div',{class:'sub'},{7:'7 jours : articles très demandés.',14:'14 jours conseillés pour les vêtements et petits objets.',21:'21 jours : objets chers (Lego, électronique).',30:'30 jours : un peu long, l’article risque de ne plus remonter.'}[s.stale_days]||'')),
    h('div',{class:'cd'},row('Scan toutes les','Minimum de ton offre : '+L.min_interval+' s',iv),h('input',{type:'range',min:L.min_interval,max:Math.max(300,L.min_interval),step:10,value:Math.max(+s.interval,L.min_interval),style:'padding:0',oninput:e=>iv.textContent=e.target.value+' s',onchange:e=>putSet({interval:e.target.value})}),
      row('Marge minimale (€)','Sous ce seuil, pas d’alerte',num('min_margin')),row('Marge minimale (%)','',num('min_pct')),row('Scan actif','',tgl(s.scan_on==='1',on=>putSet({scan_on:on?1:0})))),
    h('div',{class:'cd'},
      row('Telegram',L.tg?(m.tg_linked?'Lié à ton compte':'Non lié'):'À partir de l’offre Starter',L.tg?tgl(s.tg_on==='1',on=>putSet({tg_on:on?1:0})):h('button',{onclick:openPlans},'Voir')),
      L.tg&&!m.tg_linked?h('button',{class:'btn',onclick:async()=>{try{window.open((await api('/telegram/link','POST')).url,'_blank')}catch(e){toast(e.message)}}},ic('brand-telegram'),' Lier Telegram'):null,
      row('Notifications push',S.push?'Configuré':'Non configuré sur le serveur',tgl(s.push_on==='1',on=>putSet({push_on:on?1:0}))),
      h('button',{class:'btn',onclick:enablePush},ic('bell'),' Activer les notifications sur cet appareil'),h('button',{class:'btn',onclick:async()=>{try{await api('/test-notif','POST');toast('Notification envoyée')}catch(e){toast(e.message)}}},ic('send'),' Envoyer une notification test')),
    h('div',{class:'cd'},h('b',{class:'t13'},'Export'),h('div',{class:'sub'},'Tes achats et ventes en CSV (Excel, Sheets).'),
      L.csv?h('a',{class:'btn',href:'/api/export.csv'},ic('download'),' Télécharger le CSV'):h('button',{class:'btn',onclick:openPlans},ic('lock'),' Réservé aux offres Pro et Elite')));
}

/* ---------- Import ---------- */
function copyText(t){const a=h('textarea',{style:'position:fixed;opacity:0'});a.value=t;document.body.append(a);a.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();toast(ok?'Fiche copiée':'Copie impossible, sélectionne le texte')}
function showImport(d){
  const box=$('ir');box.replaceChildren();const sc=d.score,lv=lvl(sc),risky=sc<40,pct=d.margin!=null?Math.round(d.margin/d.price*100):null;
  const vd=risky?['Ne pas acheter','dg','alert-triangle']:pct==null?['Marché inconnu','wn','alert-circle']:pct>=40?['Top affaire','ok','flame']:pct>=15?['Affaire correcte','ac','thumb-up']:['Marge faible','wn','alert-circle'];
  box.append(h('div',{class:'cd rise'},h('div',{class:'row',style:'margin-bottom:10px'},d.photos[0]?h('img',{class:'im',src:d.photos[0],referrerpolicy:'no-referrer',alt:''}):h('div',{class:'im'},ic('shirt')),h('div',{class:'fx'},h('b',{style:'font-size:14px'},d.title),h('div',null,pill(lv[0]+' · '+sc,lv[1])))),
    h('div',{class:'row b-'+vd[1]+' t-'+vd[1],style:'padding:8px 10px;border-radius:var(--r);margin-bottom:10px'},ic(vd[2]),h('b',null,vd[0])),
    ...[['Prix de l’annonce',Math.round(d.price)+' €'],['Revente estimée',d.est?'~'+Math.round(d.est)+' €':'—'],['Frais estimés',d.est?eur(d.est-d.price-d.margin):'—']].map(a=>h('div',{class:'mr'},h('span',null,a[0]),h('span',null,a[1]))),
    h('div',{class:'mr',style:'font-size:15px;font-weight:500;border-top:.5px solid var(--bd);margin-top:4px;padding-top:6px'},h('span',null,'Marge nette'),h('span',{class:risky?'sub':'ok'},d.margin!=null?sg(d.margin)+' ('+pct+' %)':'—'))));
  if(risky)box.append(h('div',{class:'cd b-dg t-dg'},h('b',{class:'t13'},'Fiche de revente non générée'),h('div',{class:'sub t-dg'},'Annonce à risque : '+d.checks.filter(c=>c[0]==='bad').map(c=>c[1].toLowerCase()).join(', ')+'.')));
  else{const f=d.fiche,txt=f.title+'\n\n'+f.desc+'\n\nPrix : '+f.price+' €\n'+f.tags;
    box.append(h('div',{class:'cd rise'},h('div',{class:'row',style:'justify-content:space-between;margin-bottom:8px'},h('b',{class:'t13'},'Fiche de revente'),f.price?pill('Prix conseillé : '+f.price+' €','ac'):null),
      h('div',{class:'sub'},'Titre'),h('div',{class:'t13',style:'margin-bottom:8px'},f.title),h('div',{class:'sub'},'Description'),h('div',{style:'font-size:12px;line-height:1.5;margin-bottom:8px'},f.desc),h('div',{class:'sub'},'Hashtags'),h('div',{class:'t-ac',style:'font-size:12px'},f.tags),
      h('button',{class:'btn pri',onclick:()=>copyText(txt)},ic('copy'),' Copier la fiche')))}
  box.append(h('a',{class:'btn',href:d.url,target:'_blank',rel:'noopener'},'Voir l’annonce sur Vinted ',ic('external-link')));
}
$('hplus').onclick=()=>openOv('imp');$('iback').onclick=()=>closeOv('imp');
$('igo').onclick=async()=>{const u=$('iu').value.trim(),er=$('ie');if(!/vinted\.[a-z.]+\/items\/\d+/i.test(u)){er.textContent='Colle un lien Vinted complet, ex : vinted.fr/items/123456-nom';return}
  er.textContent='';$('ir').replaceChildren(h('p',{class:'sub pad'},'Analyse de l’annonce…'));try{showImport(await api('/import','POST',{url:u}))}catch(e){$('ir').replaceChildren();er.textContent=e.message}};

/* ---------- Barre de verre ---------- */
const bar=$('bar'),sel=$('sel'),tbs=[...document.querySelectorAll('.tb')],titles=['Bonnes affaires','Recherches','Mes achats','Stats','Réglages'];
let cur=0,curX=0,drag=false,moved=false,sx=0,pw=0,bw=0;
function layout(){bw=bar.clientWidth;pw=(bw-8)/5;sel.style.width=pw+'px';sel.style.transform=`translateX(${4+cur*pw}px)`;curX=4+cur*pw}
const hl=i=>tbs.forEach((t,j)=>t.classList.toggle('on',j===i));
function setHeader(i){const t=$('ht'),p=$('hs');t.style.opacity=0;t.style.transform='translateY(5px)';setTimeout(()=>{t.textContent=titles[i];t.style.opacity=1;t.style.transform='none';p.style.display=i===0?'':'none'},140)}
const loaders=[loadDeals,loadSearches,loadItems,loadStats,renderSettings];
function commit(i){hl(i);if(i===cur)return;const dir=i>cur?'r':'l';document.querySelectorAll('.scr').forEach((s,k)=>{if(k!==i)s.classList.remove('on','in-r','in-l')});const nw=$('s'+i);nw.classList.remove('in-r','in-l');void nw.offsetWidth;nw.classList.add('on','in-'+dir);clearTimeout(nw._a);nw._a=setTimeout(()=>nw.classList.remove('in-r','in-l'),600);cur=i;setHeader(i);$('body').scrollTop=0;loaders[i]()}
function go(i,from){const f=from!=null?from:curX,to=4+i*pw,d=Math.abs(to-f),k=1+Math.min(d/220,.55);
  sel.animate([{transform:`translateX(${f}px) scale(1,1)`},{transform:`translateX(${(f+to)/2}px) scale(${k},1.14)`,offset:.42},{transform:`translateX(${to+(to>f?5:-5)}px) scale(1.05,1.03)`,offset:.78},{transform:`translateX(${to}px) scale(1,1)`}],{duration:560,easing:'cubic-bezier(.25,.9,.3,1)'});
  sel.style.transform=`translateX(${to}px)`;curX=to;commit(i)}
const nearest=x=>Math.max(0,Math.min(4,Math.round((x-4)/pw)));
bar.addEventListener('pointerdown',e=>{drag=true;moved=false;sx=e.clientX;bar.setPointerCapture(e.pointerId)});
bar.addEventListener('pointermove',e=>{if(!drag)return;if(!moved&&Math.abs(e.clientX-sx)>6)moved=true;if(moved){const r=bar.getBoundingClientRect(),x=Math.max(4,Math.min(bw-pw-4,e.clientX-r.left-pw/2));sel.style.transform=`translateX(${x}px) scale(1.14,1.18)`;curX=x;hl(nearest(x))}});
bar.addEventListener('pointerup',e=>{if(!drag)return;drag=false;const r=bar.getBoundingClientRect();moved?go(nearest(curX),curX):go(Math.max(0,Math.min(4,Math.floor((e.clientX-r.left)/(bw/5)))))});
bar.addEventListener('pointercancel',()=>{if(drag){drag=false;go(cur,curX)}});
addEventListener('resize',layout);

/* ---------- Statut du scan et démarrage ---------- */
async function poll(){try{const s=await api('/status');Object.assign(S,{next:s.next,blocked:s.blocked,push:s.push})}catch(e){}}
setInterval(poll,10000);
setInterval(()=>{const l=Math.max(0,Math.round(S.next-Date.now()/1000));$('cd').textContent=S.blocked?'pause (limite Vinted)':'prochain dans '+l+' s'},1000);
$('mini').onclick=()=>toast(S.blocked?'Vinted limite l’accès : le scan reprend tout seul':'Scan en cours');
async function boot(){
  try{S.me=await api('/me')}catch(e){return}
  S.set=await api('/settings');closeOv('login',380);layout();await poll();loadDeals();loadItems();schedulePromo();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js');
  const q=new URLSearchParams(location.search);
  if(q.has('paid')){history.replaceState(null,'','/');toast(q.get('paid')==='1'?'Merci ! Ton offre est en cours d’activation…':'Paiement annulé');
    if(q.get('paid')==='1')setTimeout(async()=>{try{S.me=await api('/me');renderSettings()}catch(e){}},4000)}
}
pub();layout();boot();