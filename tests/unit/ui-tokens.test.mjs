import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';

const files=readdirSync('src',{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile()&&/\.(css|tsx?)$/.test(entry.name)).map(entry=>{const path=join(entry.parentPath,entry.name);return {path,text:readFileSync(path,'utf8')};});
const css=readFileSync('src/app/globals.css','utf8').replace(/\/\*[\s\S]*?\*\//g,'');

/** Values from every top-level block of one selector; blocks inside @media are indented and are left out. */
function values(selector){
 const found={};
 for(const block of css.matchAll(new RegExp(`^${selector.replace('.','\\.')} *\\{([^}]*)\\}`,'gm')))for(const [,name,value] of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))found[name]=value.trim();
 return found;
}
const light=values(':root'),themes={light,dark:{...light,...values('.dark')}};
function color(theme,name){let value=themes[theme][name];while(value?.startsWith('var('))value=themes[theme][value.slice(4,-1)];assert.match(value??'',/^#[0-9a-f]{6}$/i,`${name} in ${theme}`);return value;}
function luminance(hex){const [r,g,b]=[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;}
function contrast(a,b){const [high,low]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (high+.05)/(low+.05);}

for(const theme of ['light','dark']){
 test(`${theme}: text has a contrast of at least 4.5`,()=>{
  const pairs=[['--text-primary','--bg-base'],['--text-primary','--bg-surface'],['--text-primary','--bg-elevated'],['--text-muted','--bg-base'],['--text-muted','--bg-surface'],['--accent-text','--bg-base'],['--accent-text','--bg-surface'],['--danger-text','--bg-base'],['--danger-text','--bg-surface'],['--selected-text','--selected-fill']];
  for(const [text,fill] of pairs)assert.ok(contrast(color(theme,text),color(theme,fill))>=4.5,`${text} on ${fill}: ${contrast(color(theme,text),color(theme,fill)).toFixed(2)}`);
  for(const fill of ['--accent-button','--button-hover','--danger-fill','--danger-hover'])assert.ok(contrast('#ffffff',color(theme,fill))>=4.5,`white on ${fill}`);
 });
 test(`${theme}: field, selected and focus borders have a contrast of at least 3`,()=>{
  for(const border of ['--field-border','--selected-border','--focus'])for(const fill of ['--bg-base','--bg-surface'])assert.ok(contrast(color(theme,border),color(theme,fill))>=3,`${border} on ${fill}: ${contrast(color(theme,border),color(theme,fill)).toFixed(2)}`);
 });
}

test('every CSS variable that is used also exists',()=>{
 const defined=new Set();
 for(const {text} of files){
  for(const [,name] of text.matchAll(/(--[\w-]+)['"]?\]?\s*:/g))defined.add(name);
  for(const [,name] of text.matchAll(/(?:setProperty\(|variable:)\s*['"](--[\w-]+)/g))defined.add(name);
 }
 const missing=[];
 // A name that ends in a dash is completed in code, such as --home-floor-${kind}.
 for(const {path,text} of files)for(const [,name] of text.matchAll(/var\((--[\w-]+)/g))if(!defined.has(name)&&!name.endsWith('-'))missing.push(`${path}: ${name}`);
 assert.deepEqual(missing,[]);
});
