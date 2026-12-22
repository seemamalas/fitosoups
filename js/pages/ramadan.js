/* Ramadan bundle (update 61): 8 packs of one flavour for AED 320 a bundle.
   A short calculator (fasting or not, how many people, how hungry, freezer space) suggests how many bundles,
   then the visitor sets bundles per flavour and picks delivery. 4 or more bundles can come as weekly drop-offs
   (same weekday each week, up to 4 drops). Orders close 27 Feb 2027; drop-offs run 25 Jan to 9 Mar 2027,
   any day, 10:00 to 14:00.
   Booking and paying use the same steps as the box builder (reserve.js): the order goes to the sheet as ONE
   booking with its own booking_ref, then the customer pays the whole order once on the Stripe page.
   The sheet script must know about Ramadan orders (Code.gs update 69) before RAMADAN_OPEN is set to true. */
{
const RAMADAN_OPEN=false;                 // true opens orders now (only after the sheet script has the Ramadan step)
const R_OPENS=new Date('2027-01-07T00:00:00+04:00');   // orders open by themselves at midnight Dubai time, 7 Jan
/* Charity: off for launch. Dubai needs IACAD's written approval before donations are raised or announced,
   so every charity line (elements marked data-charity) stays hidden until there is a permit and a named charity.
   To switch it on: set RAMADAN_CHARITY to true and put the charity's name in RAMADAN_CHARITY_NAME
   ('' shows "a Dubai charity, named here once confirmed"). */
let RAMADAN_CHARITY=false;
const RAMADAN_CHARITY_NAME='';
const R_PRICE=320, R_PACKS=8, R_CHARITY=.10, R_MAX_DROPS=4, R_WEEKLY_FROM=4, R_MAX_BUNDLES=20;
const R_SLOT='10:00 to 14:00';
const R_FROM=new Date(2027,0,25), R_TO=new Date(2027,2,9);   // first and last possible drop-off (Eid)
const R_ORDER_BY=new Date(2027,1,27,23,59);                     // last day to order
const R_DAYS=[0,1,2,3,4,5,6];                                   // every day
/* The calculator. Packs a week = people x nights x cubes each / 4, over R_WEEKS weeks; a bundle is 32 cubes. */
const R_NIGHTS={fast:7,love:5}, R_CUBES_EACH={light:2,hearty:4}, R_WEEKS=4, R_PEOPLE=4;

const FL=FLAVOURS.filter(f=>f.avail);
const nameOf=id=>FLAVOURS.find(f=>f.id===id).name;
const $=i=>document.getElementById(i);
const day0=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x;};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const S={step:0,who:null,ppl:R_PEOPLE,size:null,space:null,manual:false,q:FL.map(()=>0),weekly:false,start:null};
let rTyped={};
const nB=()=>S.q.reduce((a,b)=>a+b,0);
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;

/* Days a first drop can be on: in the window, at least LEAD_DAYS from today, not a closed day; none after R_ORDER_BY. */
function rFirstDays(){
  const out=[], now=new Date(); if(now>R_ORDER_BY) return out;
  const earliest=addDays(day0(now),LEAD_DAYS);
  for(let d=new Date(R_FROM);d<=R_TO;d=addDays(d,1)) if(d>=earliest&&R_DAYS.includes(d.getDay())&&!isClosedDay(d)) out.push(new Date(d));
  return out;
}
function rSuggest(){return Math.max(1,Math.min(R_MAX_BUNDLES,Math.ceil(S.ppl*R_NIGHTS[S.who]*R_CUBES_EACH[S.size]*R_WEEKS/32)));}
/* The plan in bowls: bowls a night (one per person), a week, and all of Ramadan, plus the price of one bowl.
   A bowl is 2 cubes ("a bowl to start") or a whole pack of 4 ("soup is the meal"). */
function rBowls(r){
  const n=nB(), cubes=R_CUBES_EACH[S.size], all=Math.floor(n*32/cubes), nights=Math.floor(all/S.ppl);
  const icons=Array.from({length:Math.min(S.ppl,8)},(_,i)=>bowl(FL[i%FL.length].c,cubes>2?34:28)).join('')+(S.ppl>8?'<b>+'+(S.ppl-8)+'</b>':'');
  const diff=n-r, you=S.ppl===1?'you':S.ppl===2?'both of you':'all '+S.ppl+' of you';
  return `<div class="ram__bowls"><div class="ram__bi">${icons}</div>
    ${n?`<p class="ram__bn">${diff?`<span class="ram__chg">Your order: ${plural(n,'bundle')} (${Math.abs(diff)} ${diff<0?'fewer':'more'} than we suggest)</span>`:''}<strong>${all} ${cubes>2?'big bowls':'bowls'}</strong> · soup for ${you} on ${plural(nights,'night')}</p>`:'<p class="ram__bn">Add a bundle to see how far it goes.</p>'}
    <p class="ram__per">It keeps in the freezer, so have it whenever you like.</p></div>`;
}
/* Suggested flavours: B'addass leads (the most Ramadan flavour), then the others take turns. */
const R_SUGGEST_ORDER=['addas','caramel','addas','green','pompom'];
function rSpread(n){const q=FL.map(()=>0), seq=R_SUGGEST_ORDER.filter(id=>FL.some(f=>f.id===id));
  for(let i=0;i<n;i++){const k=FL.findIndex(f=>f.id===seq[i%seq.length]); q[k>-1?k:i%FL.length]++;} return q;}
/* The order split into drops. Whole bundles per drop; flavours take turns so each week varies. */
function rPlan(){
  const n=nB(), weekly=S.weekly&&n>=R_WEEKLY_FROM, first=new Date(+S.start);
  const want=weekly?Math.min(n,R_MAX_DROPS):1, dates=[];
  for(let k=0;k<want;k++){const d=addDays(first,7*k); if(d<=R_TO) dates.push(d);}
  const left=S.q.slice(), list=[];
  while(list.length<n) FL.forEach((f,i)=>{if(left[i]>0){left[i]--;list.push(f.id);}});
  const drops=dates.map(d=>({date:d,items:{},packs:0,bundles:0}));
  // Earlier drops take the extra bundle; each drop takes the next bundles in turn, so flavours vary week to week.
  let at=0; drops.forEach((x,k)=>{const m=Math.floor(n/drops.length)+(k<n%drops.length?1:0);
    list.slice(at,at+m).forEach(id=>{x.items[id]=(x.items[id]||0)+R_PACKS;x.packs+=R_PACKS;x.bundles++;}); at+=m;});
  return {drops,weekly,cut:weekly&&dates.length<want,packs:R_PACKS*n,price:R_PRICE*n};
}
const dropText=x=>`${fmt(x.date)}: ${Object.entries(x.items).map(([id,n])=>`${n} ${nameOf(id)}`).join(', ')}`;

const days=rFirstDays();
const live=RAMADAN_OPEN||Date.now()>=+R_OPENS||!ON_LIVE_SITE;
if(days.length) S.start=+days[0];

function rQuiz(){
  const C=FL.map(f=>f.c), opt=(k,v,c,s,t,sub)=>`<button type="button" class="ram__opt${S[k]===v?' on':''}" data-set="${k}" data-v="${v}">${cube(c,s)}${t}<small>${sub}</small></button>`;
  let h=`<div class="ram__dots">${[0,1,2,3].map(i=>`<i class="${i<=S.step?'on':''}"></i>`).join('')}</div>`;
  if(S.step===0) h+=`<p class="ram__q">Are you fasting?</p><p class="ram__qs">So we know how often you'll want soup.</p>
    <div class="ram__opts">${opt('who','fast',C[0],64,'Yes, fasting','soup most nights at iftar')}${opt('who','love',C[1%C.length],64,'I just love soup','5 nights a week')}</div>`;
  if(S.step===1) h+=`<p class="ram__q">How many people are having soup?</p>
    <div class="ram__faces" aria-hidden="true">${Array.from({length:S.ppl},(_,i)=>cube(C[i%C.length],40)).join('')}</div>
    <div class="ram__ppl"><button type="button" data-ppl="-1" aria-label="Fewer people">−</button><b>${S.ppl}</b><button type="button" data-ppl="1" aria-label="More people">+</button></div>
    <div class="ram__nav"><button type="button" class="ram__link" data-back>Back</button><button type="button" class="site-btn" data-next style="width:auto;margin:0">Next</button></div>`;
  if(S.step===2) h+=`<p class="ram__q">How hungry?</p><p class="ram__qs">Appetites differ, so pick what fits most of you.</p>
    <div class="ram__opts">${opt('size','light',C[1%C.length],52,'A bowl to start','2 cubes each')}${opt('size','hearty',C[2%C.length],52,'Soup is the meal','a whole pack, 4 cubes each')}</div>`;
  if(S.step===3) h+=`<p class="ram__q">Freezer space?</p><p class="ram__qs">A bundle is 8 packs, about the size of a shoebox.</p>
    <div class="ram__opts">${opt('space','lots',C[3%C.length],52,'Plenty of room','bring it all at once')}${opt('space','little',C[0],52,'Tight on space','spread it out')}</div>`;
  if(S.step===0||S.step>1) h+=S.step?`<div class="ram__nav"><button type="button" class="ram__link" data-back>Back</button><span></span></div>`:'';
  h+=`<button type="button" class="ram__link" data-skip>Skip, I know what I want</button>`;
  return h;
}
function rPick(){
  const n=nB();
  let h='';
  if(!S.manual){const r=rSuggest(), packsWk=Math.ceil(S.ppl*R_NIGHTS[S.who]*R_CUBES_EACH[S.size]/4);
    h+=`<div class="ram__res"><p class="ram__lab">What we suggest</p><div class="ram__big">${plural(r,'bundle')}</div>
      ${rBowls(r)}${r>=R_WEEKLY_FROM&&S.space==='little'?'<p class="ram__why">We can split it into weekly drop-offs so your freezer copes.</p>':''}
      <button type="button" class="ram__link" data-edit style="margin-top:6px">Change my answers</button></div>
      <p class="ram__lab" style="margin-top:26px">Pick your flavours</p>`;}
  else h+=`<p class="ram__lab">Choose your bundles</p>`;
  h+=FL.map((f,i)=>`<div class="ram__fl">${cube(f.c,46)}<div class="ram__nm">${nameArt(f)}<small>${f.sub}</small></div>
    <div class="ram__st"><button type="button" data-q="${i}" data-d="-1" aria-label="One less ${f.name} bundle">−</button><b aria-label="${f.name} bundles">${S.q[i]}</b><button type="button" data-q="${i}" data-d="1" aria-label="One more ${f.name} bundle">+</button></div></div>`).join('');
  if(!days.length) return h+`<p class="ram__note" style="margin-top:20px">Ramadan orders are closed.</p>`;
  const p=n?rPlan():null, weekly=p&&p.weekly;
  h+=`<div class="ram__block"><p class="ram__lab">Delivery</p>`+(n>=R_WEEKLY_FROM
    ?`<div class="ram__seg" role="group" aria-label="Delivery"><button type="button" data-weekly="1" aria-pressed="${weekly}">Weekly drop-offs<small>easier on your freezer</small></button><button type="button" data-weekly="0" aria-pressed="${!weekly}">All at once<small>one delivery</small></button></div>`
    :`<p class="ram__note">All at once, in one delivery. Order ${R_WEEKLY_FROM} or more bundles and we can bring them weekly instead.</p>`)+`</div>
    <div class="ram__block"><label class="ram__lab" for="ramStart">${weekly?'First drop-off':'Delivery day'}</label>
    <select id="ramStart">${days.map(d=>`<option value="${+d}"${+d===S.start?' selected':''}>${fmtLong(d)}</option>`).join('')}</select></div>`;
  if(p){
    if(weekly) h+=`<ul class="ram__plan">${p.drops.map(x=>`<li><span>${fmt(x.date)}</span><div class="ram__dz">${Object.entries(x.items).map(([id,k])=>`<i>${cube(FLAVOURS.find(f=>f.id===id).c,22)}${k} ${nameOf(id)}</i>`).join('')}</div><b>${x.packs} packs</b></li>`).join('')}</ul>`
      +(p.cut?`<p class="ram__note" style="margin-top:8px">Ramadan ends before more weeks fit, so this is ${plural(p.drops.length,'drop-off')}.</p>`:'');
    h+=`<div class="ram__tot"><span>${plural(n,'bundle')}, ${p.packs} packs</span><strong>${money(p.price)}</strong></div>`
      +`<p class="ram__save">You save ${money(p.packs*PRICE-p.price)} on our usual ${money(PRICE)} a pack, and delivery is free.</p>`
      +`<div class="ram__charity" data-charity${RAMADAN_CHARITY?'':' hidden'}>Your order gives <b>${money(p.price*R_CHARITY)}</b> to charity</div>`;
  }
  h+=`<button type="button" class="site-btn" id="ramGo"${n&&live?'':' disabled'}>${live?(n?'Reserve my bundles':'Add a bundle to start'):'Orders open 7 January'}</button>
    <button type="button" class="ram__link" data-restart>${S.manual?'Help me work it out':'Start again'}</button>`;
  return h;
}
function rDraw(){ $('ramCard').innerHTML=(S.manual||S.step>=4)?rPick():rQuiz(); document.querySelectorAll('.ram__give[data-charity]').forEach(e=>e.hidden=!RAMADAN_CHARITY); }

$('ramCard').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return; const d=b.dataset;
  if(d.set){ S[d.set]=d.v; S.step++; if(S.step===4){const r=rSuggest(); S.q=rSpread(r); S.weekly=S.space==='little'&&r>=R_WEEKLY_FROM;} }
  else if(d.ppl) S.ppl=Math.max(1,Math.min(12,S.ppl+ +d.ppl));
  else if('next' in d) S.step++;
  else if('back' in d) S.step=Math.max(0,S.step-1);
  else if('edit' in d) S.step=0;   // back to the questions, answers kept (they show as picked)
  else if('skip' in d){ S.manual=true; if(!nB()) S.q=rSpread(1); }
  else if('restart' in d) Object.assign(S,{step:0,who:null,size:null,space:null,manual:false,weekly:false,q:FL.map(()=>0)});
  else if(d.q!==undefined){ S.q[+d.q]=Math.max(0,Math.min(R_MAX_BUNDLES,S.q[+d.q]+ +d.d)); if(nB()>R_MAX_BUNDLES) S.q[+d.q]--; }
  else if(d.weekly!==undefined) S.weekly=d.weekly==='1';
  else if(b.id==='ramGo'){ if(nB()&&live&&days.length) rShowForm(); return; }
  else return;
  rDraw();
});
$('ramCard').addEventListener('change',e=>{ if(e.target.id==='ramStart'){ S.start=+e.target.value; rDraw(); } });

/* The order as flat fields for the sheet, in the same columns as a box (reserve.js boxFields). */
function rOrderFields(p){
  const n=nB();
  const f={reservation:`Ramadan bundle, ${plural(n,'bundle')}, ${p.drops.length===1?'one drop':p.drops.length+' weekly drops'}`,
    plan:p.drops.map(dropText).join(' | '),packs:p.drops[0].packs,order_packs:p.packs};
  // Flavour columns hold the FIRST drop only, so the delivery lists and kitchen count stay right;
  // later drops come from ramadan_drops. The whole order's money is on this row.
  FLAVOURS.filter(x=>x.avail).forEach(x=>{f[x.name]=p.drops[0].items[x.id]||0;});
  TOPPINGS.forEach(t=>{f[t.name]=0;});
  f.price_per_box_aed=p.price; f.prepaid_boxes=p.drops.length>1?p.drops.length:0; f.prepaid_total_aed=p.drops.length>1?p.price:0;
  f.first_delivery=fmtLong(p.drops[0].date); f.first_delivery_iso=isoDay(p.drops[0].date); f.time_slot=R_SLOT;
  f.ramadan_bundles=n;
  // For the sheet script: one entry per drop, so it can add a box row for each drop after the first.
  f.ramadan_drops=JSON.stringify(p.drops.map(x=>({date:isoDay(x.date),packs:x.packs,...Object.fromEntries(Object.entries(x.items).map(([id,k])=>[nameOf(id),k]))})));
  if(RAMADAN_CHARITY) f.charity_aed=Math.round(p.price*R_CHARITY*100)/100;
  return f;
}

/* The booking form, in the same slide-in panel as the box. */
function rShowForm(){
  const p=rPlan(), body=$('dbody'), v=k=>escHtml(rTyped[k]||'');
  $('dfoot').hidden=true;
  body.innerHTML=`<form class="reserve-form" id="ramForm">
    <div><p class="reserve-form__title">Reserve your Ramadan order</p>
      <p class="reserve-form__box">${nB()} bundle${nB()>1?'s':''} · ${p.packs} packs · ${money(p.price)} · ${p.drops.length===1?'delivered':'first drop'} ${fmtLong(p.drops[0].date)}, ${R_SLOT}</p>
      <ul class="ram__drops">${p.drops.map(x=>`<li>${escHtml(dropText(x))}</li>`).join('')}</ul></div>
    <label class="reserve-form__field">Full name<input id="rmName" autocomplete="name" value="${v('name')}" required></label>
    <label class="reserve-form__field">Phone (WhatsApp)<input id="rmPhone" type="tel" autocomplete="tel" placeholder="+971 5X XXX XXXX" value="${v('phone')}" required></label>
    <label class="reserve-form__field"><span>Email <small>(for your receipt)</small></span><input id="rmEmail" type="email" autocomplete="email" value="${v('email')}" required></label>
    <label class="reserve-form__field">Area<select id="rmArea" required><option value="" disabled selected>Choose your area in Dubai</option>${DUBAI_AREAS.map(a=>`<option>${a}</option>`).join('')}<option value="other">Another area in Dubai</option></select></label>
    <label class="reserve-form__field">Address<input id="rmAddress" autocomplete="street-address" placeholder="Building or villa, flat number, street" value="${v('address')}" required></label>
    <button class="site-btn reserve-form__submit" type="submit">Book and pay ${money(p.price)}</button>
    <p class="site-smallprint">Next, you pay securely by card or Apple Pay, one payment for the whole order. Dubai only.</p>
    <button class="site-btn site-btn--line reserve-form__back" type="button" id="rmBack">Back</button>
  </form>`;
  const form=$('ramForm');
  if(rTyped.area) form.rmArea.value=rTyped.area;
  form.addEventListener('input',()=>{rTyped={name:form.rmName.value,phone:form.rmPhone.value,email:form.rmEmail.value,area:form.rmArea.value,address:form.rmAddress.value};});
  $('rmBack').onclick=()=>{closeDrawer();updateCart(true);};
  form.onsubmit=e=>{
    e.preventDefault();
    form.querySelector('.reserve-form__submit').disabled=true;
    const name=form.rmName.value.trim(), email=form.rmEmail.value.trim(), area=form.rmArea.value, ref=newBookingRef();
    const fields={source:'Ramadan bundle',booking_ref:ref,name,phone:form.rmPhone.value.trim(),email,lives_in:'Dubai',
      area:area==='other'?'Other Dubai area':area,address:form.rmAddress.value.trim(),...rOrderFields(p)};
    const pay=PAY_URL?{amount:payMoney(p.price),what:'for your Ramadan order',ref,link:payLinkFor(email,ref,p.price)}:null;
    // Same safety net as the box builder (update 58): a copy stays on this phone until the sheet confirms it.
    try{localStorage.setItem('fito_unsaved',JSON.stringify({...fields,saved_late:true,pending_at:Date.now()}));}catch(_){}
    const attempt=n=>sendReservation(fields).catch(err=>{ if(n>=3) throw err; return new Promise(r=>setTimeout(r,[2000,5000,9000][n])).then(()=>attempt(n+1)); });
    let opened=null;
    if(pay){ try{ opened=window.open(pay.link,'_blank'); if(opened) opened.opener=null; }catch(_){} }
    const first=name.split(' ')[0], summary=`Ramadan order, ${nB()} bundle${nB()>1?'s':''}, ${p.packs} packs. ${p.drops.length===1?'Delivery':'First drop'} ${fmtLong(p.drops[0].date)}, ${R_SLOT}.`;
    rTyped={};
    body.innerHTML=`<div class="reserve-done"><p class="reserve-done__title">You're booked${first?', '+escHtml(first):''}.</p>
      <p>${escHtml(summary)} ${pay?(opened?'Your secure payment page has opened in a new tab.':'Pay now to confirm it.'):''}</p>${payPanel(pay)}
      ${ON_LIVE_SITE?'':'<p class="site-smallprint">Preview: this booking was kept in this browser only. Nothing was sent.</p>'}</div>`;
    try{localStorage.setItem('fito_reserved',JSON.stringify({summary,first:p.drops[p.drops.length-1].date,at:Date.now(),pay,payOpened:!!opened}));}catch(_){}
    attempt(0).then(res=>{
      if(/^(booked|full|unavailable|code_)/.test(String(res.status||''))){try{const u=JSON.parse(localStorage.getItem('fito_unsaved')||'null'); if(u&&u.booking_ref===ref) localStorage.removeItem('fito_unsaved');}catch(_){}}
      if(res.status==='full'||res.status==='unavailable') toast('That delivery day just filled up. We will message you on WhatsApp to pick another.');
    }).catch(()=>toast("We couldn't save your booking just now. Please message us on WhatsApp and we'll sort it."));
  };
  openDrawer(); form.rmName.focus();
}

if(RAMADAN_CHARITY_NAME){const g=document.querySelector('.ram__give'); if(g) g.innerHTML=`<b>10% of every bundle</b> goes to ${escHtml(RAMADAN_CHARITY_NAME)}.`;}
// For the preview only: lets the page show both versions, with and without the charity line.
window.fitoRamadanCharity=on=>{RAMADAN_CHARITY=!!on; rDraw();};
rDraw();
}
