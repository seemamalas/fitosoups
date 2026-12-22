/* Ramadan bundle: 8 packs of one flavour, AED 320, 10% of the price to charity.
   Orders can be several bundles, delivered at once or split into weekly drops.
   PREVIEW: the button does not send anything yet. */
{
const R_PRICE=320, R_PACKS=8, R_CHARITY=.10;
const R_WEEKS=[new Date(2027,1,1),new Date(2027,1,8),new Date(2027,1,15),new Date(2027,1,22),new Date(2027,2,1)];
const ids=FLAVOURS.filter(f=>f.avail).map(f=>f.id);
const nameOf=id=>FLAVOURS.find(f=>f.id===id).name;
let bundles=[ids.includes('addas')?'addas':ids[0]], weekly=false;
const $=i=>document.getElementById(i);
const opts=v=>ids.map(id=>`<option value="${id}"${id===v?' selected':''}>${nameOf(id)}</option>`).join('');
for(const w of R_WEEKS){const o=document.createElement('option');o.textContent='Week of '+fmt(w);$('ramStart').appendChild(o);}
function draw(){
  $('ramList').innerHTML=bundles.map((v,i)=>`<div class="ram__bundle"><span>Bundle ${i+1}</span><select data-i="${i}" id="ramB${i}" aria-label="Flavour for bundle ${i+1}">${opts(v)}</select>${bundles.length>1?`<button type="button" class="ram__x" data-x="${i}" aria-label="Remove bundle ${i+1}">×</button>`:''}</div>`).join('');
  const n=bundles.length,total=R_PRICE*n,packs=R_PACKS*n;
  const count={};bundles.forEach(id=>count[id]=(count[id]||0)+R_PACKS);
  $('ramRows').innerHTML=Object.entries(count).map(([id,p])=>`<div class="box-summary__row"><span>${nameOf(id)}</span><span>${p} packs</span></div>`).join('')
    +`<div class="box-summary__row"><span>${n} bundle${n>1?'s':''} × ${money(R_PRICE)}</span><span>${money(total)}</span></div>`;
  $('ramTotal').textContent=money(total);
  $('ramGive').textContent=money(total*R_CHARITY);
  $('ramOnce').setAttribute('aria-pressed',!weekly);$('ramWeekly').setAttribute('aria-pressed',weekly);
  $('ramWeeksRow').hidden=!weekly;
  const s=$('ramStart').selectedIndex, drops=Math.min(weekly?+$('ramWeeks').value:1,R_WEEKS.length-s);
  const per=Array.from({length:drops},(_,k)=>Math.floor(packs/drops)+(k<packs%drops?1:0));
  $('ramDrops').innerHTML=per.map((p,k)=>`<li>Week of ${fmt(R_WEEKS[s+k])}: ${p} packs</li>`).join('');
}
$('ramList').addEventListener('change',e=>{const i=e.target.dataset.i;if(i!==undefined){bundles[+i]=e.target.value;draw();}});
$('ramList').addEventListener('click',e=>{const x=e.target.dataset.x;if(x!==undefined){bundles.splice(+x,1);draw();}});
$('ramAdd').addEventListener('click',()=>{bundles.push(ids[bundles.length%ids.length]);draw();});
$('ramOnce').addEventListener('click',()=>{weekly=false;draw();});
$('ramWeekly').addEventListener('click',()=>{weekly=true;draw();});
$('ramStart').addEventListener('change',draw);$('ramWeeks').addEventListener('change',draw);
$('ramGo').addEventListener('click',()=>toast('Preview only: nothing was sent.'));
draw();
}
