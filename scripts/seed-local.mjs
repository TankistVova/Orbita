import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createJPL} from '../lib/jpl.mjs';
const dir=process.env.ORBITA_DATA||'.data';mkdirSync(dir,{recursive:true});const db=new DatabaseSync(dir+'/orbita.sqlite');db.exec(readFileSync(new URL('../db/0000.sql',import.meta.url),'utf8'));const jpl=createJPL(db);
try{const data=await jpl.approaches('2026-10-28',8);console.log(`NASA/JPL: ${data.items.length} сближений`);for(const item of data.items.slice(0,8)){await jpl.asteroid(item.designation);console.log('Орбита: '+item.name);}const cache=db.prepare('SELECT * FROM api_cache').all();writeFileSync(new URL('../reference/jpl-cache.json',import.meta.url),JSON.stringify(cache,null,2));console.log('Снимок сохранён в reference/jpl-cache.json');}finally{db.close();}
