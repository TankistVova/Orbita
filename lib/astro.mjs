export const AU = 149597870.7;
export const LD = 384400;
export const DEG = Math.PI / 180;
export const julian = time => new Date(time).getTime() / 86400000 + 2440587.5;
export function diameter(h, measured) { return measured != null && Number.isFinite(+measured) ? +measured * 1000 : h != null && Number.isFinite(+h) ? 1329000 / Math.sqrt(.14) * 10 ** (-h / 5) : null; }
export function position(o, jd) {
  if (!(o.a > 0 && o.e >= 0 && o.e < 1)) throw new Error('Поддерживаются только эллиптические орбиты');
  let m = ((o.ma + o.n * (jd - o.epoch)) * DEG) % (2 * Math.PI);
  if (m < 0) m += 2 * Math.PI;
  let E = o.e > .8 ? Math.PI : m;
  for (let k=0;k<60;k++) { const d=(E-o.e*Math.sin(E)-m)/(1-o.e*Math.cos(E)); E-=d; if(Math.abs(d)<1e-12)break; }
  const x=o.a*(Math.cos(E)-o.e), y=o.a*Math.sqrt(1-o.e*o.e)*Math.sin(E);
  const w=o.w*DEG, n=o.om*DEG, i=o.i*DEG;
  return [x*(Math.cos(n)*Math.cos(w)-Math.sin(n)*Math.sin(w)*Math.cos(i))+y*(-Math.cos(n)*Math.sin(w)-Math.sin(n)*Math.cos(w)*Math.cos(i)), x*(Math.sin(n)*Math.cos(w)+Math.cos(n)*Math.sin(w)*Math.cos(i))+y*(-Math.sin(n)*Math.sin(w)+Math.cos(n)*Math.cos(w)*Math.cos(i)), x*Math.sin(w)*Math.sin(i)+y*Math.cos(w)*Math.sin(i)];
}
// JPL approximate elements, 1800–2050; rates per Julian century.
const planets = [
 ['Меркурий','#b5ada4',.38709927,.00000037,.20563593,.00001906,7.00497902,-.00594749,252.2503235,149472.67411175,77.45779628,.16047689,48.33076593,-.12534081],
 ['Венера','#d6bb86',.72333566,.0000039,.00677672,-.00004107,3.39467605,-.0007889,181.9790995,58517.81538729,131.60246718,.00268329,76.67984255,-.27769418],
 ['Земля','#75c8d7',1.00000261,.00000562,.01671123,-.00004392,-.00001531,-.01294668,100.46457166,35999.37244981,102.93768193,.32327364,0,0],
 ['Марс','#cc8065',1.52371034,.00001847,.0933941,.00007882,1.84969142,-.00813131,-4.55343205,19140.30268499,-23.94362959,.44441088,49.55953891,-.29257343]
];
export function planetOrbits(jd) { const t=(jd-2451545)/36525; return planets.map(row=>{const [name,color]=row;const [a,ar,e,er,i,ir,L,Lr,p,pr,om,omr]=row.slice(2).map(Number);return {name:String(name),color:String(color),a:a+ar*t,e:e+er*t,i:i+ir*t,om:om+omr*t,w:p+pr*t-om-omr*t,ma:L+Lr*t-p-pr*t,n:0,epoch:jd};}); }
export function normalizeCAD(raw) {
 return (raw.data || []).map(row=>{const r=Object.fromEntries(raw.fields.map((f,i)=>[f,row[i]]));return {designation:r.des,name:r.fullname?.trim()||r.des,jd:+r.jd,date:new Date((+r.jd-2440587.5)*86400000).toISOString(),distanceAU:+r.dist,distanceKm:+r.dist*AU,distanceLD:+r.dist*AU/LD,velocity:+r.v_rel,h:r.h==null?null:+r.h,diameter:diameter(r.h,r.diameter),estimated:r.diameter==null};});
}
export function normalizeSBDB(raw) { if(!raw.orbit?.elements)throw new Error('Орбита не найдена'); const v=Object.fromEntries(raw.orbit.elements.map(e=>[e.name,+e.value]));return {name:raw.object.fullname,designation:raw.object.des,pha:raw.object.pha===true||raw.object.pha==='Y',orbitClass:raw.object.orbit_class?.name,orbit:{a:v.a,e:v.e,i:v.i,om:v.om,w:v.w,ma:v.ma,n:v.n,epoch:+raw.orbit.epoch},diameter:diameter(null,raw.phys_par?.find(p=>p.name==='diameter')?.value),period:v.per}; }
