import {parse} from 'acorn'
import {isDeepStrictEqual} from 'node:util'
import {attachInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {runCurrentConfiguredProjection,currentDatafoldAuthority,HOME,FEED} from './currentConfiguredProjection20261121.js'
import {need} from './currentFacts20261120.js'
import {currentReader} from './currentRead20261120.js'

const ENDPOINT='https://jobs.ashbyhq.com/api/non-user-graphql'
const json=value=>JSON.parse(JSON.stringify(value))
const same=(left,right)=>isDeepStrictEqual(json(left),json(right))
const keys=(value,names)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join('|')===names.split(' ').sort().join('|')
const byId=rows=>[...rows].sort((a,b)=>a.id.localeCompare(b.id))
const fields=(row,names)=>Object.fromEntries(names.split(' ').map(name=>[name,row[name]]))
const walk=node=>[node,...Object.values(node).flatMap(value=>(Array.isArray(value)?value:[value]).filter(item=>item&&typeof item==='object'&&typeof item.type==='string').flatMap(walk))]

function declaredQueries(authority){
 need(authority.programme.connected&&authority.programme.requestEndpoint===ENDPOINT,'Current declared query authority unavailable')
 const tree=parse(authority.programme.originalProgram,{ecmaVersion:'latest'}),result={}
 for(const operation of['ApiJobBoardWithTeams','ApiJobPosting']){
  const calls=walk(tree).filter(node=>node.type==='CallExpression'&&node.arguments[0]?.value===operation)
  need(calls.length===1,'Declared backend query is missing or ambiguous')
  const query=calls[0].arguments[1]
  need(query?.type==='TemplateLiteral'&&query.expressions.length===0,'Declared backend query is not literal')
  result[operation]=query.quasis[0].value.cooked
 }
 return result
}

function boardProjection(payload,observation){
 need(keys(payload,'data')&&keys(payload.data,'jobBoardWithTeams')&&keys(payload.data.jobBoardWithTeams,'teams jobPostings'),'Declared board query returned an incomplete/error envelope')
 const board=payload.data.jobBoardWithTeams,native=observation.originalNativeModel.jobBoard
 need(Array.isArray(board.teams)&&Array.isArray(board.jobPostings),'Declared board query has no complete collections')
 need(board.teams.every(row=>keys(row,'id name'))&&board.jobPostings.every(row=>keys(row,'id title teamId locationName workplaceType')),'Declared board query row schema changed')
 need(same(byId(board.teams),byId(native.teams.map(row=>fields(row,'id name')))),'Declared query/native team inventory differs')
 need(same(byId(board.jobPostings),byId(native.jobPostings.map(row=>fields(row,'id title teamId locationName workplaceType')))),'Declared query/native public role inventory differs')
 return board
}

function compensationProjection(payload,role){
 need(keys(payload,'data')&&keys(payload.data,'jobPosting')&&keys(payload.data.jobPosting,'compensationTiers')
  &&Array.isArray(payload.data.jobPosting.compensationTiers),'Declared compensation query returned an incomplete/error envelope')
 const tiers=payload.data.jobPosting.compensationTiers
 need(tiers.every(row=>keys(row,'id title tierSummary'))&&same(byId(tiers),byId(role.originalNativePosting.compensationTiers.map(row=>fields(row,'id title tierSummary')))),'Declared query/full-role compensation differs')
 return tiers
}

// Completeness concerns the employer-declared public inventory. Browser code,
// submission controls, and company-wide vacancies outside that inventory are
// separate claims. The declared read-only backend results close the former
// projection's missing data-source check; flags alone never clear that hold.
export async function runCurrentCompleteInventory(options={},started=performance.now()){
 options.signal?.throwIfAborted()
 const io=currentReader([HOME,FEED],[new URL(HOME).origin,new URL(FEED).origin,'https://jobs.ashbyhq.com'],options,started,{maxReads:44,maxBytes:16000000})
 try{
  const at=new Date((typeof options.now==='function'?options.now():options.now)??new Date()).toISOString()
  io.check()
  const projection=await runCurrentConfiguredProjection({...options,now:()=>at,onAudit:undefined},started),prior=projection.nativeCollectionEvidence
  io.check()
  if(!prior.configuredBoardClosingQualified){
   if(options.onAudit)await io.callback(options.onAudit,structuredClone(prior))
   io.check();return projection
  }
  need(projection.length===0&&prior.configuredBoardCurrentIndiaJobs===0&&prior.observations.length===2,'Complete configured India projection unavailable')
  const [opening,closing]=prior.observations
  need(closing.roles.length>0&&closing.roles.length<=20&&closing.roles.every(role=>role.nativeWorkGeography?.explicitlyExcludesIndia===true
   &&(role.country&&role.country!=='India'||role.country===null&&same(role.nativeWorkGeography.regions,['European Union']))),'Complete explicit foreign-role evidence unavailable or outside collection bound')
  need(opening.authority.programme.originalProgram===closing.authority.programme.originalProgram,'Opening and closing own job producer differ')
  const queries=declaredQueries(closing.authority),allowedBodies=new Map(),requests=[]
  let additionalBytes=0
  for(const operation of Object.keys(queries))for(const id of operation==='ApiJobPosting'?closing.roles.map(role=>role.id):[null]){
   const variables=id?{jobPostingId:id,organizationHostedJobsPageName:'datafold'}:{organizationHostedJobsPageName:'datafold'}
   const body=JSON.stringify({operationName:operation,variables,query:queries[operation]})
   allowedBodies.set(body,ENDPOINT+'?op='+operation)
   io.allowPost(ENDPOINT+'?op='+operation,body)
  }
  const read=async(url,{body,html=false}={})=>{
   io.check()
   const init=body?{method:'POST',body,headers:{'Content-Type':'application/json',Accept:'application/json'}}:{method:'GET'}
   const packet=await io.read(url,{method:init.method,body:body??null,kind:html?'html':'json'}),response=html?packet.text:JSON.parse(packet.text)
   io.check()
   additionalBytes+=Buffer.byteLength(html?response:JSON.stringify(response))
   need(additionalBytes<=16000000,'Declared backend/final response data exceeds collection bound')
   requests.push({url,method:init.method,body:body??null,response})
   need(requests.length<=44,'Complete query reconciliation exceeds bound')
   return response
  }
  const snapshots=[]
  for(const phase of['opening','closing']){
   const snapshot={phase,board:null,compensation:{}}
   for(const[body,url]of allowedBodies){
    const request=JSON.parse(body),response=await read(url,{body})
    if(request.operationName==='ApiJobBoardWithTeams')snapshot.board=boardProjection(response,closing)
    else{
     const role=closing.roles.find(row=>row.id===request.variables.jobPostingId)
     snapshot.compensation[role.id]=compensationProjection(response,role)
    }
   }
   snapshots.push(snapshot)
  }
  need(same(snapshots[0].board,snapshots[1].board)&&same(snapshots[0].compensation,snapshots[1].compensation),'Closing declared backend query results differ')
  const finalHome=await read(HOME,{html:true}),finalAuthority=currentDatafoldAuthority(finalHome,at)
  need(finalAuthority.programme.originalProgram===closing.authority.programme.originalProgram,'Final own job producer changed')
  const finalFeed=await read(FEED)
  need(same(finalFeed,closing.originalNativeFeed),'Final native inventory/criteria changed after declared query reads')
  const evidence={status:'verified-empty',surface:HOME,firstParty:true,listingComplete:true,lifecycleCleanupAllowed:true,
   pagesFetched:prior.originalResponses.length+requests.length,reportedTotal:0,indiaFacetCount:0,verifiedAt:at,
   reason:'Complete current employer-declared public inventory: paired board, full roles, explicit work/applicant countries and native criteria reconcile with the actual declared board/compensation queries; final own producer and native inventory rechecked; zero India roles.'}
  const audit={...prior,sourceScopeComplete:true,sourceListingComplete:true,lifecycleCleanupAllowed:true,
   sourceDeclaredBoardScopeComplete:true,sourceCompanyWideScopeComplete:false,ownGraphQLBackendResponseAcquired:true,
   observedListingCount:closing.roles.length,observedIndiaListingCount:0,closingInventoryMatches:true,finalInventoryReadAfterDetails:true,
   declaredBackendSnapshots:snapshots,declaredBackendAndFinalReads:requests,declaredBackendAndFinalOriginalResponses:structuredClone(io.receipts),finalOwnAuthority:finalAuthority,
   finalNativeFeed:finalFeed,failures:[],inventoryEvidence:evidence,
   configuredScope:'Complete current employer-declared public Datafold board and native full-role inventory; all declared roles explicitly exclude India. No company-wide, browser-execution, registry, or application-submission claim.'}
  const jobs=[]
  Object.defineProperty(jobs,'nativeCollectionEvidence',{value:audit,configurable:true})
  attachInventoryEvidence(jobs,evidence)
  if(options.onAudit)await io.callback(options.onAudit,structuredClone(audit))
  io.check();return jobs
 }finally{io.close();options.signal?.throwIfAborted()}
}
