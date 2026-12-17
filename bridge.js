// Pass only requests in this preview's directory back to the active viewer.
// No keys, decrypted files or responses are persisted in the worker.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  if(event.data==='identify' && event.source && event.ports[0])event.ports[0].postMessage(event.source.id);
});
const base=new URL('./view/',self.registration.scope);
self.addEventListener('fetch',event=>{
  const u=new URL(event.request.url);
  if(u.origin!==base.origin || !u.pathname.startsWith(base.pathname))return;
  event.respondWith(serve(event,u).catch(()=>new Response('Unavailable',{status:503})));
});
async function serve(event,u){
  const [id,...segments]=u.pathname.slice(base.pathname.length).split('/');
  const parent=await self.clients.get(decodeURIComponent(id));
  if(!parent || !parent.url.startsWith(self.registration.scope))return new Response('Inactive',{status:410});
  const file=segments.map(decodeURIComponent).join('/') || 'index.html';
  const pipe=new MessageChannel();
  const reply=await new Promise((resolve,reject)=>{
    const deadline=setTimeout(()=>reject(new Error('Timeout')),60000);
    pipe.port1.onmessage=({data})=>{clearTimeout(deadline);pipe.port1.close();resolve(data)};
    parent.postMessage({type:'read84',file},[pipe.port2]);
  });
  if(!reply?.buffer)return new Response('Missing',{status:404});
  const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',
    json:'application/json',svg:'image/svg+xml',wasm:'application/wasm',png:'image/png',jpg:'image/jpeg',
    webp:'image/webp',mp4:'video/mp4',pbf:'application/x-protobuf',txt:'text/plain; charset=utf-8'};
  const headers={'Content-Type':types[file.split('.').pop()]||'application/octet-stream',
    'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
  const range=event.request.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/);
  if(range){
    const len=reply.buffer.byteLength;
    const start=+range[1], end=range[2]?Math.min(+range[2],len-1):len-1;
    if(start>end)return new Response(null,{status:416});
    headers['Content-Range']='bytes '+start+'-'+end+'/'+len;
    return new Response(reply.buffer.slice(start,end+1),{status:206,headers});
  }
  return new Response(reply.buffer,{headers});
}
