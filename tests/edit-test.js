// The ladder the app runs must match the reference logic, survive a save/load round trip, and turn into valid code after edits.
const k=require('../core.js');let bad=0;const ok=(n,v)=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n)};
ok('round trip',k.BASE.every(r=>k.serial(k.parseRung(r[1]))===r[1]));
let diff=0,changes=0;
for(const c of[k.DEF,{gMin:5,gMax:31,yel:3,red:1,gap:2,walk:4,clr:6}])for(let s=1;s<=10;s++){let x=s*7919;const r=()=>(x=x*16807%2147483647)/2147483647,ev=[];for(let t=12;t<390;t+=22+r()*20)ev.push([['NS_Car','EW_Car','Ped_PB'][r()*3|0],t,t+.5+r()*(r()<.3?30:2)]);
 const a=k.makeLadderPLC(c),b=k.makePLC();let l='';for(let n=0;n<8000;n++){const t=n/20,i={Start_PB:t<.2||t>311&&t<311.2,Stop_PB:!(s%2&&t>303.37&&t<303.6),Ped_PB:false,NS_Car:false,EW_Car:false};ev.forEach(e=>{if(t>=e[1]&&t<e[2])i[e[0]]=true});a.scan(i,c,50);b.scan(i,c,50);const f=q=>k.OUTS.map(o=>+!!q[o[0]]).join('');if(f(a).slice(0,7)!==f(b).slice(0,7)||a.StepNo!==b.StepNo)diff++;if(f(a)!==l){l=f(a);changes++}}}
ok(`app ladder = reference logic (${changes} output changes, ${diff} differences)`,!diff&&changes>500);
// an edit: a spare bit and spare timer, Walk held by an extra contact
k.setProgram([...k.BASE,['Night mode','XIC(EW_Car)TON(SpareTmr1,1500)'],["Extra (it's new)",'[XIC(SpareTmr1.Q),XIC(Spare1)]XIC(Run)OTE(Spare1)']]);
for(const p of k.PLCS){const t=p.code(k.DEF),h=p.how(k.DEF).join(' ');ok('edited code '+p.id,!/undefined|NaN|@/.test(t+h)&&(p.id==='slc'?/B3:0\/4/:/Spare1/).test(t)&&(p.id==='slc'?/T4:4/:/SpareTmr1/).test(t))}
console.log(bad?'PROBLEMS '+bad:'ALL OK');
