/* মাহিম এগ্রো রংপুর: PIN lock, first-run reset, cow delete */
(()=>{
'use strict';
const PIN_KEY='mar_pin_v1', RESET_KEY='mar_clean_start_v1';
const css=`#marPinGate{position:fixed;inset:0;z-index:999999;background:#f4f7f4;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,"Noto Sans Bengali",sans-serif}#marPinGate .panel{width:min(420px,100%);background:white;border:1px solid #dce6de;border-radius:18px;padding:22px;box-shadow:0 12px 40px #0002}#marPinGate h2{margin:0 0 8px;color:#176b3a}#marPinGate p{font-size:13px;color:#66736a}#marPinGate input{width:100%;padding:13px;border:1px solid #cbd9ce;border-radius:10px;font-size:22px;letter-spacing:8px;text-align:center;margin:7px 0}#marPinGate button{width:100%;padding:12px;border:0;border-radius:10px;background:#176b3a;color:white;font-weight:700;margin-top:8px}#marPinGate .msg{min-height:20px;color:#b42318;letter-spacing:0;font-size:13px}`;
const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
const gate=document.createElement('div');gate.id='marPinGate';gate.innerHTML=`<div class="panel"><h2>🐄 মাহিম এগ্রো রংপুর</h2><p id="marPinIntro">অ্যাপ খুলতে ৪ সংখ্যার PIN দিন।</p><div id="marPinFields"></div><button id="marPinSubmit">প্রবেশ করুন</button><div class="msg" id="marPinMsg"></div></div>`;document.body.appendChild(gate);
const enc=new TextEncoder();
const toHex=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
async function hashPin(pin,salt){const key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);return toHex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:Uint8Array.from(salt.match(/../g),x=>parseInt(x,16)),iterations:120000,hash:'SHA-256'},key,256))}
function pinData(){try{return JSON.parse(localStorage.getItem(PIN_KEY)||'null')}catch(_){return null}}
const fields=document.getElementById('marPinFields'), intro=document.getElementById('marPinIntro'), msg=document.getElementById('marPinMsg'), submit=document.getElementById('marPinSubmit');
function field(id,placeholder){return `<input id="${id}" type="password" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]{4}" placeholder="${placeholder}" aria-label="${placeholder}">`}
let mode=pinData()?'unlock':'setup';
function draw(){
 if(mode==='setup'){intro.textContent='প্রথমবার ব্যবহারের জন্য ৪ সংখ্যার PIN তৈরি করুন।';fields.innerHTML=field('marPinOne','নতুন PIN')+field('marPinTwo','আবার PIN লিখুন');submit.textContent='PIN সেট করে প্রবেশ করুন'}
 else{intro.textContent='অ্যাপ খুলতে আপনার ৪ সংখ্যার PIN দিন।';fields.innerHTML=field('marPinOne','৪ সংখ্যার PIN');submit.textContent='প্রবেশ করুন'}
 msg.textContent='';
}
function valid(v){return /^\d{4}$/.test(v)}
submit.addEventListener('click',async()=>{
 try{
 const one=document.getElementById('marPinOne')?.value||'';
 if(!valid(one)){msg.textContent='ঠিক ৪টি সংখ্যা লিখুন।';return}
 if(mode==='setup'){
 const two=document.getElementById('marPinTwo')?.value||'';
 if(one!==two){msg.textContent='দুইবারের PIN মিলছে না।';return}
 const salt=toHex(crypto.getRandomValues(new Uint8Array(16)));const hash=await hashPin(one,salt);
 localStorage.setItem(PIN_KEY,JSON.stringify({salt,hash,createdAt:new Date().toISOString()}));
 unlock();
 }else{
 const data=pinData();const hash=await hashPin(one,data.salt);
 if(hash!==data.hash){msg.textContent='PIN সঠিক নয়। আবার চেষ্টা করুন।';return}
 unlock();
 }
 }catch(e){msg.textContent='PIN যাচাই করা যাচ্ছে না। ইন্টারনেট-সুরক্ষিত HTTPS ঠিকানা থেকে অ্যাপ খুলুন।'}
});
function unlock(){gate.remove();document.body.dataset.marUnlocked='yes'}
draw();
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&document.getElementById('marPinGate'))submit.click()});

/* একবারের পরিষ্কার শুরু: স্থানীয় পুরোনো হিসাব মুছে ফেলে; ব্যাকআপ ফাইল অক্ষত থাকে। */
async function clearOldLocalData(){
 if(localStorage.getItem(RESET_KEY)==='done')return;
 try{
 const req=indexedDB.open('mahim_agro_rangpur_v1',1);
 await new Promise((resolve,reject)=>{req.onsuccess=resolve;req.onerror=()=>reject(req.error);req.onupgradeneeded=()=>{}});
 const database=req.result;
 if(database.objectStoreNames.contains('records')){
  await new Promise((resolve,reject)=>{const tx=database.transaction('records','readwrite');tx.objectStore('records').clear();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
 }
 database.close();
 localStorage.setItem(RESET_KEY,'done');
 if(typeof window.refresh==='function')await window.refresh();
 }catch(e){console.error('প্রাথমিক ডেটা পরিষ্কার হয়নি',e)}
}
/* অ্যাপের DB চালু হওয়ার সময়ের পর পুরোনো লোকাল হিসাব পরিষ্কার। */
window.addEventListener('load',()=>setTimeout(clearOldLocalData,700));

/* গরুর তালিকায় ডিলিট বাটন এবং একই নামের গরু আলাদা চেনার জন্য তারিখ */
const oldRender=window.render;
if(typeof oldRender==='function'){
 window.render=function(){
  oldRender();
  const list=document.getElementById('cowList');
  if(!list)return;
  list.querySelectorAll('.item').forEach((item)=>{
   const open=item.querySelector('button[onclick^="detail("]');
   if(!open)return;
   const match=open.getAttribute('onclick').match(/detail\('([^']+)'\)/);
   if(!match)return;
   const id=match[1];
   if(item.querySelector('.mar-cow-delete'))return;
   const del=document.createElement('button');del.className='danger mar-cow-delete';del.textContent='ডিলিট';del.style.padding='8px 10px';del.onclick=()=>window.deleteCowRecord(id);
   item.appendChild(del);
  });
 };
}
window.deleteCowRecord=async function(id){
 const cow=window.__marGetCow?window.__marGetCow(id):null;
 if(!cow){alert('গরুটি পাওয়া যায়নি।');return}
 const related=window.__marGetEntries?window.__marGetEntries(id):[];
 if(!confirm(`“${cow.name}” এবং তার সঙ্গে যুক্ত ${related.length}টি হিসাব ডিলিট করতে চাও? এই কাজটি পরে ফিরিয়ে আনা যাবে না। আগে ব্যাকআপ আছে নিশ্চিত হও।`))return;
 try{
 const dbReq=indexedDB.open('mahim_agro_rangpur_v1',1);
 const database=await new Promise((resolve,reject)=>{dbReq.onsuccess=()=>resolve(dbReq.result);dbReq.onerror=()=>reject(dbReq.error)});
 await new Promise((resolve,reject)=>{
  const tx=database.transaction('records','readwrite'),store=tx.objectStore('records'),now=new Date().toISOString();
  const c={...cow,deleted:true,updatedAt:now};store.put(c);
  related.forEach(e=>store.put({...e,deleted:true,updatedAt:now}));
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
 });
 database.close();if(typeof window.refresh==='function')await window.refresh();
 const detail=document.getElementById('cowDetail');if(detail)detail.classList.add('hidden');
 alert('গরু ও তার সংশ্লিষ্ট হিসাব ডিলিট হয়েছে।');
 }catch(e){alert('ডিলিট করা যায়নি: '+e.message)}
};
/* বর্তমান অ্যাপের ডেটা ফাংশনগুলোকে নিরাপদভাবে পড়ার জন্য ছোট public bridge */
const bridgeTimer=setInterval(()=>{
 try{
  if(typeof window.cows==='function'&&typeof window.entries==='function'){
   window.__marGetCow=id=>window.cows().find(x=>x.id===id);
   window.__marGetEntries=id=>window.entries().filter(x=>x.cowId===id);
   clearInterval(bridgeTimer);
  }
 }catch(_){}
},100);

/* সেটিংসে PIN পরিবর্তনের ব্যবস্থা */
function addPinSettings(){
 const section=document.getElementById('settings');if(!section||document.getElementById('marPinSettings'))return;
 const card=document.createElement('div');card.className='card';card.id='marPinSettings';
 card.innerHTML=`<h2>অ্যাপের ৪ সংখ্যার PIN</h2><p class="muted">অ্যাপের হোম স্ক্রিন আইকন থেকে প্রতিবার নতুন করে খুললে PIN চাইবে। ভেতরে পেজ বদলালে আবার PIN চাইবে না।</p><label>বর্তমান PIN</label><input id="marOldPin" type="password" inputmode="numeric" maxlength="4"><label>নতুন PIN</label><input id="marNewPin" type="password" inputmode="numeric" maxlength="4"><label>নতুন PIN আবার লিখুন</label><input id="marNewPin2" type="password" inputmode="numeric" maxlength="4"><button class="primary" id="marChangePin">PIN পরিবর্তন</button><p class="muted" id="marPinChangeMsg"></p>`;
 section.insertBefore(card,section.firstChild);
 document.getElementById('marChangePin').addEventListener('click',async()=>{
  const old=document.getElementById('marOldPin').value,n=document.getElementById('marNewPin').value,n2=document.getElementById('marNewPin2').value,out=document.getElementById('marPinChangeMsg'),data=pinData();
  if(!valid(old)||!valid(n)||!valid(n2)){out.textContent='সব ঘরে ৪ সংখ্যার PIN লিখুন।';return}
  if(await hashPin(old,data.salt)!==data.hash){out.textContent='বর্তমান PIN সঠিক নয়।';return}
  if(n!==n2){out.textContent='নতুন PIN দুইবার মিলছে না।';return}
  const salt=toHex(crypto.getRandomValues(new Uint8Array(16)));localStorage.setItem(PIN_KEY,JSON.stringify({salt,hash:await hashPin(n,salt),createdAt:new Date().toISOString()}));
  out.textContent='PIN পরিবর্তন হয়েছে। পরেরবার অ্যাপ খুলতে নতুন PIN ব্যবহার করুন।';
  ['marOldPin','marNewPin','marNewPin2'].forEach(id=>document.getElementById(id).value='');
 });
}
addPinSettings();
document.querySelector('nav button[data-tab="settings"]')?.addEventListener('click',addPinSettings);
})();
