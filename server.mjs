import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync,existsSync,createReadStream} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {hashPassword,verifyPassword,token,tokenHash} from './lib/auth.mjs';
import {createJPL} from './lib/jpl.mjs';
import {createImageLibrary} from './lib/images.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const data=process.env.ORBITA_DATA||path.join(root,'.data');mkdirSync(data,{recursive:true});
const db=new DatabaseSync(path.join(data,'orbita.sqlite'));db.exec(readFileSync(path.join(root,'db/0000.sql'),'utf8'));
const snapshot=path.join(root,'reference/jpl-cache.json');
if(existsSync(snapshot)){const insert=db.prepare('INSERT OR IGNORE INTO api_cache VALUES(?,?,?)');for(const r of JSON.parse(readFileSync(snapshot,'utf8')))insert.run(r.key,r.payload,r.updated_at);}
const jpl=createJPL(db),dummy=await hashPassword('orbita-dummy-password');
const asteroidImage=createImageLibrary(db);
const production=process.argv.includes('--production');
if(!production)await import('./scripts/build.mjs');
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function clientIP(req){const peer=req.socket.remoteAddress;if(process.env.ORBITA_TRUST_PROXY==='1'&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer)){const forwarded=req.headers['x-real-ip'];if(typeof forwarded==='string'&&forwarded.length<64)return forwarded;}return peer;}
function current(req){const value=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('orbita_session='))?.slice(15);if(!value)return null;return db.prepare('SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').get(tokenHash(value),Date.now())||null;}
function cookie(res,value,age=604800){res.setHeader('Set-Cookie',`orbita_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.ORBITA_HTTPS==='1'?'; Secure':''}`);}
function session(res,user){const t=token();db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(tokenHash(t),user.id,Date.now()+604800000);cookie(res,t);}
async function body(req){let s='';for await(const chunk of req){s+=chunk;if(Buffer.byteLength(s)>65536)fail(413,'Запрос слишком большой');}try{return JSON.parse(s);}catch{fail(400,'Некорректный JSON');}}
function limit(key,max){const now=Date.now();const r=db.prepare('SELECT * FROM auth_limits WHERE key=?').get(key);if(r&&r.expires_at>now&&r.attempts>=max)fail(429,'Слишком много попыток. Повторите через 15 минут.');db.prepare('INSERT OR REPLACE INTO auth_limits VALUES(?,?,?)').run(key,r&&r.expires_at>now?r.attempts+1:1,r&&r.expires_at>now?r.expires_at:now+900000);}
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(!url.pathname.startsWith('/api/')){let decoded;try{decoded=decodeURIComponent(url.pathname);}catch{res.writeHead(400);return res.end('Invalid URL');}const file=path.resolve(root,'dist','.'+decoded);if(file!==path.join(root,'dist')&&!file.startsWith(path.join(root,'dist')+path.sep)){res.writeHead(403);return res.end();}const target=existsSync(file)&&path.extname(file)?file:path.join(root,'dist/index.html');if(!existsSync(target)){res.writeHead(404);return res.end('Сначала выполните сборку');}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(target)]||'application/octet-stream');const stream=createReadStream(target);stream.on('error',()=>{if(!res.headersSent)res.writeHead(404);res.end();});return stream.pipe(res);}
 res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try{
  if(!['GET','HEAD'].includes(req.method)){if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'Требуется JSON');const origin=req.headers.origin;if(origin&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`)fail(403,'Недопустимый источник');if(req.headers['sec-fetch-site']==='cross-site')fail(403,'Недопустимый источник');}
  let result;const route=url.pathname,method=req.method,user=current(req);
  if(route==='/api/auth/me'&&method==='GET')result={user};
  else if(['/api/auth/register','/api/auth/login'].includes(route)&&method==='POST'){
   const b=await body(req),email=String(b.email||'').trim().toLowerCase(),password=String(b.password||'');const registration=route.endsWith('register');
   limit(`${registration?'reg':'login'}:ip:${clientIP(req)}`,registration?20:60);limit(`${registration?'reg':'login'}:email:${email}`,10);
   if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<10||password.length>128)fail(400,'Проверьте email и пароль (от 10 до 128 символов)');
   let account=db.prepare('SELECT * FROM users WHERE email=?').get(email);
   if(registration){const name=String(b.name||'').trim();if(name.length<2||name.length>60)fail(400,'Имя должно содержать от 2 до 60 символов');if(account)fail(409,'Этот email уже зарегистрирован');const hash=await hashPassword(password);account={id:randomUUID(),email,name};try{db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(account.id,email,name,hash,Date.now());}catch(e){if(String(e).includes('UNIQUE'))fail(409,'Этот email уже зарегистрирован');throw e;}}
   else if(!await verifyPassword(password,account?.password_hash||dummy)||!account)fail(401,'Неверный email или пароль');
   session(res,account);result={user:{id:account.id,email:account.email,name:account.name}};
  }
  else if(route==='/api/auth/logout'&&method==='POST'){const t=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('orbita_session='))?.slice(15);if(t)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(t));cookie(res,'',0);result={ok:true};}
  else if(route==='/api/approaches'&&method==='GET'){const start=url.searchParams.get('start')||new Date().toISOString().slice(0,10),days=Number(url.searchParams.get('days')||8);if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isFinite(Date.parse(start))||new Date(start).toISOString().slice(0,10)!==start||![8,15,31].includes(days))fail(400,'Некорректная дата или период');result=await jpl.approaches(start,days);}
  else if(route==='/api/asteroid-image'&&method==='GET'){const des=url.searchParams.get('des'),name=url.searchParams.get('name')||'';if(!des||des.length>80||name.length>120)fail(400,'Некорректное обозначение астероида');result=await asteroidImage(des,name);}
  else if(route==='/api/asteroid'&&method==='GET'){const des=url.searchParams.get('des');if(!des||des.length>80)fail(400,'Укажите астероид');result=await jpl.asteroid(des);}
  else if(route==='/api/bookmarks'){
   if(!user)fail(401,'Войдите, чтобы открыть избранное');
   if(method==='GET')result={items:db.prepare('SELECT payload FROM bookmarks WHERE user_id=? ORDER BY created_at DESC').all(user.id).map(r=>JSON.parse(r.payload))};
   else if(method==='POST'){const b=await body(req);if(typeof b.designation!=='string'||b.designation.length>80||!Number.isFinite(b.distanceKm)||!Number.isFinite(b.jd)||typeof b.name!=='string')fail(400,'Некорректный объект');db.prepare('INSERT OR REPLACE INTO bookmarks VALUES(?,?,?,?)').run(user.id,b.designation,JSON.stringify(b),Date.now());result={ok:true};}
   else if(method==='DELETE'){const b=await body(req);if(typeof b.designation!=='string')fail(400,'Укажите объект');db.prepare('DELETE FROM bookmarks WHERE user_id=? AND designation=?').run(user.id,b.designation);result={ok:true};}
   else fail(405,'Метод не поддерживается');
  }else fail(404,'Маршрут не найден');
  res.end(JSON.stringify(result));
 }catch(e){res.statusCode=e.status||500;res.end(JSON.stringify({error:e.status?e.message:'Внутренняя ошибка сервера'}));}
});
db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());db.prepare('DELETE FROM auth_limits WHERE expires_at<?').run(Date.now());
server.listen(Number(process.env.PORT||5173),'127.0.0.1',()=>console.log(`Орбита: http://127.0.0.1:${process.env.PORT||5173}`));
