import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';

// The sizes in DESIGN.md under "Shared controls". Drawn numbers and the landing page are the exceptions named there.
const files=readdirSync('src',{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile()&&/\.(css|tsx)$/.test(entry.name)).map(entry=>join(entry.parentPath,entry.name).replaceAll('\\','/')).filter(path=>!/components\/marketing\/|app\/page\.tsx$/.test(path)).map(path=>({path,text:readFileSync(path,'utf8')}));
const found=pattern=>files.flatMap(({path,text})=>[...text.matchAll(pattern)].map(match=>({path,value:Number(match[1])})));

test('text uses the shared sizes',()=>{
 const allowed=new Set([11,12,13,14,16,17,24,27]);// 16 is a field on touch; 24 is a page title on a phone
 const drawn=({path,value})=>path.endsWith('cabinet-studio.module.css')&&(value===9.5||value===10);
 const odd=[...found(/font-size: ?([\d.]+)px/g),...found(/text-\[(?:length:)?([\d.]+)px\]/g)].filter(item=>!allowed.has(item.value)&&!drawn(item));
 assert.deepEqual(odd,[]);
});
test('no page falls back to the default large text steps',()=>{
 assert.deepEqual(files.filter(({text})=>/\btext-(lg|xl|[2-9]xl)\b/.test(text)).map(({path})=>path),[]);
});
test('corners in components come from the shared values',()=>{
 assert.deepEqual(found(/rounded-\[(\d+)px\]/g).filter(item=>item.value>4),[]);
});
