// Self-play trainer for the Medium bot weights. Run: npm run train:bot -- [iterations] [gamesPerIteration]
// Starts from DEFAULT_WEIGHTS in server/bot.ts, plays against the greedy baseline, and prints tuned weights to paste back.
import { addBotToRoom, createRoom, forfeitTurnLoseLife, playCard, startGame, startNextRound } from '../server/gameEngine.ts';
import { chooseGreedyCard, chooseSmartCard, DEFAULT_WEIGHTS, type SmartWeights } from '../server/bot.ts';
function rng(seed:number){let a=seed>>>0;return()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
type P=(room:any,id:string)=>string|null;
function game(players:P[],seed:number){const room=createRoom('B','S0','p0','t',rng(seed));for(let i=1;i<players.length;i++)addBotToRoom(room,'p0','medium');const pol=new Map(room.players.map((p,i)=>[p.id,players[i]]));startGame(room,'p0');
for(let g=0;g<20000&&room.phase!=='game_over';g++){if(room.phase==='round_over'){startNextRound(room,'p0');continue;}const id=room.currentTurnPlayerId!;const c=pol.get(id)!(room,id);if(c)playCard(room,id,c);else forfeitTurnLoseLife(room,id);}
return room.players.findIndex(p=>p.id===room.winnerId);}
const L:P=(r,id)=>chooseGreedyCard(r,id);
// Fitness: advantage over fair share, averaged over 2-, 4- and 6-seat tables.
function fitness(w:SmartWeights,seeds:number[]){const A:P=(r,id)=>chooseSmartCard(r,id,0,w);let score=0;
 seeds.forEach((sd,g)=>{const seats=[2,4,6][g%3];const pos=Math.floor(g/3)%seats;const ps=Array.from({length:seats},(_,i)=>i===pos?A:L);score+=(game(ps,sd)===pos?1:0)-1/seats;});return score/seeds.length;}
const R=rng(42);const keys=Object.keys(DEFAULT_WEIGHTS) as (keyof SmartWeights)[];
let best={...DEFAULT_WEIGHTS};const iters=+process.argv[2]||150;const G=+process.argv[3]||450;
for(let it=0;it<iters;it++){
 const seeds=Array.from({length:G},(_,i)=>100000+it*G+i);
 const cand={...best};const n=1+Math.floor(R()*3);
 for(let j=0;j<n;j++){const k=keys[Math.floor(R()*keys.length)];const v=cand[k];cand[k]=Math.max(0,+(v*(0.6+R()*0.8)+(R()-0.5)*0.6).toFixed(3));}
 const fb=fitness(best,seeds),fc=fitness(cand,seeds);
 if(fc>fb){best=cand;console.log(`it ${it}: accepted ${fc.toFixed(3)} > ${fb.toFixed(3)}`);}
}
const val=Array.from({length:3000},(_,i)=>900000+i);
console.log('validation default',fitness(DEFAULT_WEIGHTS,val).toFixed(3),'tuned',fitness(best,val).toFixed(3));
console.log(JSON.stringify(best));
