import {createScoringStore} from '../../lib/scoring-settings';
import {env} from '../../lib/runtime';
import {getAccountIdentity} from '../../lib/auth/server';
import {getDatabase} from '../../lib/database';
import {corpus,getResearch} from '../../lib/corpus';
import {getPersonal,saveRecord,recordSchema} from '../../lib/store';
import {availabilityFor,navigationFor,mapsArea,accessIsSupported} from '../../lib/model';
import {publicVisitorAvailability} from '../../lib/public-research';
import {canEditAvailability,interactiveAvailabilityWriteSchema} from '../../lib/availability';
import {createAvailabilityStore} from '../../lib/availability-store';

const readAnnotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const writeAnnotations={readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:false};
const closureWriteGuidance='A published fixed-date or recurring closure already disables directions on its closed days. Never use recurring closure schedules for daily time-of-day park hours such as dusk closures. Every new deactivation and closure schedule requires an internalNote (at least 10 characters) explaining why the spot is deactivated, the governing source citation, and where a future reviewer should check whether it still applies. A shared pause persists until another owner write unless reactivateAt is set. If a current closure needs a pause before publication, record the prior status and the saved revision. After deployment, restore the prior status only if the current revision matches the revision returned by the pause, the route is still supported, and no other closure applies. Use that same revision for the write. If it changed, preserve the newer edit and investigate. Verify the result in the public research.';
const calendarAnchorInputSchema={type:'object',required:['month','weekday','occurrence'],properties:{month:{type:'integer',minimum:1,maximum:12},weekday:{type:'integer',minimum:0,maximum:6,description:'0=Sunday through 6=Saturday'},occurrence:{oneOf:[{type:'integer',minimum:1,maximum:4},{const:'last'}]},offsetDays:{type:'integer',minimum:-7,maximum:7,description:'Optional day offset from the resolved weekday anchor (e.g., -3 for Friday before Memorial Day)'}},additionalProperties:false};
const recurringClosureInputSchema={type:'object',required:['reason','checkedAt','internalNote'],properties:{startMonthDay:{type:'string',description:'First closed recurring day as MM-DD in Pacific time (use instead of startAnchor)'},startAnchor:{...calendarAnchorInputSchema,description:'Floating weekday start anchor (use instead of startMonthDay)'},throughMonthDay:{type:'string',description:'Last closed recurring day as MM-DD in Pacific time (use instead of throughAnchor); may wrap across year end'},throughAnchor:{...calendarAnchorInputSchema,description:'Floating weekday end anchor (use instead of throughMonthDay)'},wrapsYear:{type:'boolean',description:'Optional explicit cross-year flag (required when a same-month closure uses a floating weekday anchor with distinct start and end)'},daysOfWeek:{type:'array',minItems:1,maxItems:7,items:{type:'integer',minimum:0,maximum:6},description:'Optional full Pacific days of week (0=Sunday through 6=Saturday). Never encode daily hours.'},reason:{type:'string',minLength:3,maxLength:1600},checkedAt:{type:'string',description:'Date YYYY-MM-DD or ISO timestamp with offset'},internalNote:{type:'string',minLength:10,maxLength:2000,description:'Required internal reviewer note explaining why closed, source citation, and where to recheck'},sourceIds:{type:'array',maxItems:20,items:{type:'string',minLength:1,maxLength:160}},sourceUrls:{type:'array',maxItems:20,items:{type:'string',format:'uri',maxLength:2000}}},additionalProperties:false};
const toolList=[
 {name:'get_fishing_research',description:'Read the Washington and Oregon fishing corpus, sources, access coordinates, subjective scores, availability and refresh policy. Reconsider previous reasoning against current evidence. Use when researching fishing, planning a trip or updating the finder.',annotations:readAnnotations,inputSchema:{type:'object',properties:{spot_id:{type:'string'}},additionalProperties:false}},
 {name:'get_fishing_journal',description:'Read the signed-in user\'s visits, personal ratings, notes and saved filters. Preserve these during research updates. The viewer field identifies the caller and availability editing permission.',annotations:readAnnotations,inputSchema:{type:'object',properties:{},additionalProperties:false}},
 {name:'get_fishing_availability',description:'Read shared location availability overrides and revisions, plus the authenticated caller identity and editing permission. A missing override uses the research corpus status. Read this before updating availability.',annotations:readAnnotations,inputSchema:{type:'object',properties:{},additionalProperties:false}},
 {name:'update_fishing_availability',description:'Update shared location availability after checking access, seasonal rules and dated evidence, or when the owner requests a manual change. Only the configured site owner can write. Read current revisions first. '+closureWriteGuidance+' Include the reason, checked date, source links, internal reviewer note for any deactivation or closure schedule, and next review date when known. Every accepted write is recorded in the audit history.',annotations:writeAnnotations,inputSchema:{type:'object',required:['spot_id','expected_revision','availability'],properties:{spot_id:{type:'string'},expected_revision:{type:'integer',minimum:0},availability:{type:'object',required:['active','reason','checkedAt','sourceUrls'],properties:{active:{type:'boolean'},reason:{type:'string',minLength:3,maxLength:1600},activeReason:{type:'string',minLength:3,maxLength:1600,description:'Optional visitor-facing open reason restored automatically once reactivateAt passes'},checkedAt:{type:'string',description:'Date YYYY-MM-DD or ISO timestamp with offset'},nextReviewAt:{type:'string',description:'Optional date YYYY-MM-DD or ISO timestamp with offset, on or after checkedAt'},inactiveFrom:{type:'string',description:'Optional date YYYY-MM-DD when this location becomes inactive in Pacific time; omit to clear a saved date'},reactivateAt:{type:['string','null'],description:'Optional YYYY-MM-DD (00:00 Pacific) or ISO timestamp with offset when the spot automatically reactivates unless another closure applies'},closureSchedules:{type:'array',maxItems:24,items:recurringClosureInputSchema,description:'Optional annual full-day recurring closure schedules (never daily park hours)'},internalNote:{type:'string',minLength:3,maxLength:2000,description:'Internal reviewer note explaining why deactivated, source citation, and where to recheck; never shown to visitors'},sourceUrls:{type:'array',maxItems:20,items:{type:'string',format:'uri',maxLength:2000}}},additionalProperties:false}},additionalProperties:false}},
 {name:'update_fishing_visit',description:'Record a visit or personal review only when the user requests it. Fetch journal first and pass current revision. Does not modify research or automated fit scores.',annotations:writeAnnotations,inputSchema:{type:'object',required:['spot_id','expected_revision','visited','rating','notes','last_visited','favorite'],properties:{spot_id:{type:'string'},expected_revision:{type:'integer',minimum:0},visited:{type:'boolean'},rating:{type:['integer','null'],minimum:1,maximum:10},notes:{type:'string',maxLength:8000},last_visited:{type:'string',description:'YYYY-MM-DD or empty string'},favorite:{type:'boolean'}},additionalProperties:false}},
];

export async function POST(req:Request){
 let id:unknown=null;
 const origin=req.headers.get('origin');
 if(origin&&origin!==new URL(req.url).origin)return new Response('Origin not allowed.',{status:403});
 const ok=(result:unknown)=>Response.json({jsonrpc:'2.0',id,result},{headers:{'Cache-Control':'no-store'}});
 try{
  const raw=await req.text();
  if(raw.length>64000)return new Response('Request too large',{status:413});
  const b=JSON.parse(raw);
  id=b.id??null;
  if(b.method==='server/discover')return ok({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if(b.method==='initialize')return ok({protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'bank-and-bend',version:'1.1.0'}});
  if(b.method==='notifications/initialized')return new Response(null,{status:202});
  if(b.method==='tools/list')return ok({tools:toolList});
  if(b.method==='tools/call'){
   const identity=await getAccountIdentity();
   if(!identity)return ok({content:[{type:'text',text:'Authenticated user identity required.'}],isError:true});
   const user=identity.storageId;
   const a=b.params.arguments??{};
   const availability=createAvailabilityStore(env.DB,env.AVAILABILITY_EDITOR_ID);
   const canEdit=canEditAvailability(user,env.AVAILABILITY_EDITOR_ID);
   const viewer={id:user,canEditAvailability:canEdit};
   let result:unknown;
   if(b.params.name==='get_fishing_research'){
    const scoring=await createScoringStore(env.DB,env.AVAILABILITY_EDITOR_ID).get();
    const snapshot=await getResearch();
    const {spots}=snapshot;
    const c=corpus(snapshot,scoring.weights);
    const data=await availability.get();
    const visibleRecords=canEdit?data.records:Object.fromEntries(Object.entries(data.records).map(([id,rec])=>[id,publicVisitorAvailability(rec)]));
    result={...c,scoringRevision:scoring.revision,availabilityRevision:data.revision,availabilityUpdateInstructions:{readTool:'get_fishing_availability',writeTool:'update_fishing_availability',writeArguments:{spot_id:'stable spot ID',expected_revision:'current override revision, or 0 when no override exists',availability:{active:'boolean',reason:'evidence and practical effect',activeReason:'optional visitor-facing open reason restored after reactivateAt passes',checkedAt:'YYYY-MM-DD',nextReviewAt:'optional YYYY-MM-DD',inactiveFrom:'optional Pacific closure date YYYY-MM-DD',reactivateAt:'optional YYYY-MM-DD or ISO timestamp with offset when the spot automatically reactivates',closureSchedules:'optional array of annual full-day recurring closure schedules (never daily park hours)',internalNote:'internal reviewer note (why deactivated, source citation, and where to recheck)',sourceUrls:'array of public source URLs'}},policy:'Recheck closed and inaccessible locations weekly. Verify access, rules and relevant advisories; consider an additional source. '+closureWriteGuidance+' Reopen only when current evidence supports access. An unresolved source access audit must be corrected and published before an active override or reactivateAt is accepted. Record source URLs, a checked date, and an internalNote for any deactivation or schedule. Preserve personal journals and ratings. A missing owner configuration rejects writes. Read again after a revision conflict.',viewer},spots:c.spots.filter(spot=>!a.spot_id||spot.id===a.spot_id).map(spot=>{const rawSpot=canEdit?spots.find(item=>item.id===spot.id):undefined;const baseSpot=rawSpot?{...spot,...(rawSpot.availability?{availability:rawSpot.availability}:{}),...(rawSpot.scheduledClosures?{scheduledClosures:rawSpot.scheduledClosures}:{}),...(rawSpot.recurringClosures?{recurringClosures:rawSpot.recurringClosures}:{})}:spot;const merged=visibleRecords[spot.id]?{...baseSpot,availability:visibleRecords[spot.id]}:baseSpot;const effective=availabilityFor(merged);return {...merged,availability:canEdit?effective:publicVisitorAvailability(effective),navigation:{parking:navigationFor(merged,'parking'),fishing:navigationFor(merged,'fishing'),generalArea:mapsArea(merged)}};})};
   }else if(b.params.name==='get_fishing_journal')result={...await getPersonal(user),viewer};
   else if(b.params.name==='get_fishing_availability'){
    const data=await availability.get();
    const records=canEdit?data.records:Object.fromEntries(Object.entries(data.records).map(([id,rec])=>[id,publicVisitorAvailability(rec)]));
    result={...data,records,viewer,canEdit};
   }
   else if(b.params.name==='update_fishing_availability'){
    const {spots}=await getResearch();
    const command=interactiveAvailabilityWriteSchema.parse({spotId:a.spot_id,expectedRevision:a.expected_revision,availability:a.availability});
    const spot=spots.find(spot=>spot.id===command.spotId);
    if(!spot)throw new Error('Unknown fishing location.');
    if((command.availability.active||Boolean(command.availability.reactivateAt))&&!accessIsSupported(spot))throw new Error('Correct and publish the parking-to-bank access audit before restoring active status or scheduling automatic reactivation.');
    result=await availability.save(user,command.spotId,command.availability,command.expectedRevision);
    if((result as {conflict?:boolean}).conflict)throw new Error('Availability changed. Read availability again before updating.');
   }else if(b.params.name==='update_fishing_visit'){
    const {spots}=await getResearch();
    if(!spots.some(s=>s.id===a.spot_id)||!Number.isInteger(a.expected_revision)||a.expected_revision<0)throw new Error('Invalid spot or revision');
    const record=recordSchema.parse({visited:a.visited,rating:a.rating,notes:a.notes,lastVisited:a.last_visited,favorite:a.favorite});
    result=await getDatabase().withAccountWrite(identity,db=>saveRecord(user,a.spot_id,record,a.expected_revision,db));
    if((result as {conflict?:boolean}).conflict)throw new Error('Entry changed. Read the journal again before updating.');
   }else throw new Error('Unknown tool');
   return ok({content:[{type:'text',text:JSON.stringify(result)}]});
  }
  return Response.json({jsonrpc:'2.0',id,error:{code:-32601,message:'Method not found'}});
 }catch(error){return ok({isError:true,content:[{type:'text',text:error instanceof Error?error.message:'Request failed'}]});}
}
