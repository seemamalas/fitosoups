/* Products, prices and delivery rules. Shared by the box builder and the cart. */
const PRICE=45, MIN=4, CUBES=4, SERV=2, DELIVERY=15;
// How a soupscription is paid. 'go': box by box, at least SUB_MIN_BOXES boxes.
// 'p6': six boxes paid up front, with an extra saving on top of the subscriber saving.
// legal.js has the same rules in the terms.
const SUB_MIN_BOXES=2, PREPAY_PAUSES=2;
const PLANS={go:{boxes:0,extra:0},p6:{boxes:6,extra:.05}};
const planOf=b=>PLANS[(b&&b.plan)||'go']||PLANS.go;
const round2=x=>Math.round(x*100)/100;
// Update 56: deliveries per time slot (4 from 28 November 2026; it was 3), and no more than DAY_LIMIT a day in all,
// subscribers' boxes included. The sheet sends the live numbers back, so they can change there too.
const SLOT_LIMIT=4, DAY_LIMIT=8;
// Delivery days and their time slots (0 = Sunday ... 6 = Saturday), from update 56:
// Saturdays and Sundays 10:00 to 13:00; Mondays the evening; Wednesdays and Thursdays 10:00 to 13:00, 14:00 to 17:00 and the evening.
// No deliveries on Tuesdays or Fridays. The Google Sheet script has the same rules and refuses anything else.
const SLOT_TIMES=['10:00 to 13:00','14:00 to 17:00','19:00 to 21:00'];
const DAY_SLOTS={6:['10:00 to 13:00'],0:['10:00 to 13:00'],1:['19:00 to 21:00'],
  3:['10:00 to 13:00','14:00 to 17:00','19:00 to 21:00'],4:['10:00 to 13:00','14:00 to 17:00','19:00 to 21:00']};
// Closed: no deliveries 24 December 2026 to 6 January 2027 (Seema's holiday; update 60: from 24 December, was 26; Thursday 7 January is the first day back). Those days can't be picked.
// Update 59: also Saturday 16 and Sunday 17 January 2027 (Seema's stand at The Farmers Market). The sheet has the same list.
const CLOSED=[[new Date(2026,11,24),new Date(2027,0,6)],[new Date(2027,0,16),new Date(2027,0,17)]];
const isClosedDay=d=>CLOSED.some(([a,b])=>d>=a&&d<=b);
const LAUNCH_DAY=new Date(2026,10,7), LEAD_DAYS=7, BOOK_AHEAD_DAYS=28;
// The days a booking takes a place in its slot: a soupscription comes back every 4 weeks,
// so it needs room then too (the sheet checks the same three).
const slotDays=(mode,first)=>Array.from({length:mode==='sub'?3:1},(_,k)=>{const d=new Date(first);d.setDate(d.getDate()+28*k);return d;});
// Delivery: free for early subscribers (the first fifty), AED 15 on every other box.
const delFor=m=>m==='sub'?0:DELIVERY;

const FLAVOURS=[
  {id:'caramel',name:'Caramel',c:'#DB7814',sub:'Butternut squash & sweet potato',tag:'Best seller',avail:true,
   desc:'Velvety and naturally sweet, warmed through with cinnamon and nutmeg.',
   ing:'Butternut squash, water, sweet potato, red onion, honey, olive oil, salt, cinnamon, nutmeg, black pepper.',
   diet:['Vegetarian','No gluten'],note:'Contains honey',ar:''},
  {id:'green',name:'Green Goddess',c:'#819C35',sub:'Pea, broccoli & basil',tag:'Fan favourite',avail:true,
   desc:'Bright and green: sweet peas, broccoli and fresh basil. Best with a squeeze of lemon.',
   ing:'Peas, water, white onion, broccoli, courgette, olive oil, basil, salt, black pepper.',
   diet:['Vegan','No gluten'],note:'',ar:''},
  {id:'addas',name:"B'addass",c:'#C0662B',sub:'Red lentil with cumin',tag:'TETA LOVES THIS',avail:true,
   desc:'Red lentils, carrot and cumin, with a little rice for body.',
   ing:'Water, red onion, red lentils, carrot, rice, olive oil, salt, cumin, white pepper, black pepper.',
   diet:['Vegan','No gluten'],note:'',ar:'عدس'},
  // POM POM: on sale from 21 November 2026 (update 52). stock:true means the sheet says how many packs
  // are left (FITO > Set POM POM packs to sell); the box builder shows it and stops at 0. No limit per box.
  {id:'pompom',name:'POM POM',c:'#D2352B',sub:'Roasted tomato & red pepper',tag:'New',avail:true,stock:true,
   desc:'Oven-roasted tomatoes and red pepper with a touch of smoked paprika, blended silky with white beans instead of cream.',
   ing:'Tomatoes, white onion, red pepper, white beans, carrot, water, olive oil, garlic, basil, tomato paste, salt, smoked paprika, black pepper.',
   diet:['Vegan','No gluten'],note:'',ar:''}
];
// Add-ons. Crunch is off the website for now (15 November 2026). To bring it back, move its line
// from CRUNCH into TOPPINGS: TOPPINGS=[CRUNCH];
// name stays 'Croutons': it is the column in the sheet. label is what customers see.
const CRUNCH={id:'croutons',name:'Croutons',label:'Crunch',desc:'Sourdough parmesan croutons',price:15,sub:'Homemade, per bag',
   note:'Sourdough bread (wheat flour, water, salt), olive oil, parmesan cheese (milk), salt, black pepper',allerg:'Contains wheat (gluten) and milk'};
const TOPPINGS=[];
// Subscriber savings: the bigger the box, the bigger the discount.
const TIERS=[{min:16,pct:.18},{min:10,pct:.15},{min:6,pct:.12},{min:4,pct:.08}];
const discountFor=n=>{for(const t of TIERS) if(n>=t.min) return t.pct; return 0;};
