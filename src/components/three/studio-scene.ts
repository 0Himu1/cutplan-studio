import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import type {Calculation,CabinetInput,Panel} from '@/lib/furniture/cabinet';
import type {Space} from '@/lib/furniture/cabinet-actions';
import {materialForPanel,previewBoardColor,previewPanelColor,type MaterialCatalog} from '@/lib/furniture/materials';
import {advancePresentation,panelPresentation,panelVisible} from '@/lib/furniture/presentation';
import type {PanelClash} from '@/lib/furniture/collisions';
import type {ContentItem} from '@/lib/furniture/contents';
import {unitId,type OpenState} from '@/lib/furniture/opening';
import {panelGeometry} from '@/components/furniture/panel-geometry';
import {cabinetDetails} from './cabinet-details';
import {applyStudioLighting} from './studio-lighting';
import {applianceObject,attachHardware,glassPartObject,grommetObjects,hardwareMaterials,legObjects,lightObjects,sanitaryObjects,shelfPinHoles} from './cabinet-hardware';

/** Drawing colours for the click editor. Kept beside the DESIGN.md studio tokens. */
export const STUDIO_PALETTES={
  light:{fill:'#ffffff',edge:'#24211f',metal:'#bdb5ac',content:'#fbf8f5',contentEdge:'#aaa096',hover:'#dcd9ff',selected:'#8f88f5',accent:'#4f46e5',size:'#4a4540',clash:'#dc2626'},
  dark:{fill:'#3a3a4e',edge:'#d5d2ea',metal:'#8f8ca8',content:'#2e2e42',contentEdge:'#85829f',hover:'#4d4a86',selected:'#6d65e8',accent:'#a5a0ff',size:'#cfcbe0',clash:'#ff5a4f'},
} as const;
export type StudioTheme=keyof typeof STUDIO_PALETTES;
export type Aim={space:Space;x:number;y:number}|null;
export type StudioView='iso'|'front'|'side'|'top'|'fit'|'in'|'out';
type Callbacks={
  aim:(aim:Aim)=>void;place:(aim:Aim)=>void;hover:(id:string)=>void;
  select:(id:string,additive:boolean)=>void;context:(id:string,at:{x:number;y:number})=>void;lost:()=>void;/** A finish picture could not be loaded; its plain colour stays. */ plain:()=>void;
};
type Item={id:string;panel?:Panel;unit?:string;object:THREE.Object3D;faces:THREE.Mesh[];base:Map<THREE.Mesh,THREE.Material|THREE.Material[]>;edges:THREE.LineSegments[]};
export type StudioModel={input:CabinetInput;calculation:Calculation;/** Example contents, drawn as light outlines. */contents:ContentItem[];catalog:MaterialCatalog;realColors:boolean;theme:StudioTheme};
export type Marks={selected:Set<string>;hover:Set<string>};
export type Visibility={contents:boolean;doors:boolean;back:boolean;base:boolean;dimensions:boolean;xray:boolean;exploded:boolean};
/** Below either size the controls sit along the edges and the edit strip docks at the bottom. cabinet-studio.module.css uses the same numbers. */
export const COMPACT={width:640,height:480} as const;
/** Pixels the controls cover, so the cabinet is framed in what is left. */
const INSETS={tall:{top:112,right:0,bottom:166,left:0},wide:{top:58,right:58,bottom:0,left:300},roomy:{top:68,right:0,bottom:104,left:0}};

const isBase=(id:string)=>/^cabinet\/plinth/.test(id);
const flatten=(object:THREE.Object3D,visit:(mesh:THREE.Mesh)=>void)=>object.traverse(child=>{if(child instanceof THREE.Mesh)visit(child);});

/** One renderer, camera and light rig for the life of the editor. Edits replace only the model group,
 * so the camera never moves and no WebGL context is created while building. */
export class StudioScene{
  private renderer:THREE.WebGLRenderer;private scene=new THREE.Scene();private camera=new THREE.PerspectiveCamera(32,1,10,60000);private controls:OrbitControls;
  private model=new THREE.Group();private ghost=new THREE.Group();private lines=new THREE.Group();
  private items=new Map<string,Item>();private extras:{legs?:THREE.Object3D|null}={};private contents:THREE.Object3D[]=[];
  private shared=new Set<THREE.Material>();private paint!:{fill:THREE.Material;hover:THREE.Material;selected:THREE.Material;metal:THREE.Material;content:THREE.Material;contentEdge:THREE.LineBasicMaterial;edge:THREE.LineBasicMaterial;edgeOn:THREE.LineBasicMaterial;dash:THREE.LineDashedMaterial;dim:THREE.LineBasicMaterial;ghost:THREE.Material;space:THREE.Material;bad:THREE.Material;xray:THREE.Material;clash:THREE.Material};
  private painted='';private dirty=true;private disposeLighting:()=>void;private observer:ResizeObserver;private stopped=false;
  private size=new THREE.Vector3(1,1,1);private current?:StudioModel;private spaces:Space[]=[];private placing=false;private seen:Visibility={contents:true,doors:true,back:true,base:true,dimensions:true,xray:false,exploded:false};
  private explode=0;private apart:THREE.Object3D[]=[];private rods:{object:THREE.Object3D;at:number[]}[]=[];private clashes=new THREE.Group();private touches=new Set<number>();private gesture=false;
  private marks:Marks={selected:new Set(),hover:new Set()};private down={x:0,y:0,button:0};private lastHover='';private ray=new THREE.Raycaster();private queued:PointerEvent|null=null;
  private opening:OpenState={};private progress=new Map<string,number>();private ticked=0;private calm=window.matchMedia('(prefers-reduced-motion: reduce)');
  private generation=0;private textures=new Map<string,THREE.Texture>();private loader=new THREE.TextureLoader();

  constructor(private host:HTMLElement,private overlay:HTMLElement,private on:()=>Callbacks){
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    const canvas=this.renderer.domElement;host.appendChild(canvas);
    canvas.setAttribute('aria-label','3D cabinet. Drag to turn, scroll or pinch to zoom. With the keyboard, arrow keys turn it, plus and minus zoom, and 0 fits it.');
    canvas.tabIndex=0;canvas.setAttribute('role','application');
    this.controls=new OrbitControls(this.camera,canvas);this.controls.enableDamping=true;this.controls.dampingFactor=.16;
    this.controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.PAN,RIGHT:null};
    this.controls.addEventListener('change',()=>{this.dirty=true;});
    this.disposeLighting=applyStudioLighting(this.renderer,this.scene,.4);
    this.scene.add(new THREE.HemisphereLight(0xffffff,0xcfc8b8,1.75),this.model,this.ghost,this.lines,this.clashes);
    const key=new THREE.DirectionalLight(0xffffff,1.15);key.position.set(-.6,1.3,1.6);this.scene.add(key);
    canvas.addEventListener('pointerdown',this.press);canvas.addEventListener('pointerup',this.release);canvas.addEventListener('pointermove',this.move);
    canvas.addEventListener('pointercancel',this.cancel);canvas.addEventListener('keydown',this.key);canvas.addEventListener('pointerleave',this.leave);canvas.addEventListener('contextmenu',this.menu);canvas.addEventListener('webglcontextlost',this.lost);canvas.addEventListener('webglcontextrestored',this.restored);
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
    this.renderer.setAnimationLoop(()=>this.frame());
  }
  dispose(){
    this.stopped=true;this.generation++;this.observer.disconnect();this.renderer.setAnimationLoop(null);this.controls.dispose();
    const canvas=this.renderer.domElement;
    canvas.removeEventListener('pointerdown',this.press);canvas.removeEventListener('pointerup',this.release);canvas.removeEventListener('pointermove',this.move);
    canvas.removeEventListener('pointercancel',this.cancel);canvas.removeEventListener('keydown',this.key);canvas.removeEventListener('pointerleave',this.leave);canvas.removeEventListener('contextmenu',this.menu);canvas.removeEventListener('webglcontextlost',this.lost);canvas.removeEventListener('webglcontextrestored',this.restored);clearTimeout(this.giveUp);
    for(const group of [this.model,this.ghost,this.lines,this.clashes])this.clear(group);
    for(const material of this.shared)material.dispose();for(const texture of this.textures.values())texture.dispose();
    this.disposeLighting();this.renderer.dispose();canvas.remove();
  }
  invalidate(){this.dirty=true;}

  private clear(group:THREE.Group){
    for(const child of [...group.children]){
      group.remove(child);
      child.traverse(object=>{if(object instanceof THREE.Mesh||object instanceof THREE.LineSegments){object.geometry.dispose();for(const material of [object.material].flat())if(!this.shared.has(material))material.dispose();}});
    }
  }
  private repaint(theme:StudioTheme){
    if(this.painted===theme)return;
    for(const material of this.shared)material.dispose();this.shared.clear();this.painted=theme;
    const p=STUDIO_PALETTES[theme],keep=<T extends THREE.Material>(material:T)=>{this.shared.add(material);return material;};
    // The offset keeps board outlines crisp instead of fighting with their own faces.
    const solid=(color:string)=>keep(new THREE.MeshLambertMaterial({color,toneMapped:false,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
    const glass=(color:string,opacity:number)=>keep(new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false}));
    this.paint={fill:solid(p.fill),hover:solid(p.hover),selected:solid(p.selected),metal:solid(p.metal),content:solid(p.content),contentEdge:keep(new THREE.LineBasicMaterial({color:p.contentEdge})),
      edge:keep(new THREE.LineBasicMaterial({color:p.edge})),edgeOn:keep(new THREE.LineBasicMaterial({color:p.accent})),dash:keep(new THREE.LineDashedMaterial({color:p.edge,dashSize:34,gapSize:26})),dim:keep(new THREE.LineBasicMaterial({color:p.size,depthTest:false,transparent:true})),
      ghost:glass(p.accent,.38),space:glass(p.hover,.32),bad:glass(p.edge,.14),xray:keep(new THREE.MeshBasicMaterial({color:p.fill,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide})),clash:keep(new THREE.MeshBasicMaterial({color:p.clash,transparent:true,opacity:.62,depthTest:false,depthWrite:false}))};
  }
  private outline(mesh:THREE.Mesh,angle=20){const edges=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry,angle),this.paint.edge);edges.raycast=()=>{};mesh.add(edges);return edges;}

  /** Dashed swing lines on a hinged door: they start at the hinges and meet at the side that opens. */
  private swingLines(panel:Panel,object:THREE.Object3D,middle:number){
    if(panel.role!=='door'||panel.doorKind)return;
    const left=panel.hingeSide?panel.hingeSide==='left':panel.pose.positionMm[0]<=middle,x=(left?-1:1)*panel.widthMm/2,y=panel.heightMm/2,z=panel.thicknessMm/2+1;
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([x,y,z,-x,0,z,x,-y,z,-x,0,z],3));
    const lines=new THREE.LineSegments(geometry,this.paint.dash);lines.computeLineDistances();lines.raycast=()=>{};object.add(lines);
  }
  /** Open amounts per unit. The parts themselves never change; only where they are drawn. */
  setOpening(opening:OpenState){this.opening=opening;this.dirty=true;}
  private swing(){
    const now=performance.now(),seconds=(now-this.ticked)/1000;this.ticked=now;let moving=false;
    for(const unit of new Set([...this.progress.keys(),...Object.keys(this.opening)])){
      const from=this.progress.get(unit)??0,target=this.opening[unit]??0;if(from===target)continue;
      const next=advancePresentation(from,target,seconds,this.calm.matches);
      if(next)this.progress.set(unit,next);else this.progress.delete(unit);
      moving=true;
    }
    const apart=advancePresentation(this.explode,this.seen.exploded?1:0,seconds,this.calm.matches);
    if(apart!==this.explode){
      // Step back as the boards move apart, so the whole cabinet stays in view.
      this.camera.position.sub(this.controls.target).multiplyScalar((1+.5*apart)/(1+.5*this.explode)).add(this.controls.target);
      this.explode=apart;moving=true;this.applyVisibility();
    }
    if(moving)this.applyOpening();
  }
  private applyOpening(){
    const model=this.current;if(!model)return;
    const centre:[number,number,number]=[model.input.widthMm/2,model.input.heightMm/2,model.input.depthMm/2],open:string[]=[];
    for(const item of this.items.values()){
      if(!item.panel)continue;
      const pose=panelPresentation(item.panel,centre,this.explode,this.progress.get(item.unit??'')??0);
      item.object.position.fromArray(pose.position);item.object.rotation.fromArray([...pose.rotation,'XYZ']);
    }
    for(const {object,at} of this.rods)object.position.set(...at.map((v,i)=>v+(v-centre[i])*.5*this.explode) as [number,number,number]);
    const units=new Set([...this.items.values()].map(item=>item.unit));
    for(const [unit,amount] of this.progress)if(units.has(unit))open.push(`${unit}=${amount.toFixed(2)}`);
    this.host.dataset.open=open.sort().join(' ');this.host.dataset.explode=this.explode.toFixed(3);this.showClashes();this.dirty=true;
  }

  /** Contents are drawings only: they cannot be picked, and drawer contents ride on the drawer's bottom board. */
  private addContents(items:ContentItem[]){
    this.contents=[];
    for(const unit of new Set(items.map(item=>item.unit??''))){
      const group=new THREE.Group();
      for(const item of items.filter(item=>(item.unit??'')===unit)){
        // The outline is drawn flat, given its length, then turned to run along the cabinet's width when needed.
        const geometry=new THREE.ExtrudeGeometry(new THREE.Shape(item.outline.map(([u,v])=>new THREE.Vector2(item.axis==='x'?-u:u,v))),{depth:item.to-item.from,bevelEnabled:false});
        geometry.translate(0,0,item.from);if(item.axis==='x')geometry.rotateY(Math.PI/2);
        const mesh=new THREE.Mesh(geometry,this.paint.content),edges=new THREE.LineSegments(new THREE.EdgesGeometry(geometry,40),this.paint.contentEdge);mesh.raycast=edges.raycast=()=>{};mesh.add(edges);
        const marks=(item.marks??[]).flatMap(line=>line.slice(line.length>2?0:1).flatMap((point,i)=>[line.length>2?line[(i+line.length-1)%line.length]:line[i],point]));
        if(marks.length){const lines=new THREE.BufferGeometry();lines.setAttribute('position',new THREE.Float32BufferAttribute(marks.flatMap(([x,y])=>[x,y,item.to+1]),3));const face=new THREE.LineSegments(lines,this.paint.contentEdge);face.raycast=()=>{};mesh.add(face);}
        group.add(mesh);
      }
      const carrier=unit?this.items.get(unit+'/bottom')?.object:undefined;
      if(carrier){carrier.updateMatrix();group.applyMatrix4(carrier.matrix.clone().invert());carrier.add(group);}else this.model.add(group);
      this.contents.push(group);
    }
    this.host.dataset.contents=String(items.length);
  }
  setModel(model:StudioModel){
    const began=performance.now(),first=!this.current,{input,calculation,catalog,realColors,theme}=model;
    this.current=model;this.generation++;const generation=this.generation;
    this.repaint(theme);for(const mesh of this.clashes.children)(mesh as THREE.Mesh).material=this.paint.clash;
    this.clear(this.model);this.items.clear();this.rods=[];
    const real=(color:string)=>new THREE.MeshStandardMaterial({color,roughness:.8,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
    for(const panel of calculation.panels){
      const mesh=new THREE.Mesh<THREE.BufferGeometry,THREE.Material|THREE.Material[]>(panelGeometry(panel),this.paint.fill);
      mesh.position.fromArray(panel.pose.positionMm);mesh.rotation.fromArray([...panel.pose.rotationRad,'XYZ']);
      mesh.userData.panel=panel; // attachHardware reads this to place hinges and handles.
      if(realColors){
        const assignment=materialForPanel(input,panel),board=previewBoardColor(input,panel,catalog),front=real(previewPanelColor(input,panel,catalog,'front')),back=real(previewPanelColor(input,panel,catalog,'back'));
        mesh.material=[...(['right','left','top','bottom'] as const).map(edge=>real(assignment?.edges?.[edge]?'#65513d':board)),front,back];
        for(const [finish,material] of [[assignment?.frontFinishId,front],[assignment?.backFinishId,back]] as const)this.texture(catalog,finish,material,generation);
      }
      this.model.add(mesh);
      if(!realColors)this.swingLines(panel,mesh,input.widthMm/2);
      this.items.set(panel.panelId,{id:panel.panelId,panel,unit:unitId(panel),object:mesh,faces:[mesh],base:new Map([[mesh,mesh.material]]),edges:[this.outline(mesh)]});
    }
    const hardware=hardwareMaterials(),objects=new Map<string,THREE.Object3D>([...this.items].map(([id,item])=>[id,item.object]));
    const plain=(object:THREE.Object3D)=>{if(!realColors)flatten(object,mesh=>{
      const material=[mesh.material].flat()[0];
      if(material.transparent&&material.opacity<.9)return;
      if(!this.shared.has(material))material.dispose();mesh.material=this.paint.metal;
    });};
    for(const part of calculation.glassParts??[]){
      let color='#8a6a4a';try{color=previewPanelColor(input,part,catalog,'front');}catch{/* no board behind this glass */}
      const object=glassPartObject(part,real(color),hardware);object.position.fromArray(part.pose.positionMm);object.rotation.fromArray([...part.pose.rotationRad,'XYZ']);plain(object);
      this.model.add(object);objects.set(part.panelId,object);
      const faces:THREE.Mesh[]=[];flatten(object,mesh=>faces.push(mesh));
      if(!realColors)this.swingLines(part,object,input.widthMm/2);
      this.items.set(part.panelId,{id:part.panelId,panel:part,unit:unitId(part),object,faces,base:new Map(faces.map(mesh=>[mesh,mesh.material])),edges:faces.map(mesh=>this.outline(mesh))});
    }
    for(const rod of (calculation.hardware??[])){
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rod.diameterMm/2,rod.diameterMm/2,rod.lengthMm,16),realColors?new THREE.MeshStandardMaterial({color:0xb8c2cc,metalness:.85,roughness:.25}):this.paint.metal);
      if(rod.axis==='z')mesh.rotation.x=Math.PI/2;else mesh.rotation.z=Math.PI/2;
      mesh.position.fromArray(rod.positionMm);this.model.add(mesh);this.rods.push({object:mesh,at:rod.positionMm});
      this.items.set(rod.id,{id:rod.id,object:mesh,faces:[mesh],base:new Map([[mesh,mesh.material]]),edges:[this.outline(mesh,40)]});
    }
    const board=(id?:string)=>{const mesh=id?objects.get(id):undefined;return mesh instanceof THREE.Mesh&&Array.isArray(mesh.material)?mesh.material[4] as THREE.Material:realColors?hardware.alu:this.paint.fill;};
    const before=new Map([...this.items].map(([id,item])=>[id,new Set(item.object.children)]));
    attachHardware(calculation,objects,panel=>board(panel.panelId),hardware,input.widthMm/2);
    for(const [id,item] of this.items)for(const child of item.object.children)if(!before.get(id)!.has(child)){
      plain(child);
      // Handles are part of the drawing, so they get outlines like the boards do.
      if(!realColors){const meshes:THREE.Mesh[]=[];flatten(child,mesh=>meshes.push(mesh));for(const mesh of meshes)this.outline(mesh,30);}
    }
    const front=calculation.panels.find(p=>p.materialSlot==='front')??calculation.panels[0],side=calculation.panels.find(p=>p.role==='side');
    const lights=lightObjects(calculation),extra=[cabinetDetails(calculation,hardware,realColors?(board(front?.panelId) as THREE.Material).clone():this.paint.fill),...(calculation.appliances??[]).map(item=>applianceObject(item,hardware)),
      sanitaryObjects(calculation,hardware),grommetObjects(calculation,hardware),lights,realColors?shelfPinHoles(calculation,hardware):null];
    this.apart=extra.filter(object=>object!==null&&object!==undefined);
    this.extras.legs=legObjects(calculation,hardware,realColors?board(side?.panelId):hardware.dark);
    for(const object of [...extra,this.extras.legs])if(object){plain(object);if(!realColors){const meshes:THREE.Mesh[]=[];flatten(object,mesh=>{if(!(mesh instanceof THREE.InstancedMesh))meshes.push(mesh);});for(const mesh of meshes)this.outline(mesh,30);}this.model.add(object);}

    const was=this.size.clone();this.size.set(input.widthMm,input.heightMm,Math.max(input.depthMm,input.corner?.returnWidthMm??0));
    if(first)this.view('iso');
    else if(!was.equals(this.size)&&!this.framed())this.view('fit');
    this.addContents([]);this.applyMarks();this.drawDimensions();
    let handles=0;for(const item of this.items.values())if(item.panel?.role==='door'||item.panel?.role==='drawer')handles+=item.object.children.filter(child=>!before.get(item.id)?.has(child)).length;
    this.host.dataset.fittings=String(handles);this.host.dataset.theme=theme;
    this.host.dataset.glassParts=String(calculation.glassParts?.length??0);this.host.dataset.details=String(extra[0]?.children.length??0);
    this.host.dataset.lights=String(lights?.children.filter(child=>child instanceof THREE.Mesh).length??0);
    this.addContents(model.contents);this.applyVisibility();this.applyOpening();
    this.host.dataset.panels=String(calculation.panels.length);this.host.dataset.updateMs=(performance.now()-began).toFixed(1);this.host.dataset.updates=String(Number(this.host.dataset.updates??0)+1);
    this.dirty=true;
  }
  private texture(catalog:MaterialCatalog,finish:string|null|undefined,material:THREE.MeshStandardMaterial,generation:number){
    const url=catalog.items.find(item=>item.id===finish)?.finish_skus?.texture_url;
    if(typeof url!=='string'||!url.startsWith('https://'))return;
    const apply=(texture:THREE.Texture)=>{if(this.stopped||generation!==this.generation)return;material.map=texture;material.color.set('#ffffff');material.needsUpdate=true;this.dirty=true;};
    const cached=this.textures.get(url);if(cached){apply(cached);return;}
    this.loader.load(url,texture=>{if(this.stopped){texture.dispose();return;}texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;this.textures.set(url,texture);apply(texture);},undefined,()=>{if(!this.stopped&&generation===this.generation)this.on().plain();});
  }

  setVisibility(seen:Visibility){this.seen=seen;this.applyVisibility();this.applyMarks();this.drawDimensions();this.showClashes();this.dirty=true;}
  /** Places where solid boards overlap. Shown only with X-ray on and the cabinet closed and together. */
  setClashes(clashes:PanelClash[]){
    this.clear(this.clashes);
    for(const clash of clashes){const mesh=new THREE.Mesh(new THREE.BoxGeometry(...clash.size),this.paint.clash);mesh.position.fromArray(clash.position);mesh.renderOrder=10;this.clashes.add(mesh);}
    this.host.dataset.clashRegions=String(clashes.length);this.showClashes();this.dirty=true;
  }
  private showClashes(){this.clashes.visible=this.seen.xray&&this.explode===0&&!this.progress.size;this.host.dataset.clashMarks=this.clashes.visible?'shown':'paused';}
  private applyVisibility(){
    let doors=0,backs=0;
    for(const item of this.items.values()){
      item.object.visible=!(item.panel&&!panelVisible(item.panel,!this.seen.doors,!this.seen.back))&&!(isBase(item.id)&&!this.seen.base);
      if(item.panel?.role==='door'&&item.object.visible)doors++;
      if(item.panel?.role==='back'&&item.object.visible)backs++;
    }
    // Fittings that belong to the whole cabinet have no place of their own once its boards are apart.
    const whole=this.explode===0;for(const object of this.apart)object.visible=whole;
    if(this.extras.legs)this.extras.legs.visible=this.seen.base&&whole;
    for(const group of this.contents)group.visible=this.seen.contents&&whole&&!this.seen.xray;
    this.host.dataset.visibleBacks=String(backs);this.host.dataset.xray=String(this.seen.xray);
    this.host.dataset.visibleDoors=String(doors);
  }
  setMarks(marks:Marks){this.marks=marks;this.applyMarks();this.dirty=true;}
  private applyMarks(){
    for(const item of this.items.values()){
      const selected=this.marks.selected.has(item.id),hover=!selected&&this.marks.hover.has(item.id),paint=selected?this.paint.selected:hover?this.paint.hover:this.seen.xray?this.paint.xray:null;
      for(const mesh of item.faces)mesh.material=paint??item.base.get(mesh)!;
      for(const edges of item.edges)edges.material=this.paint.edge;
    }
    this.host.dataset.selected=String(this.marks.selected.size);
  }

  /** Placement targets. An empty list returns the pointer to selecting parts. */
  setTargets(spaces:Space[]){this.placing=spaces.length>0;this.spaces=spaces;this.renderer.domElement.style.cursor=this.placing?'crosshair':'';this.dirty=true;}
  /** Preview of the exact boards a click would add. */
  setGhost(space:Space|null,ok:boolean,panels:Panel[],rods:NonNullable<Calculation['hardware']>){
    this.clear(this.ghost);
    if(space){
      const [z0,z1]=this.depth(),box=new THREE.Mesh(new THREE.BoxGeometry(space.widthMm,space.heightMm,z1-z0),ok?this.paint.space:this.paint.bad);
      box.position.set(space.x+space.widthMm/2,space.y+space.heightMm/2,(z0+z1)/2);box.renderOrder=2;this.ghost.add(box);
      if(ok){
        for(const panel of panels){const mesh=new THREE.Mesh(panelGeometry(panel),this.paint.ghost);mesh.position.fromArray(panel.pose.positionMm);mesh.rotation.fromArray([...panel.pose.rotationRad,'XYZ']);mesh.renderOrder=3;const edges=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),this.paint.edgeOn);mesh.add(edges);this.ghost.add(mesh);}
        for(const rod of rods){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rod.diameterMm/2,rod.diameterMm/2,rod.lengthMm,16),this.paint.ghost);mesh.rotation.z=Math.PI/2;mesh.position.fromArray(rod.positionMm);mesh.renderOrder=3;this.ghost.add(mesh);}
      }
    }
    this.host.dataset.ghost=space?(ok?'ready':'blocked'):'none';this.dirty=true;
  }
  private depth():[number,number]{
    const model=this.current;if(!model)return [0,1];
    const side=model.calculation.panels.find(p=>p.role==='side');
    return side?[Math.max(0,side.pose.positionMm[2]-side.widthMm/2),side.pose.positionMm[2]+side.widthMm/2]:[0,model.input.depthMm];
  }

  private dimensionSpaces:Space[]=[];
  setDimensionSpaces(spaces:Space[]){this.dimensionSpaces=spaces;this.drawDimensions();this.dirty=true;}
  /** Red measuring lines; their values are HTML so they can be read and typed. */
  private drawDimensions(){
    this.clear(this.lines);if(!this.seen.dimensions||!this.current)return;
    const points:number[]=[],{widthMm:w,heightMm:h}=this.current.input,[z0,z1]=this.depth(),line=(...values:number[])=>points.push(...values),tick=14;
    line(0,-70,z1+40,w,-70,z1+40,0,-70-tick,z1+40,0,-70+tick,z1+40,w,-70-tick,z1+40,w,-70+tick,z1+40);
    line(-110,0,z1,-110,h,z1,-110-tick,0,z1,-110+tick,0,z1,-110-tick,h,z1,-110+tick,h,z1);
    line(w+110,0,z0,w+110,0,z1,w+110-tick,0,z0,w+110+tick,0,z0,w+110-tick,0,z1,w+110+tick,0,z1);
    if(!this.seen.doors)for(const s of this.dimensionSpaces){const x=s.x+s.widthMm*.82,z=z1-2;line(x,s.y,z,x,s.y+s.heightMm,z,x-tick,s.y,z,x+tick,s.y,z,x-tick,s.y+s.heightMm,z,x+tick,s.y+s.heightMm,z);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    const lines=new THREE.LineSegments(geometry,this.paint.dim);lines.renderOrder=5;this.lines.add(lines);
  }

  private corners(){const {x,y,z}=this.size,out:THREE.Vector3[]=[];for(const a of [-150,x+130])for(const b of [-Math.max(120,y*.1),y+60])for(const c of [0,z+40])out.push(new THREE.Vector3(a,b,c));return out;}
  /** Whether every corner is visible and clear of the controls. */
  private framed(){
    this.camera.updateMatrixWorld();const {top,right,bottom}=this.insets,w=this.host.clientWidth,h=this.host.clientHeight,left=this.slot();
    return this.corners().every(corner=>{const p=corner.project(this.camera),x=(p.x+1)*w/2,y=(1-p.y)*h/2;return x>=left&&x<=w-right&&y>=top&&y<=h-bottom&&p.z<1;});
  }
  view(view:StudioView){
    if(view==='in'||view==='out'){this.camera.position.sub(this.controls.target).multiplyScalar(view==='in'?.82:1.22).add(this.controls.target);this.controls.update();this.dirty=true;return;}
    const target=this.size.clone().multiplyScalar(.5);target.y-=20;
    const direction=view==='front'?new THREE.Vector3(0,0,1):view==='side'?new THREE.Vector3(1,0,0):view==='top'?new THREE.Vector3(0,1,.0001):view==='iso'?new THREE.Vector3(.62,.34,1):this.camera.position.clone().sub(this.controls.target);
    direction.normalize();
    // Smallest distance at which every corner, plus its dimensions, is inside the view.
    const probe=new THREE.PerspectiveCamera();probe.position.copy(direction);probe.lookAt(0,0,0);probe.updateMatrixWorld();
    const right=new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld,0),up=new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld,1),tanY=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)),tanX=tanY*this.camera.aspect;
    const free=this.free(),wide=free.width/this.host.clientWidth||1,high=free.height/this.host.clientHeight||1;
    let distance=100;for(const corner of this.corners()){const v=corner.sub(target);distance=Math.max(distance,v.dot(direction)+Math.max(Math.abs(v.dot(right))/(tanX*wide),Math.abs(v.dot(up))/(tanY*high)));}
    this.controls.target.copy(target);this.camera.position.copy(target).addScaledVector(direction,distance*1.06*(1+.5*this.explode));this.controls.update();this.dirty=true;
  }
  /** For checks: the camera must stay put while parts change. */
  pose(){return [...this.camera.position.toArray(),...this.controls.target.toArray()].map(v=>v.toFixed(1)).join(',');}

  private insets:typeof INSETS.roomy=INSETS.roomy;
  /** Width kept for the edit strip at the left of a low, wide screen. */
  private slot(){return Math.min(this.insets.left,this.host.clientWidth*.36);}
  private free(){const {top,right,bottom}=this.insets,left=this.slot();return {width:Math.max(80,this.host.clientWidth-left-right),height:Math.max(80,this.host.clientHeight-top-bottom)};}
  private resize(){
    const w=this.host.clientWidth,h=this.host.clientHeight;if(w<1||h<1)return;
    const insets=h<=COMPACT.height?INSETS.wide:w<=COMPACT.width?INSETS.tall:INSETS.roomy,refit=Boolean(this.current)&&(insets!==this.insets||this.framed());this.insets=insets;
    // The picture is shifted, not the camera, so turning the model still pivots on the cabinet.
    const {top,right,bottom}=insets,left=this.slot();this.camera.setViewOffset(w,h,(right-left)/2,(bottom-top)/2,w,h);
    this.renderer.setSize(w,h);const aspect=w/h,scale=Math.max(1,1/aspect)/Math.max(1,1/this.camera.aspect);
    this.camera.position.sub(this.controls.target).multiplyScalar(scale).add(this.controls.target);this.camera.aspect=aspect;this.camera.updateProjectionMatrix();this.controls.update();this.dirty=true;
    if(refit&&!this.framed())this.view('fit');
  }
  private frame(){
    if(this.queued){const event=this.queued;this.queued=null;this.point(event);}
    this.controls.enableDamping=!this.calm.matches;this.controls.update();this.swing();
    if(!this.dirty)return;
    this.dirty=false;this.renderer.render(this.scene,this.camera);this.positionOverlay();this.host.dataset.camera=this.pose();
  }
  /** Elements with data-at follow a point in the model. data-span hides a label when its gap is too small on screen.
   * data-clamp keeps an element in view, and it steps up or down to leave the measurements free to click. */
  private positionOverlay(){
    const w=this.host.clientWidth,h=this.host.clientHeight,project=(x:number,y:number,z:number)=>{const v=new THREE.Vector3(x,y,z).project(this.camera);return [(v.x+1)*w/2,(1-v.y)*h/2,v.z];};
    const taken:number[][]=[],all=[...this.overlay.querySelectorAll<HTMLElement>('[data-at]')];
    for(const element of all.sort((a,b)=>Number(a.dataset.clamp!==undefined)-Number(b.dataset.clamp!==undefined))){
      const [x,y,z]=element.dataset.at!.split(',').map(Number),[px,py,depth]=project(x,y,z);
      let hidden=depth>=1;
      if(element.dataset.span&&!element.contains(document.activeElement)){const v=element.dataset.span.split(',').map(Number),a=project(v[0],v[1],v[2]),b=project(v[3],v[4],v[5]);hidden||=Math.hypot(a[0]-b[0],a[1]-b[1])<Number(element.dataset.least??20);}
      element.style.visibility=hidden?'hidden':'visible';
      let left=px-element.offsetWidth/2,top=py-element.offsetHeight/2;
      if(element.dataset.clamp!==undefined&&this.insets!==INSETS.roomy){
        // Small screens: the strip has a fixed place, clear of the part tools.
        const tall=this.insets===INSETS.tall;left=tall?w/2-element.offsetWidth/2-element.offsetLeft:8;top=h-(tall?74:8)-element.offsetHeight-element.offsetTop;
      }else if(element.dataset.clamp!==undefined){
        const [t,r,b,l]=element.dataset.clamp.split(',').map(Number);
        left=Math.max(l,Math.min(w-r-element.offsetWidth,left));top=Math.max(t,Math.min(h-b-element.offsetHeight,top));
        const {offsetLeft:dx,offsetTop:dy,offsetWidth:wide,offsetHeight:high}=element,free=(y:number)=>taken.every(([x0,y0,x1,y1])=>left+dx+wide+4<=x0||left+dx-4>=x1||y+dy+high+4<=y0||y+dy-4>=y1);
        const steps=Array.from({length:21},(_,i)=>top+(i%2?-1:1)*Math.ceil(i/2)*12).filter(y=>y>=t&&y<=h-b-high);
        top=steps.find(free)??top;
      }else if(!hidden&&element.dataset.quiet===undefined)taken.push([left,top,left+element.offsetWidth,top+element.offsetHeight]);
      element.style.transform=`translate(${Math.round(left)}px,${Math.round(top)}px)`;
    }
  }

  private aimRay(event:{clientX:number;clientY:number}){
    const box=this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1),this.camera);
  }
  private aimAt(event:{clientX:number;clientY:number}):Aim{
    this.aimRay(event);
    const [z0,z1]=this.depth(),box=new THREE.Box3(),hit=new THREE.Vector3();let best:Aim=null,near=Infinity;
    for(const space of this.spaces){
      box.min.set(space.x,space.y,z0);box.max.set(space.x+space.widthMm,space.y+space.heightMm,z1);
      if(!this.ray.ray.intersectBox(box,hit))continue;
      const distance=hit.distanceTo(this.ray.ray.origin);if(distance>=near)continue;
      near=distance;best={space,x:hit.x,y:hit.y};
    }
    return best;
  }
  private pickAt(event:{clientX:number;clientY:number}):string{
    this.aimRay(event);
    const objects=[...this.items.values()].filter(item=>item.object.visible),owner=new Map<THREE.Object3D,string>();
    for(const item of objects)for(const mesh of item.faces)owner.set(mesh,item.id);
    const hit=this.ray.intersectObjects([...owner.keys()],false)[0];
    return hit?owner.get(hit.object)??'':'';
  }
  private point(event:PointerEvent){
    if(this.placing){this.on().aim(this.aimAt(event));return;}
    const id=this.pickAt(event);if(id!==this.lastHover){this.lastHover=id;this.on().hover(id);}
  }
  private press=(event:PointerEvent)=>{
    // A second finger makes it a pinch or a pan, and lifting it must not place or select anything.
    if(event.isPrimary){this.touches.clear();this.gesture=false;}
    this.touches.add(event.pointerId);if(this.touches.size>1)this.gesture=true;else this.down={x:event.clientX,y:event.clientY,button:event.button};
  };
  private cancel=(event:PointerEvent)=>{this.touches.delete(event.pointerId);this.gesture=true;};
  private dragged=(event:MouseEvent)=>Math.hypot(event.clientX-this.down.x,event.clientY-this.down.y)>((event as PointerEvent).pointerType==='touch'?12:5);
  private release=(event:PointerEvent)=>{
    this.touches.delete(event.pointerId);if(this.gesture)return;
    if(event.button!==0||this.down.button!==0||this.dragged(event))return;
    if(this.placing)this.on().place(this.aimAt(event));else this.on().select(this.pickAt(event),event.shiftKey||event.ctrlKey||event.metaKey);
  };
  // Hover work is coalesced to one pick per frame, and skipped while turning the model.
  private move=(event:PointerEvent)=>{if(event.buttons===0)this.queued=event;};
  private leave=()=>{this.queued=null;this.lastHover='';this.on().hover('');this.on().aim(null);};
  /** Empty space is left to the editor, which shows the actions for the whole cabinet. */
  private menu=(event:MouseEvent)=>{
    event.preventDefault();if(this.dragged(event)){event.stopPropagation();return;}
    if(this.touches.size)this.gesture=true;
    const id=this.pickAt(event);if(id||this.placing)event.stopPropagation();
    if(id)this.on().context(id,{x:event.clientX,y:event.clientY});
  };
  /** Arrow keys turn the model by 10 degrees, plus and minus zoom, 0 fits it. */
  private key=(event:KeyboardEvent)=>{
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    const zoom=({'+':'in','=':'in','-':'out','0':'fit'} as Record<string,StudioView>)[event.key];if(zoom){event.preventDefault();this.view(zoom);return;}
    const [across,down]=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]} as Record<string,number[]>)[event.key]??[0,0];if(!across&&!down)return;
    event.preventDefault();const around=new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)),step=Math.PI/18;
    around.theta+=across*step;around.phi+=down*step;around.makeSafe();this.camera.position.setFromSpherical(around).add(this.controls.target);this.controls.update();this.dirty=true;
  };
  /** The GPU may drop a context under pressure and return it moments later. Give up only if it does not. */
  private giveUp?:ReturnType<typeof setTimeout>;
  private lost=(event:Event)=>{event.preventDefault();clearTimeout(this.giveUp);this.giveUp=setTimeout(()=>{if(!this.stopped)this.on().lost();},4000);};
  private restored=()=>{
    clearTimeout(this.giveUp);if(this.stopped)return;
    this.disposeLighting();this.disposeLighting=applyStudioLighting(this.renderer,this.scene,.4);
    this.painted='';if(this.current)this.setModel(this.current);
  };
}
