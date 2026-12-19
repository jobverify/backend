import{API_BASE_URL,CAREER_PAGE_ID,LIVE_FILTER_BODY,ZERO_GUID,UUID,check}from'./nativeContract.js'
export const CURRENT_ORGANIZATION_URL=API_BASE_URL+'/api/publicorganizations/'+CAREER_PAGE_ID
export const CURRENT_IDS_URL=API_BASE_URL+'/api/careerpagev2/jobids'
export const CURRENT_BATCH_URL=API_BASE_URL+'/api/careerpagev2/publicjobsbyids?orgId='+CAREER_PAGE_ID+'&pageType=0'
// Router4023 /careerpage/:id ->3979 ->3072 calls this public GET for
// anonymous department counts. It is not a vacancy/criteria inventory.
export const CURRENT_DEPARTMENTS_URL=API_BASE_URL+'/api/justdropyourresume/departments?orgId='+CAREER_PAGE_ID+'&pageType=0'
export const currentIdBody=skip=>({Filter:LIVE_FILTER_BODY,ResumeId:ZERO_GUID,OrgId:CAREER_PAGE_ID,PageType:'0',Skip:skip,Top:100,SortByScore:false,IsQnA:false,UseCache:false})
export function currentListingRequest(url,method,body){
 if(method==='GET')return[CURRENT_ORGANIZATION_URL,CURRENT_DEPARTMENTS_URL].includes(url)&&body===undefined
 if(method!=='POST')return false
 let value;try{value=JSON.parse(body)}catch{return false}
 if(url===CURRENT_IDS_URL)return Number.isSafeInteger(value.Skip)&&value.Skip>=0&&value.Skip<=1000&&JSON.stringify(value)===JSON.stringify(currentIdBody(value.Skip))
 if(url===CURRENT_BATCH_URL)return Object.keys(value).length===1&&Array.isArray(value.JobIds)&&value.JobIds.length>0&&value.JobIds.length<=10&&value.JobIds.every(id=>typeof id==='string'&&UUID.test(id))&&new Set(value.JobIds.map(id=>id.toLowerCase())).size===value.JobIds.length
 return false
}
export async function currentDepartmentLanding(get){
 const value=await get(CURRENT_DEPARTMENTS_URL,{json:true})
 check(Array.isArray(value)&&value.length<=1000,'invalid current public department counts')
 for(const row of value)check(row&&typeof row==='object'&&typeof row.Name==='string'&&row.Name.trim()&&Number.isSafeInteger(row.JobsCount)&&row.JobsCount>=0,'invalid current public department count row')
 return{records:[],total:null,reasons:['public-careerpage-department-counts-not-vacancy-inventory'],departmentCounts:structuredClone(value),listingPages:[{url:CURRENT_DEPARTMENTS_URL,request:{method:'GET'},payload:structuredClone(value)}],currentRoleShapeQualified:false}
}
export async function currentListing(get){
 const pages=[],records=[],ids=[],seen=new Set();let total=null,skip=0
 for(let window=0;window<11;window++){
  const body=currentIdBody(skip),value=await get(CURRENT_IDS_URL,{method:'POST',body:JSON.stringify(body),json:true});pages.push({url:CURRENT_IDS_URL,request:{method:'POST',body},payload:structuredClone(value)})
  check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>['JobIds','TotalCount'].includes(k))&&Number.isSafeInteger(value.TotalCount)&&value.TotalCount>=0&&value.TotalCount<=1000&&Array.isArray(value.JobIds)&&value.JobIds.length<=100,'invalid current native ID window/continuation')
  if(total===null)total=value.TotalCount;check(total===value.TotalCount,'current native total changed between ID windows')
  check(value.JobIds.length===Math.min(100,total-skip),'current native ID window not exhausted')
  for(const id of value.JobIds){check(typeof id==='string'&&UUID.test(id)&&!seen.has(id.toLowerCase()),'duplicate or invalid current native job ID');seen.add(id.toLowerCase());ids.push(id)}
  for(let start=0;start<value.JobIds.length;start+=10){const JobIds=value.JobIds.slice(start,start+10),payload=await get(CURRENT_BATCH_URL,{method:'POST',body:JSON.stringify({JobIds}),json:true});pages.push({url:CURRENT_BATCH_URL,request:{method:'POST',body:{JobIds}},payload:structuredClone(payload)})
   check(payload&&typeof payload==='object'&&!Array.isArray(payload)&&Array.isArray(payload.Result)&&payload.Result.length===JobIds.length,'current native role batch not exhausted');const batch=new Set()
   for(const row of payload.Result){check(row&&typeof row==='object'&&typeof row.JobId==='string'&&JobIds.some(id=>id.toLowerCase()===row.JobId.toLowerCase())&&!batch.has(row.JobId.toLowerCase()),'current native batch role identity mismatch');batch.add(row.JobId.toLowerCase());records.push(row)}
  }
  skip+=value.JobIds.length;if(skip===total)return{records,total,reasons:[],nativeIDs:ids,listingPages:pages,currentRoleShapeQualified:false}
 }
 check(false,'current native window/request bound exceeded')
}
