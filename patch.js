/* মাহিম এগ্রো রংপুর - নিরাপদ PIN ব্যবস্থা */
(()=>{
'use strict';

const PIN_KEY='mar_pin_v1';

const css=`
#marPinGate{
position:fixed;inset:0;z-index:999999;
background:#f4f7f4;display:flex;
align-items:center;justify-content:center;
padding:20px;font-family:system-ui,sans-serif
}
#marPinGate .panel{
width:min(420px,100%);background:white;
border:1px solid #dce6de;border-radius:18px;
padding:22px;box-shadow:0 12px 40px #0002
}
#marPinGate h2{color:#176b3a}
#marPinGate input{
width:100%;padding:13px;box-sizing:border-box;
border:1px solid #cbd9ce;border-radius:10px;
font-size:22px;letter-spacing:8px;text-align:center;
margin:7px 0
}
#marPinGate button{
width:100%;padding:12px;border:0;
border-radius:10px;background:#176b3a;
color:white;font-weight:700;margin-top:8px
}
#marPinGate .msg{color:#b42318;font-size:13px}
`;
const style=document.createElement('style');
style.textContent=css;
document.head.appendChild(style);

const gate=document.createElement('div');
gate.id='marPinGate';
gate.innerHTML=`
<div class="panel">
<h2>🐄 মাহিম এগ্রো রংপুর</h2>
<p id="marPinIntro"></p>
<div id="marPinFields"></div>
<button id="marPinSubmit"></button>
<div class="msg" id="marPinMsg"></div>
</div>`;
document.body.appendChild(gate);

const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b))
.map(x=>x.toString(16).padStart(2,'0')).join('');

async function hashPin(pin,salt){
const key=await crypto.subtle.importKey(
'raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
return hex(await crypto.subtle.deriveBits({
name:'PBKDF2',
salt:Uint8Array.from(salt.match(/../g),x=>parseInt(x,16)),
iterations:120000,hash:'SHA-256'
},key,256));
}

function pinData(){
try{return JSON.parse(localStorage.getItem(PIN_KEY)||'null')}
catch(e){return null}
}

const fields=document.getElementById('marPinFields');
const intro=document.getElementById('marPinIntro');
const msg=document.getElementById('marPinMsg');
const submit=document.getElementById('marPinSubmit');

function valid(v){return /^\d{4}$/.test(v)}

let mode=pinData()?'unlock':'setup';

function field(id,placeholder){
return `<input id="${id}" type="password"
inputmode="numeric" maxlength="4"
placeholder="${placeholder}">`;
}

function draw(){
if(mode==='setup'){
intro.textContent='আপনার ৪ সংখ্যার PIN তৈরি করুন।';
fields.innerHTML=field('marPinOne','নতুন PIN')+
field('marPinTwo','আবার PIN লিখুন');
submit.textContent='PIN সেট করে প্রবেশ করুন';
}else{
intro.textContent='অ্যাপ খুলতে PIN দিন।';
fields.innerHTML=field('marPinOne','৪ সংখ্যার PIN');
submit.textContent='প্রবেশ করুন';
}
msg.textContent='';
}

function unlock(){
gate.remove();
document.body.dataset.marUnlocked='yes';
}

submit.addEventListener('click',async()=>{
try{
const one=document.getElementById('marPinOne')?.value||'';
if(!valid(one)){
msg.textContent='৪ সংখ্যার PIN লিখুন।';
return;
}

if(mode==='setup'){
const two=document.getElementById('marPinTwo')?.value||'';
if(one!==two){
msg.textContent='PIN মিলছে না।';
return;
}
const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
const hash=await hashPin(one,salt);
localStorage.setItem(PIN_KEY,JSON.stringify({
salt,hash,createdAt:new Date().toISOString()
}));
unlock();
}else{
const data=pinData();
const hash=await hashPin(one,data.salt);
if(hash!==data.hash){
msg.textContent='PIN সঠিক নয়।';
return;
}
unlock();
}
}catch(e){
msg.textContent='PIN যাচাই করা যাচ্ছে না।';
}
});

draw();

document.addEventListener('keydown',e=>{
if(e.key==='Enter'&&document.getElementById('marPinGate'))
submit.click();
});

/* PIN পরিবর্তনের ব্যবস্থা */
function addPinSettings(){
const section=document.getElementById('settings');
if(!section||document.getElementById('marPinSettings'))return;

const card=document.createElement('div');
card.className='card';
card.id='marPinSettings';

card.innerHTML=`
<h2>অ্যাপের ৪ সংখ্যার PIN</h2>
<p>PIN পরিবর্তন করতে নিচের তথ্য দিন।</p>
<label>বর্তমান PIN</label>
<input id="marOldPin" type="password" inputmode="numeric" maxlength="4">
<label>নতুন PIN</label>
<input id="marNewPin" type="password" inputmode="numeric" maxlength="4">
<label>নতুন PIN আবার লিখুন</label>
<input id="marNewPin2" type="password" inputmode="numeric" maxlength="4">
<button class="primary" id="marChangePin">PIN পরিবর্তন</button>
<p id="marPinChangeMsg"></p>
`;

section.insertBefore(card,section.firstChild);

document.getElementById('marChangePin').addEventListener('click',async()=>{
const old=document.getElementById('marOldPin').value;
const n=document.getElementById('marNewPin').value;
const n2=document.getElementById('marNewPin2').value;
const out=document.getElementById('marPinChangeMsg');
const data=pinData();

if(!valid(old)||!valid(n)||!valid(n2)){
out.textContent='সব ঘরে ৪ সংখ্যার PIN লিখুন।';
return;
}
if(await hashPin(old,data.salt)!==data.hash){
out.textContent='বর্তমান PIN সঠিক নয়।';
return;
}
if(n!==n2){
out.textContent='নতুন PIN মিলছে না।';
return;
}

const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
localStorage.setItem(PIN_KEY,JSON.stringify({
salt,hash:await hashPin(n,salt),
createdAt:new Date().toISOString()
}));

out.textContent='PIN সফলভাবে পরিবর্তন হয়েছে।';
['marOldPin','marNewPin','marNewPin2']
.forEach(id=>document.getElementById(id).value='');
});
}

addPinSettings();
document.querySelector('nav button[data-tab="settings"]')
?.addEventListener('click',addPinSettings);

})();
