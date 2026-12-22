/* Ramadan bundle (update 61): 8 packs of one flavour for AED 320, 10% of the price to charity.
   An order can hold several bundles, delivered all at once or split into weekly drops (same weekday each week).
   Booking and paying use the same steps as the box builder (reserve.js): the order goes to the sheet as ONE
   booking with its own booking_ref, then the customer pays the whole order once on the Stripe page.
   The sheet script must know about Ramadan orders before RAMADAN_OPEN is set to true (see the notes for Seema). */
{
const RAMADAN_OPEN=false;                 // true only after the sheet script has the Ramadan step
/* Charity: off for launch. Dubai needs IACAD's written approval before donations are raised or announced,
   so every charity line (elements marked data-charity) stays hidden until there is a permit and a named charity.
   To switch it on: set RAMADAN_CHARITY to true and put the charity's name in RAMADAN_CHARITY_NAME
   ('' shows "a Dubai charity, named here once confirmed"). */
let RAMADAN_CHARITY=false;
const RAMADAN_CHARITY_NAME='';
const R_PRICE=320, R_PACKS=8, R_CHARITY=.10, R_MAX_DROPS=4, R_MIN_PACKS_DROP=2;
const R_SLOT='15:00 to 17:30';            // Ramadan deliveries, before iftar
const R_FROM=new Date(2027,1,1), R_TO=new Date(2027,2,8);   // first and last possible drop (Eid about 10 March)
const R_DAYS=[6,0,1,3,4];                 // Sat, Sun, Mon, Wed, Thu (no Tuesday cook day, no Friday)

const ids=FLAVOURS.filter(f=>f.avail).map(f=>f.id);
const nameOf=id=>FLAVOURS.find(f=>f.id===id).name;
const $=i=>document.getElementById(i);
const day0=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x;};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
let bundles=[ids.includes('addas')?'addas':ids[0]], weekly=false, rTyped={};

/* Days a first drop can be on: a Ramadan delivery day, at least LEAD_DAYS from today, not a closed day. */
function rFirstDays(){
  const out=[], earliest=addDays(day0(new Date()),LEAD_DAYS);
  for(let d=new Date(R_FROM);d<=R_TO;d=addDays(d,1)) if(d>=earliest&&R_DAYS.includes(d.getDay())&&!isClosedDay(d)) out.push(new Date(d));
  return out;
}
/* The order split into drops: packs of each flavour spread as evenly as possible. */
function rPlan(){
  const first=new Date(+$('ramStart').value), want=weekly?+$('ramWeeks').value:1;
  const dates=[];for(let k=0;k<want;k++){const d=addDays(first,7*k); if(d<=R_TO) dates.push(d);}
  const total={};bundles.forEach(id=>total[id]=(total[id]||0)+R_PACKS);
  const drops=dates.map(d=>({date:d,items:{},packs:0}));
  Object.entries(total).forEach(([id,p])=>drops.forEach((x,k)=>{const n=Math.floor(p/drops.length)+(k<p%drops.length?1:0); if(n){x.items[id]=n;x.packs+=n;}}));
  return {drops,total,packs:R_PACKS*bundles.length,price:R_PRICE*bundles.length};
}
const dropText=x=>`${fmt(x.date)}: ${Object.entries(x.items).map(([id,n])=>`${n} ${nameOf(id)}`).join(', ')}`;

function rDraw(){
  $('ramList').innerHTML=bundles.map((v,i)=>`<div class="ram__bundle"><span>Bundle ${i+1}</span><select data-i="${i}" id="ramB${i}" aria-label="Flavour for bundle ${i+1}">${ids.map(id=>`<option value="${id}"${id===v?' selected':''}>${nameOf(id)}</option>`).join('')}</select>${bundles.length>1?`<button type="button" class="ram__x" data-x="${i}" aria-label="Remove bundle ${i+1}">×</button>`:''}</div>`).join('');
  $('ramOnce').setAttribute('aria-pressed',!weekly);$('ramWeekly').setAttribute('aria-pressed',weekly);
  $('ramWeeksRow').hidden=!weekly;
  // Weekly drops need at least 2 packs each: one bundle (8 packs) can go over 2 to 4 weeks.
  const maxW=Math.min(R_MAX_DROPS,Math.floor(R_PACKS*bundles.length/R_MIN_PACKS_DROP));
  [...$('ramWeeks').options].forEach(o=>o.disabled=+o.value>maxW);
  const p=rPlan(), n=bundles.length;
  $('ramRows').innerHTML=Object.entries(p.total).map(([id,k])=>`<div class="box-summary__row"><span>${nameOf(id)}</span><span>${k} packs</span></div>`).join('')
    +`<div class="box-summary__row"><span>${n} bundle${n>1?'s':''} × ${money(R_PRICE)}</span><span>${money(p.price)}</span></div>`;
  $('ramTotal').textContent=money(p.price);
  $('ramGive').textContent=money(p.price*R_CHARITY);
  document.querySelectorAll('[data-charity]').forEach(e=>e.hidden=!RAMADAN_CHARITY);
  $('ramDrops').innerHTML=p.drops.map(x=>`<li>${escHtml(dropText(x))}</li>`).join('');
  if(weekly&&p.drops.length<+$('ramWeeks').value) $('ramDrops').innerHTML+=`<li>Ramadan ends before more weeks fit, so this is ${p.drops.length} drop${p.drops.length>1?'s':''}.</li>`;
}

/* The order as flat fields for the sheet, in the same columns as a box (reserve.js boxFields). */
function rOrderFields(p){
  const f={reservation:`Ramadan bundle, ${bundles.length} bundle${bundles.length>1?'s':''}, ${p.drops.length===1?'one drop':p.drops.length+' weekly drops'}`,
    plan:p.drops.map(dropText).join(' | '),packs:p.drops[0].packs,order_packs:p.packs};
  // Flavour columns hold the FIRST drop only, so the delivery lists and kitchen count stay right;
  // later drops come from ramadan_drops. The whole order's money is on this row.
  FLAVOURS.filter(x=>x.avail).forEach(x=>{f[x.name]=p.drops[0].items[x.id]||0;});
  TOPPINGS.forEach(t=>{f[t.name]=0;});
  f.price_per_box_aed=p.price; f.prepaid_boxes=p.drops.length>1?p.drops.length:0; f.prepaid_total_aed=p.drops.length>1?p.price:0;
  f.first_delivery=fmtLong(p.drops[0].date); f.first_delivery_iso=isoDay(p.drops[0].date); f.time_slot=R_SLOT;
  // For the sheet script: one entry per drop, so it can add a box row for each drop after the first.
  f.ramadan_drops=JSON.stringify(p.drops.map(x=>({date:isoDay(x.date),packs:x.packs,...Object.fromEntries(Object.entries(x.items).map(([id,n])=>[nameOf(id),n]))})));
  if(RAMADAN_CHARITY) f.charity_aed=Math.round(p.price*R_CHARITY*100)/100;
  return f;
}

/* The booking form, in the same slide-in panel as the box. */
function rShowForm(){
  const p=rPlan(), body=$('dbody'), v=k=>escHtml(rTyped[k]||'');
  $('dfoot').hidden=true;
  body.innerHTML=`<form class="reserve-form" id="ramForm">
    <div><p class="reserve-form__title">Reserve your Ramadan order</p>
      <p class="reserve-form__box">${bundles.length} bundle${bundles.length>1?'s':''} · ${p.packs} packs · ${money(p.price)} · ${p.drops.length===1?'delivered':'first drop'} ${fmtLong(p.drops[0].date)}, ${R_SLOT}</p>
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
    const first=name.split(' ')[0], summary=`Ramadan order, ${bundles.length} bundle${bundles.length>1?'s':''}, ${p.packs} packs. ${p.drops.length===1?'Delivery':'First drop'} ${fmtLong(p.drops[0].date)}, ${R_SLOT}.`;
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

// Fill the first-drop list; with no day left (after the last one), the section says orders are closed.
const days=rFirstDays();
days.forEach(d=>{const o=document.createElement('option');o.value=+d;o.textContent=fmtLong(d);$('ramStart').appendChild(o);});
const live=RAMADAN_OPEN||!ON_LIVE_SITE;
if(!days.length||!live){ $('ramGo').disabled=true; $('ramGo').textContent=days.length?'Orders open soon':'Ramadan orders are closed'; }
$('ramList').addEventListener('change',e=>{const i=e.target.dataset.i;if(i!==undefined){bundles[+i]=e.target.value;rDraw();}});
$('ramList').addEventListener('click',e=>{const x=e.target.dataset.x;if(x!==undefined){bundles.splice(+x,1);if($('ramWeeks').selectedOptions[0].disabled)$('ramWeeks').value='2';rDraw();}});
$('ramAdd').addEventListener('click',()=>{bundles.push(ids[bundles.length%ids.length]);rDraw();});
$('ramOnce').addEventListener('click',()=>{weekly=false;rDraw();});
$('ramWeekly').addEventListener('click',()=>{weekly=true;rDraw();});
$('ramStart').addEventListener('change',rDraw);$('ramWeeks').addEventListener('change',rDraw);
$('ramGo').addEventListener('click',()=>{ if(days.length&&live) rShowForm(); });
if(RAMADAN_CHARITY_NAME){const g=document.querySelector('.ram__give'); if(g) g.innerHTML=`<b>10% of every bundle</b> goes to ${escHtml(RAMADAN_CHARITY_NAME)}.`;}
// For the preview only: lets the page show both versions, with and without the charity line.
window.fitoRamadanCharity=on=>{RAMADAN_CHARITY=!!on; if(days.length) rDraw(); else document.querySelectorAll('[data-charity]').forEach(e=>e.hidden=!on);};
if(days.length) rDraw(); else document.querySelectorAll('[data-charity]').forEach(e=>e.hidden=!RAMADAN_CHARITY);
}
