// Fetches and packs a simplified map of the area around Boston: land, ponds and rivers, main roads and town names.
// Usage: node around.mjs <output folder>. Needs raw/land.json from fetch.mjs.
import fs from 'fs';import {P,load,lines} from './geo.mjs';
const OUT=process.argv[2],BOX=[-71.33,42.15,-70.82,42.515],[X0,Y0]=P([BOX[0],BOX[1]]),[X1,Y1]=P([BOX[2],BOX[3]]);
const D='https://gis.massdot.state.ma.us/arcgis/rest/services/',M='https://arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/';
const post=async(u,b)=>{for(let i=0;;i++)try{const r=await (await fetch(u+'/query',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(b),signal:AbortSignal.timeout(60000)})).json();if(r.error)throw new Error(r.error.message);return r}catch(e){if(i===2)throw e}};
async function get(name,u,where,fields,off){const f='raw/'+name+'.json';if(fs.existsSync(f))return load(name);
  const q={where,geometry:BOX.join(),geometryType:'esriGeometryEnvelope',inSR:'4326',spatialRel:'esriSpatialRelIntersects'};
  const ids=(await post(u,{...q,returnIdsOnly:'true',f:'json'})).objectIds.sort((a,b)=>a-b),ch=[];for(let i=0;i<ids.length;i+=800)ch.push(ids.slice(i,i+800));
  const out=[];for(let i=0;i<ch.length;i+=6)out.push(...await Promise.all(ch.slice(i,i+6).map(c=>post(u,{objectIds:c.join(),outFields:fields,outSR:'4326',geometryPrecision:'6',maxAllowableOffset:off,f:'geojson'}))));
  const features=out.flatMap(r=>r.features);if(features.length!==ids.length)throw new Error(`${name}: expected ${ids.length}, got ${features.length}`);
  fs.writeFileSync(f,JSON.stringify({features}));return features}
const [ponds,towns,roads]=await Promise.all([get('ponds',M+'Massachusetts_Water_Features_NoLabels/FeatureServer/6','1=1','NAME','0.0001'),get('towns',D+'Boundaries/Towns/FeatureServer/0','1=1','TOWN','0'),get('roads',D+'Roads/RoadInventory/FeatureServer/0','F_F_Class>=1 AND F_F_Class<=5','F_F_Class,St_Name','0.00005')]);
const polys=g=>!g?[]:g.type==='Polygon'?[g.coordinates]:g.coordinates;
const area=r=>{let s=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length];s+=a[0]*b[1]-b[0]*a[1]}return Math.abs(s/2)};
const dp=(p,e)=>{if(p.length<3)return p;const k=new Uint8Array(p.length);k[0]=k[p.length-1]=1;const st=[[0,p.length-1]];while(st.length){const[a,b]=st.pop();let mx=0,mi=0;const dx=p[b][0]-p[a][0],dy=p[b][1]-p[a][1],L=Math.hypot(dx,dy);for(let i=a+1;i<b;i++){const d=L?Math.abs((p[i][0]-p[a][0])*dy-(p[i][1]-p[a][1])*dx)/L:Math.hypot(p[i][0]-p[a][0],p[i][1]-p[a][1]);if(d>mx){mx=d;mi=i}}if(mx>e){k[mi]=1;st.push([a,mi],[mi,b])}}return p.filter((_,i)=>k[i])};
const clip=r=>{for(const[ax,v,s]of[[0,X0,1],[0,X1,-1],[1,Y0,1],[1,Y1,-1]]){const o=[];for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],ia=(a[ax]-v)*s>=0,ib=(b[ax]-v)*s>=0;if(ia)o.push(a);if(ia!==ib){const t=(v-a[ax])/(b[ax]-a[ax]);o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}r=o;if(!r.length)break}return r};
const ring=(r,e)=>{const q=clip(r.slice(0,-1).map(P)),h=q.length>>1;return q.length<4?q:[...dp(q.slice(0,h+1),e),...dp([...q.slice(h),q[0]],e).slice(1,-1)]};
const delta=p=>{const r=p.map(a=>a.map(Math.round)),o=[...r[0]];for(let i=1;i<r.length;i++){const x=r[i][0]-r[i-1][0],y=r[i][1]-r[i-1][1];if(x||y)o.push(x,y)}return o};
// town polygons follow the coast. Shared borders are cut where the neighbours change and simplified once, so no gaps open between towns
const who=new Map(),K=c=>c[0].toFixed(5)+','+c[1].toFixed(5),land=[];
towns.forEach((f,i)=>{for(const pg of polys(f.geometry))for(const c of pg[0])(who.get(K(c))||who.set(K(c),new Set()).get(K(c))).add(i)});
const sig=c=>[...who.get(K(c))].sort((x,y)=>x-y).join();
for(const f of towns)for(const pg of polys(f.geometry)){let r=pg[0].slice(0,-1);const n=r.length,cut=[];for(let i=0;i<n;i++)if(sig(r[i])!==sig(r[(i+1)%n])||sig(r[i])!==sig(r[(i+n-1)%n]))cut.push(i);
  if(cut.length<2)cut.splice(0,9,0,n>>1);let o=[];for(let j=0;j<cut.length;j++){const x=cut[j],y=cut[(j+1)%cut.length],arc=[];for(let i=x;;i=(i+1)%n){arc.push(P(r[i]));if(i===y&&arc.length>1)break}
    const flip=arc[0][0]>arc[arc.length-1][0];if(flip)arc.reverse();const e=dp(arc,10);if(flip)e.reverse();o.push(...e.slice(0,-1))}
  o=clip(o);if(o.length>2&&area(o)>1.5e4)land.push(delta(o))}
// ponds and rivers, then the islands inside them as separate shapes drawn on top
const water=[],islands=[];
const min=2.5e4,e=10;for(const f of ponds)for(const pg of polys(f.geometry)){const o=ring(pg[0],e);if(o.length<3||area(o)<min)continue;water.push(delta(o));for(const h of pg.slice(1)){const i=ring(h,e);if(i.length>2&&area(i)>min)islands.push(delta(i))}}
// roads outside Boston's land, joined end to end by name and class
const city=polys(load('land')[0].geometry).map(pg=>pg[0].map(P)).filter(r=>area(r)>2e4).map(r=>({r,b:[Math.min(...r.map(p=>p[0])),Math.min(...r.map(p=>p[1])),Math.max(...r.map(p=>p[0])),Math.max(...r.map(p=>p[1]))]}));
const inside=p=>city.some(({r,b})=>{if(p[0]<b[0]||p[0]>b[2]||p[1]<b[1]||p[1]>b[3])return false;let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if(r[i][1]>p[1]!==r[j][1]>p[1]&&p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c});
const inBox=p=>p[0]>X0&&p[0]<X1&&p[1]>Y0&&p[1]<Y1,parts=new Map();
for(const f of roads)for(const l of lines(f.geometry)){const q=l.map(P),c=f.properties.F_F_Class<=2?2:f.properties.F_F_Class<=4?1:0,k=c+'|'+(f.properties.St_Name||'');let run=[];
  const flush=()=>{if(run.length>1)(parts.get(k)||parts.set(k,[]).get(k)).push(run);run=[]};
  for(let i=1;i<q.length;i++){const m=[(q[i][0]+q[i-1][0])/2,(q[i][1]+q[i-1][1])/2];if(!inBox(m)||inside(m)){flush();continue}if(!run.length)run.push(q[i-1]);run.push(q[i])}flush()}
const key=p=>Math.round(p[0]/3)+','+Math.round(p[1]/3),out=[];
for(const[k,ls]of parts){const ends=new Map(),live=new Set(ls),add=l=>{for(const e of[l[0],l[l.length-1]])(ends.get(key(e))||ends.set(key(e),new Set()).get(key(e))).add(l)},del=l=>{for(const e of[l[0],l[l.length-1]])ends.get(key(e))?.delete(l);live.delete(l)};ls.forEach(add);
  for(let l of ls){if(!live.has(l))continue;del(l);for(let side=0;side<2;side++){for(;;){const e=key(l[l.length-1]),n=[...(ends.get(e)||[])][0];if(!n)break;del(n);l=l.concat((key(n[0])===e?n:[...n].reverse()).slice(1))}l=[...l].reverse()}
    let L=0;for(let i=1;i<l.length;i++)L+=Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]);if(L>90)out.push([+k[0],...delta(dp(l,9))])}}
// town labels at the middle of each town's largest piece
const names=[];for(const f of towns){const n=f.properties.TOWN;if(n==='BOSTON')continue;let b=null;for(const pg of polys(f.geometry)){const r=pg[0].map(P),A=area(r);if(!b||A>b.A){let x=0,y=0,s=0;for(let i=0;i<r.length-1;i++){const c=r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1];s+=c;x+=(r[i][0]+r[i+1][0])*c;y+=(r[i][1]+r[i+1][1])*c}b={A,x:x/3/s,y:y/3/s}}}
  if(Math.hypot(b.x,b.y-1000)<16500)names.push([n.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),Math.round(b.x),Math.round(b.y)])}
const rows=a=>'[\n'+a.map(x=>JSON.stringify(x)).join(',\n')+'\n]',s=`{"box":${JSON.stringify([X0,Y0,X1,Y1].map(Math.round))},\n"land":${rows(land)},\n"water":${rows(water)},\n"islands":${rows(islands)},\n"roads":${rows(out)},\n"towns":${rows(names)}}\n`;
fs.writeFileSync(OUT+'/around.json',s);console.log('around.json',(s.length/1024).toFixed(0)+'KB','land',land.length,'water',water.length,'islands',islands.length,'roads',[0,1,2].map(c=>out.filter(r=>r[0]===c).length).join('/'),'from',roads.length,'towns',names.map(n=>n[0]).join(', '));
