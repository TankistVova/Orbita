import {normalizeCAD,normalizeSBDB} from './astro.mjs';
let queue=Promise.resolve();
export function createJPL(db){
 async function request(key,url,ttl){
  const cached=db.prepare('SELECT * FROM api_cache WHERE key=?').get(key);
  if(cached && Date.now()-cached.updated_at<ttl)return {...JSON.parse(cached.payload),source:'cache',updatedAt:cached.updated_at,stale:false};
  const job=queue.then(async()=>{try{const res=await fetch(url,{signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'}});if(!res.ok)throw new Error(`JPL HTTP ${res.status}`);const raw=await res.json();if(raw.code)throw new Error(raw.message||'Объект не найден');db.prepare('INSERT OR REPLACE INTO api_cache VALUES(?,?,?)').run(key,JSON.stringify(raw),Date.now());return {...raw,source:'NASA/JPL',updatedAt:Date.now(),stale:false};}catch(e){if(cached)return {...JSON.parse(cached.payload),source:'cache',updatedAt:cached.updated_at,stale:true};throw Object.assign(new Error('NASA/JPL недоступен. Повторите запрос позже.'),{status:503});}});
  queue=job.catch(()=>{});return job;
 }
 return {
  async approaches(start,days){const end=new Date(start+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+days-1);const q=new URLSearchParams({'date-min':start,'date-max':end.toISOString().slice(0,10)+'T23:59:59','dist-max':'0.2',limit:'500',fullname:'true',diameter:'true',sort:'date'});const r=await request(`cad:${start}:${days}`,`https://ssd-api.jpl.nasa.gov/cad.api?${q}`,3600000);return {items:normalizeCAD(r),source:r.source,updatedAt:r.updatedAt,stale:r.stale,start,end:end.toISOString().slice(0,10)};},
  async asteroid(des){const r=await request(`sbdb:${des}`,`https://ssd-api.jpl.nasa.gov/sbdb.api?${new URLSearchParams({sstr:des,'phys-par':'true','full-prec':'true'})}`,86400000);return {...normalizeSBDB(r),source:r.source,updatedAt:r.updatedAt,stale:r.stale};}
 };
}
