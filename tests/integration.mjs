import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {mkdtempSync,rmSync,readFileSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import os from 'node:os';import path from 'node:path';
const dir=mkdtempSync(path.join(os.tmpdir(),'orbita-test-'));const port=5187;
// Test the image API independently of NASA uptime and the original snapshot age.
const fixtureDB=new DatabaseSync(path.join(dir,'orbita.sqlite'));
fixtureDB.exec(readFileSync(new URL('../db/0000.sql',import.meta.url),'utf8'));
const photoFixture=JSON.parse(readFileSync(new URL('../reference/jpl-cache.json',import.meta.url),'utf8')).find(row=>row.key==='image:101955:Bennu|1999 RQ36');
assert.ok(photoFixture,'The included public snapshot must contain the Bennu image fixture');
fixtureDB.prepare('INSERT INTO api_cache VALUES(?,?,?)').run(photoFixture.key,photoFixture.payload,Date.now());
fixtureDB.close();
const child=spawn(process.execPath,['server.mjs','--production'],{env:{...process.env,PORT:String(port),ORBITA_DATA:dir},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{child.stdout.on('data',d=>{if(String(d).includes('http://'))resolve();});child.once('exit',c=>reject(new Error('Server exited '+c)));setTimeout(()=>reject(new Error('Server startup timeout')),15000).unref();});
async function req(route,method='GET',data,cookie,extra={}){const r=await fetch(`http://127.0.0.1:${port}/api/${route}`,{method,headers:{...(method==='GET'?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{}),...extra},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
try{
 const image=await req('asteroid-image?'+new URLSearchParams({des:'101955',name:'101955 Bennu (1999 RQ36)'}));assert.equal(image.status,200);assert.equal(image.data.status,'found');assert.equal(new URL(image.data.image.url).hostname,'images-assets.nasa.gov');
 assert.equal((await req('asteroid-image')).status,400);
 const password='test-password-123';const a=await req('auth/register','POST',{name:'Первый',email:'  FIRST@example.com ',password});assert.equal(a.status,200);assert.equal(a.data.user.email,'first@example.com');assert.ok(a.cookie);
 assert.equal((await req('auth/register','POST',{name:'Первый',email:'first@example.com',password})).status,409);
 assert.equal((await req('auth/login','POST',{email:'first@example.com',password:'wrong-password-123'})).status,401);
 const b=await req('auth/register','POST',{name:'Второй',email:'second@example.com',password});assert.equal(b.status,200);
 const item={designation:'TEST',name:'Test asteroid',jd:2461341,distanceKm:1000000};assert.equal((await req('bookmarks','POST',item,a.cookie)).status,200);
 assert.equal((await req('bookmarks','GET',undefined,b.cookie)).data.items.length,0);assert.equal((await req('bookmarks','GET',undefined,a.cookie)).data.items.length,1);
 assert.equal((await req('bookmarks','POST',item)).status,401);
 assert.equal((await req('bookmarks','POST',item,a.cookie,{Origin:'https://evil.example'})).status,403);
 assert.equal((await req('auth/logout','POST',{},a.cookie)).status,200);assert.equal((await req('bookmarks','GET',undefined,a.cookie)).status,401);
 const login=await req('auth/login','POST',{email:'FIRST@example.com',password});assert.equal(login.status,200);assert.equal((await req('bookmarks','GET',undefined,login.cookie)).data.items.length,1);
 assert.equal((await req('bookmarks','DELETE',{designation:'TEST'},login.cookie)).status,200);assert.equal((await req('bookmarks','GET',undefined,login.cookie)).data.items.length,0);
 assert.equal((await req('approaches?start=2026-02-31&days=8')).status,400);
 for(let i=0;i<10;i++)await req('auth/login','POST',{email:'limit@example.com',password:'wrong-password-123'});
 assert.equal((await req('auth/login','POST',{email:'limit@example.com',password})).status,429);
 console.log('Интеграционные проверки пройдены: регистрация, вход, нормализация, дубликаты, сессии, избранное, изоляция, CSRF, лимиты, даты.');
}finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));rmSync(dir,{recursive:true,force:true});}
