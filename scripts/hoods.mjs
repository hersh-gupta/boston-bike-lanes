// Splits every row of data/network.json between the city's neighborhoods, so miles can be added up for each.
// Usage: node hoods.mjs <data folder>. Needs raw/hoods.json from fetch.mjs; run after pack.mjs.
import fs from 'fs';import {P,load} from './geo.mjs';
const OUT=process.argv[2],net=JSON.parse(fs.readFileSync(OUT+'/network.json')),polys=g=>g.type==='Polygon'?[g.coordinates]:g.coordinates;
const area=r=>{let s=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length];s+=a[0]*b[1]-b[0]*a[1]}return Math.abs(s/2)};
const hoods=load('hoods').map(f=>({name:f.properties.name,parts:polys(f.geometry).map(pg=>pg.map(r=>r.map(P)))})).sort((a,b)=>a.name<b.name?-1:1);
for(const h of hoods){const p=h.parts.flatMap(g=>g[0]);h.b=[Math.min(...p.map(c=>c[0])),Math.min(...p.map(c=>c[1])),Math.max(...p.map(c=>c[0])),Math.max(...p.map(c=>c[1]))]}
const inRing=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if(r[i][1]>p[1]!==r[j][1]>p[1]&&p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c};
const away=(p,r,m)=>{for(let i=1;i<r.length;i++){const a=r[i-1],dx=r[i][0]-a[0],dy=r[i][1]-a[1],L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L)):0;m=Math.min(m,Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy))}return m};
// bridges and shoreline paths can sit just outside every boundary; those go to the nearest neighborhood within 400 m
let snapped=0,outside=0;
const where=p=>{for(let i=0;i<hoods.length;i++){const h=hoods[i],b=h.b;if(p[0]<b[0]||p[0]>b[2]||p[1]<b[1]||p[1]>b[3])continue;for(const g of h.parts)if(inRing(p,g[0])&&!g.slice(1).some(r=>inRing(p,r)))return[i,0]}
  let best=-1,d=400;hoods.forEach((h,i)=>{const b=h.b;if(p[0]<b[0]-d||p[0]>b[2]+d||p[1]<b[1]-d||p[1]>b[3]+d)return;for(const g of h.parts){const m=away(p,g[0],d);if(m<d){d=m;best=i}}});return[best,1]};
const shares=net.map(row=>{const q=[];for(let i=0;i<row.xy.length;i+=2)q.push([row.xy[i],row.xy[i+1]]);const got=new Map();let L=0;
  for(let i=1;i<q.length;i++){const a=q[i-1],b=q[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(d/10);L+=d;for(let k=0;k<n;k++){const t=(k+.5)/n,[w,far]=where([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);got.set(w,(got.get(w)||0)+d/n);if(w<0)outside+=d/n;else if(far)snapped+=d/n}}
  const f=L?row.m/L:0,o=[];for(const[w,m]of got)if(w>=0)o.push(w,Math.round(m*f*10)/10);return o});
const dp=(p,e)=>{const k=new Uint8Array(p.length);k[0]=k[p.length-1]=1;const st=[[0,p.length-1]];while(st.length){const[a,b]=st.pop();let mx=0,mi=0;const dx=p[b][0]-p[a][0],dy=p[b][1]-p[a][1],L=Math.hypot(dx,dy);for(let i=a+1;i<b;i++){const d=L?Math.abs((p[i][0]-p[a][0])*dy-(p[i][1]-p[a][1])*dx)/L:Math.hypot(p[i][0]-p[a][0],p[i][1]-p[a][1]);if(d>mx){mx=d;mi=i}}if(mx>e){k[mi]=1;st.push([a,mi],[mi,b])}}return p.filter((_,i)=>k[i])};
const delta=p=>{const r=p.map(a=>a.map(Math.round)),o=[...r[0]];for(let i=1;i<r.length;i++){const x=r[i][0]-r[i-1][0],y=r[i][1]-r[i-1][1];if(x||y)o.push(x,y)}return o};
const ring=r=>{const q=r.slice(0,-1),h=q.length>>1;return delta([...dp(q.slice(0,h+1),6),...dp([...q.slice(h),q[0]],6).slice(1,-1)])};
const rows=a=>'[\n'+a.map(x=>JSON.stringify(x)).join(',\n')+'\n]',s=`{"hoods":${rows(hoods.map(h=>({name:h.name,rings:h.parts.filter(g=>area(g[0])>3000).map(g=>ring(g[0]))})))},\n"shares":${rows(shares)}}\n`;
fs.writeFileSync(OUT+'/hoods.json',s);
const MI=1609.34,at=(e,y)=>{let k=null;for(const x of e)if(x[0]<=y)k=x[1];return k};const T=hoods.map(()=>({}));let all={},sum={};
net.forEach((r,i)=>{const k=at(r.events,2026);if(k===null)return;all[k]=(all[k]||0)+r.m/MI;for(let j=0;j<shares[i].length;j+=2){const m=shares[i][j+1]/MI;sum[k]=(sum[k]||0)+m;T[shares[i][j]][k]=(T[shares[i][j]][k]||0)+m}});
const f=o=>[3,4,2,1,-1,0].map(k=>(o[k]||0).toFixed(1).padStart(6)).join('');
console.log('hoods.json',(s.length/1024).toFixed(0)+'KB','neighborhoods',hoods.length,'near a boundary',(snapped/MI).toFixed(2)+' mi','outside all',(outside/MI).toFixed(2)+' mi');
console.log('2026'.padEnd(25)+'  prot  flex 1-dir paint  path share');hoods.forEach((h,i)=>console.log(h.name.padEnd(25)+f(T[i])));console.log('sum'.padEnd(25)+f(sum)+'\n'+'citywide'.padEnd(25)+f(all));
