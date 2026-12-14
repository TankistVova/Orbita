import ts from 'typescript';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const modules=[],ids=new Map();
function bundle(file){
 if(ids.has(file))return ids.get(file);
 const id=modules.length;ids.set(file,id);modules.push('');
 let source=readFileSync(file,'utf8');
 if(/\.(tsx?|mjs)$/.test(file))source=ts.transpileModule(source,{fileName:file.replace(/\.mjs$/,'.js'),compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 source=source.replace(/process\.env\.NODE_ENV/g,'"production"');
 const req=createRequire(file);
 source=source.replace(/require\(["']([^"']+)["']\)/g,(_,name)=>{
  if(name.endsWith('.css'))return '{}';
  let target;if(name.startsWith('.')){const base=path.resolve(path.dirname(file),name);target=[base,base+'.tsx',base+'.ts',base+'.mjs',base+'.js'].find(existsSync);if(!target)throw new Error('Cannot resolve '+name);}else target=req.resolve(name);
  return `require(${bundle(target)})`;
 });
 modules[id]=`function(module,exports,require){\n${source}\n}`;return id;
}
const entry=bundle(path.join(root,'app/main.tsx'));mkdirSync(path.join(root,'dist'),{recursive:true});
writeFileSync(path.join(root,'dist/app.js'),`(()=>{const modules=[${modules.join(',\n')}],cache={};function require(id){if(cache[id])return cache[id].exports;const m=cache[id]={exports:{}};modules[id](m,m.exports,require);return m.exports;}require(${entry});})();`);
writeFileSync(path.join(root,'dist/style.css'),readFileSync(path.join(root,'app/style.css'),'utf8').replace("@import url('');",''));
writeFileSync(path.join(root,'dist/index.html'),readFileSync(path.join(root,'index.html'),'utf8').replace('<script type="module" src="/app/main.tsx"></script>','<link rel="stylesheet" href="/style.css"><script defer src="/app.js"></script>'));
console.log(`Сборка готова: dist/ (${modules.length} модулей)`);
