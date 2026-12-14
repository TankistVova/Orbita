import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {imageAliases,selectImage,createImageLibrary} from '../lib/images.mjs';
const item=(title,description='This image was taken by the spacecraft.',url='https://images-assets.nasa.gov/image/test/test~thumb.jpg')=>({data:[{title,description,media_type:'image',nasa_id:'test',center:'JPL'}],links:[{rel:'preview',render:'image',href:url}]});
test('Точное совпадение объекта, исключение иллюстраций и посторонних изображений',()=>{
 const aliases=imageAliases('101955','101955 Bennu (1999 RQ36)');assert.ok(aliases.includes('Bennu'));assert.ok(aliases.includes('1999 RQ36'));
 assert.equal(selectImage([item('Bennu asteroid')],aliases).kind,'photo');
 assert.equal(selectImage([item('Bennu radar images','Radar images obtained at Goldstone.')],aliases).kind,'radar');
 for(const candidate of [item('Eros asteroid'),item('Bennu asteroid',"Artist's concept of Bennu."),item('Bennu samples'),item('Bennuvia asteroid'),item('Bennu asteroid',undefined,'https://evil.example/photo.jpg')])assert.equal(selectImage([candidate],aliases),null);
 assert.equal(selectImage([item('2026 UF20 asteroid')],['2026 UF2']),null);
 assert.equal(selectImage([item('2026 UF2 asteroid')],['2026 UF2']).kind,'photo');
 assert.deepEqual(imageAliases('123456'),[]);
});
test('Поиск изображений: кэширование и недоступность NASA',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../db/0000.sql',import.meta.url),'utf8'));const original=globalThis.fetch;let calls=0;
 try{globalThis.fetch=async()=>{calls++;return {ok:true,json:async()=>({collection:{items:[item('Bennu asteroid')]}})};};const lookup=createImageLibrary(db);assert.equal((await lookup('101955')).status,'found');assert.equal((await lookup('101955')).status,'found');assert.equal(calls,1);globalThis.fetch=async()=>{throw new Error('offline');};assert.equal((await lookup('433')).status,'unavailable');assert.equal((await lookup('123456')).status,'not-found');}finally{globalThis.fetch=original;db.close();}
});
