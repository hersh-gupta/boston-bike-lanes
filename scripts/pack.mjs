// Packs the cached layers into the small files the page loads. Coordinates are metres from (LON0,LAT0).
import fs from 'fs';import {P,load,lines} from './geo.mjs';
const OUT=process.argv[2];fs.mkdirSync(OUT,{recursive:true});
const dp=(p,e)=>{if(p.length<3)return p;const k=new Uint8Array(p.length);k[0]=k[p.length-1]=1;const st=[[0,p.length-1]];while(st.length){const[a,b]=st.pop();let mx=0,mi=0;const dx=p[b][0]-p[a][0],dy=p[b][1]-p[a][1],L=Math.hypot(dx,dy);for(let i=a+1;i<b;i++){const d=L?Math.abs((p[i][0]-p[a][0])*dy-(p[i][1]-p[a][1])*dx)/L:Math.hypot(p[i][0]-p[a][0],p[i][1]-p[a][1]);if(d>mx){mx=d;mi=i}}if(mx>e){k[mi]=1;st.push([a,mi],[mi,b])}}return p.filter((_,i)=>k[i])};
const area=r=>{let s=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length];s+=a[0]*b[1]-b[0]*a[1]}return s/2};
const rnd=p=>p.flatMap(a=>[Math.round(a[0]),Math.round(a[1])]);
const delta=p=>{const r=p.map(a=>[Math.round(a[0]),Math.round(a[1])]);const o=[...r[0]];for(let i=1;i<r.length;i++){const x=r[i][0]-r[i-1][0],y=r[i][1]-r[i-1][1];if(x||y)o.push(x,y)}return o};
const polys=g=>g.type==='Polygon'?[g.coordinates]:g.coordinates;
const ring=(r,e)=>{let q=r.slice(0,-1).map(P);const h=q.length>>1;return [...dp(q.slice(0,h+1),e),...dp([...q.slice(h),q[0]],e).slice(1,-1)]};
const w=(n,a)=>{const s='[\n'+a.map(x=>JSON.stringify(x)).join(',\n')+'\n]\n';fs.writeFileSync(OUT+'/'+n,s);console.log(n,a.length,(s.length/1024).toFixed(0)+'KB')};
const net=JSON.parse(fs.readFileSync('net.tmp.json'));
w('network.json',net.net.map(([n,s,t,m,ev,p,len])=>({name:net.names[n],type:t,sep:s,material:m,events:ev,m:len,xy:p})));
const base=[];
for(const pg of polys(load('land')[0].geometry)){const o=ring(pg[0],5);if(Math.abs(area(o))<6000||o.length<3)continue;base.push({kind:'land',rings:[o,...pg.slice(1).map(r=>ring(r,5)).filter(r=>r.length>2&&Math.abs(area(r))>4000)].map(rnd)})}
for(const f of load('hydro')){const t=f.properties.TYPE||'';if(/Wetland/.test(t))continue;for(const pg of polys(f.geometry)){const o=ring(pg[0],5);if(o.length<3||Math.abs(area(o))<6000)continue;base.push({kind:'water',type:t,rings:[o,...pg.slice(1).map(r=>ring(r,5)).filter(r=>r.length>2&&Math.abs(area(r))>4000)].map(rnd)})}}
for(const f of load('hoods')){let b=null;for(const pg of polys(f.geometry)){const r=pg[0].map(P),A=Math.abs(area(r));if(!b||A>b.A){let x=0,y=0,s=0;for(let i=0;i<r.length-1;i++){const c=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];s+=c;x+=(r[i][0]+r[i+1][0])*c;y+=(r[i][1]+r[i+1][1])*c}b={A,x:x/3/s,y:y/3/s}}}base.push({kind:'hood',name:f.properties.name,area:Math.round(b.A/1e4),xy:[Math.round(b.x),Math.round(b.y)]})}
w('base.json',base);
w('streets.json',load('streets').filter(f=>f.geometry&&!/^A7|^A6[14]/.test((f.properties.cfcc||'').trim())).flatMap(f=>lines(f.geometry).map(l=>[/^A[123]/.test((f.properties.cfcc||'').trim())?1:0,...delta(dp(l.map(P),2.5))])).filter(a=>a.length>4));
w('buildings.json',load('bld').flatMap(f=>polys(f.geometry).map(pg=>[Math.round(f.properties.Bld_Height_Ft*.3048),ring(pg[0],1)])).filter(([h,r])=>r.length>2&&Math.abs(area(r))>120).map(([h,r])=>[h,...delta(r)]));
// quick flat preview
const X=x=>((x+10000)/20).toFixed(0),Y=y=>((8500-y)/20).toFixed(0),pth=r=>{let s='';for(let i=0;i<r.length;i+=2)s+=(i?'L':'M')+X(r[i])+' '+Y(r[i+1]);return s+'Z'};
fs.writeFileSync('prev.svg','<svg xmlns="http://www.w3.org/2000/svg" width="1150" height="980"><rect width="100%" height="100%" fill="#ddd"/>'+base.filter(b=>b.rings).map(b=>`<path fill-rule="evenodd" fill="${b.kind==='land'?'#fff':b.type==='Shoreline'?'#88c':'#6bf'}" fill-opacity="${b.kind==='land'?1:.6}" d="${b.rings.map(pth).join('')}"/>`).join('')+'</svg>');
