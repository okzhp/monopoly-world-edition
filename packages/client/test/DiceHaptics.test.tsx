import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useDiceHaptics } from '../src/utils/diceHaptics.js';

const host=document.createElement('div'),root=createRoot(host),patterns: unknown[]=[];
const saved=[
  [window,'innerWidth'],[window,'innerHeight'],[window,'matchMedia'],
  [navigator,'vibrate'],[document,'visibilityState'],
] as const;
const descriptors=saved.map(([object,key])=>Object.getOwnPropertyDescriptor(object,key));
function Probe({rolling,manual,paused=false}:{rolling:boolean;manual:boolean;paused?:boolean}) {
  useDiceHaptics(rolling,paused,manual); return null;
}
const render=async(rolling:boolean,manual:boolean,paused=false)=>act(()=>root.render(<Probe rolling={rolling} manual={manual} paused={paused}/>));
try {
  Object.defineProperty(window,'innerWidth',{configurable:true,value:844});
  Object.defineProperty(window,'innerHeight',{configurable:true,value:390});
  Object.defineProperty(window,'matchMedia',{configurable:true,value:()=>({matches:true,addEventListener(){},removeEventListener(){}})});
  Object.defineProperty(navigator,'vibrate',{configurable:true,value:(pattern:unknown)=>{patterns.push(pattern);return true;}});
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});
  await render(false,true); await render(true,true); await render(true,true);
  assert.equal(patterns.filter(Array.isArray).length,1,'One vibration per own manual roll');
  await render(false,false); await render(true,false);
  assert.equal(patterns.filter(Array.isArray).length,1,'Other players, AI and takeover rolls do not vibrate');
  await render(false,true); await render(true,true,true);
  assert.equal(patterns.filter(Array.isArray).length,1,'Paused animations do not vibrate');
  await render(false,true); await render(true,true);
  assert.equal(patterns.filter(Array.isArray).length,2,'The next manual roll can vibrate');
} finally {
  saved.forEach(([object,key],i)=>{const descriptor=descriptors[i];if(descriptor)Object.defineProperty(object,key,descriptor);else Reflect.deleteProperty(object,key);});
  await act(()=>window.dispatchEvent(new Event('resize')));
  await act(()=>root.unmount());
}
console.log('✅ Dice haptics: own manual roll only, one pattern, pause and automatic-roll exclusions');
