import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export type ModelKind = 'knight' | 'house' | 'hotel' | 'dice';
export function createModel(kind: ModelKind, color = '#16a34a'): T.Group {
  const group = new T.Group();
  const material = (c: string, metalness = .05) => new T.MeshStandardMaterial({ color: c, roughness: .38, metalness });
  const paint = material(color), ivory = material('#f4ecdc'), gold = material('#c4a66a', .65), dark = material('#162b38');
  const add = (geometry: T.BufferGeometry, mat: T.Material, x=0,y=0,z=0) => {
    const mesh = new T.Mesh(geometry,mat); mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  if (kind === 'knight') {
    add(new T.CylinderGeometry(.64,.72,.2,32),gold,0,.1);
    add(new T.CylinderGeometry(.55,.64,.27,32),paint,0,.31);
    const profile = new T.Shape();
    profile.moveTo(-.48,.42);profile.lineTo(-.4,1.2);profile.lineTo(-.23,1.83);
    profile.lineTo(-.38,2.3);profile.lineTo(-.02,2.13);profile.lineTo(.17,2.34);
    profile.lineTo(.36,1.96);profile.lineTo(.79,1.58);profile.lineTo(.71,1.35);
    profile.lineTo(.28,1.49);profile.lineTo(.1,1.1);profile.lineTo(.43,.42);profile.closePath();
    add(new T.ExtrudeGeometry(profile,{depth:.42,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.07,bevelThickness:.07}),paint,0,0,-.21);
    for(const z of [-.29,.29]) add(new T.SphereGeometry(.055,12,8),dark,.27,1.85,z);
    for(let i=0;i<5;i++) add(new T.BoxGeometry(.12,.15,.48),gold,-.32+i*.015,1.15+i*.15,0);
  } else if(kind === 'dice') {
    add(new RoundedBoxGeometry(1.6,1.6,1.6,4,.18),ivory,0,.8);
    const positions: Record<number,number[][]> = {1:[[0,0]],2:[[-1,1],[1,-1]],3:[[-1,1],[0,0],[1,-1]],4:[[-1,1],[1,1],[-1,-1],[1,-1]],5:[[-1,1],[1,1],[0,0],[-1,-1],[1,-1]],6:[[-1,1],[1,1],[-1,0],[1,0],[-1,-1],[1,-1]]};
    const faces = [1,6,2,5,3,4];
    faces.forEach((value,index)=>positions[value].forEach(([a,b])=>{
      const dot = new T.Mesh(new T.SphereGeometry(.12,12,8), value===1?material('#a52935'):dark);
      const p=a*.42,q=b*.42;
      if(index===0)dot.position.set(p,1.6,q);if(index===1)dot.position.set(p,0,q);
      if(index===2)dot.position.set(p,.8+q,.8);if(index===3)dot.position.set(p,.8+q,-.8);
      if(index===4)dot.position.set(.8,.8+q,p);if(index===5)dot.position.set(-.8,.8+q,p);
      dot.scale.setScalar(.85);group.add(dot);
    }));
  } else {
    const hotel=kind==='hotel'; const walls=paint;
    add(new RoundedBoxGeometry(1.3,hotel?1.9:.95,1.05,2,.05),walls,0,hotel?1:.55);
    if(hotel) add(new RoundedBoxGeometry(.82,.3,.76,2,.04),gold,0,2.1);
    else {
      const shape=new T.Shape();shape.moveTo(-.82,0);shape.lineTo(0,.62);shape.lineTo(.82,0);shape.closePath();
      add(new T.ExtrudeGeometry(shape,{depth:1.2,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2}),paint,0,1,-.6);
    }
    for(let row=0;row<(hotel?3:1);row++)for(const x of [-.38,.38]) add(new T.BoxGeometry(.22,.22,.025),dark,x,.65+row*.44,.54);
    add(new T.BoxGeometry(.24,.4,.04),gold,0,.26,.55);
    add(new RoundedBoxGeometry(1.48,.12,1.2,2,.04),paint,0,.06);
  }
  return group;
}

let renderer: T.WebGLRenderer | null = null;
let unavailable = false;
const frames = new Map<string, HTMLCanvasElement>();
const models = new Map<string, T.Group>();

let diceScene: T.Scene | null = null;
let diceCamera: T.OrthographicCamera | null = null;
let diceModel: T.Group | null = null;
let diceFace: T.Group | null = null;
let dicePivot: T.Group | null = null;

const rotations: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  6: [Math.PI, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  5: [Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2]
};

function ensureDiceScene() {
  if (diceScene) return;
  diceScene = new T.Scene();
  diceCamera = new T.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, 0.1, 50);
  diceCamera.position.set(3, 4.5, 7);
  diceCamera.lookAt(0, 0.8, 0);

  const hemi = new T.HemisphereLight('#fff5e0', '#526477', 2);
  diceScene.add(hemi);

  const light = new T.DirectionalLight('#fff1d4', 3);
  light.position.set(-3, 6, 4);
  light.castShadow = true;
  light.shadow.mapSize.set(256, 256);
  diceScene.add(light);

  diceModel = createModel('dice', '#f4ecdc');
  diceModel.position.set(0, -0.8, 0);

  diceFace = new T.Group();
  diceFace.add(diceModel);

  dicePivot = new T.Group();
  dicePivot.position.set(0, 0.8, 0);
  dicePivot.add(diceFace);
  diceScene.add(dicePivot);


}

function renderDice(value: number, angle = 0, alternate = false): HTMLCanvasElement | null {
  const key = `dice:#f4ecdc:${value}:${angle.toFixed(2)}:${alternate}`;
  if (angle === 0 && frames.has(key)) return frames.get(key)!;
  if (unavailable || typeof document === 'undefined') return null;
  try {
    if (!renderer) {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(160, 160);
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
    }
    ensureDiceScene();
    if (!diceScene || !diceCamera || !diceFace || !dicePivot) return null;

    if (angle === 0) {
      dicePivot.position.set(0, 0.8, 0);
      dicePivot.rotation.set(0, 0, 0);
      diceFace.rotation.set(...(rotations[value] ?? rotations[1]));
    } else {
      const rx = angle * 1.1;
      const ry = angle * (alternate ? -1.4 : 1.4);
      const rz = angle * (alternate ? 0.7 : -0.7);
      dicePivot.position.set(0, 0.8 + Math.abs(Math.sin(angle * 1.8)) * 0.1, 0);
      dicePivot.rotation.set(rx, ry, rz);
      diceFace.rotation.set(...(rotations[value] ?? rotations[1]));
    }

    renderer.render(diceScene, diceCamera);

    if (angle === 0) {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 160;
      canvas.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
      frames.set(key, canvas);
      return canvas;
    }
    return renderer.domElement;
  } catch {
    unavailable = true;
    return null;
  }
}

/** One shared WebGL context. Static meshes are cached; moving dice are rendered
 * live and composited into the existing crisp board/HUD canvas layers. */
export function modelFrame(kind: ModelKind, color: string, value = 1, angle = 0, alternate = false): HTMLCanvasElement | null {
  if (kind === 'dice') return renderDice(value, angle, alternate);
  const key = `${kind}:${color}:${value}:${angle.toFixed(2)}`;
  if (frames.has(key)) return frames.get(key)!;
  if (unavailable || typeof document === 'undefined') return null;
  try {
    if (!renderer) {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(160, 160);
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;
    }
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-1.8, 1.8, 2.5, -1.1, 0.1, 50);
    camera.position.set(3, 4.5, 7);
    camera.lookAt(0, 0.8, 0);
    scene.add(new T.HemisphereLight('#fff5e0', '#526477', 2));
    const light = new T.DirectionalLight('#fff1d4', 3);
    light.position.set(-3, 6, 4);
    light.castShadow = true;
    light.shadow.mapSize.set(256, 256);
    scene.add(light);
    const modelKey = `${kind}:${color}`;
    let model = models.get(modelKey);
    if (!model) {
      model = createModel(kind, color);
      models.set(modelKey, model);
    }
    model.rotation.set(0, 0, 0);
    model.position.set(0, 0, 0);
    scene.add(model);
    const plane = new T.Mesh(new T.PlaneGeometry(8, 8), new T.ShadowMaterial({ opacity: 0.2 }));
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    plane.position.y = -0.05;
    scene.add(plane);
    renderer.render(scene, camera);
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    canvas.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
    plane.geometry.dispose();
    (plane.material as T.Material).dispose();
    light.dispose();
    frames.set(key, canvas);
    return canvas;
  } catch {
    unavailable = true;
    return null;
  }
}
