import fs from 'fs';
import {load,index,pieces,lines,norm} from './geo.mjs';
const MI=1609.34;
// class: 3 protected, 2 protected in one direction, 1 painted, 0 shared street, -1 path, null nothing
// 4 (flexposts only) is assigned at the end from today's barrier type; older snapshots don't record it
const cls=t=>{t=(t||'').trim();if(!t)return null;
 if(/^(SBL|CT1-2|CT2-1|CT2-2|CT1-1|CT)$/.test(t))return 3;
 if(/^(SBLBL|SBLSL|CFSBL|CTBL)$/.test(t))return 2;
 if(/^(BL|BFBL|BLSL|CFBL|BL-PEAKBUS|CL|BFCL|PBFBL)$/.test(t))return 1;
 if(/^(SLM|SLMTC|CFBS|PSL|BSBL|SRd|TC|NW)$/.test(t))return 0;
 if(/^(SUP|SUPM|SUPN|SUB|SUC|WALK|PED|NSUP)$/.test(t))return -1;return null};
const now=p=>{const s=p.ExisFacil_Simplified,t=(p.ExisFacil||'').trim();
 if(/^(Curb|Parking|Sidewalk|Quick)/.test(s||''))return /^(SBLBL|SBLSL|CFSBL)$/.test(t)?2:3;
 if(/^Paint/.test(s||''))return 1;if(/^Shared Bus|^Neighborhood/.test(s||''))return 0;if(/^Off-Street|^Shared Ped/.test(s||''))return -1;return cls(t)};
const get=f=>{const p=f.properties;const y=+(p.InstallDat??p.installdate)||0;return {name:norm(p.STREET_NAM??p.street_nam),y:y>=2007&&y<=2026?y:0,t:(p.ExisFacil??p.exisfacil??'').trim()}};
const snaps=[['n2016',2016],['n2021',2021],['n2022',2022],['n2023',2022],['n2023b',2023],['n2024',2024]]; // year each snapshot shows as built
const IX=snaps.map(([s,y])=>[index(load(s),get),y]);
const stat={sameYearFlip:0,backdated:0,lost:0,finalFix:0,undatedLane:0,upg:0};
function timeline(c,m,ang,L){ // [year,class,approx]
 let ev=[],lastRec=null;
 const add=(y,k,ap,final)=>{const prev=ev.at(-1);ev=ev.filter(e=>e[0]<y);const q=ev.at(-1);if(!q||q[1]!==k)ev.push([y,k,ap])};
 for(const [ix,ys] of IX){const r=ix(m,ang,c.name,15);if(!r)continue;const k=cls(r.t);if(k===null)continue;if((k===-1)!==(c.k===-1)&&r.d>2)continue;
  const cur=ev.at(-1);
  if(r.y){ if(cur&&cur[0]===r.y&&cur[1]!==k&&k>cur[1]&&k>=2&&lastRec&&lastRec.ys<=ys){stat.sameYearFlip+=L;add(ys,k,1)}
    else if(lastRec&&lastRec.y===r.y&&lastRec.k===k){} // unchanged record
    else {if(cur&&r.y<cur[0])stat.backdated+=L;add(r.y,k,0)} }
  else if(!cur)ev.push([ys===2016||k===-1?0:ys,k,1]); // undated: 0 = undated, shown from the start
  else if(cur[1]!==k)add(ys,k,1);
  lastRec={y:r.y,k,ys}}
 const k=c.k,cur=ev.at(-1);
 if(!cur){ev.push([c.y||(k===-1?0:2026),k,c.y?0:1]);if(!c.y&&k>0)stat.undatedLane+=L}
 else if(cur[1]!==k){
  if(c.y>cur[0]&&!(cur[1]>=2&&k===1&&lastRec.y===c.y))add(c.y,k,0);
  else if(cur[1]>=2&&k===1){stat.lost+=L;ev.push([Math.max(2025,cur[0]),k,2]);if(ev.length>1&&ev.at(-2)[0]===ev.at(-1)[0])ev.splice(-2,1)}
  else{stat.finalFix+=L;add(2026,k,1)}}
 return ev}
const out=[],names=[],nid=new Map();let total=0;
const SEP=[null,'Curb','Parking lane','Sidewalk level','Flexposts','Paint only; posts missing'];
for(const f of load('n2026')){const p=f.properties,c={...get(f),k:now(p)};if(c.k===null)continue;
 const s=p.ExisFacil_Simplified||'',mat=p.Separation_Material||'';
 const sep=/^Curb/.test(s)?1:/^Parking/.test(s)?2:/^Sidewalk/.test(s)?3:/^Quick/.test(s)?4:/^Paint/.test(s)&&/Missing/.test(mat)?5:0;
 const nm=(p.STREET_NAM||'').trim();if(!nid.has(nm)){nid.set(nm,names.length);names.push(nm)}
 // flexposts are the only barrier now, or were until they went missing
 const flex=/^Quick/.test(s)||(/^Paint/.test(s)&&/Flexpost/.test(mat));
 for(const l of lines(f.geometry)){
  const ps=pieces(l,20).map(q=>({...q,ev:timeline(c,[(q.a[0]+q.b[0])/2,(q.a[1]+q.b[1])/2],q.ang,q.len).map(e=>flex&&e[1]===3?[e[0],4,e[2]]:e)}));
  let runs=[];for(const q of ps){total+=q.len;const key=JSON.stringify(q.ev),r=runs.at(-1);if(r&&r.key===key){r.pts.push(q.b);r.len+=q.len}else runs.push({key,ev:q.ev,pts:[q.a,q.b],len:q.len})}
  // absorb slivers (<45 m) into the longer neighbour
  for(let ch=true;ch&&runs.length>1;){ch=false;let i=runs.reduce((b,r,i)=>r.len<45&&(b<0||r.len<runs[b].len)?i:b,-1);if(i<0)break;
   const L=runs[i-1],R=runs[i+1],n=!L?R:!R?L:L.len>=R.len?L:R;if(n===L){L.pts.push(...runs[i].pts.slice(1));L.len+=runs[i].len}else{R.pts=[...runs[i].pts,...R.pts.slice(1)];R.len+=runs[i].len}runs.splice(i,1);ch=true;
   for(let k=1;k<runs.length;k++)if(runs[k].key===runs[k-1].key){runs[k-1].pts.push(...runs[k].pts.slice(1));runs[k-1].len+=runs[k].len;runs.splice(k--,1)}}
  for(const r of runs)out.push({n:nid.get(nm),ev:r.ev,s:sep,t:c.t,m:mat,pts:r.pts,len:r.len})}}
// simplify (Douglas-Peucker, 1.5 m)
const dp=(p,e)=>{if(p.length<3)return p;const k=new Uint8Array(p.length);k[0]=k[p.length-1]=1;const st=[[0,p.length-1]];while(st.length){const[a,b]=st.pop();let mx=0,mi=0;const dx=p[b][0]-p[a][0],dy=p[b][1]-p[a][1],L=Math.hypot(dx,dy);for(let i=a+1;i<b;i++){const d=L?Math.abs((p[i][0]-p[a][0])*dy-(p[i][1]-p[a][1])*dx)/L:Math.hypot(p[i][0]-p[a][0],p[i][1]-p[a][1]);if(d>mx){mx=d;mi=i}}if(mx>e){k[mi]=1;st.push([a,mi],[mi,b])}}return p.filter((_,i)=>k[i])};
const flat=(p,q=1)=>p.flatMap(a=>[Math.round(a[0]*q),Math.round(a[1]*q)]);
const net=out.map(r=>({...r,pts:dp(r.pts,1.2)}));
const at=(ev,y)=>{let k=null;for(const e of ev)if(e[0]<=y)k=e[1];return k};
const years=[];for(let y=2007;y<=2026;y++){const o={y,4:0,3:0,2:0,1:0,0:0,'-1':0};for(const r of out){const k=at(r.ev,y);if(k!==null)o[k]+=r.len/MI}years.push(o)}
console.log('total',(total/MI).toFixed(2),'runs',out.length,'pts',net.reduce((a,r)=>a+r.pts.length,0));
console.log(years.map(o=>[o.y,'prot',o[3].toFixed(1),'flex',o[4].toFixed(1),'partly',o[2].toFixed(1),'paint',o[1].toFixed(1),'shared',o[0].toFixed(1),'path',o['-1'].toFixed(1)].join(' ')).join('\n'));
for(const k in stat)console.log(k,(stat[k]/MI).toFixed(2));
const pat={};for(const r of out){const k=r.ev.map(e=>e[1]).join('>');pat[k]=(pat[k]||0)+r.len/MI}console.log(Object.entries(pat).sort((a,b)=>b[1]-a[1]).slice(0,16).map(([k,v])=>k+' '+v.toFixed(1)).join(' | '));
for(const q of ['Massachusetts Avenue','Tremont Street','Columbus Avenue','Commonwealth Avenue','Boylston Street','Arlington Street','Congress Street'])console.log(q,[...new Set(out.filter(r=>names[r.n]===q&&r.len>150).map(r=>Math.round(r.len)+'m '+r.ev.map(e=>e.join('/')).join(' ')))].slice(0,7).join(' ; '));
fs.writeFileSync('net.tmp.json',JSON.stringify({names,net:net.map(r=>[r.n,r.s,r.t,r.m,r.ev,flat(r.pts),Math.round(r.len)])}));

// validation: reconstructed vs. the city's own snapshots, on-street lane miles
import {P} from './geo.mjs';
console.log('--- check vs snapshots (city layer | reconstructed)');
for(const [n,y] of [['n2016',2016],['n2021',2020],['n2022',2021],['n2023',2022],['n2023b',2023],['n2024',2024]]){const o={3:0,2:0,1:0,0:0};for(const f of load(n)){const k=cls(get(f).t);if(k>=0&&k!==null)for(const l of lines(f.geometry)){const q=l.map(P);for(let i=1;i<q.length;i++)o[k]+=Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1])/MI}}const r=years.find(z=>z.y===y);console.log(n,y,[3,2,1,0].map(k=>['shared','paint','partly','prot'][k]+' '+o[k].toFixed(1)+'|'+(k===3?r[3]+r[4]:r[k]).toFixed(1)).join('  '))}
// lanes in an older snapshot that no longer appear
{const C=index(load('n2026'),get);const seen=new Set();let g=0;for(const [n] of snaps)for(const f of load(n)){const c=get(f),k=cls(c.t);if(!(k>=1))continue;for(const l of lines(f.geometry))for(const q of pieces(l)){const m=[(q.a[0]+q.b[0])/2,(q.a[1]+q.b[1])/2],key=Math.round(m[0]/25)+','+Math.round(m[1]/25);if(seen.has(key)||C(m,q.ang,c.name,20))continue;seen.add(key);g+=q.len}}console.log('dropped lanes mi',(g/MI).toFixed(2))}
