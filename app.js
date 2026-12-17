const DB_NAME='mahim_agro_rangpur_v1', STORE='records', CFG_KEY='mar_cfg';

let db, records=[];
let cfg=JSON.parse(localStorage.getItem(CFG_KEY)||'{}');
let accessToken=localStorage.getItem('mar_access')||'';
let userId=localStorage.getItem('mar_uid')||'';

const $=id=>document.getElementById(id);

const today=()=>{
 const d=new Date();
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
};

const money=n=>'৳'+(Number(n)||0).toLocaleString('en-IN',{maximumFractionDigits:2});
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(16).slice(2);

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

function dateBD(value){
 if(!value)return 'তারিখ নেই';
 const p=String(value).slice(0,10).split('-');
 if(p.length!==3)return value;
 return p[2]+'/'+p[1]+'/'+p[0].slice(-2);
}

function openDB(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,1);
  req.onupgradeneeded=()=>{
   if(!req.result.objectStoreNames.contains(STORE)){
    req.result.createObjectStore(STORE,{keyPath:'id'});
   }
  };
  req.onsuccess=()=>{db=req.result;resolve()};
  req.onerror=()=>reject(req.error);
 });
}

function getAll(){
 return new Promise((resolve,reject)=>{
  const q=db.transaction(STORE).objectStore(STORE).getAll();
  q.onsuccess=()=>resolve(q.result);
  q.onerror=()=>reject(q.error);
 });
}

function saveRecord(x){
 return new Promise((resolve,reject)=>{
  const q=db.transaction(STORE,'readwrite').objectStore(STORE).put(x);
  q.onsuccess=()=>resolve();
  q.onerror=()=>reject(q.error);
 });
}

function allCows(){
 return records.filter(x=>x.kind==='cow'&&!x.deleted);
}

function cows(){
 return allCows().filter(x=>!x.sold);
}

function soldCows(){
 return allCows().filter(x=>!!x.sold);
}

function entries(){
 return records.filter(x=>x.kind==='entry'&&!x.deleted);
}

function flow(type){
 if(['sell','milk_sale','calf_sale','other_income'].includes(type))return 'income';
 if(['buy','food','medicine','other_expense'].includes(type))return 'expense';
 return 'none';
}

function typeName(t){
 return ({
  food:'খাদ্য খরচ',
  medicine:'মেডিসিন / চিকিৎসা',
  milk:'দুধ উৎপাদন',
  breeding:'প্রজনন / বাচ্চা',
  buy:'গরু ক্রয়',
  sell:'গরু বিক্রয়',
  milk_sale:'দুধ বিক্রির আয়',
  calf_sale:'বাছুর বিক্রির আয়',
  other_expense:'অন্যান্য ব্যয়',
  other_income:'অন্যান্য আয়'
 })[t]||t;
}

function show(tab){
 document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));
 $(tab).classList.remove('hidden');
 document.querySelectorAll('nav button').forEach(b=>{
  b.classList.toggle('active',b.dataset.tab===tab);
 });
 render();
}

document.querySelectorAll('nav button').forEach(b=>{
 b.addEventListener('click',()=>show(b.dataset.tab));
});

function sum(list,kind){
 return list.filter(x=>flow(x.type)===kind)
  .reduce((a,x)=>a+(Number(x.amount)||0),0);
}

/* বিক্রি হওয়া গরুর পুরোনো লেনদেন চলতি খামারের হিসাবে আসবে না।
   তবে গরু বিক্রির এন্ট্রি আয় হিসেবে থাকবে। */

function farmEntries(){
 const cowMap=new Map(allCows().map(c=>[c.id,c]));
 return entries().filter(e=>{
  if(!e.cowId)return true;
  const cow=cowMap.get(e.cowId);
  if(!cow)return true;
  if(!cow.sold)return true;
  return e.type==='sell';
 });
}

function updateStatus(){
 const online=navigator.onLine;
 $('net').textContent=online?'ইন্টারনেট সংযুক্ত':'অফলাইন';
 $('net').className='pill '+(online?'':'off');
 $('syncState').textContent=accessToken?'ক্লাউড অ্যাকাউন্ট যুক্ত':'ক্লাউড সিঙ্ক সেটআপ বাকি';
 $('localCount').textContent='স্থানীয় সেভ: '+records.length;
}

function addIncomeOptions(){
 const select=$('entryType');
 if(!select)return;

 const existing=[...select.options].map(o=>o.value);
 const newOptions=[
  ['milk_sale','দুধ বিক্রির আয়'],
  ['calf_sale','বাছুর বিক্রির আয়']
 ];

 newOptions.forEach(([value,label])=>{
  if(!existing.includes(value)){
   const option=document.createElement('option');
   option.value=value;
   option.textContent=label;
   select.appendChild(option);
  }
 });

 const homeActions=document.querySelector('#home .card .row:last-child');
 if(homeActions&&!$('quickIncomeButton')){
  const btn=document.createElement('button');
  btn.id='quickIncomeButton';
  btn.className='secondary';
  btn.textContent='+ আয় যোগ করুন';
  btn.addEventListener('click',()=>{
   show('entry');
   $('entryType').value='milk_sale';
   $('entryType').dispatchEvent(new Event('change'));
  });
  homeActions.appendChild(btn);
 }
}

function render(){
 const active=cows();
 const sold=soldCows();
 const e=entries();
 const farm=farmEntries();

 const day=$('dailyDate').value||today();
 const month=day.slice(0,7);

 const todays=farm.filter(x=>x.date===day);
 const monthRows=farm.filter(x=>x.date?.startsWith(month));

 $('todayIncome').textContent=money(sum(todays,'income'));
 $('todayExpense').textContent=money(sum(todays,'expense'));
 $('todayNet').textContent=money(sum(todays,'income')-sum(todays,'expense'));

 $('todayMilk').textContent=todays
  .filter(x=>x.type==='milk')
  .reduce((a,x)=>a+(Number(x.litres)||0),0)
  .toLocaleString('en-IN')+' লিটার';

 $('totalCows').textContent=active.length;
 $('monthIncome').textContent=money(sum(monthRows,'income'));
 $('monthExpense').textContent=money(sum(monthRows,'expense'));
 $('monthNet').textContent=money(sum(monthRows,'income')-sum(monthRows,'expense'));

 $('dailyRows').innerHTML=todays.length
  ?todays.slice().sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||'')).map(rowHTML).join('')
  :'<div class="empty">এই তারিখে কোনো হিসাব নেই। “হিসাব যোগ” থেকে লিখতে পারো।</div>';

 let cowHTML=active.length
  ?active.map(x=>`
   <div class="item">
    <div class="desc">
     <strong>${esc(x.name)}</strong>
     <div class="muted">${esc(x.breed||'জাত উল্লেখ নেই')} · ${esc(x.sex||'')}</div>
    </div>
    <button class="secondary" onclick="detail('${x.id}')">খাতা খুলুন</button>
   </div>`).join('')
  :'<div class="empty">এখনও কোনো সক্রিয় গরু নেই।</div>';

 if(sold.length){
  cowHTML+=`
   <div style="margin-top:16px;padding-top:10px;border-top:2px solid #dce6de">
    <h2>📦 বিক্রি হওয়া গরু / সংরক্ষিত খাতা</h2>
    <p class="muted">এগুলো সক্রিয় গরুর হিসাবে গণনা হয় না। পুরোনো হিসাব সংরক্ষিত আছে।</p>
    ${sold.map(x=>`
     <div class="item">
      <div class="desc">
       <strong>${esc(x.name)}</strong>
       <div class="muted">বিক্রি হয়েছে · ${dateBD(x.soldAt||'')}</div>
      </div>
      <button class="secondary" onclick="detail('${x.id}')">পুরোনো খাতা</button>
     </div>`).join('')}
   </div>`;
 }

 $('cowList').innerHTML=cowHTML;

 $('cowSelect').innerHTML=
  '<option value="">খামারের সাধারণ হিসাব</option>'+
  active.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('');

 $('reportCow').innerHTML=
  '<option value="">সব গরু</option>'+
  allCows().map(x=>`
   <option value="${x.id}">${esc(x.name)}${x.sold?' (বিক্রি হয়েছে)':''}</option>
  `).join('');

 updateStatus();
 renderReport();
}

function rowHTML(x){
 const f=flow(x.type);
 const cow=allCows().find(c=>c.id===x.cowId);
 const amt=x.type==='milk'
  ?(Number(x.litres)||0)+' লিটার'
  :money(x.amount);

 return `
 <div class="item">
  <div class="desc">
   <strong>${esc(x.description||typeName(x.type))}</strong>
   <div class="muted">
    ${esc(typeName(x.type))} · ${esc(cow?.name||'সাধারণ খরচ/আয়')} · ${dateBD(x.date)}
   </div>
  </div>
  <div style="text-align:right">
   <strong class="${f==='income'?'amount-in':f==='expense'?'amount-out':''}">
    ${f==='income'?'+':f==='expense'?'−':''}${amt}
   </strong>
   <div>
    <button class="danger" style="padding:4px 7px;font-size:11px"
     onclick="deleteEntry('${x.id}')">মুছুন</button>
   </div>
  </div>
 </div>`;
}

$('cowForm').addEventListener('submit',async ev=>{
 ev.preventDefault();

 const f=new FormData(ev.target);
 const now=new Date().toISOString();

 const cow={
  id:uid(),
  kind:'cow',
  name:f.get('name').trim(),
  breed:f.get('breed'),
  sex:f.get('sex'),
  age:f.get('age'),
  buyDate:f.get('buyDate'),
  buyPrice:Number(f.get('buyPrice')||0),
  note:f.get('note'),
  createdAt:now,
  updatedAt:now
 };

 await saveRecord(cow);

 if(cow.buyPrice>0){
  await saveRecord({
   id:uid(),
   kind:'entry',
   cowId:cow.id,
   date:cow.buyDate||today(),
   type:'buy',
   amount:cow.buyPrice,
   description:'গরু ক্রয়: '+cow.name,
   createdAt:now,
   updatedAt:now
  });
 }

 ev.target.reset();
 await refresh();
 alert('গরু ও ক্রয়মূল্য সংরক্ষণ হয়েছে।');
});

$('entryForm').addEventListener('submit',async ev=>{
 ev.preventDefault();

 const f=new FormData(ev.target);
 const type=f.get('type');
 const amount=Number(f.get('amount')||0);
 const litres=Number(f.get('litres')||0);
 const cowId=f.get('cowId')||'';

 if(type==='milk'&&litres<=0){
  alert('দুধের লিটার লিখুন।');
  return;
 }

 if(type!=='milk'&&amount<=0){
  alert('টাকার পরিমাণ শূন্যের বেশি লিখুন।');
  return;
 }

 if(type==='sell'){
  if(!cowId){
   alert('গরু বিক্রির জন্য আগে গরু নির্বাচন করো।');
   return;
  }

  const cow=records.find(x=>x.id===cowId&&x.kind==='cow'&&!x.deleted);

  if(!cow){
   alert('নির্বাচিত গরুটি পাওয়া যায়নি।');
   return;
  }

  if(cow.sold){
   alert('এই গরুটি আগে বিক্রি করা হয়েছে।');
   return;
  }
 }

 const now=new Date().toISOString();

 const entry={
  id:uid(),
  kind:'entry',
  date:f.get('date'),
  cowId,
  type,
  amount,
  litres,
  description:f.get('description'),
  extra:f.get('extra'),
  createdAt:now,
  updatedAt:now
 };

 await saveRecord(entry);

 if(type==='sell'&&cowId){
  const cow=records.find(x=>x.id===cowId);

  if(cow){
   cow.sold=true;
   cow.soldAt=entry.date;
   cow.soldPrice=amount;
   cow.saleEntryId=entry.id;
   cow.updatedAt=now;
   await saveRecord(cow);
  }
 }

 ev.target.reset();
 $('entryDate').value=today();
 $('amountWrap').classList.remove('hidden');
 $('litreWrap').classList.add('hidden');

 await refresh();
 show('home');
 $('dailyDate').value=entry.date;
 render();

 alert(type==='sell'
  ?'গরুটি বিক্রির খাতায় সংরক্ষিত হয়েছে। সক্রিয় তালিকা থেকে বাদ দেওয়া হয়েছে।'
  :'হিসাব ফোনে সংরক্ষণ হয়েছে। ইন্টারনেট এলে সিঙ্ক হবে।');
});

$('entryType').addEventListener('change',()=>{
 const milk=$('entryType').value==='milk';
 $('amountWrap').classList.toggle('hidden',milk);
 $('litreWrap').classList.toggle('hidden',!milk);
});

$('dailyDate').addEventListener('change',render);

function detail(id){
 const cow=allCows().find(x=>x.id===id);
 if(!cow)return;

 const rows=entries().filter(x=>x.cowId===id)
  .sort((a,b)=>(b.date||'').localeCompare(a.date||''));

 const inc=sum(rows,'income');
 const exp=sum(rows,'expense');
 const milk=rows.filter(x=>x.type==='milk')
  .reduce((a,x)=>a+(Number(x.litres)||0),0);

 const box=$('cowDetail');
 box.classList.remove('hidden');

 box.innerHTML=`
  <h2>🐄 ${esc(cow.name)} — আলাদা খাতা</h2>
  <div class="muted">
   ${esc(cow.breed||'')} · ${esc(cow.sex||'')} · বয়স: ${esc(cow.age||'উল্লেখ নেই')}
  </div>

  ${cow.sold?`
   <div class="stat exp" style="margin-top:10px">
    <strong>এই গরুটি বিক্রি হয়েছে</strong>
    <div class="muted">বিক্রির তারিখ: ${dateBD(cow.soldAt)}</div>
    <div>বিক্রয়মূল্য: ${money(cow.soldPrice)}</div>
   </div>`:''}

  <div class="grid" style="margin-top:10px">
   <div class="stat"><small>মোট আয়</small><b>${money(inc)}</b></div>
   <div class="stat exp"><small>মোট ব্যয়</small><b>${money(exp)}</b></div>
   <div class="stat"><small>নিট</small><b>${money(inc-exp)}</b></div>
   <div class="stat neutral"><small>মোট দুধ</small><b>${milk} লি.</b></div>
  </div>

  <div style="margin-top:10px">
   ${rows.length?rows.map(rowHTML).join(''):'<div class="empty">এই গরুর হিসাব এখনো নেই।</div>'}
  </div>

  <div class="row">
   ${!cow.sold?`<button class="primary" onclick="prefillCow('${cow.id}')">এই গরুর হিসাব যোগ</button>`:''}
   <button class="danger" onclick="hideDetail()">বন্ধ</button>
  </div>`;

 box.scrollIntoView({behavior:'smooth',block:'start'});
}

function hideDetail(){
 $('cowDetail').classList.add('hidden');
}

function prefillCow(id){
 if(!cows().some(c=>c.id===id)){
  alert('এই গরুটি আর সক্রিয় নেই।');
  return;
 }
 show('entry');
 $('cowSelect').value=id;
}

async function deleteEntry(id){
 if(!confirm('এই হিসাবটি মুছতে চাও?'))return;

 const x=records.find(r=>r.id===id);

 if(x){
  x.deleted=true;
  x.updatedAt=new Date().toISOString();
  await saveRecord(x);
  await refresh();
 }
}

function renderReport(){
 if(!$('monthPick'))return;

 const month=$('monthPick').value||today().slice(0,7);
 const cowId=$('reportCow').value||'';

 let rows;

 if(cowId){
  // নির্দিষ্ট গরুর রিপোর্টে বিক্রি হওয়া গরুর পুরোনো হিসাবও থাকবে।
  rows=entries().filter(x=>x.date?.startsWith(month)&&x.cowId===cowId);
 }else{
  rows=farmEntries().filter(x=>x.date?.startsWith(month));
 }

 const inc=sum(rows,'income');
 const exp=sum(rows,'expense');
 const milk=rows.filter(x=>x.type==='milk')
  .reduce((a,x)=>a+(Number(x.litres)||0),0);

 $('rIncome').textContent=money(inc);
 $('rExpense').textContent=money(exp);
 $('rNet').textContent=money(inc-exp);
 $('rMilk').textContent=milk.toLocaleString('en-IN')+' লিটার';

 $('reportRows').innerHTML=rows.length
  ?rows.sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(rowHTML).join('')
  :'<div class="empty">এই মাসে কোনো হিসাব নেই।</div>';
}

$('monthPick').addEventListener('change',renderReport);
$('reportCow').addEventListener('change',renderReport);

function saveConfig(){
 cfg={
  url:$('sbUrl').value.trim().replace(/\/$/,''),
  key:$('sbKey').value.trim()
 };

 localStorage.setItem(CFG_KEY,JSON.stringify(cfg));
 $('authMsg').textContent='Supabase সেটিংস ফোনে সেভ হয়েছে। SQL সেটআপ করে অ্যাকাউন্ট তৈরি বা লগইন করো।';
}

function headers(extra={}){
 return {
  'apikey':cfg.key,
  'Authorization':'Bearer '+(accessToken||cfg.key),
  'Content-Type':'application/json',
  ...extra
 };
}

async function auth(path){
 if(!cfg.url||!cfg.key)throw Error('আগে Supabase URL ও key সেভ করো।');

 const res=await fetch(cfg.url+'/auth/v1/'+path,{
  method:'POST',
  headers:{apikey:cfg.key,'Content-Type':'application/json'},
  body:JSON.stringify({
   email:$('email').value.trim(),
   password:$('password').value
  })
 });

 const data=await res.json();

 if(!res.ok)throw Error(data.msg||data.message||data.error_description||'অ্যাকাউন্টে সমস্যা হয়েছে');

 accessToken=data.access_token;
 userId=data.user?.id;

 localStorage.setItem('mar_access',accessToken);
 localStorage.setItem('mar_uid',userId);

 $('authMsg').textContent='লগইন সফল। এখন সিঙ্ক করতে পারো।';
 updateStatus();

 return data;
}

async function signup(){
 try{
  await auth('signup');
  alert('অ্যাকাউন্ট তৈরি হয়েছে। ইমেইল নিশ্চিত করতে বললে ইমেইল যাচাই করে তারপর লগইন করো।');
 }catch(e){
  $('authMsg').textContent=e.message;
 }
}

async function login(){
 try{
  await auth('token?grant_type=password');
  await syncNow();
 }catch(e){
  $('authMsg').textContent=e.message;
 }
}

function logout(){
 accessToken='';
 userId='';
 localStorage.removeItem('mar_access');
 localStorage.removeItem('mar_uid');
 updateStatus();
 $('authMsg').textContent='লগআউট হয়েছে। ফোনের স্থানীয় ডেটা অক্ষত আছে।';
}

async function syncNow(){
 if(!navigator.onLine){
  $('authMsg').textContent='এখন অফলাইন। ইন্টারনেট এলে আবার সিঙ্ক করো।';
  return;
 }

 if(!cfg.url||!cfg.key||!accessToken||!userId){
  $('authMsg').textContent='আগে Supabase সেটিংস দিয়ে লগইন করো।';
  return;
 }

 try{
  $('authMsg').textContent='সিঙ্ক হচ্ছে…';

  const local=records.filter(x=>
   !x.syncedAt||String(x.updatedAt||'')>String(x.syncedAt||'')
  );

  if(local.length){
   const payload=local.map(x=>({
    id:x.id,
    user_id:userId,
    data:x,
    updated_at:x.updatedAt||new Date().toISOString()
   }));

   const up=await fetch(cfg.url+'/rest/v1/farm_records?on_conflict=id',{
    method:'POST',
    headers:headers({'Prefer':'resolution=merge-duplicates,return=minimal'}),
    body:JSON.stringify(payload)
   });

   if(!up.ok)throw Error(await up.text());

   for(const x of local){
    x.syncedAt=x.updatedAt||new Date().toISOString();
    await saveRecord(x);
   }
  }

  const get=await fetch(
   cfg.url+'/rest/v1/farm_records?select=id,data,updated_at&order=updated_at.asc',
   {headers:headers()}
  );

  if(!get.ok)throw Error(await get.text());

  const remote=await get.json();

  for(const r of remote){
   const cloud=r.data;
   const localRec=records.find(x=>x.id===r.id);

   if(!localRec||String(cloud.updatedAt||'')>String(localRec.updatedAt||'')){
    await saveRecord({...cloud,syncedAt:new Date().toISOString()});
   }else if(localRec&&!localRec.syncedAt){
    localRec.syncedAt=new Date().toISOString();
    await saveRecord(localRec);
   }
  }

  records=await getAll();

  $('authMsg').textContent='সিঙ্ক সম্পন্ন। সর্বশেষ তথ্য ক্লাউডে আপলোড/ডাউনলোড হয়েছে।';
  updateStatus();
  render();

 }catch(e){
  $('authMsg').textContent='সিঙ্ক হয়নি: '+e.message;
 }
}

async function exportData(){
 const blob=new Blob([
  JSON.stringify({
   app:'Mahim Agro Rangpur',
   version:1,
   exportedAt:new Date().toISOString(),
   records
  },null,2)
 ],{type:'application/json'});

 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);
 a.download='mahim-agro-backup-'+today()+'.json';
 a.click();
 URL.revokeObjectURL(a.href);
}

$('importFile').addEventListener('change',async ev=>{
 const file=ev.target.files[0];
 if(!file)return;

 try{
  const obj=JSON.parse(await file.text());

  if(!Array.isArray(obj.records))throw Error('ফাইলটি সঠিক ব্যাকআপ নয়');

  for(const r of obj.records)await saveRecord(r);

  await refresh();
  alert('ব্যাকআপ ইমপোর্ট হয়েছে।');

 }catch(e){
  alert('ইমপোর্ট করা যায়নি: '+e.message);
 }

 ev.target.value='';
});

window.addEventListener('online',()=>{
 updateStatus();
 if(accessToken)setTimeout(syncNow,1200);
});

window.addEventListener('offline',updateStatus);

async function refresh(){
 records=await getAll();
 render();
}

async function init(){
 await openDB();

 records=await getAll();

 $('dailyDate').value=today();
 $('entryDate').value=today();
 $('monthPick').value=today().slice(0,7);

 $('sbUrl').value=cfg.url||'';
 $('sbKey').value=cfg.key||'';

 addIncomeOptions();
 render();

 if('serviceWorker'in navigator){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
 }

 if(navigator.onLine&&accessToken&&cfg.url&&cfg.key){
  syncNow();
 }
}

init().catch(e=>alert('অ্যাপ চালু করতে সমস্যা: '+e.message));
