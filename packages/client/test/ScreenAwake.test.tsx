import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useScreenAwake } from '../src/utils/screenAwake.js';

const host=document.createElement('div'),root=createRoot(host);
const wakeDescriptor=Object.getOwnPropertyDescriptor(navigator,'wakeLock');
const visibilityDescriptor=Object.getOwnPropertyDescriptor(document,'visibilityState');
const locks: Array<EventTarget & {released:boolean;release():Promise<void>}> = [];
let requests=0,visible=true,defer:((lock:any)=>void)|null=null,delayed=false;
const makeLock=()=>{const lock=Object.assign(new window.EventTarget(),{released:false,async release(){this.released=true;this.dispatchEvent(new Event('release'));}});locks.push(lock);return lock;};
function Probe({active}:{active:boolean}) { const state=useScreenAwake(active);return <span>{state}</span>; }
const render=async(active:boolean)=>act(async()=>{root.render(<Probe active={active}/>);});
try {
  Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>visible?'visible':'hidden'});
  Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{requests++;if(delayed)return new Promise(resolve=>{defer=resolve;});return makeLock();}}});
  await render(true); assert.equal(host.textContent,'native'); assert.equal(requests,1);
  await render(true); assert.equal(requests,1,'Continuing AI/takeover turns retain the same lock');
  visible=false;await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
  assert(locks[0].released,'Hidden pages release the screen lock');
  visible=true;await act(async()=>{document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal(requests,2,'Returning to the game reacquires the lock');
  await render(false);assert(locks[1].released,'Pause/end/leave release the lock');
  delayed=true;await render(true);await render(false);
  const late=makeLock();await act(async()=>{defer!(late);});
  assert(late.released,'A request resolving after the game stops is immediately released');
} finally {
  await act(()=>root.unmount());
  if(wakeDescriptor)Object.defineProperty(navigator,'wakeLock',wakeDescriptor);else Reflect.deleteProperty(navigator,'wakeLock');
  if(visibilityDescriptor)Object.defineProperty(document,'visibilityState',visibilityDescriptor);else Reflect.deleteProperty(document,'visibilityState');
}
console.log('✅ Screen awake: retain during takeover, release on hide/end, restore and pending-request cleanup');
