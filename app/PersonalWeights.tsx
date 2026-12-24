'use client';
import {useEffect, useRef, useState, type CSSProperties, type FormEvent} from 'react';
import {SCORE_LABELS, type ScoreKey, type ScoreWeights} from '../lib/model';
import {AccountChanged, equalWeights, readWeights, saveWeights, type WeightSnapshot} from '../lib/personal-weights-client';

type Fields = Record<ScoreKey,string>;
const keys=Object.keys(SCORE_LABELS) as ScoreKey[];
const fields=(values:ScoreWeights)=>Object.fromEntries(keys.map(key=>[key,String(values[key])])) as Fields;
export default function PersonalWeights({account}:{account:string}) {
 const saveButton=useRef<HTMLButtonElement>(null);
 const [snapshot,setSnapshot]=useState<WeightSnapshot|null>(null), [values,setValues]=useState<Fields|null>(null);
 const [reset,setReset]=useState(false), [busy,setBusy]=useState(false), [status,setStatus]=useState<'loading'|'ready'|'saved'|'failed'|'conflict'|'account'|'unavailable'>('loading');
 const [conflict,setConflict]=useState<WeightSnapshot|null>(null);
 useEffect(()=>{let active=true;setStatus('loading');readWeights(account).then(data=>{if(active){setSnapshot(data);setValues(fields(data.weights));setStatus('ready');}}).catch(error=>{if(active)setStatus(error instanceof AccountChanged?'account':'unavailable');});return()=>{active=false;};},[account]);
 useEffect(()=>{if(reset && snapshot?.custom)saveButton.current?.focus();},[reset,snapshot]);
 async function reload(){setStatus('loading');try{const data=await readWeights(account);setSnapshot(data);setValues(fields(data.weights));setReset(false);setConflict(null);setStatus('ready');}catch(error){setStatus(error instanceof AccountChanged?'account':'unavailable');}}
 const invalid=values && keys.find(key=>!/^\d+$/.test(values[key]) || Number(values[key])>100);
 const zero=values && keys.every(key=>Number(values[key])===0);
 const numbers=values && Object.fromEntries(keys.map(key=>[key,Number(values[key])])) as ScoreWeights|null;
 const dirty=!!(snapshot && numbers && (reset ? snapshot.custom : !equalWeights(numbers,snapshot.weights)));
 function edit(key:ScoreKey,value:string){setValues(old=>old?{...old,[key]:value}:old);setReset(false);if(status==='saved'||status==='failed')setStatus('ready');}
 async function submit(event:FormEvent){event.preventDefault();if(!snapshot||!numbers||invalid||zero||(!dirty&&status!=='conflict')||busy||status==='account')return;setBusy(true);const result=await saveWeights(account,status==='conflict'&&conflict?conflict:snapshot,reset?null:numbers);setBusy(false);if(result.kind==='saved'){setSnapshot(result.snapshot);setValues(fields(result.snapshot.weights));setReset(false);setStatus('saved');}else if(result.kind==='conflict'){setConflict(result.snapshot);setStatus('conflict');}else setStatus(result.kind);}
 return <section id="custom-weights" aria-labelledby="weights-title" aria-describedby="weights-help">
 <h2 id="weights-title">Custom weights</h2><p id="weights-help">Set each weight from 0 to 100. Higher weights count more toward your overall fit. Zero leaves a factor out.</p>
 {status==='loading'&&<p role="status">Loading weights…</p>}
 {status==='unavailable'&&<><p className="account-error" role="alert">Couldn’t load your weights.</p><button type="button" onClick={reload}>Try again</button></>}
 {status==='account'&&<p className="account-error" role="alert">Your account changed. Reload this page to continue.</p>}
 {values&&snapshot&&<form id="weights-form" onSubmit={submit} noValidate>
 <div id="weight-controls">{keys.map(key=><div className="account-weight-control" key={key}>
 <label htmlFor={'weight-slider-'+key}>{SCORE_LABELS[key]}</label>
 <input id={'weight-slider-'+key} className="weight-slider" type="range" min="0" max="100" step="1" value={/^\d+$/.test(values[key])&&Number(values[key])<=100?values[key]:0} disabled={busy||status==='conflict'||status==='account'} style={{'--amount':`${Math.min(100,Number(values[key])||0)}%`} as CSSProperties} onChange={e=>edit(key,e.target.value)}/>
 <input className="weight-exact" type="number" inputMode="numeric" min="0" max="100" step="1" required aria-label={SCORE_LABELS[key]+' exact weight'} aria-invalid={invalid===key||undefined} aria-describedby={invalid===key?'weights-error':undefined} value={values[key]} disabled={busy||status==='conflict'||status==='account'} onChange={e=>edit(key,e.target.value)}/>
 </div>)}</div>
 <div className="weight-actions"><button className="weight-restore" type="button" disabled={busy||reset||status==='conflict'||status==='account'||(!snapshot.custom&&equalWeights(numbers!,snapshot.defaults)&&!invalid)} onClick={()=>{setValues(fields(snapshot.defaults));setReset(true);setStatus('ready');}}>Restore default weights</button>
 <button ref={saveButton} id="save-weights" aria-describedby={status==='failed'?'weights-save-error':undefined} className="account-primary" type="submit" data-reserved-label="Save weights" data-saved={status==='saved'||undefined} disabled={busy||!!invalid||!!zero||(!dirty&&status!=='conflict')||status==='account'}><span>{busy?'Saving…':status==='failed'?'Try again':status==='saved'?'Saved':'Save weights'}</span></button></div>
 {status==='failed'&&<p id="weights-save-error" className="account-error weight-save-error" role="alert">Couldn’t save your weights.</p>}
 {invalid&&<p id="weights-error" className="account-error" role="alert">Enter a whole number from 0 to 100 for {SCORE_LABELS[invalid]}.</p>}{!invalid&&zero&&<p className="account-error" role="alert">Set at least one weight above 0.</p>}
 {status==='failed'&&<p className="account-error" role="alert">Couldn’t save your weights.</p>}
 {status==='conflict'&&<div role="alert"><p className="account-error">Your preferences changed elsewhere. Your edits are still here.</p><button type="button" onClick={()=>{if(conflict){setSnapshot(conflict);setValues(fields(conflict.weights));setReset(false);setConflict(null);setStatus('ready');}}}>Load saved weights</button></div>}
 <p className="weights-status" role="status">{busy?'Saving weights.':status==='saved'?'Weights saved.':''}</p>
 </form>}</section>;
}
