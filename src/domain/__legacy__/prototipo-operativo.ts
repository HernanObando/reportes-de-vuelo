/* eslint-disable */
// @ts-nocheck
/**
 * REFERENCIA PARA PRUEBAS DE PARIDAD (Fase 2.2). No es código de la aplicación.
 *
 * Funciones copiadas LITERALMENTE de docs/legacy/reportes_vuelo.html (el archivo legado
 * solo se leyó; no se modificó). Cada bloque indica sus líneas de origen. Generado por un
 * script que comprueba el inicio de cada bloque y que cada línea copiada es idéntica.
 *
 * Lo único añadido es la función envolvente. El prototipo usa el estado global `state` y,
 * en algunas funciones, el DOM y E/S. Aquí se reciben como parámetros para aislarlas sin
 * cambiar su código:
 *   - state: el estado del prototipo (D.crew, D.users, D.schedule, D.flights, D.hdia,
 *     D.aircraft, ym, hb).
 *   - entorno.$: simula document.querySelector (devuelve { value }).
 *   - entorno.askp: simula el diálogo de confirmación.
 *   - entorno.put: simula el guardado en la base (escribe en state.D).
 *   - entorno.toast: simula el aviso en pantalla.
 * Excluido de Prettier, ESLint, TypeScript y la cobertura.
 */
export function crearPrototipoOperativo(state, entorno) {
  const { $, askp, put, toast } = entorno
  // --- líneas 91-91: hmIn: horas "H:MM" o enteras → horas decimales
const hmIn=t=>{t=String(t||"").trim().replace(",",".");if(t==="")return 0;let q=/^(\d+):([0-5]?\d)$/.exec(t);if(q)return (+q[1]*60+ +q[2])/60;return /^\d+$/.test(t)?+t:null};
  // --- líneas 114-114: flights: vuelos del estado
const flights=()=>Object.entries(state.D.flights).map(([id,f])=>({id,...f}));
  // --- líneas 115-115: acHours: horas totales de la aeronave
function acHours(mat){const a=Object.values(state.D.aircraft).find(x=>x.matricula===mat);const sum=flights().filter(f=>f.avion===mat).reduce((s,f)=>s+f.vuelo,0);return{a,tot:(a?a.horasIni*60:0)+sum}}
  // --- líneas 156-156: hoyB: fecha de hoy en Bogotá (lee el reloj)
const hoyB=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Bogota"});
  // --- líneas 157-157: addM: suma de meses con ajuste a fin de mes
const addM=(d,k)=>{if(!d)return "";const[y,m,dd]=d.split("-").map(Number),t=new Date(Date.UTC(y,m-1+k,1)),n2=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate();t.setUTCDate(Math.min(dd,n2));return t.toISOString().slice(0,10)};
  // --- líneas 161-161: RV: vencimiento de chequeos, simulador y otros cursos
const RV={chq:r=>r.vig&&r.fecha?addM(r.fecha,+r.vig):"",sim:r=>r.fecha?addM(r.fecha,6):"",otros:r=>+r.vig>0&&r.fecha?addM(r.fecha,+r.vig):"",tierra:()=>"",lics:()=>""};
  // --- líneas 163-163: medVenc: vencimiento del certificado médico
const medVenc=m=>m&&m.vig&&m.exp?addM(m.exp,+m.vig):(m&&m.venc)||"";
  // --- líneas 164-164: cwSt: estado de un vencimiento
function cwSt(v,mode){if(!v)return null;const h=hoyB();if(v<h)return{c:"rj",t:"vencido"};if(mode!=="otros"&&v<=addM(h,1))return{c:"rj",t:"vence en 1 mes o menos"};if(v<=addM(h,2))return{c:"am",t:"vence en 2 meses o menos"};return{c:"ok",t:""}}
  // --- líneas 191-193: cwItems: ítems con vencimiento de un tripulante
function cwItems(c){const o=[],add=(label,v,mode)=>{if(v)o.push({n:c.nombre,cargo:c.cargo,label,v,mode,st:cwSt(v,mode)})};add("Certificado médico",medVenc(c.med));
 (c.chq||[]).forEach(r=>add("Chequeo de vuelo "+[r.ac,r.pos].filter(Boolean).join(" "),RV.chq(r)));(c.sim||[]).forEach(r=>add("Simulador "+(r.equipo||""),RV.sim(r)));
 [["crm","CRM"],["dit","Ditching"],["evac","Evacuación"],["mp","Mercancías peligrosas"]].forEach(([k,l])=>add("Curso "+l,c[k]?addM(c[k],24):""));(c.otros||[]).forEach(r=>add("Curso "+(r.curso||"otro"),RV.otros(r),"otros"));return o}
  // --- líneas 271-271: nm: nombre de un tripulante
const nm=id=>state.D.crew[id]?.nombre||state.D.users[id]?.nombre||id||"—";
  // --- líneas 329-329: EST: estados de programación
const EST={"VUELO":["V","#2f7d4f"],"RESERVA":["R","#c78a1b"],"LIBRE":["L","#2f6fb5"],"SIMULADOR":["S","#7a4fb0"],"ESCUELA DE TIERRA":["E","#a05a2c"],"BLANCO":["B","#8a97a8"],"VACACIONES":["VC","#d0457a"],"OPERACIONES":["O","#3d8c8c"]};
  // --- líneas 330-330: fh: vuelos + horas importadas
const fh=()=>{const F=flights(),has=new Set();F.forEach(f=>[f.piloto,f.copiloto].forEach(p=>p&&has.add(f.fecha.slice(0,7)+"|"+p)));return[...F.map(f=>({...f,vuelo:state.hb==="vuelo"?f.vuelo:f.total})),...Object.values(state.D.hdia).filter(d=>!has.has(d.ym+"|"+d.piloto)).flatMap(d=>d.min.map((m,i)=>m?{id:d.ym+d.piloto+i,fecha:d.ym+"-"+String(i+1).padStart(2,"0"),piloto:d.piloto,copiloto:"",avion:"Excel",origen:"",destino:"",total:m,vuelo:m,x:1}:null).filter(Boolean))]};
  // --- líneas 331-331: ENM y pils: pilotos y copilotos
const ENM=Object.keys(EST),pils=()=>Object.values(state.D.crew).filter(c=>c.cargo==="Piloto"||c.cargo==="Copiloto").map(c=>({...c,usuario:c.id}));EST[""]=["","#8a97a8"];
  // --- líneas 332-332: dim: días del mes
const dim=ym=>new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();
  // --- líneas 334-334: getS: programación programada normalizada
const getS=pid=>{const a=state.D.schedule[state.ym+"_"+pid]?.dias||[];return Array.from({length:dim(state.ym)},(_,i)=>a[i]==="VUELO/ESCUELA"?"VUELO":(a[i]===undefined||a[i]===""?"":(EST[a[i]]?a[i]:"BLANCO")))};
  // --- líneas 335-336: restCheck: regla de descanso
function restCheck(a){const b=[];let c=0;a.forEach(x=>{if(x==="LIBRE")c++;else{if(c)b.push(c);c=0}});if(c)b.push(c);const t=b.reduce((s,x)=>s+x,0);let ok=false;
 b.forEach((h,i)=>{if(h>=3&&Math.floor((h-3)/2)+b.reduce((s,x,j)=>j===i?s:s+Math.floor(x/2),0)>=3)ok=true});return{total:t,blocks:b,ok:ok&&t>=9}}
  // --- líneas 337-340: ckey, getCe, fDias, getC: programación cumplida
const ckey=pid=>"C_"+state.ym+"_"+pid;
const getCe=pid=>{const a=state.D.schedule[ckey(pid)]?.dias||[];return Array.from({length:dim(state.ym)},(_,i)=>a[i]||"")};
const fDias=pid=>{const o={};fh().filter(f=>f.fecha.startsWith(state.ym)&&(f.piloto===pid||f.copiloto===pid)).forEach(f=>o[+f.fecha.slice(8)-1]=1);return o};
const getC=pid=>{const e=getCe(pid),pl=getS(pid),fd=fDias(pid);return pl.map((x,i)=>e[i]||(fd[i]?"VUELO":x))};
  // --- líneas 344-344: ASG y MAXC: asignaciones y máximo consecutivo
const ASG=["VUELO","VUELO/ESCUELA","ESCUELA DE TIERRA","SIMULADOR","RESERVA"],MAXC=5;
  // --- líneas 345-345: maxRun: máximo de asignaciones consecutivas
function maxRun(a){let m=0,c=0;a.forEach(x=>{if(ASG.includes(x)){c++;if(c>m)m=c}else c=0});return m}
  // --- líneas 346-350: candProg: candidatos de programación
function candProg(n){const C=[],W=n-9,R=[[3,2,2,2],[2,3,2,2],[2,2,3,2],[2,2,2,3]];
 for(const r of R)for(let w0=1;w0<=MAXC;w0++){const rest=W-w0;if(rest<0||rest>4*MAXC)continue;const b=Math.floor(rest/4),x=rest%4;
  for(let k=0;k<4;k++){const w=[w0];for(let q=0;q<4;q++)w.push(b+((q+k)%4<x?1:0));if(w.some(v=>v>MAXC))continue;
   const a=[];for(let q=0;q<5;q++){for(let d=0;d<w[q];d++)a.push("VUELO");if(q<4)for(let d=0;d<r[q];d++)a.push("LIBRE")}C.push(a)}}
 return C}
  // --- líneas 351-359: autoProg: propuesta automática
async function autoProg(){if(!pils().length)return toast("Agregue pilotos primero.");if(!await askp("Se reemplazará la programación del mes (se conservan las VACACIONES). Máximo "+MAXC+" asignaciones consecutivas (vuelo, escuela de tierra, simulador, reserva). ¿Continuar?"))return;
 const n=dim(state.ym),P=pils(),C=candProg(n);let bad=0;
 for(let i=0;i<P.length;i++){const old=getS(P[i].usuario);
  const ev=c=>{const a=c.slice();old.forEach((x,d)=>{if(x==="VACACIONES")a[d]="VACACIONES"});const ok=restCheck(a).ok&&maxRun(a)<=MAXC;return{a,ok}};
  const E=C.map(ev),V=E.filter(e=>e.ok);let a;
  if(V.length)a=V[(i*13+3)%V.length].a;else{bad++;a=(E[(i*13+3)%E.length]||{a:Array(n).fill("BLANCO")}).a}
  for(let d=0;d<n;d++)if(a[d]==="VUELO"&&(d+i)%7===3)a[d]="RESERVA";
  await put("schedule",state.ym+"_"+P[i].usuario,{ym:state.ym,piloto:P[i].usuario,dias:a})}
 if(bad)toast("Propuesta generada; "+bad+" piloto(s) no cumplen todas las reglas por sus vacaciones. Revise y ajuste.")}
  // --- líneas 409-409: MESES: nombres de los meses
const MESES=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  // --- líneas 429-429: DENS: densidades
const DENS={"Jet A1":6.7,AVGAS:6};
  // --- líneas 430-430: num: lectura de números
const num=v=>{v=String(v||"").trim().replace(",",".");if(v==="")return null;const n=+v;return isFinite(n)&&n>=0?n:NaN};
  // --- líneas 432-432: cbNorm: formato antiguo de combustible
const cbNorm=c=>!c?null:typeof c.t==="number"?{tipo:c.tipo,t:null,a:{v:c.t,u:c.u},r:{v:c.r,u:c.u}}:c;
  // --- líneas 433-433: cbCalc: cálculo de combustible
function cbCalc(c0){const c=cbNorm(c0),d=DENS[c&&c.tipo];if(!d||!c.a||!c.r)return null;const L=x=>x?(x.u==="gal"?x.v*d:x.v):null,t=L(c.t),a=L(c.a),r=L(c.r);return{tLb:t,aLb:a,rLb:r,cLb:a-r,tGal:t==null?null:t/d,aGal:a/d,rGal:r/d,cGal:(a-r)/d,pLb:t==null?null:a-t}}
  // --- líneas 436-436: cbRd: lectura del formulario de combustible
function cbRd(p){const g=id=>{const v=num($("#"+p+id).value);return v===null?null:{v,u:$("#"+p+id+"u").value}};return{tp:$("#"+p+"fb").value,t:g("ft"),a:g("fa"),r:g("fr")}}
  // --- líneas 441-445: cbRead: validación del combustible
function cbRead(p){const{tp,t,a,r}=cbRd(p);if(!tp&&!t&&!a&&!r)return{cb:null};
 if(!tp)return{err:"Combustible: seleccione el tipo (Jet A1 o AVGAS)."};
 if(!a||!r||[t,a,r].some(x=>x&&isNaN(x.v)))return{err:"Combustible: ingrese el total en la aeronave y el remanente (números positivos)."};
 const c=cbCalc({tipo:tp,t,a,r});if(c.rLb>c.aLb+1e-9)return{err:"El remanente no puede superar el total en la aeronave."};
 if(c.tLb!=null&&c.tLb>c.aLb+1e-9)return{err:"Lo tanqueado no puede superar el total en la aeronave."};return{cb:{tipo:tp,t,a,r}}}
  // --- líneas 448-451: fuelMes: combustible tanqueado del mes por aeronave
function fuelMes(ym){const o={};Object.values(state.D.aircraft).forEach(a=>o[a.matricula]={mat:a.matricula,modelo:a.modelo||"",n:0,lb:0,gal:0});let sin=0;
 flights().filter(f=>!f.x&&f.fecha.startsWith(ym)).forEach(f=>{const c=cbNorm(f.cb);if(!c||!c.t||!(c.t.v>0))return;const d=DENS[c.tipo];let lb;if(c.t.u==="gal"){if(!d){sin++;return}lb=c.t.v*d}else lb=c.t.v;
  const z=o[f.avion]=o[f.avion]||{mat:f.avion,modelo:"",n:0,lb:0,gal:0};z.n++;z.lb+=lb;z.gal+=d?lb/d:0});
 const rows=Object.values(o).sort((a,b)=>a.mat.localeCompare(b.mat));return{rows,sin,tot:rows.reduce((t,r)=>({n:t.n+r.n,lb:t.lb+r.lb,gal:t.gal+r.gal}),{n:0,lb:0,gal:0})}}
  // --- líneas 555-555: cumRaw: programación cumplida para reportes
const cumRaw=(ym,pid)=>{const n=dim(ym),pl=state.D.schedule[ym+"_"+pid]?.dias||[],e=state.D.schedule["C_"+ym+"_"+pid]?.dias||[],fd={};fh().filter(f=>f.fecha.startsWith(ym)&&(f.piloto===pid||f.copiloto===pid)).forEach(f=>fd[+f.fecha.slice(8)-1]=1);return Array.from({length:n},(_,i)=>e[i]||(fd[i]?"VUELO":(pl[i]||"")))};
  // --- líneas 575-578: syncProg: vuelo registrado → VUELO en la programación
async function syncProg(fecha,pi,co){const ym=fecha.slice(0,7),n=dim(ym),d=+fecha.slice(8),av=[],ok=[];
 for(const pid of[pi,co]){if(!pid)continue;const id=ym+"_"+pid,dias=Array.from({length:n},(_,i)=>state.D.schedule[id]?.dias?.[i]||""),prev=dias[d-1];
  if(prev==="VUELO"||prev==="VUELO/ESCUELA"){ok.push(nm(pid));continue}dias[d-1]="VUELO";await put("schedule",id,{ym,piloto:pid,dias});ok.push(nm(pid));if(prev==="LIBRE"||prev==="VACACIONES")av.push(nm(pid)+" estaba en "+prev)}
 toast("Programación de "+MESES[+ym.slice(5)-1]+" "+ym.slice(0,4)+": día "+d+" marcado V (VUELO) para "+ok.join(" y ")+"."+(av.length?" Atención: "+av.join("; ")+" ese día.":""))}
  return {
    hmIn, flights, acHours, hoyB, addM, RV, medVenc, cwSt, cwItems, nm, EST, fh, ENM, pils, dim,
    getS, restCheck, ckey, getCe, fDias, getC, ASG, MAXC, maxRun, candProg, autoProg, MESES,
    DENS, num, cbNorm, cbCalc, cbRd, cbRead, fuelMes, cumRaw, syncProg,
  }
}
