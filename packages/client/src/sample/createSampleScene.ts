import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createModel } from '../three/models.js';
import { SAMPLE_POINTS, SAMPLE_TILES, PLAYER_COLORS, HOP_SECONDS, sampleTokenPose, type SampleState } from './sampleState.js';
import { soundFx } from '../utils/audio.js';

export interface SampleScene {
  home(): void; angle(): void; zoom(delta:number):void; dispose():void;
}
export function createSampleScene(host: HTMLElement, labels: HTMLElement[], read:()=>SampleState, select:(id:number)=>void, arrive:()=>void): SampleScene {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.domElement.setAttribute('aria-label','三维地图：拖动平移，滚轮缩放，点击地块查看');
  host.prepend(renderer.domElement);
  const scene=new T.Scene();scene.background=new T.Color('#bed9de');scene.fog=new T.Fog('#bed9de',48,95);
  const camera=new T.OrthographicCamera(-18,18,13,-13,.1,160);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableRotate=false;controls.enableDamping=true;controls.dampingFactor=.09;controls.minZoom=.75;controls.maxZoom=2;
  controls.mouseButtons.LEFT=T.MOUSE.PAN;controls.mouseButtons.RIGHT=T.MOUSE.PAN;controls.screenSpacePanning=true;
  let high=false;
  const home=()=>{high=false;camera.position.set(13,22,25);controls.target.set(0,0,0);camera.zoom=1;camera.updateProjectionMatrix();controls.update();};home();
  scene.add(new T.HemisphereLight('#fff8e8','#65887c',2.6));
  const sun=new T.DirectionalLight('#fff0cc',3.5);sun.position.set(-10,23,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-18,right:18,top:17,bottom:-17,near:1,far:60});sun.shadow.bias=-.0006;sun.shadow.normalBias=.035;scene.add(sun);
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  const mat=(color:string,roughness=.8)=>{const m=new T.MeshStandardMaterial({color,roughness});materials.add(m);return m;};
  const ivory=mat('#f2e9d2'),grass=mat('#8bb596'),stone=mat('#bdc3b1'),dark=mat('#244c53'),gold=mat('#e8b859');
  const box=(parent:T.Object3D,w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number,round=.08)=>{
    const g=new RoundedBoxGeometry(w,h,d,2,round);geometries.add(g);const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  };
  const cylinder=(parent:T.Object3D,top:number,bottom:number,h:number,m:T.Material,x:number,y:number,z:number,n=12)=>{
    const g=new T.CylinderGeometry(top,bottom,h,n);geometries.add(g);const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  };
  box(scene,24,.7,14,mat('#7b9386'),0,-.85,0,.25);
  box(scene,23.7,.6,13.7,mat('#bfc3a4'),0,-.35,0,.25);
  box(scene,23.5,.28,13.5,grass,0,.08,0,.2);
  box(scene,200,.2,200,mat('#9fc9cf'),0,-1.4,0,.01);
  // A shallow ornamental lagoon; raised banks and scenery stay clear of the route.
  box(scene,8,.05,4.7,mat('#d8ceaa'),3,.25,-2.25,.6);
  const water=box(scene,7.5,.06,4.15,mat('#65b5c0',.3),3,.29,-2.25,.6);
  for(let i=0;i<5;i++)box(scene,2.8,.12,.42,ivory,3,.38,-3.1+i*.46,.03);
  const tree=(x:number,z:number,scale=1)=>{
    const g=new T.Group();g.position.set(x,.24,z);g.scale.setScalar(scale);scene.add(g);
    cylinder(g,.11,.17,1.45,mat('#927b55'),0,.7,0,8);
    const leaf=mat('#4d8965');
    for(let i=0;i<6;i++){const a=i*Math.PI/3;const frond=box(g,1.15,.12,.46,leaf,Math.cos(a)*.46,1.51,Math.sin(a)*.46,.08);frond.rotation.y=-a;frond.rotation.z=Math.sin(a)*.2;}
    cylinder(g,.37,.55,.6,mat('#639d70'),0,1.55,0,7);
  };
  [[-10,-5],[-8,-5],[-5,-4.7],[-2,-4.8],[8,-4.8],[10,-3.8],[10,-1],[9.9,1],[-10.2,-2],[-10.2,1],[-10,4.9],[6.6,-.8]].forEach(([x,z],i)=>tree(x,z,.8+(i%3)*.15));
  // Train station with pitched roofs, platform, rails and a small locomotive.
  const station=new T.Group();station.position.set(-3.1,.25,-.8);scene.add(station);
  box(station,4.5,.17,2.2,stone,0,.1,0,.08);
  box(station,2.6,1.05,1.5,ivory,0,.68,-.2);
  const roof=createModel('house','#477b76');roof.scale.set(2.1,.9,1.4);roof.position.set(0,.1,-.2);station.add(roof);
  box(station,.85,2,1.1,ivory,1.7,1.1,-.2);
  box(station,1.12,.22,1.38,dark,1.7,2.15,-.2);
  const clock=cylinder(station,.24,.24,.04,ivory,1.7,1.73,.38,24);clock.rotation.x=Math.PI/2;
  box(station,.025,.17,.03,dark,1.7,1.78,.415,.005);
  for(const z of [1.05,1.5])box(station,5,.055,.045,dark,0,.23,z,.01);
  for(let i=0;i<13;i++)box(station,.12,.035,.82,mat('#9d8e73'),-2.4+i*.4,.2,1.28,.01);
  box(station,1.1,.45,.56,mat('#ca705a'),-.6,.53,1.28);box(station,.45,.5,.56,dark,-.9,.92,1.28);
  cylinder(station,.13,.13,.5,dark,-.3,.96,1.28);
  for(const x of [-.95,-.3])for(const z of [1,1.56]){const wheel=cylinder(station,.18,.18,.1,dark,x,.35,z);wheel.rotation.x=Math.PI/2;}
  const tileMeshes:T.Mesh[]=[],tileGroups:T.Group[]=[],buildingGroups:T.Group[]=[],ownerRings:T.Mesh[]=[],mortgageMarks:T.Group[]=[];
  const groundY=.38;
  for(let id=0;id<SAMPLE_POINTS.length;id++){
    const [x,z]=SAMPLE_POINTS[id],tile=SAMPLE_TILES[id],group=new T.Group();group.position.set(x,groundY,z);scene.add(group);tileGroups.push(group);
    const color=tile.colorGroup==='BROWN'?'#b98261':tile.colorGroup?'#67bccc':tile.type==='GO'?'#77af92':tile.type==='AIRPORT'?'#637f91':tile.type==='CHEST'?'#c99e62':tile.type==='TAX'?'#b87978':'#87a86e';
    const base=box(group,2.83,.26,2.83,ivory,0,0,0,.12);base.userData.tileId=id;tileMeshes.push(base);
    box(group,2.55,.035,.42,mat(color),0,.15,-1.06,.05);
    cylinder(group,.61,.61,.06,mat(color),0,.17,.2,32);
    const ringGeo=new T.TorusGeometry(.69,.035,6,48);geometries.add(ringGeo);
    const ring=new T.Mesh(ringGeo,mat('#fff7d7'));ring.rotation.x=-Math.PI/2;ring.position.set(0,.21,.2);group.add(ring);ownerRings.push(ring);
    const buildings=new T.Group();buildings.position.set(0,.18,-.9);group.add(buildings);buildingGroups.push(buildings);
    const stamp=new T.Group();group.add(stamp);mortgageMarks.push(stamp);
    for(let i=0;i<4;i++){const stripe=box(stamp,2.5,.025,.12,dark,0,.17,-.6+i*.4,.01);stripe.rotation.y=-.45;}
    if(id===0){const pole=cylinder(group,.035,.035,1.8,gold,.9,1,.8);box(group,.65,.4,.05,mat('#e67d61'),.57,1.65,.8,.015);pole.castShadow=true;}
    if(id<SAMPLE_POINTS.length-1){const next=SAMPLE_POINTS[id+1];const dir=new T.Vector3(next[0]-x,0,next[1]-z).normalize();
      const route=box(scene,Math.hypot(next[0]-x,next[1]-z),.025,.08,ivory,(x+next[0])/2,.535,(z+next[1])/2+.2,.01);route.rotation.y=-Math.atan2(dir.z,dir.x);
      const arrow=new T.Mesh(new T.ConeGeometry(.12,.35,3),mat('#fff6df'));geometries.add(arrow.geometry);arrow.rotation.x=Math.PI/2;arrow.rotation.z=Math.atan2(dir.z,dir.x)+Math.PI/2;arrow.position.set(x+dir.x*1.49,.56,z+dir.z*1.49);scene.add(arrow);}
  }
  const tokens=PLAYER_COLORS.map(color=>{const m=createModel('knight',color);m.scale.setScalar(.46);scene.add(m);return m;});
  const ray=new T.Raycaster(),mouse=new T.Vector2();let hovered=-1,down={x:0,y:0},lastAssets:SampleState['assets']|null=null,lastMovement:SampleState['movement']=null,elapsed=0,finished=false,lastHop=-1,raf=0,previous=performance.now(),disposed=false;
  const pointerDown=(e:PointerEvent)=>{down={x:e.clientX,y:e.clientY};};
  const hit=(e:PointerEvent)=>{const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);return ray.intersectObjects(tileMeshes,false)[0]?.object.userData.tileId??-1;};
  const pointerMove=(e:PointerEvent)=>{hovered=hit(e);renderer.domElement.style.cursor=hovered>=0?'pointer':'grab';};
  const pointerUp=(e:PointerEvent)=>{if(e.button===0&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<6){const id=hit(e);if(id>=0)select(id);}};
  renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointermove',pointerMove);renderer.domElement.addEventListener('pointerup',pointerUp);
  const resize=()=>{const {width,height}=host.getBoundingClientRect();if(!width||!height)return;renderer.setSize(width,height);const aspect=width/height;camera.left=-12.3*aspect;camera.right=12.3*aspect;camera.top=12.3;camera.bottom=-12.3;camera.updateProjectionMatrix();};
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  const disposeGroup=(g:T.Object3D)=>g.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});
  const tick=(now:number)=>{
    if(disposed)return;const dt=Math.min((now-previous)/1000,.05);previous=now;
    const state=read(),reduced=document.documentElement.classList.contains('reduced-motion')||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(lastAssets!==state.assets){lastAssets=state.assets;
      buildingGroups.forEach((g,id)=>{const asset=state.assets[id],level=asset?.level??0;
        if(g.userData.level!==level){while(g.children.length){const child=g.children[0];g.remove(child);disposeGroup(child);}
          if(level){const n=level===5?1:level;for(let i=0;i<n;i++){const m=createModel(level===5?'hotel':'house',level===5?'#bc6255':'#3b927b');m.scale.setScalar(level===5?.47:.35);m.position.x=(i-(n-1)/2)*.55;g.add(m);}}g.userData.age=0;g.userData.level=level;}
        const material=ownerRings[id].material as T.MeshStandardMaterial;material.color.set(asset?.owner!=null?PLAYER_COLORS[asset.owner]:'#fff7d7');mortgageMarks[id].visible=!!asset?.mortgaged;
      });
    }
    tileGroups.forEach((g,id)=>{g.position.y=T.MathUtils.damp(g.position.y,groundY+(state.selected===id?.14:hovered===id?.07:0),12,dt);});
    if(lastMovement!==state.movement){lastMovement=state.movement;elapsed=0;finished=false;lastHop=-1;}
    buildingGroups.forEach(g=>{if(!state.paused)g.userData.age+=dt;const t=Math.min(1,g.userData.age/.32);g.scale.setScalar(reduced?1:1+Math.sin(t*Math.PI)*.12);});
    if(state.movement&&!state.paused){elapsed+=dt;const duration=reduced?.1:HOP_SECONDS;const step=Math.min(state.movement.to-state.movement.from,Math.floor(elapsed/duration));if(step!==lastHop){lastHop=step;soundFx.playHop();}if(elapsed>=(state.movement.to-state.movement.from)*duration&&!finished){finished=true;arrive();}}
    tokens.forEach((token,p)=>{
      const pose=sampleTokenPose(state,p,elapsed,reduced);token.position.set(pose.x,pose.y,pose.z);token.rotation.y=-.45;
    });
    controls.update();renderer.render(scene,camera);
    const {width,height}=host.getBoundingClientRect();
    labels.forEach((label,id)=>{const [x,z]=SAMPLE_POINTS[id];const point=new T.Vector3(x,.7,z+(id<6?1.56:0)).project(camera);label.style.left=`${(point.x*.5+.5)*width}px`;label.style.top=`${(-point.y*.5+.5)*height}px`;label.hidden=Math.abs(point.x)>1||Math.abs(point.y)>1||point.z>1;});
    water.position.y=.29+(state.paused||reduced?0:Math.sin(now*.0009)*.015);
    raf=requestAnimationFrame(tick);
  };raf=requestAnimationFrame(tick);
  return {home,angle(){high=!high;camera.position.set(high?5:13,high?32:22,high?16:25);controls.update();},zoom(delta){camera.zoom=T.MathUtils.clamp(camera.zoom+delta,.75,2);camera.updateProjectionMatrix();},dispose(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointermove',pointerMove);renderer.domElement.removeEventListener('pointerup',pointerUp);scene.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());sun.shadow.map?.dispose();renderer.dispose();renderer.domElement.remove();}};
}
