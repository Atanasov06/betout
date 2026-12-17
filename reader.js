'use strict';
const button=document.querySelector('button');
button.onclick=()=>location.reload();
function show(message,canRetry=true){
  document.querySelector('p').textContent=message;
  document.querySelector('i').hidden=true;
  document.querySelector('iframe')?.remove();
  button.hidden=!canRetry;
}
async function run(){
 const access=location.hash.slice(1);
 if(!/^[a-f0-9]{32}$/i.test(access))return show('Отвори пълния линк, който си получил, включително частта след знака #.',false);
 if(!('serviceWorker' in navigator) || !crypto.subtle || !window.DecompressionStream)
   return show('За да отвориш демото, копирай целия линк в актуална версия на Chrome или Safari.');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(access.match(/../g),v=>parseInt(v,16)),{name:'AES-GCM'},false,['decrypt']);
 const parts=new Map();
 async function decode(name) {
   const r=await fetch('./'+name+'.bin',{credentials:'omit'});
   if(!r.ok)throw Error('Missing part');
   const encrypted=new Uint8Array(await r.arrayBuffer());
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:encrypted.slice(0,12),
     additionalData:new TextEncoder().encode(name)},key,encrypted.subarray(12));
   const stream=new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
   return new Uint8Array(await new Response(stream).arrayBuffer());
 }
 const files=JSON.parse(new TextDecoder().decode(await decode('directory')));
 function part(id){
   if(!parts.has(id)){
     const task=decode(id).catch(e=>{parts.delete(id);throw e});
     parts.set(id,task);
     if(parts.size>8)parts.delete(parts.keys().next().value);
   }
   const item=parts.get(id);parts.delete(id);parts.set(id,item);
   return item;
 }
 navigator.serviceWorker.addEventListener('message', async event=>{
   if(event.data?.type!=='read84'||!event.ports[0])return;
   const port=event.ports[0],file=event.data.file;
   try{
     if(!Object.hasOwn(files,file))return port.postMessage(null);
     const [id,start,length]=files[file];
     const bytes=await part(id);
     const buffer=bytes.slice(start,start+length).buffer;
     port.postMessage({buffer},[buffer]);
   }catch{port.postMessage(null);show('Зареждането прекъсна. Провери интернет връзката си и опитай отново.')}
 });
 const sw=async()=>{
   await navigator.serviceWorker.register('./bridge.js',{scope:'./'});
   const reg=await navigator.serviceWorker.ready;
   const channel=new MessageChannel();
   return new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('No response')),12000);
     channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data)};
     reg.active.postMessage('identify',[channel.port2]);
   });
 };
 const [id]=await Promise.all([sw(),...['index.html','rive/rive.wasm','rive/betout-characters.riv'].map(k=>part(files[k][0]))]);
 const frame=document.createElement('iframe');
 frame.title='BETOUT · Демо 84';
 frame.referrerPolicy='no-referrer';
 frame.allow='fullscreen';
 frame.style.visibility='hidden';
 frame.onload=()=>{
   if(!frame.contentDocument?.querySelector('#root'))return show('Демото не се зареди. Отвори целия линк в Chrome и опитай отново.');
   frame.style.visibility='visible';
 };
 frame.src='./view/'+encodeURIComponent(id)+'/?lang=bg';
 document.body.append(frame);
}
run().catch(e=>show(e.name==='OperationError'?'Линкът е невалиден. Копирай целия адрес от съобщението.':'Отвори пълния линк в Chrome или Safari и провери интернет връзката си.'));
