import fs from 'node:fs';
// Score the Scout and the Reader on 30 ads and 40 papers written by someone who had not seen the code.
import { readAd } from '../src/scout.js';
import { readDocument } from '../src/reader.js';
const S=JSON.parse(fs.readFileSync(new URL('./blind.json', import.meta.url)));const eq=(a,b)=>JSON.stringify(Array.isArray(a)?[...a].sort():a)===JSON.stringify(b);
const c={};const add=(k,f)=>{c[k]??={right:0,wrong:0,missed:0,extra:0};c[k][f]++};let perfect=0;
for(const a of S.ads){const r=readAd(a.text);const got=Object.fromEntries((r.rules||[]).map(x=>[x.kind,x.kind==='requiredDocs'?x.value.filter(v=>v!=='photo'):x.value]));let ok=true;
 for(const k of ['deadline','maxMonthlyIncome','minMatricPercent','minInterPercent','minDegreePercent','maxAge','domicile','requiredDocs']){const e=a.expect[k],g=got[k];
  if(e===undefined&&g===undefined)continue; if(e===undefined){add(k,'extra');ok=false}else if(g===undefined){add(k,'missed');ok=false}else if(eq(g,e))add(k,'right');else{add(k,'wrong');ok=false}} perfect+=ok}
console.log('ads perfect',perfect,'/',S.ads.length);console.table(c);const t=Object.values(c).reduce((s,x)=>{for(const k in x)s[k]=(s[k]||0)+x[k];return s},{});console.log(t);
const d={};let pp=0;const n=s=>String(s).toLowerCase().replace(/[^a-z ]/g,'').trim();
for(const p of S.papers){const r=readDocument(p.text);const f=r.fields||{};let ok=true;const chk=(k,g)=>{if(!(k in p.expect)){if(g!==undefined&&k!=='name'&&k!=='fatherName'){(d[k]??={right:0,wrong:0,missed:0,extra:0}).extra++;ok=false}return}d[k]??={right:0,wrong:0,missed:0,extra:0};const e=p.expect[k];const good=typeof e==='number'?Math.abs(e-g)<0.02||Math.round(g)===e:k==='name'||k==='fatherName'?n(g??'')===n(e):g===e;if(g===undefined)d[k].missed++;else if(good)d[k].right++;else d[k].wrong++;if(!good)ok=false};
 chk('type',r.type);chk('name',f.name?.value);chk('fatherName',f.fatherName?.value);chk('dob',f.dob?.value);chk('percent',f.marks?.value?.percent);chk('province',f.province?.value);chk('monthlyIncome',f.income?.value);pp+=ok}
console.log('papers perfect',pp,'/',S.papers.length);console.table(d);
