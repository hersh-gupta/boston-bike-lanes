import fs from 'fs';
// local metric projection centred on Boston
export const LON0=-71.075,LAT0=42.325,KX=Math.cos(LAT0*Math.PI/180)*111320*1.00085,KY=111074;
export const P=([a,b])=>[(a-LON0)*KX,(b-LAT0)*KY];
export const lines=g=>!g?[]:g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
export const load=n=>JSON.parse(fs.readFileSync('raw/'+n+'.json')).features;
export const norm=s=>(s||'').toLowerCase().replace(/[.,]/g,'').replace(/\bst\b$/,'street').replace(/\bave?\b$/,'avenue').replace(/\brd\b$/,'road').replace(/\bblvd\b$/,'boulevard').replace(/\s+/g,' ').trim();
export function index(feats,get){const C=60,g=new Map();
 feats.forEach((f)=>{const p=get(f);for(const l of lines(f.geometry)){const q=l.map(P);for(let i=1;i<q.length;i++){const a=q[i-1],b=q[i];const s={a,b,p,ang:Math.atan2(b[1]-a[1],b[0]-a[0])};
  for(let x=Math.floor(Math.min(a[0],b[0])/C)-0;x<=Math.floor(Math.max(a[0],b[0])/C);x++)for(let y=Math.floor(Math.min(a[1],b[1])/C);y<=Math.floor(Math.max(a[1],b[1])/C);y++){const k=x+','+y;(g.get(k)||g.set(k,[]).get(k)).push(s)}}}});
 return (m,ang,name,R)=>{let best=null,bs=1e9;const cx=Math.floor(m[0]/C),cy=Math.floor(m[1]/C);
  for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++)for(const s of g.get(x+','+y)||[]){
   const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],L=dx*dx+dy*dy;let t=L?((m[0]-s.a[0])*dx+(m[1]-s.a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));
   const d=Math.hypot(m[0]-s.a[0]-t*dx,m[1]-s.a[1]-t*dy);if(d>R)continue;
   let da=Math.abs(ang-s.ang)%Math.PI;da=Math.min(da,Math.PI-da);if(da>0.5&&L>9)continue;
   const sc=d+(name&&s.p.name&&name!==s.p.name?8:0)+da*4;if(sc<bs){bs=sc;best={...s.p,d}}}
  return best}}
export function pieces(l,max=20){const q=l.map(P),out=[];for(let i=1;i<q.length;i++){const a=q[i-1],b=q[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!L)continue;const n=Math.ceil(L/max);for(let k=0;k<n;k++){const u=k/n,v=(k+1)/n;out.push({a:[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],b:[a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v],len:L/n,ang:Math.atan2(b[1]-a[1],b[0]-a[0])})}}return out}
