import type { GameEvent, GameStateSnapshot } from '@monopoly/core';
import { DICE_ROLL_DURATION_MS, describeEventNotice, type GameFrame, type RentTransfer } from '@monopoly/protocol';

export interface VisualMovement { id:number; playerId:string; from:number; to:number; steps:number; teleport?:boolean }
export interface PresentationFrame {event:GameEvent;snapshot:GameStateSnapshot;movement?:VisualMovement;rentTransfer?:RentTransfer;rolling?:boolean;notice?:string;durationMs?:number}

/** Rules resolve synchronously; this ordered, cancellable layer presents each result. */
export class EventPresentationQueue {
  private pending:PresentationFrame[]=[];
  private current:PresentationFrame|null=null;
  private remaining=0;
  private movementPending=false;
  private previous:GameStateSnapshot;
  private timer:ReturnType<typeof setInterval>;
  private last=Date.now();
  private disposed=false;
  constructor(initial:GameStateSnapshot,private callbacks:{frame:(frame:PresentationFrame)=>void;busy:(value:boolean)=>void;idle:()=>void;paused:()=>boolean;animateRolls?:boolean}){
    this.previous=initial;
    this.timer=setInterval(()=>{const now=Date.now(),dt=now-this.last;this.last=now;this.advance(dt);},50);
  }
  get busy(){return !!this.current||this.pending.length>0;}
  enqueue(event:GameEvent,snapshot:GameStateSnapshot){
    if(this.disposed)return;
    this.append(event, snapshot);
    this.pump();
  }
  enqueueBatch(frames: readonly GameFrame[]) {
    if (this.disposed || !frames.length) return;
    for (const { event, snapshot } of frames) this.append(event, snapshot);
    this.pump();
  }
  private append(event: GameEvent, snapshot: GameStateSnapshot) {
    if (event.type === 'DICE_ROLLED' && this.callbacks.animateRolls) {
      // The roll event captures the authoritative starting positions before any move.
      const beforeRoll = { ...snapshot, lastRoll: this.previous.lastRoll };
      this.pending.push({ event, snapshot: beforeRoll, rolling: true, durationMs: DICE_ROLL_DURATION_MS });
    }
    const data=event.data??{},playerId=String(data.playerId??event.playerId??snapshot.currentPlayerId);
    const prior=this.previous.players.find(p=>p.id===playerId)?.position??0;
    this.previous = snapshot;
    const notice = describeEventNotice(event, snapshot.players);
    if(event.type==='PLAYER_MOVE'&&Number(data.steps)!==0){
      const movement = {id:event.seq??event.timestamp,playerId,from:Number(data.from??prior),to:Number(data.to),steps:Number(data.steps)};
      if (data.fromDice === true) {
        this.pending.push({ event, snapshot, movement, ...notice });
        return;
      }
      this.pending.push({ event, snapshot, movement });
    }else if(event.type==='SENT_TO_JAIL'&&data.position===10){
      this.pending.push({event,snapshot,movement:{id:event.seq??event.timestamp,playerId,from:prior,to:10,steps:1,teleport:true}});
      return;
    }
    this.pending.push({ event, snapshot, ...notice });
  }
  private pump(){
    if(this.current||this.disposed)return;
    while(this.pending.length){
      const frame=this.pending.shift()!;
      this.current=frame;
      this.remaining=frame.durationMs??0;
      this.movementPending=!!frame.movement;
      this.last=Date.now();
      this.callbacks.busy(true);this.callbacks.frame(frame);
      if(this.movementPending || this.remaining>0)return;
      this.current=null;
    }
    this.callbacks.busy(false);this.callbacks.idle();
  }
  advance(ms:number){
    if(this.disposed||this.callbacks.paused()||this.remaining<=0)return;
    this.remaining=Math.max(0,this.remaining-ms);
    this.finishFrameIfReady();
  }
  completeMovement(id:number){
    if(!this.movementPending||this.current?.movement?.id!==id||this.callbacks.paused())return;
    this.movementPending=false;
    this.finishFrameIfReady();
  }
  private finishFrameIfReady(){
    if(this.remaining>0||this.movementPending)return;
    this.current=null;this.pump();
  }
  dispose(){this.disposed=true;clearInterval(this.timer);this.pending=[];this.current=null;}
}
