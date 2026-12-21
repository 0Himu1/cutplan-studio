'use client';
import {archOutline,roundedOutline} from '@/lib/furniture/detail-profiles';
import {panelContour} from '@/lib/furniture/panel-contour';

import { calculateFurniture as calculateCabinet, type FurnitureInput as CabinetInput } from '@/lib/furniture/families';
import { panelBounds } from '@/lib/furniture/editor';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import {formatMeasurement,panelDimensionText} from '@/lib/measurement';
import {cabinetInterior,cabinetUsableDepth} from '@/lib/furniture/compartments';

export function CabinetDrawing({input,view,selected,onSelect,zoom=1}:{input:CabinetInput;view:'front'|'floor'|'right';selected:string;onSelect:(id:string)=>void;zoom?:number}){
  const {unit}=useMeasurementUnit(),measure=(mm:number)=>formatMeasurement(mm,unit);
  const calculation=calculateCabinet(input),panels=[...calculation.panels,...calculation.glassParts??[]];
  const openings=calculation.openings??[],compartments=openings.filter(o=>o.kind==='compartment'&&!o.id.startsWith('upper-')&&o.id.split('/').length===2);
  const sections=openings.filter(o=>o.kind==='section'&&!openings.some(child=>child.kind==='compartment'&&child.id.startsWith(o.id+'/')));
  const interior=input.family==='table'?null:cabinetInterior(input);
  const overallDepth=Math.max(input.depthMm,calculation.overallMm?.depth??0,...panels.map(panel=>panelBounds(panel).max[2]));
  const horizontal=view==='right'?overallDepth:input.widthMm;
  const vertical=view==='floor'?overallDepth:input.heightMm;
  const xAxis=view==='right'?2:0, yAxis=view==='floor'?2:1;
  const scale=440/Math.max(horizontal,vertical),width=horizontal*scale,height=vertical*scale;
  const name=view==='floor'?'Floor plan':view==='right'?'Right elevation':'Front elevation';
  return <svg className="cad-drawing" role="img" aria-label={`${name}: ${measure(horizontal)} by ${measure(vertical)}`} data-measurement-unit={unit} viewBox={`-100 -65 ${width+200} ${height+145}`}>
    <g transform={`translate(${width/2} ${height/2}) scale(${zoom}) translate(${-width/2} ${-height/2})`} stroke="currentColor" fill="none" strokeWidth="1">
      {panels.map(panel=>{const box=panelBounds(panel),notched=Boolean(panel.notches?.length)&&view==='floor',Shape=notched?'polygon':'rect';return <Shape data-notched={notched||undefined} points={notched?panelContour(panel.widthMm,panel.heightMm,panel.notches).map(([x,y])=>`${(panel.pose.positionMm[0]+x-panel.widthMm/2)*scale},${(vertical-panel.pose.positionMm[2]+y-panel.heightMm/2)*scale}`).join(' '):undefined} key={panel.panelId} tabIndex={0} role="button" aria-label={`Select ${panel.label}`} onClick={()=>onSelect(panel.panelId)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(panel.panelId);}}} x={box.min[xAxis]*scale} y={(vertical-box.max[yAxis])*scale} width={Math.max(2,(box.max[xAxis]-box.min[xAxis])*scale)} height={Math.max(2,(box.max[yAxis]-box.min[yAxis])*scale)} stroke={selected===panel.panelId?'var(--accent-text)':'var(--diagram-stroke)'} strokeWidth={selected===panel.panelId?2:1} fill={selected===panel.panelId?'var(--accent)':'var(--bg-elevated)'} fillOpacity={.2}><title>{panel.label}: {panelDimensionText(panel,unit)} · Thickness {panel.thicknessMm} mm</title></Shape>;})}
      {calculation.purchased?.map(item=>{
        if(!item.shape||!item.positionMm)return null;
        const [x,y,z]=item.positionMm,w=item.widthMm!,h=item.heightMm!,d=item.thicknessMm!;
        const [px,py]=[view==='right'?z-d/2:x-w/2,view==='floor'?z-d/2:y-h/2];
        const shape=view==='front'&&item.shape==='arch'?archOutline(w,h):
          view==='floor'&&item.shape.startsWith('round-')?roundedOutline(w,d,item.shape==='round-left'):undefined;
        const sw=view==='right'?d:w,sh=view==='floor'?d:h;
        const points=shape??[[0,0],[sw,0],[sw,sh],[0,sh]];
        return <polygon key={item.id} points={points.map(([a,b])=>[(px+a)*scale,(vertical-py-b)*scale].join(',')).join(' ')} fill="var(--accent)" fillOpacity={.15} stroke="var(--accent-text)" pointerEvents="none"><title>{item.label}</title></polygon>;
      })}
      <path d={`M0 -12 V-28 H${width} V-12 M-12 0 H-28 V${height} H-12`}/>
      <g aria-label="Internal dimensions" fill="currentColor" stroke="var(--bg-elevated)" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round" fontSize="10" textAnchor="middle" pointerEvents="none">
        {view!=='right'&&compartments.map((comp,index)=><g key={comp.id} aria-label={`Compartment ${index+1} clear width ${measure(comp.widthMm)}`}>
          <path d={`M${comp.x*scale} ${height+10}v8h${comp.widthMm*scale}v-8`} fill="none" stroke="currentColor" strokeWidth=".7"/>
          <text x={(comp.x+comp.widthMm/2)*scale} y={height+31} fontSize={Math.min(10,comp.widthMm*scale/(unit==='mm'?10:15))}>C{index+1} · W {measure(comp.widthMm)}</text>
        </g>)}
        {view==='front'&&sections.map(section=><g key={section.id} aria-label={`${section.label}: clear width ${measure(section.widthMm)}, height ${measure(section.heightMm)}`}>
          <rect x={section.x*scale} y={(vertical-section.y-section.heightMm)*scale} width={section.widthMm*scale} height={section.heightMm*scale} stroke="var(--diagram-stroke)" strokeWidth=".6" strokeDasharray="3 3" fill="none"/>
          <text x={(section.x+section.widthMm/2)*scale} y={(vertical-section.y-section.heightMm/2)*scale} fontSize={Math.min(10,section.heightMm*scale/2.8,section.widthMm*scale/16)}>
            <tspan x={(section.x+section.widthMm/2)*scale} dy="-.3em">{section.label}</tspan>
            <tspan x={(section.x+section.widthMm/2)*scale} dy="1.3em">H {measure(section.heightMm)}</tspan>
          </text>
          <title>{section.label}: clear width {measure(section.widthMm)}, height {measure(section.heightMm)}{openings.filter(o=>o.kind==='drawer'&&o.id.startsWith(section.id+'/')).map(drawer=>` · ${drawer.label} height ${measure(drawer.heightMm)}`).join('')}</title>
        </g>)}
        {view==='right'&&input.builtIn&&<text x={width/2} y={height+18}>Base {measure(input.builtIn.baseHeightMm)}{input.builtIn.upper&&` · Gap ${measure(input.builtIn.upper.gapMm)} · Upper D ${measure(input.builtIn.upper.depthMm)}`}</text>}
        {interior&&!input.builtIn&&(view==='right'||!compartments.length)&&<text x={width/2} y={height+18}>Clear {view==='right'?`D ${measure(cabinetUsableDepth(input))}`:`W ${measure(interior.width)}`}{view!=='floor'?` · H ${measure(interior.height)}`:''}</text>}
      </g>
      <g fill="currentColor" stroke="none" fontSize="14"><text x={width/2} y={-36} textAnchor="middle">{measure(horizontal)}</text><text transform={`translate(-40 ${height/2}) rotate(-90)`} textAnchor="middle">{measure(vertical)}</text><text x={width/2} y={height+55} textAnchor="middle">{name}</text></g>
    </g>
  </svg>;
}
