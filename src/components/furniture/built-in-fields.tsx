'use client';

import {FINISHES,finishDefaults,type FinishKey} from '@/lib/furniture/template-finishes';
import {MeasurementInput} from '@/components/measurement/measurement-input';
import {ConfigNumber,ConfigSelect,ConfigSwitch} from '@/components/ui/config-fields';
import {FRONT_STYLES,type BuiltIn,type RunStyle,type Tower,type UpperRun} from '@/lib/furniture/built-in';
import type {CabinetInput} from '@/lib/furniture/cabinet';
import {cabinetInterior,cabinetCompartments} from '@/lib/furniture/compartments';
import {fillDrawers} from '@/lib/furniture/presets';
import {fitNestedWidths} from '@/lib/furniture/cabinet-allocation';

const styles:Record<Tower['style'],string>={
 open:'Open',slab:'Slab',shaker:'Shaker',grooved:'Fluted','glass-alu':'Glass · metal','glass-wood':'Glass · wood',mirror:'Mirror',
 rounded:'Rounded shelves',arch:'Open arch',hanging:'Hanging rail'
};
const fronts=FRONT_STYLES.map(id=><option key={id} value={id}>{styles[id]}</option>);
export function BuiltInFields({input,onChange}:{input:CabinetInput;onChange:(v:CabinetInput)=>void}){
 const b=input.builtIn,u=b?.upper,t=input.bodyThicknessMm;
 const patch=(change:Partial<CabinetInput>)=>{
  const next={...input,...change};
  const width=cabinetInterior(next).width;
  if(input.compartmentMode&&width!==cabinetInterior(input).width){
   const bays=cabinetCompartments(input),clear=width-(bays.length-1)*t,total=bays.reduce((n,bay)=>n+bay.widthMm,0);
   if(clear>0&&total>0)next.compartments=bays.map(bay=>fitNestedWidths({...bay,widthMm:clear*bay.widthMm/total},t));
  }
  // Refit a full bank of equal drawers when its base height changes. Preserve custom allocations.
  const h=cabinetInterior(next).height;
  if(b&&next.builtIn&&h>0&&next.compartments&&h!==cabinetInterior(input).height){
   next.compartments=next.compartments.map(bay=>{
    const section=bay.sections[0];
    if(bay.sections.length!==1||section.type!=='drawer'||section.heightMm||!section.drawers.length)return bay;
    const n=section.drawers.length,old=fillDrawers(cabinetInterior(input).height,n,t);
    if(!section.drawers.every((d,i)=>Math.abs(d.heightMm-old[i])<.01))return bay;
    const heights=fillDrawers(h,n,t);
    return {...bay,sections:[{...section,drawers:section.drawers.map((d,i)=>({...d,heightMm:heights[i]}))}]};
   });
  }
  onChange(next);
 };
 const wall=(diff:Partial<BuiltIn>)=>patch({builtIn:{...b!,...diff}});
 const upper=(diff:Partial<UpperRun>)=>wall({upper:{...u!,...diff}});
 const length=(label:string,value:number,update:(n:number)=>void)=><MeasurementInput label={label} value={Number.isFinite(value)?String(value):""} onChange={v=>update(v.trim()?Number(v):NaN)}/>;
 const newUpper=():UpperRun=>({gapMm:Math.min(500,Math.round(input.heightMm*.22)),depthMm:Math.min(320,input.depthMm-50),bays:Math.min(6,Math.max(2,Math.ceil(input.widthMm/550))),style:'slab',shelves:1});
 const defaults=input.materialDefaults;
 return <>
 <details className="mt-5" open={!!(b||input.arch||input.glassSides||input.corniceMm)}>
  <summary className="cad-section-title cursor-pointer">Wall layout & trim</summary>
  <div className="cad-fields mt-2">
   <div className="col-span-2"><ConfigSwitch label="Combine cabinets" checked={!!b} onChange={on=>patch({builtIn:on?{baseHeightMm:Math.min(850,Math.round(input.heightMm*.52)),upper:newUpper()}:undefined})}/></div>
   {b&&<>
    <p className="cad-help col-span-2">Size covers the whole wall. Depth and the layout below control the centre base. Base height includes lift and worktop.</p>
    {length('Base height',b.baseHeightMm,baseHeightMm=>wall({baseHeightMm}))}
    {length('Base lift',b.liftMm??0,liftMm=>wall({liftMm}))}
    <div className="col-span-2"><ConfigSelect label="Wall substrate" value={input.wallSubstrate??'unknown'} onChange={v=>patch({wallSubstrate:v as CabinetInput['wallSubstrate']})}>
     <option value="unknown">Unknown</option><option value="masonry">Masonry</option><option value="concrete">Concrete</option><option value="stud">Stud</option>
    </ConfigSelect></div>
    <ConfigSwitch label="Stone worktop" checked={!!b.counter} onChange={on=>wall({counter:on?'stone':undefined})}/>
    <ConfigSelect label="Recess lining" value={b.backdrop??''} onChange={v=>wall({backdrop:v?v as BuiltIn['backdrop']:undefined})}>
     <option value="">None</option><option value="mirror">Mirror</option><option value="stone">Stone</option><option value="timber">Walnut</option>
    </ConfigSelect>
    <div className="col-span-2"><ConfigSwitch label="Upper cabinets" checked={!!u} onChange={on=>wall({upper:on?newUpper():undefined,recessLight:undefined})}/></div>
    {u&&<>
     {length('Upper depth',u.depthMm,depthMm=>upper({depthMm}))}
     {length('Clear gap',u.gapMm,gapMm=>upper({gapMm}))}
     <ConfigNumber label="Upper bays" min={1} max={6} value={u.bays} onChange={bays=>upper({bays,outerStyle:bays>=3?u.outerStyle:undefined})}/>
     <ConfigNumber label="Shelves per bay" max={8} value={u.shelves} onChange={shelves=>upper({shelves})}/>
     <ConfigSelect label="Upper fronts" value={u.style} onChange={v=>upper({style:v as RunStyle})}>{fronts}</ConfigSelect>
     {u.bays>=3&&<ConfigSelect label="Outer fronts" value={u.outerStyle??''} onChange={v=>upper({outerStyle:v?v as RunStyle:undefined})}><option value="">Match centre</option>{fronts}</ConfigSelect>}
     <ConfigSwitch label="Loft doors" checked={u.loftMm!==undefined} onChange={on=>upper({loftMm:on?300:undefined,loftDepthMm:undefined})}/>
     {u.loftMm!==undefined&&<ConfigSwitch label="Independent loft depth" checked={!!u.loftDepthMm} onChange={on=>upper({loftDepthMm:on?input.depthMm:undefined})}/>}
     {u.loftDepthMm!==undefined&&length('Loft depth',u.loftDepthMm,loftDepthMm=>upper({loftDepthMm}))}
     {u.loftMm!==undefined&&length('Loft height',u.loftMm,loftMm=>upper({loftMm}))}
     <div className="col-span-2 grid grid-cols-2"><ConfigSwitch label="Upper LEDs" checked={!!u.lit} onChange={on=>upper({lit:on||undefined})}/>
     <ConfigSwitch label="Recess LED" checked={!!b.recessLight} onChange={on=>wall({recessLight:on||undefined})}/></div>
    </>}
    {(['left','right'] as const).map(side=>{
     const tower=b[side],title=side==='left'?'Left':'Right';
     const update=(diff:Partial<Tower>)=>wall({[side]:{...tower,...diff}});
     return <div key={side} className="col-span-2 border-t border-[var(--border)]">
      <ConfigSwitch label={title+' tower'} checked={!!tower} onChange={on=>wall({[side]:on?{widthMm:Math.min(360,Math.max(180,Math.round(input.widthMm/4))),depthMm:input.depthMm,style:'open',shelves:4}:undefined})}/>
      {tower&&<div className="cad-fields">
       {length(title+' width',tower.widthMm,widthMm=>update({widthMm}))}
       {length(title+' depth',tower.depthMm,depthMm=>update({depthMm}))}
       <ConfigSelect label={title+' style'} value={tower.style} onChange={v=>update({style:v as Tower['style'],...(v==='rounded'?{lit:undefined,shelves:Math.max(1,tower.shelves)}:{})})}>
        {Object.entries(styles).map(([id,name])=><option key={id} value={id}>{name}</option>)}
       </ConfigSelect>
       {tower.style!=='hanging'&&<ConfigNumber label={title+' shelves'} min={tower.style==='rounded'?1:0} max={12} value={tower.shelves} onChange={shelves=>update({shelves})}/>}
       {tower.style!=='rounded'&&<ConfigSwitch label={title+' LEDs'} checked={!!tower.lit} onChange={on=>update({lit:on||undefined})}/>}
      </div>}
     </div>;
    })}
   </>}
   {!b&&<>
    <ConfigSwitch label="Glass sides" checked={!!input.glassSides} onChange={on=>patch({glassSides:on||undefined})}/>
    <ConfigSwitch label="Arch surround" checked={!!input.arch} onChange={on=>patch({arch:on||undefined})}/>
   </>}
   <ConfigSwitch label="Crown moulding" checked={input.corniceMm!==undefined} onChange={on=>patch({corniceMm:on?80:undefined})}/>
   {input.corniceMm!==undefined&&length('Cornice height',input.corniceMm,corniceMm=>patch({corniceMm}))}
   <p className="cad-help col-span-2">The crown fits inside the total height. Trim, curved shelves and glazing appear on the purchase list.</p>
  </div>
 </details>
 {(!defaults?.body?.boardId||!defaults?.front?.boardId)&&<details className="mt-5" open={!!defaults}>
    <summary className="cad-section-title cursor-pointer">Preview finishes</summary>
    <p className="cad-help mb-2">Preview colours for surfaces without a selected board</p>
    <div className="grid grid-cols-2 gap-2">{Object.entries(FINISHES).map(([key,[title,body,front]])=><button type="button" className="cad-finish-swatch" aria-pressed={defaults?.body?.previewColor===body&&defaults?.front?.previewColor===front} key={title} onClick={()=>{
     patch({materialDefaults:finishDefaults(key as FinishKey,defaults)});
    }}><span className="inline-block h-4 w-5 shrink-0 rounded-sm" style={{background:'linear-gradient(110deg,'+body+' 50%,'+front+' 50%)'}}/>{title}</button>)}</div>
 </details>}
 </>;
}
