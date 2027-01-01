import {SCORE_LABELS} from './model.ts';
import {validAdvisoryEnd,validCalendarAnchor,validMonthDay,validOffsetTimestamp,validSeasonDate} from './seasonality.ts';

const object = (v:unknown):v is Record<string,unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const strings = (v:unknown):boolean => Array.isArray(v) && v.every(x => typeof x === 'string');
const fields = (v:Record<string,unknown>, keys:readonly string[], type:string):boolean => keys.every(k => typeof v[k] === type);
const optionalStrings = (v:Record<string,unknown>, keys:readonly string[]):boolean => keys.every(k => v[k] === undefined || typeof v[k] === 'string');
const finite = (v:unknown):boolean => typeof v === 'number' && Number.isFinite(v);
const nullableNumber = (v:unknown):boolean => v === null || finite(v);
const pair = (v:unknown):boolean => v === null || Array.isArray(v) && v.length === 2 && v.every(finite);
const scoreKeys = Object.keys(SCORE_LABELS);

function validRecurringClosure(v:unknown):boolean {
 if (!object(v) || !fields(v,['checkedAt','reason'],'string') || !optionalStrings(v,['internalNote'])) return false;
 const hasStartMd = v.startMonthDay !== undefined, hasStartAnchor = v.startAnchor !== undefined;
 const hasThroughMd = v.throughMonthDay !== undefined, hasThroughAnchor = v.throughAnchor !== undefined;
 if (hasStartMd === hasStartAnchor || hasThroughMd === hasThroughAnchor) return false;
 if (hasStartMd && !validMonthDay(v.startMonthDay)) return false;
 if (hasStartAnchor && !validCalendarAnchor(v.startAnchor)) return false;
 if (hasThroughMd && !validMonthDay(v.throughMonthDay)) return false;
 if (hasThroughAnchor && !validCalendarAnchor(v.throughAnchor)) return false;
 if (v.wrapsYear !== undefined && typeof v.wrapsYear !== 'boolean') return false;
 if (v.daysOfWeek !== undefined && (!Array.isArray(v.daysOfWeek) || !v.daysOfWeek.length ||
  !v.daysOfWeek.every(d => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6))) return false;
 if (v.sourceIds !== undefined && !strings(v.sourceIds)) return false;
 if (v.sourceUrls !== undefined && !strings(v.sourceUrls)) return false;
 return true;
}

function validAvailability(v:unknown):boolean {
 return object(v) && fields(v,['active'],'boolean') && fields(v,['reason','checkedAt'],'string') &&
  optionalStrings(v,['nextReviewAt','inactiveFrom','activeReason','internalNote']) &&
  (v.reactivateAt === undefined || v.reactivateAt === null || typeof v.reactivateAt === 'string' && (v.reactivateAt.trim() === '' || validSeasonDate(v.reactivateAt) || validOffsetTimestamp(v.reactivateAt))) &&
  (v.closureSchedules === undefined || Array.isArray(v.closureSchedules) && v.closureSchedules.every(validRecurringClosure)) &&
  strings(v.sourceUrls) &&
  (v.revision === undefined || Number.isSafeInteger(v.revision));
}

function validPin(v:unknown):boolean {
 return v === undefined || v === null || object(v) && finite(v.lat) && finite(v.lng) &&
  fields(v,['label','confidence','notes'],'string') && strings(v.sourceIds);
}

function validStocking(v:unknown):boolean {
 if (!object(v) || !fields(v,['waterbody','status','summary','checkedAt','nextReviewAt'],'string') ||
  !optionalStrings(v,['limitation']) || !strings(v.sourceIds) || !Array.isArray(v.events)) return false;
 return v.events.every(e => object(e) && fields(e,['date','status','species'],'string') &&
  optionalStrings(e,['through','datePrecision','lifeStage','notes','hatchery']) &&
  nullableNumber(e.quantity) && (e.size === null || typeof e.size === 'string') &&
  (e.fishPerPound === undefined || finite(e.fishPerPound)) && strings(e.sourceIds));
}

export function validSummary(v:unknown):boolean {
 if (!object(v) || !fields(v,['id','name','region','waterType'],'string') ||
  !['WA','OR'].includes(v.state as string) || !finite(v.lat) || !finite(v.lng) ||
  !strings(v.waterSpeed) || !strings(v.species) || !pair(v.driveMinutes)) return false;
 const scores = v.scores;
 if (!object(scores) || !scoreKeys.every(k => nullableNumber(scores[k]))) return false;
 if (!object(v.walk) || !pair(v.walk.minutes) || typeof v.walk.description !== 'string' ||
  !object(v.currentStatus) || !fields(v.currentStatus,['label','summary','checkedAt'],'string') ||
  !object(v.history) || !fields(v.history,['visited'],'boolean') || !fields(v.history,['notes'],'string') ||
  !object(v.visualVerification) || !fields(v.visualVerification,['status','method','notes'],'string') ||
  !strings(v.visualVerification.sourceIds) || !validPin(v.parking) || !validPin(v.fishing)) return false;
 if (!optionalStrings(v,['generalAreaName','waterSpeedNote','waterSpeedBasis','waterSpeedCheckedAt','seasonalCheckedAt','checkedAt','currentStatusLabel'])) return false;
 if (v.pinGaps !== undefined && (!object(v.pinGaps) || !optionalStrings(v.pinGaps,['parking','fishing']))) return false;
 if (v.availability !== undefined && !validAvailability(v.availability)) return false;
 if (v.scheduledClosures !== undefined && (!Array.isArray(v.scheduledClosures) || !v.scheduledClosures.every(c =>
  object(c) && validSeasonDate(c.from) && validSeasonDate(c.through) && c.from <= c.through &&
  fields(c,['checkedAt','reason'],'string') && optionalStrings(c,['internalNote']) && strings(c.sourceIds)))) return false;
 if (v.recurringClosures !== undefined && (!Array.isArray(v.recurringClosures) || !v.recurringClosures.every(validRecurringClosure))) return false;
 if (v.paidFishing !== undefined && (!object(v.paidFishing) ||
  !fields(v.paidFishing,['kind','summary','checkedAt'],'string') || !strings(v.paidFishing.sourceIds) ||
  !(v.paidFishing.licenseRequired === undefined || typeof v.paidFishing.licenseRequired === 'boolean') ||
  !(v.paidFishing.privateWater === undefined || typeof v.paidFishing.privateWater === 'boolean') ||
  (v.paidFishing.privateWater === true && v.stocking !== undefined))) return false;
 if (v.stocking !== undefined && !validStocking(v.stocking)) return false;
 return true;
}

export function validCatalogMetadata(v:unknown):boolean {
 if (!object(v)) return false;
 const weights = v.weights;
 if (!object(v.availabilityRecords) || !Object.values(v.availabilityRecords).every(validAvailability) ||
  !object(weights) || !scoreKeys.every(k => finite(weights[k]) && (weights[k] as number) >= 0 && (weights[k] as number) <= 100) ||
  !Number.isSafeInteger(v.availabilityRevision) || !Number.isSafeInteger(v.weightsRevision) ||
  typeof v.checkedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.checkedAt) ||
  !Array.isArray(v.spots) || !v.spots.length) return false;
 return true;
}

export function validDetail(v:unknown):boolean {
 if (!object(v) || !fields(v,['id','description','accessNotes','retentionNotes','seasonNotes','crowdNotes'],'string') ||
  !optionalStrings(v,['fishingBackground','overallReason','ratingBasis','updateProtocol']) ||
  !strings(v.unknowns) || !strings(v.researchLog) || !object(v.scoreReasons) || !fields(v.scoreReasons,scoreKeys,'string')) return false;
 if (!Array.isArray(v.sources) || !v.sources.every(s => object(s) &&
  fields(s,['id','title','url','checkedAt','kind','supports'],'string') && optionalStrings(s,['publishedAt']))) return false;
 if (v.accessAudit !== undefined) {
  const a = v.accessAudit;
  if (!object(a) || !['supported','unresolved','blocked'].includes(a.status as string) ||
   !fields(a,['checkedAt','summary'],'string') || !fields(a,['parkingVerified','fishingVerified','routeVerified'],'boolean') ||
   !strings(a.sourceIds) || !strings(a.findings)) return false;
 }
 if (v.privacyReview !== undefined) {
  const p = v.privacyReview;
  if (!object(p) || !fields(p,['checkedAt','physicalSpaceReason'],'string') || !optionalStrings(p,['physicalSpaceReviewedAt']) ||
   !strings(p.sourceIds) || !strings(p.limitations) || !nullableNumber(p.physicalSpaceScore)) return false;
 }
 if (v.waterQuality !== undefined) {
  const w = v.waterQuality;
  if (!object(w) || !['none-reported','none-found','caution','active','unavailable'].includes(w.status as string) ||
   !fields(w,['summary','checkedAt','nextReviewAt','nextReviewAction'],'string') ||
   !optionalStrings(w,['limitation','sourceUpdatedAt','lastSampleDate']) || !strings(w.sourceIds) ||
   !(w.category === undefined || ['fish-consumption','cyanobacteria','bacteria','combined'].includes(w.category as string)) ||
   !(w.advisoryKind === undefined || ['fish-consumption','cyanobacteria','bacteria','general'].includes(w.advisoryKind as string)) ||
   !(w.advisoryEnd === undefined || validAdvisoryEnd(w.advisoryEnd)) ||
   !(w.mealAdvice === undefined || w.mealAdvice === 'catch-and-release')) return false;
 }
 return true;
}
