import fs from "fs";fs.mkdirSync("raw",{recursive:true});
const A='https://services.arcgis.com/sFnw0xNflSi8J0uh/arcgis/rest/services/';
const S={n2016:'https://gis.boston.gov/arcgis/rest/services/CityServices/BikeNetwork/MapServer/0',n2021:A+'Existing_Bike_Network_within_the_City_of_Boston/FeatureServer/0',n2022:A+'Existing_Bike_Network_2022/FeatureServer/2',n2023:A+'Existing_Bike_Network_2023/FeatureServer/0',n2023b:A+'Active_Transportation_Network_2023/FeatureServer/0',n2024:A+'Boston_Bicycle_Network_2024/FeatureServer/0',n2026:A+'DRAFT_Bike_Network_with_Separation_Material_2026/FeatureServer/1',land:A+'city_of_boston_outline_boundary_water_excluded/FeatureServer/0',hoods:A+'BPDA_Neighborhood_Boundaries/FeatureServer/0'};
const j=async u=>{for(let i=0;i<3;i++)try{return await (await fetch(u,{signal:AbortSignal.timeout(40000)})).json()}catch(e){if(i==2)throw e}};
await Promise.all(Object.entries(S).map(async([k,u])=>{
 const ids=(await j(u+'/query?where=1%3D1&returnIdsOnly=true&f=json'));const list=ids.objectIds.sort((a,b)=>a-b),f=ids.objectIdFieldName;
 const chunks=[];for(let i=0;i<list.length;i+=500)chunks.push([list[i],list[Math.min(i+499,list.length-1)]]);
 const rs=await Promise.all(chunks.map(([a,b])=>j(u+`/query?where=${f}%3E%3D${a}+AND+${f}%3C%3D${b}&outFields=*&outSR=4326&geometryPrecision=6&f=geojson`)));
 const feats=rs.flatMap(r=>r.features||[]);
 fs.writeFileSync('raw/'+k+'.json',JSON.stringify({type:'FeatureCollection',features:feats}));
 console.log(k,'expected',list.length,'got',feats.length,feats.length===list.length?'ok':'MISMATCH');
}));
const jp=async(u,b)=>{for(let i=0;i<3;i++)try{const r=await (await fetch(u,b?{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(b),signal:AbortSignal.timeout(60000)}:{signal:AbortSignal.timeout(60000)})).json();if(r.error)throw new Error(r.error.message);return r}catch(e){if(i==2)throw e}};
async function all(k,u,where,fields,offs){const ids=await jp(u+'/query',{where,returnIdsOnly:'true',f:'json'});const L=ids.objectIds.sort((a,b)=>a-b),f=ids.objectIdFieldName;
 const ch=[];for(let i=0;i<L.length;i+=1000)ch.push([L[i],L[Math.min(i+999,L.length-1)]]);const out=[];
 for(let i=0;i<ch.length;i+=6)out.push(...await Promise.all(ch.slice(i,i+6).map(([a,b])=>jp(u+'/query',{where:`(${where}) AND ${f}>=${a} AND ${f}<=${b}`,outFields:fields,outSR:'4326',geometryPrecision:'6',maxAllowableOffset:offs,f:'geojson'}))));
 const fe=out.flatMap(r=>r.features);fs.writeFileSync('raw/'+k+'.json',JSON.stringify({features:fe}));console.log(k,L.length,fe.length)}
const BL='https://gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15';
await Promise.all([all('bld',BL,'Bld_Height_Ft>60','Name,Bld_Height_Ft,Roof_Elev_Ft,Gnd_Elev_Ft,Status,BLD_ID','0.00002'),all('streets','https://gis.boston.gov/arcgis/rest/services/SAM/Live_SAM_Address/FeatureServer/3','1=1','st_name,st_type,cfcc','0.00003')]);
const h=await jp(A+'Hydrography_Polygon/FeatureServer/0/query?where=1%3D1&outFields=TYPE,NAME&outSR=4326&geometryPrecision=6&maxAllowableOffset=0.00004&f=geojson');fs.writeFileSync('raw/hydro.json',JSON.stringify(h));console.log('hydro',h.features.length);
