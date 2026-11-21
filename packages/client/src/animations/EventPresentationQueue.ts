import type { GameEvent, GameStateSnapshot } from '@monopoly/core';
import { formatPopupEvent, getPopupDuration } from '../utils/actionLog.js';

export interface VisualMovement { id:number; playerId:string; from:number; to:number; steps:number; teleport?:boolean }
export interface PresentationFrame {event:GameEvent;snapshot:GameStateSnapshot;movement?:VisualMovement;notice?:boolean;durationMs?:number}
const notices=new Set(['CARD_DRAWN','RENT_PAID','TAX_PAID','HOUSE_BUILT','HOUSE_SOLD','PROPERTY_BOUGHT','PROPERTY_PASSED','PROPERTY_MORTGAGED','PROPERTY_UNMORTGAGED','FREE_PARKING_COLLECTED','PASS_GO','OUT_OF_JAIL','AUCTION_CONCLUDED','TRADE_ACCEPTED','TRADE_REJECTED','BANKRUPT']);

/** Rules resolve synchronously; this ordered, cancellable layer presents each result. */
export class EventPresentationQueue {
  private pending:PresentationFrame[]=[];
  private current:PresentationFrame|null=null;
  private remaining=0;
  private previous:GameStateSnapshot;
  private timer:ReturnType<typeof setInterval>;
  private last=Date.now();
  private disposed=false;
  constructor(initial:GameStateSnapshot,private callbacks:{frame:(frame:PresentationFrame)=>void;busy:(value:boolean)=>void;idle:()=>void;paused:()=>boolean}){
    this.previous=initial;
    this.timer=setInterval(()=>{const now=Date.now(),dt=now-this.last;this.last=now;this.advance(dt);},50);
  }
  get busy(){return !!this.current||this.pending.length>0;}
  enqueue(event:GameEvent,snapshot:GameStateSnapshot){
    if(this.disposed)return;
    const data=event.data??{},playerId=String(data.playerId??event.playerId??snapshot.currentPlayerId);
    const prior=this.previous.players.find(p=>p.id===playerId)?.position??0;
    if(event.type==='PLAYER_MOVE'&&Number(data.steps)!==0){
      this.pending.push({event,snapshot,movement:{id:event.seq??event.timestamp,playerId,from:Number(data.from??prior),to:Number(data.to),steps:Number(data.steps)}});
    }else if(event.type==='SENT_TO_JAIL'&&data.position===10){
      const beforeTeleport={...snapshot,players:snapshot.players.map(p=>p.id===playerId?{...p,position:prior}:p)};
      this.pending.push({event,snapshot:beforeTeleport,notice:true});
      this.pending.push({event,snapshot,movement:{id:event.seq??event.timestamp,playerId,from:prior,to:10,steps:1,teleport:true}});
    }else this.pending.push({event,snapshot,notice:event.type==='DICE_ROLLED' ? Boolean((data.roll as {isDoubles?:boolean})?.isDoubles) : notices.has(event.type)});
    this.previous=snapshot;
    this.pump();
  }
  private pump(){
    if(this.current||this.disposed)return;
    while(this.pending.length){
      const frame=this.pending.shift()!;
      if(frame.notice)frame.durationMs=getPopupDuration(formatPopupEvent(frame.event,frame.snapshot.players),frame.snapshot.players);
      this.current=frame;this.callbacks.busy(true);this.callbacks.frame(frame);
      if(frame.movement)return;
      if(frame.notice){this.remaining=frame.durationMs!;this.last=Date.now();return;}
      this.current=null;
    }
    this.callbacks.busy(false);this.callbacks.idle();
  }
  advance(ms:number){
    if(this.disposed||this.callbacks.paused()||!this.current?.notice)return;
    this.remaining-=ms;
    if(this.remaining<=0){this.current=null;this.pump();}
  }
  completeMovement(id:number){
    if(this.current?.movement?.id!==id||this.callbacks.paused())return;
    this.current=null;this.pump();
  }
  dispose(){this.disposed=true;clearInterval(this.timer);this.pending=[];this.current=null;}
}
