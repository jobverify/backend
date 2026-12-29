import {runCurrentOfficialReNew} from '../renewpower/currentOfficial20261206.js'
import {mapJobsWithInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {attachSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'

// Both names are bound by the corporate brand announcement that the shared
// collector rereads on every census. Preserve that original publisher proof;
// only this registration's output identity changes. The inventories overlap.
export async function runCurrentOfficialReNewAlias(options={}){
 let jobs
 try{jobs=await runCurrentOfficialReNew(options)}catch(error){
  if(error.nativeCollectionEvidence?.source==='renewpower')error.nativeCollectionEvidence={...error.nativeCollectionEvidence,source:'renew'}
  throw error
 }
 const audit={...jobs.nativeCollectionEvidence,source:'renew'}
 const result=mapJobsWithInventoryEvidence(jobs,job=>({...job,source:'renew',company:'ReNew',
  ...(Object.hasOwn(job,'nativeCollectionEvidence')?{nativeCollectionEvidence:audit}:{})}))
 if(audit.sourceScopeComplete===false)attachSourceObservationEvidence(result,audit)
 Object.defineProperty(result,'nativeCollectionEvidence',{value:audit,configurable:true})
 return result
}
