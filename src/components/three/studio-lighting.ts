import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

/**
 * Image-based studio lighting shared by the 3D viewports.
 * Neutral tone mapping keeps catalogue board and finish colours close to their swatches,
 * while the prefiltered room environment gives soft fill and reflections on every
 * MeshStandardMaterial. Returns a disposer for the environment texture.
 */
export function applyStudioLighting(renderer:THREE.WebGLRenderer,scene:THREE.Scene,environmentIntensity=.7):()=>void{
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.NeutralToneMapping;
 renderer.toneMappingExposure=1;
 const generator=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
 const environment=generator.fromScene(room,.04).texture;
 room.dispose();generator.dispose();
 scene.environment=environment;scene.environmentIntensity=environmentIntensity;
 return ()=>{if(scene.environment===environment)scene.environment=null;environment.dispose();};
}
