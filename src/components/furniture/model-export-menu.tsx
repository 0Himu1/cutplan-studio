'use client';

import {useState} from 'react';
import {Download} from 'lucide-react';
import {EditorDialog} from './editor-dialog';
import type {FurnitureInput} from '@/lib/furniture/families';
import type {MaterialCatalog} from '@/lib/furniture/materials';
import type {ModelFormat} from './model-export';

const formats:{format:ModelFormat;label:string;note:string}[]=[
 {format:'png',label:'Studio render (.png)',note:'2400 × 1800 pixels with finishes and soft shadows.'},
 {format:'dae',label:'SketchUp (.dae)',note:'File > Import in SketchUp. Unzip first when textures are included.'},
 {format:'glb',label:'glTF binary (.glb)',note:'Blender, 3ds Max, web viewers and AR.'},
];

type Props={input:FurnitureInput;catalog:MaterialCatalog;name:string};
/** Downloads the current furniture as a picture or a 3D model file. */
export function ModelExportDialog({input,catalog,name,anchor,onClose}:Props&{anchor:{x:number;y:number};onClose:()=>void}){
 const [working,setWorking]=useState<ModelFormat|null>(null),[message,setMessage]=useState('');
 async function run(format:ModelFormat){
  setWorking(format);setMessage('');
  try{
   const {exportFurnitureModel}=await import('./model-export');
   const result=await exportFurnitureModel(format,input,catalog,name);
   const url=URL.createObjectURL(result.blob),link=document.createElement('a');link.href=url;link.download=result.fileName;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   setMessage(result.skippedTextures?`Downloaded ${result.fileName}. ${result.skippedTextures} finish texture${result.skippedTextures>1?'s':''} could not be loaded; those faces use the finish colour.`:`Downloaded ${result.fileName}.`);
  }catch{setMessage('Export failed. Try again, or check your connection if finishes use textures.');}
  finally{setWorking(null);}
 }
 return <EditorDialog anchor={anchor} title="Export 3D model" onClose={()=>{if(!working)onClose();}}>
  <div className="cad-context" role="group" aria-label="3D model formats">
   {formats.map(item=><button type="button" key={item.format} className="cad-export-format" disabled={Boolean(working)} onClick={()=>void run(item.format)}><span>{working===item.format?'Preparing…':item.label}</span><small>{item.note}</small></button>)}
  </div>
  <p className="cad-export-note" role="status">{message||'Exports the full model in millimetres with doors closed.'}</p>
 </EditorDialog>;
}
/** Header action for the export dialog. */
export function ModelExportMenu({disabled=false,...model}:Props&{disabled?:boolean}){
 const [anchor,setAnchor]=useState<{x:number;y:number}|null>(null);
 return <>
  <button type="button" aria-label="Export 3D model" title="Export 3D model" disabled={disabled} onClick={event=>{const box=event.currentTarget.getBoundingClientRect();setAnchor({x:Math.min(box.left,window.innerWidth-236),y:box.bottom+6});}}><Download size={19}/></button>
  {anchor&&<ModelExportDialog {...model} anchor={anchor} onClose={()=>setAnchor(null)}/>}
 </>;
}
