// Runs every PLC's diagram rungs against the simulator logic; also checks every label.
const k=require('../core.js');const C=[k.DEF,{gMin:5,gMax:31,yel:3,red:1,gap:2,walk:4,clr:6},{gMin:4,gMax:120,yel:8,red:8,gap:10,walk:30,clr:40}];
function mk(R){const S={AlwaysOn:true},T={},v=n=>{if(/^-?\d+$/.test(n))return+n;const[b,d]=n.split('.');return d?(/Q|DN/.test(d)?!!T[b]?.d:T[b]?.a??0):S[b]??(/Step/.test(b)?0:false)};
 const P=R.map(r=>k.parseRung(r[1]));const ex=(q,p,dt)=>{for(const e of q){if(e.br){p=e.br.map(b=>ex(b,p,dt)).some(Boolean);continue}const[a,b]=e.a;switch(e.op){
 case'XIC':p=p&&v(a);break;case'XIO':p=p&&!v(a);break;case'EQU':p=p&&v(a)===v(b);break;case'GEQ':p=p&&v(a)>=v(b);break;case'LES':p=p&&v(a)<v(b);break;case'GRT':p=p&&v(a)>v(b);break;
 case'OTE':S[a]=p;break;case'MOV':if(p)S[b]=v(a);break;case'RES':if(p)T[a]={a:0};break;case'TON':{const t=T[a]??={a:0};if(p){t.a=Math.min(t.a+dt,+b);t.d=t.a>=+b}else T[a]={a:0};break}default:throw Error(e.op)}}return p};
 return{S,scan(i,dt){Object.assign(S,i);P.forEach(q=>ex(q,true,dt))}}}
const seen=new Map();let bad=0;
for(const p of k.PLCS){let labs=[];const walk=q=>q.forEach(e=>e.br?e.br.forEach(walk):labs.push(k.label(p,e)));k.rungs(p,k.DEF).forEach(r=>walk(k.parseRung(r[1])));
 const t=JSON.stringify(labs);if(/undefined|NaN|null/.test(t)||k.rungs(p,k.DEF).some(r=>!r[0])){bad++;console.log(p.id,'BAD LABEL')}
 const g=labs.find(l=>/>=|GE/.test(l.title)),to=labs.find(l=>/TON|TMR|OUT/.test(l.title));console.log(p.id.padEnd(10),k.fam(p).padEnd(6),JSON.stringify(g),JSON.stringify(to),JSON.stringify(labs.find(l=>/NS_Gap/.test(l.name))));
 const key=JSON.stringify(k.rungs(p,C[0]));if(seen.has(key))continue;seen.set(key,1);
 C.forEach((c,ci)=>{let conf=0,mis=0,diff=0,walks=0;for(let s=0;s<10;s++){const a=mk(k.rungs(p,c)),b=k.makePLC(),A=[],B=[];let la,lb,seed=s*991+7;const r=()=>(seed=seed*16807%2147483647)/2147483647,ev=[];
  for(let t=12;t<380;t+=25+r()*20)ev.push([r()<.5?'EW_Car':r()<.5?'Ped_PB':'NS_Car',t,t+.5+r()*(r()<.3?30:2)]);
  for(let n=0;n<400*50;n++){const t=n/50,i={Start_PB:t<.2||t>311&&t<311.3,Stop_PB:!(s%3==0&&t>301.37&&t<301.6),Ped_PB:false,NS_Car:false,EW_Car:false};ev.forEach(e=>{if(t>=e[1]&&t<e[2])i[e[0]]=true});a.scan(i,20);b.scan(i,c,20);const o=a.S;
   if((o.NS_Green||o.NS_Yellow)+(o.EW_Green||o.EW_Yellow)+(o.Walk||o.PedClear)>1||o.NS_Red==(o.NS_Green||o.NS_Yellow)||o.EW_Red==(o.EW_Green||o.EW_Yellow))conf++;
   const f=x=>k.OUTS.slice(0,7).map(q=>+!!x[q[0]]).join('');if(f(o)!==la)A.push([t,la=f(o)]);if(f(b)!==lb)B.push([t,lb=f(b)])}
  walks+=A.filter(e=>e[1][6]=='1').length;if(A.map(e=>e[1]).join()!==B.map(e=>e[1]).join()){mis++;const j=A.findIndex((e,j)=>e[1]!==B[j]?.[1]);console.log('   first difference',A[j-1],A[j],B[j])}else A.forEach((e,j)=>diff=Math.max(diff,Math.abs(e[0]-B[j][0])))}
  if(conf||mis||!walks)bad++;console.log('   timings',ci,'conflicts',conflictStr(conf),'mismatches',mis+'/10','max diff',diff.toFixed(2),'walks',walks)})}
function conflictStr(x){return x}
console.log(bad?'PROBLEMS '+bad:'ALL OK');
