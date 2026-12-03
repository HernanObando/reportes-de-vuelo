/* eslint-disable */
// @ts-nocheck
/**
 * REFERENCIA PARA PRUEBAS DE PARIDAD. No es código de la aplicación.
 *
 * Funciones copiadas LITERALMENTE de docs/legacy/reportes_vuelo.html (el archivo
 * legado solo se leyó; no se modificó). Cada bloque indica su línea de origen.
 * Generado por un script que comprueba el inicio de cada línea copiada.
 *
 * Lo único añadido es la función envolvente: el prototipo usa la variable global
 * `state`; aquí se recibe como parámetro para poder aislar las funciones sin
 * cambiar su código. Excluido de Prettier, ESLint, TypeScript y la cobertura.
 */
export function crearPrototipo(state) {
  // --- línea 105: m: hora HH:MM a minutos
const m=t=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t||""))return null;const[a,b]=t.split(":").map(Number);return a*60+b};
  // --- línea 107: diff: diferencia con cruce de medianoche
const diff=(a,b)=>{a=m(a);b=m(b);if(a==null||b==null)return null;let d=b-a;if(d<0)d+=1440;return d};
  // --- línea 108: hm: minutos a H:MM
const hm=x=>x==null?"—":Math.floor(x/60)+":"+String(Math.round(x%60)).padStart(2,"0");
  // --- línea 114: flights: lista de vuelos del estado
const flights=()=>Object.entries(state.D.flights).map(([id,f])=>({id,...f}));
  // --- línea 330: fh: vuelos + horas importadas (base de horas)
const fh=()=>{const F=flights(),has=new Set();F.forEach(f=>[f.piloto,f.copiloto].forEach(p=>p&&has.add(f.fecha.slice(0,7)+"|"+p)));return[...F.map(f=>({...f,vuelo:state.hb==="vuelo"?f.vuelo:f.total})),...Object.values(state.D.hdia).filter(d=>!has.has(d.ym+"|"+d.piloto)).flatMap(d=>d.min.map((m,i)=>m?{id:d.ym+d.piloto+i,fecha:d.ym+"-"+String(i+1).padStart(2,"0"),piloto:d.piloto,copiloto:"",avion:"Excel",origen:"",destino:"",total:m,vuelo:m,x:1}:null).filter(Boolean))]};
  // --- línea 332: dim: días del mes
const dim=ym=>new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();
  // --- línea 360: hrs: minutos por día del mes de un piloto
function hrs(pid){const d=Array(dim(state.ym)).fill(0);fh().filter(f=>f.fecha.startsWith(state.ym)&&(f.piloto===pid||f.copiloto===pid)).forEach(f=>d[+f.fecha.slice(8)-1]+=f.vuelo);return d}
  // --- línea 361: sm: suma de un tramo; hh
const sm=(a,i,j)=>a.slice(i,j).reduce((s,x)=>s+x,0),hh=x=>x?hm(x):"";
  // --- línea 455: hmS: minutos a HH:MM
const hmS=x=>x==null?"":String(Math.floor(x/60)).padStart(2,"0")+":"+String(x%60).padStart(2,"0");
  // --- línea 493: LIMD: límites del nivel de fatiga del Excel
const LIMD={d:540,q:3000,m:5400};
  // --- línea 494: fatiga: nivel de fatiga del Excel
function fatiga(d,n){const sm=(a,i,j)=>a.slice(i,j).reduce((s,x)=>s+x,0),r=Math.max(Math.max(0,...d.slice(0,n))/LIMD.d,sm(d,0,15)/LIMD.q,sm(d,15,n)/LIMD.q,sm(d,0,n)/LIMD.m);return{r,lv:r>=1?"r":r>=.5?"a":"v",t:(r>=1?"ROJO ":r>=.5?"AMBAR ":"VERDE ")+Math.round(r*100)+"%"}}
  // --- línea 612: LIM: límites del panel de horas
const LIM={dia:540,q:3000,mes:5400,tri:16200,anio:60000};
  // --- línea 614: hAgg: registros de horas de un piloto
function hAgg(pid){const o=[];fh().forEach(f=>{if(f.piloto===pid||f.copiloto===pid)o.push({d:f.fecha,m:f.vuelo||0,a:f.avion})});return o}
  // --- línea 615: hCalc (1/4): acumulados por periodo
function hCalc(pid,ref){const A=hAgg(pid),y=ref.slice(0,4),ym=ref.slice(0,7),dd=+ref.slice(8),S=fn=>A.filter(fn).reduce((s,x)=>s+x.m,0),mIdx=x=>(+x.d.slice(0,4))*12+(+x.d.slice(5,7)-1),mi=(+y)*12+(+ref.slice(5,7)-1),dm={};
  // --- línea 616: hCalc (2/4)
 A.filter(x=>x.d.startsWith(ym)).forEach(x=>dm[x.d]=(dm[x.d]||0)+x.m);
  // --- línea 617: hCalc (3/4)
 return{A,dia:S(x=>x.d===ref),q:S(x=>x.d.startsWith(ym)&&(dd<=15?+x.d.slice(8)<=15:+x.d.slice(8)>15)),mes:S(x=>x.d.startsWith(ym)),tri:S(x=>{const k=mIdx(x);return k<=mi&&k>=mi-2}),anio:S(x=>x.d.startsWith(y)),diasSobre:Object.values(dm).filter(v=>v>LIM.dia).length,
  // --- línea 618: hCalc (4/4)
  meses:Array.from({length:12},(_,i)=>S(x=>x.d.startsWith(y+"-"+String(i+1).padStart(2,"0")))),tris:Array.from({length:12},(_,i)=>S(x=>{const k=mIdx(x),b=(+y)*12+i;return k<=b&&k>=b-2}))}}
  // --- línea 619: hPct y hCls: porcentaje y clase del panel (80 %)
const hPct=(v,l)=>v/l*100,hCls=p=>p>=100?"er":p>=80?"wa":"ok";
  return { m, diff, hm, hmS, flights, fh, dim, hrs, sm, LIMD, fatiga, LIM, hAgg, hCalc, hPct, hCls }
}
