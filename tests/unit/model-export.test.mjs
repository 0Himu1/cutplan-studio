import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateFurniture} from '../../src/lib/furniture/families.ts';
import {buildExportModel,exportFileBase,exportTextureUrls,toCollada} from '../../src/lib/furniture/model-export.ts';
import {createZip,crc32} from '../../src/lib/zip.ts';

const empty={items:[],compatibility:[]};
const FINISH='11111111-1111-4111-8111-111111111111',BOARD='22222222-2222-4222-8222-222222222222';
const finish={id:FINISH,kind:'finish',name:'Oak & Walnut',code:'F1',finish_skus:{texture_url:'https://cdn.example.test/oak.jpg',color_code:'#a07850'}};
const textured={...DEFAULT_CABINET,materialDefaults:{front:{boardId:BOARD,thicknessMm:DEFAULT_CABINET.doorThicknessMm,stockWidthMm:1220,stockHeightMm:2440,frontFinishId:FINISH}}};

test('export model has one part per panel and valid triangle indices',()=>{
 const model=buildExportModel(DEFAULT_CABINET,empty,{name:'Kitchen base'}),panels=calculateFurniture(DEFAULT_CABINET).panels;
 assert.equal(model.parts.filter(part=>part.role!=='hardware').length,panels.length);
 for(const part of model.parts){
  const vertices=part.positions.length/3;
  assert.equal(part.normals.length,vertices*3);assert.equal(part.uvs.length,vertices*2);assert.equal(part.matrix.length,16);
  assert.ok(part.triangles.length>0);
  for(const {material,indices} of part.triangles){assert.ok(model.materials[material]);assert.equal(indices.length%3,0);assert.ok(indices.every(i=>i>=0&&i<vertices));}
 }
 const first=panels[0],part=model.parts[0];
 assert.deepEqual(part.matrix.slice(12,15).map(v=>Math.round(v*1000)/1000),first.pose.positionMm.map(v=>Math.round(v*1000)/1000));
});

test('export textures only when the image size is known, otherwise the finish colour is kept',()=>{
 const catalog={items:[finish],compatibility:[]};
 assert.ok(calculateFurniture(textured).panels.some(panel=>panel.materialSlot==='front'));
 assert.deepEqual(exportTextureUrls(textured,catalog),[finish.finish_skus.texture_url]);
 const plain=buildExportModel(textured,catalog,{name:'x'});
 assert.ok(!plain.materials.some(material=>material.textureUrl));
 assert.ok(plain.materials.some(material=>material.color==='#a07850'));
 const mapped=buildExportModel(textured,catalog,{name:'x',textureSizes:{[finish.finish_skus.texture_url]:{width:1000,height:2000}}});
 assert.equal(mapped.materials.filter(material=>material.textureUrl).length,1);
 const dae=toCollada(mapped,{[finish.finish_skus.texture_url]:'x/texture-1.jpg'});
 assert.match(dae,/<init_from>x\/texture-1\.jpg<\/init_from>/);
 assert.match(dae,/name="Oak &amp; Walnut"/);
});

test('collada document declares millimetres, references every geometry and material',()=>{
 const model=buildExportModel(DEFAULT_CABINET,empty,{name:'Base <A>'}),dae=toCollada(model,{},new Date('2026-01-02T03:04:05Z'));
 assert.match(dae,/^<\?xml version="1.0" encoding="utf-8"\?>/);
 assert.match(dae,/<unit name="millimeter" meter="0.001"\/>/);
 assert.match(dae,/<up_axis>Y_UP<\/up_axis>/);
 assert.match(dae,/<created>2026-01-02T03:04:05Z<\/created>/);
 assert.match(dae,/name="Base &lt;A&gt;"/);
 assert.equal((dae.match(/<geometry id=/g)??[]).length,model.parts.length);
 assert.equal((dae.match(/<instance_geometry url=/g)??[]).length,model.parts.length);
 assert.equal((dae.match(/<material id=/g)??[]).length,model.materials.length);
 for(const [, target] of dae.matchAll(/target="#([^"]+)"/g))assert.ok(model.materials.some(material=>material.id===target));
 assert.ok(!/NaN|undefined/.test(dae));
});

test('store-only zip has valid signatures, sizes and CRC',()=>{
 assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
 const zip=createZip([{name:'a.txt',data:'hello'},{name:'dir/b.bin',data:new Uint8Array([1,2,3])}],new Date(2026,0,2,3,4,6)),view=new DataView(zip.buffer);
 assert.equal(view.getUint32(0,true),0x04034b50);
 assert.equal(view.getUint32(18,true),5);
 const end=zip.length-22;assert.equal(view.getUint32(end,true),0x06054b50);assert.equal(view.getUint16(end+10,true),2);
 const central=view.getUint32(end+16,true);assert.equal(view.getUint32(central,true),0x02014b50);
 assert.equal(central+view.getUint32(end+12,true),end);
});

test('download names are filesystem safe',()=>{
 assert.equal(exportFileBase('Kitchen / Base: 600'),'Kitchen-Base-600');
 assert.equal(exportFileBase('***'),'furniture');
});
