{
const $=i=>document.getElementById(i), esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const Y0=2007,Y1=2026,MI=1609.34,FOV=36,TAN=Math.tan(FOV*Math.PI/360),calm=matchMedia('(prefers-reduced-motion:reduce)');
// 3 protected, 4 flexposts only, 2 protected in one direction, 1 painted, 0 shared street, -1 off-street path
const CLS={3:{n:'Protected',v:'--c3',h:1,w:1},4:{n:'Flexposts',v:'--c4',h:.55,w:1},2:{n:'One direction',v:'--c2',h:.35,w:1},1:{n:'Painted',v:'--c1',h:.1,w:.85},0:{n:'Shared street',v:'--c0',h:.04,w:.34},'-1':{n:'Off-street path',v:'--cp',h:.05,w:.75}};
const ORDER=[3,4,2,1,-1,0],LANES=[3,4,2,1];
const TYPE={BL:'Bike lane',BFBL:'Buffered bike lane',BLSL:'Bike lane one way, shared lane the other',CFBL:'Contraflow bike lane','BL-PEAKBUS':'Bike lane beside a peak-hour bus lane',SBL:'Separated bike lane',SBLBL:'Separated lane one way, painted lane the other',SBLSL:'Separated lane one way, shared lane the other',CFSBL:'Contraflow separated bike lane',SLM:'Shared-lane markings or shared bus lane',SLMTC:'Traffic-calmed street with shared-lane markings',CFBS:'Contraflow bike street',SUP:'Shared-use path',SUPN:'Natural-surface path',SUPM:'Minor shared-use path',WALK:'Walkway linking the network',PED:'Pedestrian street'};
const SEP=['','Separated by a curb or median','Separated by parked cars','Raised to sidewalk level','Separated only by flexposts','Painted, with its flexposts missing'];
const NOTE={2007:'The first lanes in the city’s records.',2015:'Almost every lane is still paint.',2024:'The most flexpost lanes of any year.',2026:'Draft data.'};
let net=[],base=[],year=Y1,on={4:1,3:1,2:1,1:1,0:1,'-1':1},focus=false,sel=null,playing=0,hoods=[],hood=null;
const stateAt=(p,y)=>{let k=null;for(const e of p.events)if(e[0]<=y)k=e[1];return k};
const lostAt=(p,y)=>p.lost&&y>=p.lost;

// ---------- renderer and camera ----------
const canvas=$('map'),stage=$('stage');let R=null,W=1,H=1,dirty=true,cols={};
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(FOV,1,10,1e5);
const cam={x:-600,y:1500,d:14000,az:-.22,pol:.88};let fly=null,vel=null;
const mpp=()=>2*cam.d*TAN/H;
const clampCam=()=>{cam.d=Math.min(48000,Math.max(450,cam.d));cam.pol=Math.min(1.12,Math.max(0,cam.pol));cam.x=Math.min(10500,Math.max(-9500,cam.x));cam.y=Math.min(8000,Math.max(-10500,cam.y))};
function place(){clampCam();const s=Math.sin(cam.pol),c=Math.cos(cam.pol),a=Math.sin(cam.az),b=Math.cos(cam.az);
  camera.position.set(cam.x-a*s*cam.d,cam.y-b*s*cam.d,c*cam.d);camera.up.set(a*c,b*c,s);camera.lookAt(cam.x,cam.y,0);
  camera.near=cam.d*.08;camera.far=cam.d*9;camera.aspect=W/H;camera.updateProjectionMatrix();camera.updateMatrixWorld()}
const ray=new THREE.Raycaster(),v2=new THREE.Vector2(),v3=new THREE.Vector3();
function ground(px,py){place();v2.set(px/W*2-1,1-py/H*2);ray.setFromCamera(v2,camera);const o=ray.ray.origin,d=ray.ray.direction;if(d.z>-.03)return null;const t=-o.z/d.z;return[o.x+d.x*t,o.y+d.y*t]}
const project=(x,y,z)=>{v3.set(x,y,z).project(camera);return[(v3.x+1)/2*W,(1-v3.y)/2*H,v3.z]};
function flyTo(to,ms=900){vel=null;if(calm.matches){Object.assign(cam,to);dirty=true;return}
  if(to.az!==undefined)to.az=cam.az+Math.atan2(Math.sin(to.az-cam.az),Math.cos(to.az-cam.az));fly={a:{...cam},b:{...cam,...to},t:performance.now(),ms};dirty=true}
const whole=()=>({x:-300,y:-1300,d:Math.max(19500/(2*TAN)*.82,15500/(2*TAN*W/H)),az:0,pol:.62});
const inner=()=>({x:-900,y:2350,d:Math.max(9000/(2*TAN)*.8,8600/(2*TAN*W/H)),az:-.2,pol:.9});

// ---------- basemap ----------
const mats={};const mat=(k,o)=>mats[k]=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,...o});
const un=(r,o=0)=>{let x=r[o],y=r[o+1];const a=[[x,y]];for(let i=o+2;i<r.length;i+=2){x+=r[i];y+=r[i+1];a.push([x,y])}return a};
function flatMesh(items,m,order){const pos=[],idx=[];for(const it of items){const rs=it.rings.map(r=>{const a=[];for(let i=0;i<r.length;i+=2)a.push(new THREE.Vector2(r[i],r[i+1]));return a});
    const b=pos.length/3,t=THREE.ShapeUtils.triangulateShape(rs[0],rs.slice(1));for(const r of rs)for(const p of r)pos.push(p.x,p.y,0);for(const f of t)idx.push(b+f[0],b+f[1],b+f[2])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);const o=new THREE.Mesh(g,m);o.renderOrder=order;o.frustumCulled=false;scene.add(o)}
// the area around Boston: quieter than the city, and faded into the background before the data ends
const edge={value:new THREE.Color()},fade=m=>{m.onBeforeCompile=s=>{s.uniforms.uOut=edge;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vG;').replace('#include <project_vertex>','#include <project_vertex>\nvG=transformed.xy;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vG;uniform vec3 uOut;').replace('#include <fog_fragment>','#include <fog_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,uOut,smoothstep(13000.,18800.,distance(vG,vec2(0.,1000.))));')};return m};
function around(a){const flat={depthWrite:false,depthTest:false},[x0,y0,x1,y1]=a.box,shapes=l=>l.map(d=>({rings:[un(d).flat()]}));
  fade(mat('near',flat));fade(mat('nwater',flat));flatMesh([{rings:[[x0,y0,x1,y0,x1,y1,x0,y1]]}],mats.nwater,.1);flatMesh(shapes(a.land),mats.near,.15);flatMesh(shapes(a.water),mats.nwater,.2);flatMesh(shapes(a.islands),mats.near,.3);
  for(const c of [0,1,2]){const p=[];for(const l of a.roads)if(l[0]===c){const q=un(l,1);for(let i=1;i<q.length;i++)p.push(...q[i-1],0,...q[i],0)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));const o=new THREE.LineSegments(g,mats['nr'+c]=fade(new THREE.LineBasicMaterial(flat)));o.renderOrder=.4+c*.1;o.frustumCulled=false;scene.add(o)}}
// bike lanes of the towns next door: flat, thin and faded, so Boston stays the subject. MassDOT's data describes the end of 2025 only
let beside=[],nearOn=true;
function nearby(rows){for(const t of[-1,1,3]){const pos=[],off=[],al=[],idx=[];for(const row of rows)if(row[0]===t){const q=un(row,1),n=q.length,nor=[];for(let i=1;i<n;i++){const dx=q[i][0]-q[i-1][0],dy=q[i][1]-q[i-1][1],L=Math.hypot(dx,dy)||1;nor.push([-dy/L,dx/L,L])}
    let run=0;for(let i=0;i<n;i++){const a=nor[Math.max(0,i-1)],b=nor[Math.min(n-2,i)];let v=[a[0]+b[0],a[1]+b[1]];const l=v[0]*v[0]+v[1]*v[1];v=l<.6?b:[v[0]*2/l,v[1]*2/l];if(i)run+=nor[i-1][2];
      for(const k of[1,-1]){pos.push(q[i][0],q[i][1],0);off.push(v[0]*k,v[1]*k);al.push(run)}if(i){const k=pos.length/3-4;idx.push(k,k+1,k+2,k+1,k+3,k+2)}}}
    const g=new THREE.BufferGeometry(),F=(a,n)=>new THREE.Float32BufferAttribute(a,n);g.setAttribute('position',F(pos,3));g.setAttribute('aOff',F(off,2));g.setAttribute('aL',F(al,1));g.setIndex(idx);
    const o=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:{uW:U.uW,uD:U.uD,uOut:edge,uC:{value:new THREE.Color()},uK:{value:t===3?.75:.5},uS:{value:t<0?1:0}},side:THREE.DoubleSide,depthTest:false,depthWrite:false,vertexShader:'attribute vec2 aOff;attribute float aL;uniform float uW,uK;varying float vL;varying vec2 vG;void main(){vL=aL;vG=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy+aOff*uW*uK,0.,1.);}',
      fragmentShader:'uniform float uD,uS;uniform vec3 uC,uOut;varying float vL;varying vec2 vG;void main(){if(uS>.5&&fract(vL/uD)>.66)discard;gl_FragColor=vec4(mix(uC,uOut,smoothstep(13000.,18800.,distance(vG,vec2(0.,1000.)))),1.);}'}));
    o.t=t;o.renderOrder=2.5+t*.1;o.frustumCulled=false;scene.add(o);beside.push(o)}}
function showNearby(){const can=beside.length>0&&year>=2025&&!focus;for(const o of beside)o.visible=can&&nearOn&&!!on[o.t];$('near').hidden=!can;$('near').setAttribute('aria-pressed',nearOn)}
$('near').onclick=()=>{nearOn=!nearOn;showNearby();dirty=true};
function basemap(base,streets,blds){
  flatMesh(base.filter(b=>b.kind==='land'),mat('land',{depthWrite:false,depthTest:false}),1);
  flatMesh(base.filter(b=>b.kind==='water'),fade(mat('water',{depthWrite:false,depthTest:false})),2);
  for(const major of [0,1]){const p=[];for(const s of streets)if(s[0]===major){const a=un(s,1);for(let i=1;i<a.length;i++)p.push(...a[i-1],0,...a[i],0)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));const m=mats['st'+major]=new THREE.LineBasicMaterial({depthWrite:false,depthTest:false});const o=new THREE.LineSegments(g,m);o.renderOrder=3;o.frustumCulled=false;scene.add(o)}
  const pos=[],col=[],idx=[],put=(x,y,z,s)=>{pos.push(x,y,z);col.push(s,s,s)};
  for(const b of blds){const h=b[0],r=un(b,1),n=r.length;let A=0;for(let i=0;i<n;i++){const p=r[i],q=r[(i+1)%n];A+=p[0]*q[1]-q[0]*p[1]}
    for(let i=0;i<n;i++){const p=r[i],q=r[(i+1)%n],L=Math.hypot(q[0]-p[0],q[1]-p[1])||1,sg=A>0?1:-1,nx=(q[1]-p[1])/L*sg,ny=-(q[0]-p[0])/L*sg,s=.84+.08*(nx*-.6+ny*-.4),k=pos.length/3;
      put(...p,0,s);put(...q,0,s);put(...q,h,s);put(...p,h,s);idx.push(k,k+1,k+2,k,k+2,k+3)}
    const k=pos.length/3;for(const p of r)put(...p,h,1);for(const f of THREE.ShapeUtils.triangulateShape(r.map(p=>new THREE.Vector2(...p)),[]))idx.push(k+f[0],k+f[1],k+f[2])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);
  const o=new THREE.Mesh(g,mat('bld',{vertexColors:true}));o.renderOrder=4;o.frustumCulled=false;scene.add(o)}

// ---------- lanes: one box-section ribbon per piece, morphed on the GPU between two years ----------
let ribbon,U={uT:{value:1},uW:{value:1},uH:{value:1},uD:{value:100}},aHW,c0,c1,aD;
function lanes(){const pos=[],off=[],sh=[],along=[],idx=[];
  for(const p of net){const q=p.pts,n=q.length;p.v0=pos.length/3;
    const nor=[],run=[0];for(let i=1;i<n;i++){const dx=q[i][0]-q[i-1][0],dy=q[i][1]-q[i-1][1],L=Math.hypot(dx,dy)||1;run.push(run[i-1]+L);nor.push([-dy/L,dx/L])}
    const add=(i,m,s,up,sd)=>{pos.push(q[i][0],q[i][1],up);off.push(m[0]*s,m[1]*s);sh.push(sd);along.push(run[i])};
    for(let i=0;i<n;i++){const a=nor[Math.max(0,i-1)],b=nor[Math.min(n-2,i)];let m=[a[0]+b[0],a[1]+b[1]];const l=m[0]*m[0]+m[1]*m[1];m=l<.6?b:[m[0]*2/l,m[1]*2/l];
      const lit=a[0]*-.6+a[1]*-.4,sl=.72+.12*lit,sr=.72-.12*lit;add(i,m,1,1,1);add(i,m,-1,1,1);add(i,m,1,1,sl);add(i,m,1,0,sl);add(i,m,-1,1,sr);add(i,m,-1,0,sr);
      if(i){const k=pos.length/3-12;for(const[u,v]of[[0,1],[2,3],[4,5]])idx.push(k+u,k+v,k+6+u,k+v,k+6+v,k+6+u)}
      if(i===0||i===n-1){const k=pos.length/3-6;idx.push(k+2,k+3,k+4,k+3,k+5,k+4)}}
    p.v1=pos.length/3}
  const N=pos.length/3,g=new THREE.BufferGeometry(),F=(a,n)=>new THREE.Float32BufferAttribute(a,n);
  g.setAttribute('position',F(pos,3));g.setAttribute('aOff',F(off,2));g.setAttribute('aSh',F(sh,1));g.setAttribute('aL',F(along,1));aD=F(new Float32Array(N),1);
  aHW=F(new Float32Array(N*4),4);c0=F(new Float32Array(N*3),3);c1=F(new Float32Array(N*3),3);for(const[k,a]of[['aHW',aHW],['c0',c0],['c1',c1],['aD',aD]]){a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,a)}
  g.setIndex(idx);
  ribbon=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,side:THREE.DoubleSide,vertexShader:`attribute vec2 aOff;attribute float aSh,aL,aD;attribute vec4 aHW;attribute vec3 c0,c1;uniform float uT,uW,uH;varying vec3 vC;varying vec2 vD;
void main(){float h=mix(aHW.x,aHW.y,uT),w=mix(aHW.z,aHW.w,uT);vC=mix(c0,c1,uT)*aSh;vD=vec2(aL,aD);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy+aOff*w*uW,position.z*h*uH,1.);}`,fragmentShader:'uniform float uD;varying vec3 vC;varying vec2 vD;void main(){if(vD.y>.5&&fract(vD.x/uD)>.66)discard;gl_FragColor=vec4(vC,1.);}'}));
  ribbon.renderOrder=5;ribbon.frustumCulled=false;ribbon.onBeforeRender=r=>r.clearDepth();scene.add(ribbon);
  for(const p of net)p.s=[0,0,0,0,0]}
let morph=null;
const target=p=>{const k=stateAt(p,year);if(k===null||!on[k])return[0,0,...(p.s||[]).slice(2)];const c=CLS[k];let rgb=cols[c.v];if(hood&&!(hood.miles[p.i]>=Math.min(40,p.m*.1)))rgb=rgb.map((x,i)=>x*.3+cols['--out'][i]*.7);if(focus&&!lostAt(p,year))rgb=rgb.map((x,i)=>x*.14+cols['--land'][i]*.86);return[focus&&lostAt(p,year)?.45:c.h,focus&&lostAt(p,year)?1.5:c.w,...rgb]};
function restyle(ms=650){showNearby();if(!ribbon)return;const t=morph?U.uT.value:1;
  for(const p of net){const a=p.s,b=p.e||p.s,f=a.map((x,i)=>x+(b[i]-x)*t),e=target(p),dash=stateAt(p,year)===-1?1:0;if(f[1]<.02)for(let i=2;i<5;i++)f[i]=e[i];p.s=f;p.e=e;
    for(let v=p.v0;v<p.v1;v++){aHW.setXYZW(v,f[0],e[0],f[1],e[1]);aD.setX(v,dash);c0.setXYZ(v,f[2],f[3],f[4]);c1.setXYZ(v,e[2],e[3],e[4])}}
  aD.needsUpdate=aHW.needsUpdate=c0.needsUpdate=c1.needsUpdate=true;if(calm.matches)ms=0;U.uT.value=ms?0:1;morph=ms?{t:performance.now(),ms}:null;dirty=true}

// ---------- labels ----------
let labs=[];
function makeLabels(base,towns){const add=(n,x,y,c,pr)=>labs.push({n,x,y,c,pr});
  for(const h of base.filter(b=>b.kind==='hood'))add(h.name,...h.xy,'hood',h.area+({'Back Bay':900,Downtown:800,'South Boston Waterfront':300}[h.name]||0));
  for(const t of towns)add(...t,'town',5);
  add('Charles River',-1700,3250,'water',260);add('Boston Harbor',7600,300,'water',900);add('Jamaica Pond',-3730,-800,'water',10);
  for(const p of net)if(p.name&&p.m>140&&p.events.some(e=>e[1]>0)){const m=p.pts[p.pts.length>>1],a=p.pts[(p.pts.length>>1)-1]||m;labs.push({n:p.name,x:(m[0]+a[0])/2,y:(m[1]+a[1])/2,c:'street',pr:p.m/1e4,p})}
  for(const p of net)if(p.name&&p.m>250&&p.events[p.events.length-1][1]===-1){const m=p.pts[p.pts.length>>1];labs.push({n:p.name,x:m[0],y:m[1],c:'path',pr:p.m/1e4,p})}
  labs.sort((a,b)=>b.pr-a.pr)}
function drawLabels(){const used=[],names=new Set(),near=cam.d<7500,gw=$('go').offsetWidth+70;
  for(const l of labs){const k=l.p&&stateAt(l.p,year);let show=l.c==='street'?near&&!names.has(l.n)&&k>0&&on[k]:l.c==='path'?cam.d<11000&&!names.has(l.n)&&k===-1&&on[-1]:true,x,y;
    if(show){let z;[x,y,z]=project(l.x,l.y,0);const w=l.n.length*7.2+14;x-=w/2;y-=l.p?-10:7;show=z<1&&x>4&&x+w<W-4&&y>4&&y<H-14&&!(y<62&&(x<gw||x+w>W-62))&&!(x+w>W-62&&y<330);
      if(show&&used.some(u=>x<u[0]+u[2]&&u[0]<x+w&&Math.abs(y-u[1])<19))show=false;if(show){used.push([x,y,w]);names.add(l.n)}}
    if(show){if(!l.el){l.el=document.createElement('span');l.el.className=l.c;l.el.textContent=l.n;$('labels').append(l.el)}l.el.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;l.el.hidden=false}
    else if(l.el)l.el.hidden=true}}

// ---------- frame ----------
function frame(t){requestAnimationFrame(frame);if(!R)return;
  if(fly){const k=Math.min(1,Math.max(0,(t-fly.t)/fly.ms)),e=k<.5?4*k*k*k:1-((2-2*k)**3)/2;for(const i in fly.b)cam[i]=i==='d'?fly.a.d*(fly.b.d/fly.a.d)**e:fly.a[i]+(fly.b[i]-fly.a[i])*e;if(k===1)fly=null;dirty=true}
  if(vel){cam.x+=vel[0]*16;cam.y+=vel[1]*16;vel[0]*=.92;vel[1]*=.92;if(Math.hypot(...vel)*16<mpp()*.3)vel=null;dirty=true}
  if(morph){const k=Math.min(1,Math.max(0,(t-morph.t)/morph.ms));U.uT.value=1-(1-k)**3;if(k===1)morph=null;dirty=true}
  if(saveAt&&t>saveAt){saveAt=0;if(touched)saveLink()}
  if(!dirty)return;dirty=false;saveAt=t+400;place();
  const m=mpp();U.uW.value=Math.max(3.5,m*1.9);U.uH.value=Math.max(9,m*11);U.uD.value=2**Math.round(Math.log2(Math.max(20,m*11)));
  scene.fog.near=cam.d*1.5;scene.fog.far=cam.d*4;if(mats.st0){const k=Math.min(1,Math.max(.25,1.35-cam.d/16000)),mix=(m,b,k)=>m.color.setRGB(...cols['--st'].map((x,i)=>x*k+cols[b][i]*(1-k)));mix(mats.st0,'--land',k);mix(mats.nr0,'--near',k*.6);mix(mats.nr1,'--near',.4+k*.4)}
  R.render(scene,camera);drawLabels();
  if(sel){const q=sel.at,[x,y]=project(q[0],q[1],0);$('pin').style.transform=`translate(${x}px,${y}px)`}
  $('needle').style.transform=`rotate(${-cam.az}rad)`;$('tilt').textContent=cam.pol<.1?'3D':'2D'}

// ---------- picking ----------
function pick(px,py,r){place();let best=null,bd=r;const z=U.uH.value;
  for(const p of net){const k=stateAt(p,year);if(k===null||!on[k])continue;const h=z*CLS[k].h/2;let a=null;for(let i=0;i<p.pts.length;i++){const b=project(p.pts[i][0],p.pts[i][1],h);if(b[2]>1){a=null;continue}
      if(a){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,((px-a[0])*dx+(py-a[1])*dy)/L)):0,d=Math.hypot(px-a[0]-t*dx,py-a[1]-t*dy)+(k<1?4:0);
        if(d<bd){bd=d;const u=p.pts[i-1],w=p.pts[i];best={p,at:[u[0]+(w[0]-u[0])*t,u[1]+(w[1]-u[1])*t]}}}a=b}}
  return best}
const when=e=>e[0]===0?'Undated':e[2]===2?'About 2025':e[2]===1?'By '+e[0]:e[0];
function card(hit){sel=hit;$('pin').hidden=$('card').hidden=!hit;dirty=true;if(!hit)return;const p=hit.p,k=p.events[p.events.length-1][1];
  const len=p.m<400?Math.round(p.m*3.28084/10)*10+' feet':(p.m/MI).toFixed(1)+(p.m/MI>=.95&&p.m/MI<1.05?' mile':' miles'),one=k===2?' in one direction':'',desc=k>0&&SEP[p.sep]?SEP[p.sep]+one:p.lost?'Painted lane':TYPE[p.type]||CLS[k].n;
  $('card').innerHTML=`<h2>${esc(p.name||(k<0?'Unnamed path':'Unnamed segment'))}</h2><p>${esc(desc)} today. This stretch is ${len} long.</p><ol>${p.events.map(e=>`<li><span>${when(e)}</span><i style="background:var(${CLS[e[1]].v})"></i><span>${e[2]===2?(p.sep===5?'Painted, posts missing':'Painted, no longer protected'):CLS[e[1]].n}</span></li>`).join('')}</ol><button aria-label="Close">×</button>`;
  $('card').querySelector('button').onclick=()=>card(null);
  place();const y=project(...hit.at,0)[1],lim=H-$('card').offsetHeight-60;if(y>lim&&W<900){const a=ground(W/2,y),b=ground(W/2,Math.max(90,lim));if(a&&b)flyTo({x:cam.x+a[0]-b[0],y:cam.y+a[1]-b[1]},450)}}

// ---------- gestures ----------
const pts=new Map();let g1=null,two=null,moved=0,hist=[],multi=false,settle=0,spare=null;
const at=e=>{const r=canvas.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
const pin=(g,x,y)=>{const n=g&&ground(x,y);if(n){cam.x+=g[0]-n[0];cam.y+=g[1]-n[1]}};
const pair=()=>{const[a,b]=[...pts.values()];return{x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.hypot(a[0]-b[0],a[1]-b[1])||1,a:Math.atan2(b[1]-a[1],b[0]-a[0]),ya:a[1],yb:b[1]}};
// two-finger gestures are measured from here; called again whenever the gesture changes, so the map never jumps
const base2=mode=>{const s=pair();two={s,cam:{...cam},mode,rot:0,g:ground(s.x,s.y)}};
const down=e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,at(e));fly=vel=null;$('tip').hidden=true;
  if(spare&&spare.pointerId!==e.pointerId){const o=spare;spare=null;try{canvas.setPointerCapture(o.pointerId);pts.set(o.pointerId,at(o))}catch(x){}}
  if(pts.size===1){moved=0;multi=false;g1=ground(...at(e));hist=[]}else if(pts.size===2){multi=true;base2('')}canvas.classList.add('drag')};
canvas.addEventListener('pointerdown',down);
// a pinch still counts when one of its fingers lands on a map button
stage.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||e.target===canvas||e.target.closest('#card'))return;if(pts.size)down(e);else spare=e},true);
for(const t of['pointerup','pointercancel'])addEventListener(t,e=>{if(spare&&spare.pointerId===e.pointerId)spare=null},true);
// Safari on iPhone can zoom the whole page instead of the map
document.addEventListener('gesturestart',e=>e.preventDefault());canvas.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
canvas.addEventListener('pointermove',e=>{const p=at(e),o=pts.get(e.pointerId);
  if(!o){if(e.pointerType==='mouse'&&net.length)hover(p);return}
  pts.set(e.pointerId,p);
  if(pts.size===1){moved+=Math.hypot(p[0]-o[0],p[1]-o[1]);if(e.pointerType!=='mouse'&&moved<(multi?8:6))return;
    if(e.buttons===2||e.shiftKey||e.ctrlKey){cam.az-=(p[0]-o[0])*.006;cam.pol-=(p[1]-o[1])*.005}
    else{if(!g1)g1=ground(...p);const b=[cam.x,cam.y];pin(g1,...p);const step=Math.hypot(cam.x-b[0],cam.y-b[1]);if(step>cam.d*.6){cam.x=b[0];cam.y=b[1];g1=ground(...p)}hist.push([e.timeStamp,cam.x,cam.y]);if(hist.length>6)hist.shift()}
  }else if(two){const n=pair();let s=two.s;
    const da=n.ya-s.ya,db=n.yb-s.yb,spread=Math.abs(n.d-s.d),both=da*db>0?Math.min(Math.abs(da),Math.abs(db)):0;
    if(!two.mode){if(spread>5&&spread>both*.6){two.mode='pinch';s.d+=Math.sign(n.d-s.d)*5;if(Math.hypot(n.x-s.x,n.y-s.y)>10)two.g=ground(n.x,n.y)}else if(Math.abs(Math.sin(n.a-s.a))>.14)base2('pinch');
      else if(both>14&&Math.abs(Math.sin(s.a))<.6&&Math.abs(n.x-s.x)<both*.7)base2('tilt');else if(Math.hypot(n.x-s.x,n.y-s.y)>24)base2('pinch')}
    else if(two.mode==='tilt'&&spread>22&&spread>both*.35)base2('pinch');
    s=two.s;
    if(two.mode==='tilt')cam.pol=two.cam.pol-(n.y-s.y)*.006;
    if(two.mode==='pinch'){let r=Math.atan2(Math.sin(n.a-s.a),Math.cos(n.a-s.a));if(!two.rot&&Math.abs(r)>.2)two.rot=Math.sign(r)*.2;r=two.rot?r-two.rot:0;const k=Math.max(24,s.d)/Math.max(24,n.d);cam.d=two.cam.d*k;cam.az=two.cam.az-r;clampCam();two.cam.d=cam.d/k;pin(two.g,n.x,n.y)}}
  clampCam();dirty=true});
const up=e=>{if(!pts.has(e.pointerId))return;const p=pts.get(e.pointerId);pts.delete(e.pointerId);
  if(pts.size>1){base2(two?two.mode:'');return}
  if(pts.size===1){g1=null;moved=0;hist=[];two=null;settle=e.timeStamp;return}
  canvas.classList.remove('drag');two=null;if(e.type!=='pointerup'||(multi&&e.timeStamp-settle<250))return;
  if(moved<6){if(multi)return;card(pick(...p,e.pointerType==='mouse'?10:22));return}
  const a=hist[0],b=hist[hist.length-1];if(a&&b&&b[0]>a[0]&&e.timeStamp-b[0]<60&&!calm.matches)vel=[(b[1]-a[1])/(b[0]-a[0]),(b[2]-a[2])/(b[0]-a[0])]};
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerleave',()=>{$('tip').hidden=true});
function hover(p){const h=pick(...p,8),t=$('tip');canvas.classList.toggle('hit',!!h);t.hidden=!h;if(h){t.textContent=(h.p.name||'Unnamed')+': '+CLS[stateAt(h.p,year)].n.toLowerCase();const w=t.offsetWidth;t.style.transform=`translate(${Math.min(W-w-8,Math.max(8,p[0]+12))}px,${Math.max(8,p[1]-40)}px)`}}
canvas.addEventListener('wheel',e=>{e.preventDefault();fly=vel=null;const p=at(e),g=ground(...p);cam.d*=Math.exp(Math.max(-90,Math.min(90,e.deltaY*(e.deltaMode?30:1)))*(e.ctrlKey?.01:.0022));clampCam();pin(g,...p);clampCam();dirty=true},{passive:false});
canvas.addEventListener('dblclick',e=>{const p=at(e),g=ground(...p);if(g)flyTo({x:g[0]+(cam.x-g[0])*.5,y:g[1]+(cam.y-g[1])*.5,d:cam.d*.5},450)});
canvas.addEventListener('keydown',e=>{const s=cam.d*.09,c=Math.cos(cam.az),n=Math.sin(cam.az),m={ArrowUp:[0,s],ArrowDown:[0,-s],ArrowLeft:[-s,0],ArrowRight:[s,0]}[e.key];
  if(m){cam.x+=m[0]*c+m[1]*n;cam.y+=m[1]*c-m[0]*n}else if(e.key==='+'||e.key==='=')cam.d*=.8;else if(e.key==='-')cam.d*=1.25;else if(e.key==='q')cam.az-=.15;else if(e.key==='e')cam.az+=.15;else if(e.key==='Escape')card(null);else return;e.preventDefault();fly=vel=null;clampCam();dirty=true});
$('zin').onclick=()=>flyTo({d:cam.d*.55},350);$('zout').onclick=()=>flyTo({d:cam.d*1.8},350);
$('north').onclick=()=>flyTo({az:0},500);$('tilt').onclick=()=>flyTo({pol:(fly?fly.b.pol:cam.pol)<.1?.9:0},600);

// ---------- timeline ----------
const ICON={play:'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',stop:'<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>'};
let S={},CITY={};
const f1=x=>x.toFixed(1);
// miles by year for the whole city, or for one neighborhood; h.miles[i] is how much of row i lies inside it
function tally(h){const T={};for(let y=Y0;y<=Y1;y++){const o=T[y]={4:0,3:0,2:0,1:0,0:0,'-1':0,lost:0};net.forEach((p,i)=>{const w=(h?h.miles[i]||0:p.m)/MI;if(!w)return;const k=stateAt(p,y);if(k!==null)o[k]+=w;if(lostAt(p,y))o.lost+=w})}return T}
function stats(){CITY=S=tally();chart();
  $('ticks').innerHTML=[2007,2010,2015,2020,2026].map(y=>`<span style="left:${(y-Y0+.5)/20*100}%">${y}</span>`).join('');$('lostmi').textContent=Math.round(CITY[Y1].lost)}
function chart(){const mx=Math.max(.01,...Object.values(S).map(o=>LANES.reduce((a,k)=>a+o[k],0)));
  $('bars').innerHTML=Object.keys(S).map(y=>`<div data-y="${y}">${[1,2,4,3].filter(k=>S[y][k]/mx>.004).map(k=>`<i style="height:${S[y][k]/mx*100}%;background:var(${CLS[k].v})"></i>`).join('')}</div>`).join('');
  $('yrs').textContent='Miles by year'+(hood?' in '+hood.name:'');$('tab').tBodies[0].innerHTML=Object.keys(S).reverse().map(y=>`<tr><td>${y}</td>${LANES.map(k=>`<td>${f1(S[y][k])}</td>`).join('')}</tr>`).join('')}
function hoodTable(){$('hy').textContent=year;$('htab').tBodies[0].innerHTML=hoods.map(h=>[h,h.stats[year]]).sort((a,b)=>b[1][3]-a[1][3]||b[1][4]-a[1][4]||b[1][1]-a[1][1]).map(([h,o])=>`<tr><td><button data-h="${esc(h.name)}">${esc(h.name)}</button></td>${LANES.map(k=>`<td>${f1(o[k])}</td>`).join('')}</tr>`).join('')}
// the desktop list: rows keep one order, so nothing jumps while the years play
let rowMax=1;
function hoodList(){const ul=$('list');if(!hoods.length)return;
  if(!ul.children.length){rowMax=Math.max(...hoods.map(h=>LANES.reduce((a,k)=>a+h.stats[Y1][k],0)));
    ul.append(...hoods.map(h=>[h,h.stats[Y1]]).sort((a,b)=>b[1][3]-a[1][3]||b[1][1]-a[1][1]).map(([h])=>{const li=document.createElement('li'),b=document.createElement('button');b.innerHTML=`<em style="font-style:normal">${esc(h.name)}</em><span></span><b></b>`;b.onclick=()=>{const t=hood===h?null:h;touched=true;setHood(t);pickGo();flyHood(t)};li.append(b);li.h=h;return li}))}
  for(const li of ul.children){const o=li.h.stats[year],b=li.firstChild;b.setAttribute('aria-pressed',hood===li.h);b.setAttribute('aria-label',li.h.name+': '+LANES.map(k=>f1(o[k])+' miles '+CLS[k].n.toLowerCase()).join(', '));
    b.children[1].innerHTML=[3,4,2,1].filter(k=>o[k]/rowMax>.004).map(k=>`<i style="width:${o[k]/rowMax*100}%;background:var(${CLS[k].v})"></i>`).join('');b.children[2].textContent=f1(o[3])}}
function showRow(){const ul=$('list'),li=[...ul.children].find(l=>l.h===hood);if(!li)return;const a=li.offsetTop-ul.offsetTop,z=a+li.offsetHeight;if(a<ul.scrollTop)ul.scrollTop=a-4;else if(z>ul.scrollTop+ul.clientHeight)ul.scrollTop=z-ul.clientHeight+4}
new ResizeObserver(showRow).observe($('list'));
// choosing a neighborhood: its own totals and chart, everything outside it dimmed
let veil=null;
function setHood(h,ms=450){hood=h;S=h?h.stats:CITY;chart();const b=$('scope');b.hidden=!h;if(h){b.firstChild.textContent=h.name;b.setAttribute('aria-label','Show the whole city again instead of '+h.name)}
  if(veil){scene.remove(veil);veil.geometry.dispose();veil=null}
  if(h&&R){const B=3e4;flatMesh([{rings:[[-B,-B,B,-B,B,B,-B,B],...h.rings.map(d=>un(d).flat())]}],mats.veil||mat('veil',{transparent:true,opacity:.62,depthWrite:false}),4.5);veil=scene.children[scene.children.length-1];mats.veil.color.setRGB(...cols['--out'])}
  setYear(year,ms);showRow()}
const flyHood=(h,ms=1300)=>{const f=h&&base.find(b=>b.kind==='hood'&&b.name===h.name);flyTo(h?{x:f.xy[0],y:f.xy[1],d:Math.max(2200,Math.sqrt(f.area*1e4)*1.7/Math.min(1,W/H)),pol:.9}:whole(),ms)};
const pickGo=()=>{$('go').selectedIndex=hood?[...$('go').options].findIndex(o=>o.value===hood.name):0};
$('scope').onclick=()=>{setHood(null);pickGo();$('go').focus({preventScroll:true})};
$('htab').onclick=e=>{const b=e.target.closest('button');if(!b)return;const h=hoods.find(h=>h.name===b.dataset.h);$('about').close();setHood(h);pickGo();flyHood(h)};
function note(){const s=S[year],q=S[year-1],el=$('note');let t=(hood?'':NOTE[year])||'';const gone=hood?f1(s.lost):Math.round(s.lost);
  if(year===2025&&gone>0)t=`About ${gone} ${gone==1?'mile':'miles'} of lanes lost their flexposts. The year is approximate. `;
  else if(hood&&!LANES.some(k=>s[k]>=.05))t='No bike lanes on its streets yet. ';
  else if(q){const a=[3,4,1].map(k=>[f1(s[k])-f1(q[k]),CLS[k].n.toLowerCase()]).filter(([x])=>Math.abs(x)>=.05).map(([x,n],i)=>(x>0?'+':'−')+f1(Math.abs(x))+(i?' ':' mi ')+n).join(', ');t=(a?a+' since '+(year-1)+'. ':'')+t+' '}
  if(!t.trim())t='No change since '+(year-1)+'.';el.textContent=t;if(year>=2025&&gone>0){const b=document.createElement('button');b.textContent=focus?'Show all lanes':'Show them on the map';if(year===2026&&!focus)b.textContent='Show missing posts';b.onclick=()=>{focus=!focus;if(focus){on[1]=1;keys()}note();restyle()};el.append(b)}}
function setYear(y,ms){year=y;if(y<2025)focus=false;$('year').textContent=y;$('slide').value=y;$('slide').setAttribute('aria-valuetext',`${hood?hood.name+', ':''}${y}: ${LANES.map(k=>f1(S[y][k])+' miles '+CLS[k].n.toLowerCase()).join(', ')}`);
  for(const k of ORDER)$('mi'+k).textContent=f1(S[y][k]);for(const d of $('bars').children){d.className=(+d.dataset.y<=y?'on':'')+(+d.dataset.y===y?' at':'')}note();hoodList();if($('about').open)hoodTable();restyle(ms)}
function stop(){clearInterval(playing);playing=0;$('play').innerHTML=ICON.play;$('play').ariaLabel='Play the years'}
$('play').onclick=()=>{if(playing)return stop();if(year===Y1)setYear(Y0);$('play').innerHTML=ICON.stop;$('play').ariaLabel='Pause';playing=setInterval(()=>{if(year<Y1)setYear(year+1);if(year>=Y1)stop()},950)};
$('slide').addEventListener('input',e=>{stop();setYear(+e.target.value,380)});
function keys(){$('key').innerHTML=ORDER.map(k=>`<button data-k="${k}" aria-pressed="${!!on[k]}"><span><i class="k${k}"></i><b id="mi${k}">${S[year]?f1(S[year][k]):''}</b> mi</span>${CLS[k].n}</button>`).join('')}
$('key').onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;on[k]=!on[k];b.setAttribute('aria-pressed',!!on[k]);restyle(350)};
$('help').onclick=()=>{hoodTable();$('about').showModal()};
$('about').onclick=e=>{if(e.target===$('about')||e.target.className==='x')$('about').close()};

// ---------- links to a view: #year=2015&view=lat,lng,metres across,turn,tilt&street=name,lat,lng&hide=painted ----------
const LON0=-71.075,LAT0=42.325,KX=Math.cos(LAT0*Math.PI/180)*111320*1.00085,KY=111074,SLUG={3:'protected',4:'flexposts',2:'one-direction',1:'painted','-1':'paths',0:'shared'},DEG=180/Math.PI;
const geo=(x,y)=>(LAT0+y/KY).toFixed(5)+','+(LON0+x/KX).toFixed(5),across=()=>2*TAN*Math.min(1,W/H);
let first=null,touched=false,saveAt=0;
function viewLink(){const c=fly?{...cam,...fly.b}:cam,a=['year='+year,'view='+geo(c.x,c.y)+','+Math.round(c.d*across())+','+Math.round(Math.atan2(Math.sin(c.az),Math.cos(c.az))*DEG)+','+Math.round(c.pol*DEG)];
  if(hood)a.push('place='+slug(hood.name));if(sel)a.push('street='+encodeURIComponent(sel.p.name||'').replace(/%20/g,'+')+','+geo(...sel.at));
  const off=ORDER.filter(k=>!on[k]).map(k=>SLUG[k]);if(!nearOn)off.push('nearby');if(off.length)a.push('hide='+off.join());if(focus)a.push('show=missing-posts');return a.join('&')}
const slug=n=>n.toLowerCase().replace(/ /g,'-');
function saveLink(){const v=viewLink();try{history.replaceState(null,'',v===first?location.pathname+location.search:'#'+v)}catch(e){}}
function nearest(x,y,name){let best=null,bd=60;for(const p of net){const add=p.name===name?0:30;for(let i=1;i<p.pts.length;i++){const u=p.pts[i-1],w=p.pts[i],dx=w[0]-u[0],dy=w[1]-u[1],L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,((x-u[0])*dx+(y-u[1])*dy)/L)):0,X=u[0]+dx*t,Y=u[1]+dy*t,d=Math.hypot(x-X,y-Y)+add;if(d<bd){bd=d;best={p,at:[X,Y]}}}}return best}
// everything in a link is checked, so a mistyped one falls back to the usual view
function openLink(ms){const g=new URLSearchParams(location.hash.slice(1)),nums=(t,n)=>{const a=(t||'').split(',').slice(-n).map(v=>v.trim()===''?NaN:+v);return a.length===n&&a.every(Number.isFinite)?a:null},xy=(la,lo)=>[(lo-LON0)*KX,(la-LAT0)*KY];
  const y=Number(g.get('year')),v=nums(g.get('view'),5),st=nums(g.get('street'),2),hide=(g.get('hide')||'').split(',');
  nearOn=!hide.includes('nearby');for(const k of ORDER)on[k]=!hide.includes(SLUG[k]);if(!ORDER.some(k=>on[k]))for(const k of ORDER)on[k]=true;keys();
  stop();const yr=Number.isInteger(y)&&y>=Y0&&y<=Y1?y:Y1;focus=yr>=2025&&g.get('show')==='missing-posts';year=yr;setHood(hoods.find(h=>slug(h.name)===g.get('place'))||null,ms);pickGo();
  if(hood&&!v&&R){flyHood(hood,1);if(fly){Object.assign(cam,fly.b);fly=null}}
  if(v&&R){const[x,yy]=xy(v[0],v[1]);fly=vel=null;Object.assign(cam,{x,y:yy,d:v[2]/across(),az:v[3]/DEG,pol:v[4]/DEG});clampCam()}
  if(R)card(st?nearest(...xy(st[0],st[1]),(g.get('street')||'').split(',').slice(0,-2).join()):null);dirty=true}
for(const t of['pointerdown','keydown','wheel'])addEventListener(t,()=>{touched=true},{capture:true,passive:true});
addEventListener('hashchange',()=>{if(net.length&&location.hash)openLink(500)});
let toastT=0;const toast=t=>{const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{e.hidden=true},2600)};
$('share').onclick=async()=>{const own=window.top===window,url=(own?location.origin+location.pathname:document.querySelector('link[rel=canonical]').href)+'#'+viewLink();
  if(navigator.share&&matchMedia('(pointer:coarse)').matches)try{return await navigator.share({title:document.title,url})}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(url);toast('Link copied')}catch(e){const i=document.createElement('textarea');i.value=url;document.body.append(i);i.select();let ok=false;try{ok=document.execCommand('copy')}catch(x){}i.remove();$('share').focus();if(ok)toast('Link copied');else prompt('Copy this link:',url)}};

// ---------- theme, size, boot ----------
function theme(){const pr=document.createElement('i');document.body.append(pr);for(const v of['--land','--near','--out','--water','--st','--bld','--c3','--c4','--c2','--c1','--c0','--cp']){pr.style.color=`var(${v})`;cols[v]=getComputedStyle(pr).color.match(/[\d.]+/g).slice(0,3).map(x=>x/255)}pr.remove();
  const C=v=>new THREE.Color(...cols[v]);scene.background=C('--out');scene.fog=new THREE.Fog(C('--out'),1,1e5);edge.value.copy(C('--out'));for(const[m,v]of[['near','--near'],['nwater','--water'],['nr2','--st'],['land','--land'],['water','--water'],['st0','--st'],['st1','--st'],['bld','--bld']])if(mats[m]){mats[m].color=C(v);mats[m].needsUpdate=true}if(mats.veil)mats.veil.color.setRGB(...cols['--out']);const nk=cols['--near'][0]>.5?.4:.5;for(const o of beside)o.material.uniforms.uC.value.setRGB(...cols[CLS[o.t].v].map((x,i)=>x*nk+cols['--near'][i]*(1-nk)));restyle(0)}
const root=document.documentElement,sys=matchMedia('(prefers-color-scheme:dark)'),isDark=()=>{const c=getComputedStyle(root).colorScheme;return c==='dark'||(c!=='light'&&sys.matches)};
// the visitor's choice lives in data-mode, so a page that embeds this one can keep setting data-theme without undoing it
function modeLabel(){const d=isDark();$('mode').setAttribute('aria-label',d?'Switch to light mode':'Switch to dark mode');$('mode').innerHTML=d?'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>':'<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.500 10.500z"/></svg>'}
$('mode').onclick=()=>{const t=isDark()?'light':'dark';root.dataset.mode=t;try{localStorage.setItem('bike-map-theme',t)}catch(e){}retheme()};
function retheme(){modeLabel();if(R)theme()}
new MutationObserver(retheme).observe(root,{attributes:true,attributeFilter:['data-theme','style','class']});sys.addEventListener('change',retheme);modeLabel();
const ro=new ResizeObserver(()=>{W=stage.clientWidth||1;H=stage.clientHeight||1;if(R){R.setPixelRatio(Math.min(2,devicePixelRatio||1));R.setSize(W,H,false)}$('time').style.setProperty('--w',$('time').clientWidth/20+'px');dirty=true});
async function getAll(files){let got=0;return Promise.all(files.map(async f=>{const r=await fetch(f);if(!r.ok)throw new Error(f+' '+r.status);if(!r.body)return r.json();const rd=r.body.getReader(),ch=[];for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);got+=value.length;$('wait').textContent='Loading the map… '+Math.round(got/1024)+' KB'}return JSON.parse(await new Blob(ch).text())}))}
async function boot(){
  $('play').innerHTML=ICON.play;keys();ro.observe(stage);W=stage.clientWidth;H=stage.clientHeight;
  try{const[n,bs,streets,blds,near,hd,nb]=await getAll(['data/network.json','data/base.json','data/streets.json','data/buildings.json','data/around.json','data/hoods.json','data/nearby.json']);base=bs;
    net=n;for(const p of net){p.pts=[];for(let i=0;i<p.xy.length;i+=2)p.pts.push([p.xy[i],p.xy[i+1]]);const l=p.events.find(e=>e[2]===2);p.lost=l&&l[0]}
    net.forEach((p,i)=>{p.i=i});hoods=hd.hoods;hoods.forEach((h,j)=>{h.miles={};hd.shares.forEach((a,i)=>{for(let c=0;c<a.length;c+=2)if(a[c]===j)h.miles[i]=a[c+1]});h.stats=tally(h)});
    stats();
    $('go').append(...base.filter(b=>b.kind==='hood').sort((a,b)=>a.name<b.name?-1:1).map(h=>{const o=document.createElement('option');o.textContent=o.value=h.name;return o}));
    $('go').onchange=e=>{touched=true;const h=hoods.find(h=>h.name===e.target.value)||null;setHood(h);flyHood(h)};
    try{R=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch(e){$('wait').textContent='This browser can’t draw 3D graphics. The timeline and the table in About this map still work.';setYear(Y1,0);if(location.hash)openLink(0);$('share').hidden=true;return}
    R.setPixelRatio(Math.min(2,devicePixelRatio||1));R.setSize(W,H,false);
    around(near);nearby(nb);basemap(base,streets,blds);lanes();theme();makeLabels(base,near.towns);Object.assign(cam,inner());setYear(Y1,0);place();first=viewLink();if(location.hash)openLink(0);
    $('wait').remove();$('go').selectedIndex=-1;
    const o=document.createElement('option');o.textContent='Go to…';o.disabled=o.hidden=true;$('go').prepend(o);pickGo();
    canvas.addEventListener('webglcontextrestored',()=>{dirty=true});requestAnimationFrame(frame)
  }catch(e){console.error(e);if($('wait'))$('wait').textContent='The map data didn’t load. Check your connection and reload the page.'}}
boot();
}
