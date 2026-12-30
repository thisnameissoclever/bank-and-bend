import {publicSpot,publicResearch,publicVisitorAvailability,publicVisitorSpot} from './public-research';
import {seasonAssessment,pacificDate} from '@bank-and-bend/core/seasonality';
import {SCORE_DEFINITIONS} from '@bank-and-bend/core/score-definitions';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {getDatabase} from './database';
import {readPublishedSnapshot} from './research-snapshot';
import type {ResearchSnapshot} from './research-snapshot';
import {Spot,ScoreWeights,WEIGHTS,WEIGHTS_REVISION,SCORE_LABELS,estimatedDriveMinutes,scoresFor,overall,fitAssessment,SCORE_GUIDE,availabilityFor,navigationFor,mapsArea} from '@bank-and-bend/core/model';
import {CORPUS_DATE} from '@bank-and-bend/core/corpus-date';
export type PublicResearchSnapshot=ResearchSnapshot & {revision:number;digest:string;source_commit:string};
let cached:PublicResearchSnapshot|undefined;

export async function getResearch():Promise<PublicResearchSnapshot>{
 let raw:PublicResearchSnapshot;
 if(process.env.BANK_BEND_PUBLISHED_RESEARCH==='1'||process.env.VERCEL_ENV==='production'||process.env.SUPABASE_DATABASE_URL){
  raw=await readPublishedSnapshot(getDatabase());
 }else{
  const [spotsText,coverageText,accessText]=await Promise.all([
   readFile(join(process.cwd(),'data','spots.json'),'utf8'),
   readFile(join(process.cwd(),'data','coverage-audit.json'),'utf8'),
   readFile(join(process.cwd(),'data','access-audit.json'),'utf8'),
  ]);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(CORPUS_DATE)||Number.isNaN(Date.parse(CORPUS_DATE))||new Date(CORPUS_DATE).toISOString().slice(0,10)!==CORPUS_DATE)throw new Error('Invalid research date.');
  const snapshot={
   spots:JSON.parse(spotsText) as Spot[],
   coverageAudit:JSON.parse(coverageText),
   accessAuditSummary:JSON.parse(accessText),
   checkedAt:CORPUS_DATE,
  };
  raw={...snapshot,revision:0,digest:createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),source_commit:'local'};
 }
 if(cached&&cached.digest===raw.digest&&cached.revision===raw.revision&&cached.source_commit===raw.source_commit)return cached;
 return cached={...raw,spots:raw.spots.map(publicSpot)};
}
export function corpus(snapshot:PublicResearchSnapshot,weights:ScoreWeights=WEIGHTS){const {spots,coverageAudit,accessAuditSummary,checkedAt}=snapshot;return {schemaVersion:15,coverageAudit:publicResearch({...coverageAudit,scope:"Washington and Oregon bank-fishing access inventory.",limitations:"Coverage is regional and incomplete. Recheck individual access and seasonal conditions before a trip."}),accessAuditSummary:publicResearch(accessAuditSummary),title:'Bank & Bend fishing research',checkedAt,scoresAsOf:pacificDate(),origin:null,driveMethod:'Road estimates use the current visitor location in browser memory, without live traffic. No travel origin or personal drive estimates are included in this export.',scoreMethod:{description:'Personal fit combines current keeper prospects, visual privacy and room, usable bank, casting, water, scenery and access. Current-season prospects are the only fishing-prospects score, combining meal-size fish opportunity with present timing. They follow the Pacific month and expiring dated evidence. Research confidence starts at zero importance. Unknowns are excluded from the weighted mean. Physical separation and manageable-water limits retain their existing caps. Badges round to 0.1; sorting uses unrounded fit. The owner sets independent importance values from 0 to 100. Saved values for remaining factors are preserved. Drive time is filterable and sortable.',guide:SCORE_GUIDE,reviewedAt:'2026-11-01',weightsRevision:WEIGHTS_REVISION,weights,labels:SCORE_LABELS,definitions:SCORE_DEFINITIONS},updatePolicy:['Every listed access needs visual inspection and a supported fishing/shore-entry pin wherever attainable, plus legal parking coordinates where possible. Partial visibility is distinct from no inspection. Show a concrete reason for each missing pin and inactive status; pursue available imagery, ground views and manager evidence.','Privacy primarily concerns being seen at the fishing position. Reconsider screening, observer sightlines and visitor use; physical separation is secondary. Keep noise separate and preserve the physical-space judgment used by existing caps.','Navigation requires an individual legal-access audit supporting the parking, continuous land route and usable bank. An unresolved audit makes a location inactive; coordinate directions stay disabled until the evidence is corrected. Never treat a launch point or waterbody center as a standing position.','Reconcile named parks, lakes, river accesses and boat launches against the coverage ledger in every travel direction. Recheck prior exclusions and look for additional sources.','Recheck access, rules, advisories and dated fishing evidence.','Reconsider each old inference; prior reasoning is not evidence.','Use reasonable judgment and useful inference. Keep research confidence separate from fishing quality; missing fresh reports are not evidence of poor catches.','Search at least one new relevant source or source class each refresh; record the outcome.','Keep source URLs, checked dates, visual inspection methods and failed research paths.','Never overwrite personal visits, ratings or notes during a corpus update.','Retain stable spot IDs and update research log.'],spots:spots.map(s=>({...publicVisitorSpot(s),availability:publicVisitorAvailability(availabilityFor(s)),estimatedDriveMinutes:estimatedDriveMinutes(s),navigation:{parking:navigationFor(s,'parking'),fishing:navigationFor(s,'fishing'),generalArea:mapsArea(s)},scores:scoresFor(s),seasonAssessment:seasonAssessment(s),overallScore:overall(s,weights),unroundedFit:fitAssessment(s,weights).value}))}}
