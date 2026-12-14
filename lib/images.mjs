// NASA Image and Video Library is separate from the JPL orbit APIs.
const names={'433':['Eros'],'101955':['Bennu'],'25143':['Itokawa'],'162173':['Ryugu'],'99942':['Apophis'],'4660':['Nereus'],'65803':['Didymos'],'4179':['Toutatis'],'2000433':['Eros']};
const clean=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function imageAliases(designation,name=''){
 const aliases=[...(names[designation]||[])];
 for(const s of [designation,name])for(const m of s.matchAll(/\b((?:18|19|20)\d{2})\s*([A-Z]{2}\d*)\b/gi))aliases.push(m[1]+' '+m[2]);
 // Match full object names, never a bare number (which often matches other missions).
 const named=name.replace(/^\s*\d+\s*/,'').replace(/\s*\(.*$/,'').trim();
 if(/^[A-Za-z][A-Za-z '\-]{2,40}$/.test(named)&&!['asteroid','unknown','test asteroid'].includes(named.toLowerCase()))aliases.push(named);
 return [...new Set(aliases)];
}
export function selectImage(items,aliases){
 for(const item of items||[]){
  const d=item.data?.[0];if(d?.media_type!=='image'||!d.nasa_id)continue;
  const title=String(d.title||''),description=String(d.description||'').replace(/<[^>]*>/g,' '),text=title+' '+description;
  const titleWords=title.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const matches=aliases.some(a=>{if(/\d/.test(a))return clean(title).includes(clean(a))&&!new RegExp(clean(a)+'[0-9]').test(clean(title));const phrase=a.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();return (' '+titleWords+' ').includes(' '+phrase+' ');});
  if(!matches)continue;
  // Prefer no image over presenting an artist's concept or a mission scene as a photo.
  if(/artist|illustrat|concept|rendering|simulation|computer.generated|shape model|diagram|trajectory|infographic|animation/i.test(text))continue;
  if(/sample|launch|engineer|press conference|clean room|cleanroom|rehearsal|capsule|landing site selection/i.test(title))continue;
  if(!/radar|photograph|mosaic|image.{0,90}(taken|obtained|captured|acquired)|(?:taken|captured|obtained|acquired).{0,90}image/i.test(text))continue;
  const link=item.links?.find(l=>l.rel==='preview'&&l.render==='image');
  if(!link)continue;
  let url;try{url=new URL(link.href);}catch{continue;}
  if(url.protocol!=='https:'||url.hostname!=='images-assets.nasa.gov')continue;
  return {url:url.href,title,credit:d.secondary_creator||`NASA${d.center?' / '+d.center:''}`,sourceUrl:'https://images.nasa.gov/details/'+encodeURIComponent(d.nasa_id),kind:/radar/i.test(text)?'radar':'photo'};
 }
 return null;
}
export function createImageLibrary(db){
 const pending=new Map();
 return async function lookup(designation,name=''){
  const aliases=imageAliases(designation,name);if(!aliases.length)return {image:null,status:'not-found'};
  const key='image:'+designation+':'+aliases.join('|'),cached=db.prepare('SELECT * FROM api_cache WHERE key=?').get(key);
  if(cached&&Date.now()-cached.updated_at<86400000*7)return JSON.parse(cached.payload);
  if(pending.has(key))return pending.get(key);
  const job=(async()=>{try{
   const q=new URLSearchParams({q:aliases[0],media_type:'image',page_size:'100'});
   const res=await fetch('https://images-api.nasa.gov/search?'+q,{signal:AbortSignal.timeout(10000)});
   if(!res.ok)throw new Error('NASA image library unavailable');
   const raw=await res.json();if(!Array.isArray(raw.collection?.items))throw new Error('Invalid NASA response');
   const result={image:selectImage(raw.collection.items,aliases),status:'not-found'};if(result.image)result.status='found';
   db.prepare('INSERT OR REPLACE INTO api_cache VALUES(?,?,?)').run(key,JSON.stringify(result),Date.now());return result;
  }catch{if(cached)return {...JSON.parse(cached.payload),stale:true};return {image:null,status:'unavailable'};}finally{pending.delete(key);}})();
  pending.set(key,job);return job;
 };
}
