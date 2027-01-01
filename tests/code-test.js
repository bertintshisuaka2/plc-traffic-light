// Runs every generated program against the simulator's logic with identical random inputs.
const k=require('../core.js'),rnd=s=>()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0)>>>0)/2**32;
function st(txt){
 txt=txt.replace(/\(\*[\s\S]*?\*\)/g,'').replace(/#(?=[A-Za-z]\w*\b)/g,(m,i,s)=>s[i-1]==='T'?'#':'');
 const at=txt.search(/Tick :=|Run :=/);txt=txt.slice(at).split(/END_FUNCTION_BLOCK|END_PROGRAM/)[0];
 txt=txt.replace(/T#(\d+)ms/g,'$1').replace(/T#(\d+)s/g,(m,a)=>a*1000).replace(/(\w+)\((?:IN := )?([^;]*?), (?:PT := )?(\d+)\);/g,'TON("$1",$2,$3);')
 .replace(/<>/g,'!=').replace(/(?<![:<>!])=/g,'==').replace(/:=/g,'=').replace(/\bAND\b/g,'&&').replace(/\bOR\b/g,'||').replace(/\bNOT\b/g,'!')
 .replace(/CASE (\w+) OF/,'switch($1){').replace(/^(\d):/gm,(m,a)=>(a>0?'break;':'')+`case ${a}:`).replace(/^ELSE\n(?=  StepNo = 0;\nEND_CASE)/m,'break;default:\n').replace(/END_CASE;/,'}')
 .replace(/ELSIF(.*?)THEN/g,'}else if($1){').replace(/END_IF;/g,'}').replace(/\bIF\b(.*?)THEN/g,'if($1){').replace(/\bELSE\b/g,'}else{');
 return txt}
function makeST(txt,names){const js=st(txt),v={};['StepTmr','NS_Gap','EW_Gap','Flash'].forEach(n=>v[n]={ET:0,Q:false});['StepNo','LastStep','StepT','NS_GapT','EW_GapT','FlashT','StepTmr_Cnt','NS_Gap_Cnt','EW_Gap_Cnt','Flash_Cnt'].forEach(n=>v[n]=0);
 const f=new Function('v','TON','with(v){'+js+'}');const px=new Proxy(v,{has:(t,n)=>typeof n==='string'&&n!=='TON'&&n!=='v'});
 return{v,scan(i,clk,dt){k.NAMES.slice(0,5).forEach((n,j)=>v[names[j]]=i[n]);for(const c of['M8012','M1012','Clock_100ms'])v[c]=clk;f(px,(n,i,pt)=>{const t=v[n];t.ET=i?Math.min(t.ET+dt,pt):0;t.Q=!!i&&t.ET>=pt})},
 out:()=>k.NAMES.slice(5).map((n,j)=>!!v[names[5+j]])}}
function makeLD(txt,names,cps,c){const R=txt.trim().split('\n').map(l=>l.replace(/;$/,'')),S={},T={},num=x=>/^-?\d+$/.test(x)?+x:/\.ACC$/.test(x)?(T[x.slice(0,-4)]?.a??0)/1000*cps:S[x]??0,bit=x=>/[.\/]DN$/.test(x)?!!T[x.slice(0,-3)]?.d:!!S[x];
 const P=k.PLCS.find(p=>p.id==(cps==1000?'logix':'slc')),pr=n=>({StepTmr:k.limit(c)*1000,NS_Gap:c.gap*1000,EW_Gap:c.gap*1000,Flash:1000})[cps==1000?n:Object.keys(k.SLC).find(q=>k.SLC[q]==n)];
 const parse=(s,i)=>{const q=[];while(i<s.length&&!',]'.includes(s[i])){if(s[i]=='['){const b=[];i++;for(;;){const[x,j]=parse(s,i);b.push(x);i=j+1;if(s[j]==']')break}q.push(b)}else{const m=/^(\w+)\(([^)]*)\)/.exec(s.slice(i));if(!m)throw Error('parse '+s.slice(i));q.push([m[1],...m[2].split(',')].join('\0'));i+=m[0].length}}return[q,i]};
 const prog=R.map(r=>parse(r,0)[0]);
 const ex=(q,p,dt)=>{for(const e of q){if(Array.isArray(e)){p=e.map(b=>ex(b,p,dt)).some(Boolean);continue}const[o,a,b]=e.split('\0');
 if(o=='XIC')p=p&&bit(a);else if(o=='XIO')p=p&&!bit(a);else if(o=='EQU')p=p&&num(a)==num(b);else if(o=='GEQ')p=p&&num(a)>=num(b);else if(o=='LES')p=p&&num(a)<num(b);else if(o=='GRT')p=p&&num(a)>num(b);
 else if(o=='OTE')S[a]=p;else if(o=='MOV'){if(p)S[b]=num(a)}else if(o=='RES'){if(p)T[a]={a:0}}else if(o=='TON'){const t=T[a]??={a:0};if(p){t.a=Math.min(t.a+dt,pr(a));t.d=t.a>=pr(a)}else T[a]={a:0}}else throw Error(o)}return p};
 return{scan(i,clk,dt){k.NAMES.slice(0,5).forEach((n,j)=>S[names[j]]=i[n]);prog.forEach(q=>ex(q,true,dt))},out:()=>k.NAMES.slice(5).map((n,j)=>!!S[names[5+j]])}}
function seq(tr){const o=[];let l='';for(const[t,x]of tr){if(x!==l){o.push([t,x]);l=x}}return o}
const EDIT=process.argv[3]==='edited';if(EDIT)k.setProgram(k.BASE.map(r=>[...r]));let bad=0;
for(const p of k.PLCS.filter(p=>(process.argv[2]||k.PLCS.map(p=>p.id).join()).split(",").includes(p.id)))for(const[ci,c]of[k.DEF,{gMin:5,gMax:31,yel:3,red:1,gap:2,walk:4,clr:6}].entries()){
 const names=p.id=='slc'?k.NAMES.map(n=>k.SLC[n]):p.id=='m800'?k.NAMES.map(n=>k.M8[n]):k.NAMES,txt=p.code(c);
 const mk=()=>/Ladder/.test(p.lang)?makeLD(txt,names,p.id=='slc'?100:1000,c):makeST(txt,names);
 let conflict=0,worst=0,mism=0,walks=0;
 // independent scripted scenarios: same step order, transition times within tolerance
 for(let s=1;s<=12;s++){const r=rnd(s*77),a=mk(),b=k.makePLC(),A=[],B=[];const ev=[];for(let t=12;t<280;t+=25+r()*20)ev.push([r()<.5?'EW_Car':r()<.5?'Ped_PB':'NS_Car',t,t+.5+r()*(r()<.3?30:2)]);
  for(let n=0;n<300*50;n++){const t=n/50,i={Start_PB:t<.2,Stop_PB:!(s%4==0&&t>203.37&&t<203.67),Ped_PB:false,NS_Car:false,EW_Car:false};ev.forEach(e=>{if(t>=e[1]&&t<e[2])i[e[0]]=true});
   a.scan(i,n%5<3,20);b.scan(i,c,20);const o=a.out(),q=k.NAMES.slice(5).map(x=>b[x]);
   if((o[1]||o[2])+(o[4]||o[5])+(o[6])>1||o[0]==(o[1]||o[2])||o[3]==(o[4]||o[5]))conflict++;
   A.push([t,o.slice(0,7).map(Number).join('')]);B.push([t,q.slice(0,7).map(Number).join('')])}
  const x=seq(A),y=seq(B);walks+=x.filter(e=>e[1][6]=='1').length;
  if(x.map(e=>e[1]).join()!==y.map(e=>e[1]).join())mism++;else x.forEach((e,j)=>worst=Math.max(worst,Math.abs(e[0]-y[j][0])))}
 if(conflict||mism||!walks)bad++;console.log(p.id,ci,'conflicts',conflict,'sequence mismatches',mism+'/12','max time diff',worst.toFixed(2),'walks',walks)}
console.log(bad?'PROBLEMS '+bad:'ALL MATCH')
