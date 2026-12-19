import assert from 'node:assert/strict'
import test from 'node:test'
import {matchesWorkdayListingRoleUrl} from '../myworkday/listingRoleIdentity.js'

const recruiting={
 baseUrl:'https://wd5.myworkdaysite.com/recruiting/tenant/Board',
 jobsApiUrl:'https://wd5.myworkdaysite.com/wday/cxs/tenant/Board/jobs',
 canonicalLink:'https://wd5.myworkdaysite.com/recruiting/tenant/Board/job/India/Engineer_R1',
 externalPath:'/job/India/Engineer_R1',
}
const classic={
 baseUrl:'https://tenant.wd5.myworkdayjobs.com/en-US/Board',
 jobsApiUrl:'https://tenant.wd5.myworkdayjobs.com/wday/cxs/tenant/Board/jobs',
 canonicalLink:'https://tenant.wd5.myworkdayjobs.com/en-US/Board/job/India/Engineer_R1',
 externalPath:'/job/India/Engineer_R1',
}

for(const [name,context] of [
 ['recruiting',recruiting],['classic',classic],
 ['recruiting with locale and trailing board slash',{...recruiting,baseUrl:'https://wd5.myworkdaysite.com/en-US/recruiting/tenant/Board/',canonicalLink:'https://wd5.myworkdaysite.com/en-US/recruiting/tenant/Board/job/India/Engineer_R1'}],
 ['classic API base',{...classic,baseUrl:classic.jobsApiUrl}],
 ['classic trailing board slash',{...classic,baseUrl:classic.baseUrl+'/'}],
 ['existing base query',{...recruiting,baseUrl:recruiting.baseUrl+'?locationCountry=india'}],
])test('raw context validation preserves '+name,()=>assert.equal(matchesWorkdayListingRoleUrl(context),true))

// Each mutation would normalize back to the valid source-bound context above.
// Reject the original spelling before the URL constructor can erase it.
for(const [kind,context] of [['recruiting',recruiting],['classic',classic]])
for(const field of ['baseUrl','jobsApiUrl','canonicalLink'])
for(const traversal of ['Other/../Board','Other/%2e%2e/Board','Other/.%2E/Board','Other/%2E./Board','./Board','%2e/Board','Other\\..\\Board'])
test(`${kind} rejects raw ${field} traversal ${traversal}`,()=>{
 const changed={...context,[field]:context[field].replace('/Board','/'+traversal)}
 assert.equal(matchesWorkdayListingRoleUrl(changed),false)
})

for(const segment of ['tenant','Board'])
for(const encoded of ['%2f','%2F','%5c','%5C','%252f','%255C','%25252f'])
test(`recruiting tenant/board agreement cannot authorize ${segment} containing ${encoded}`,()=>{
 const changed={...recruiting}
 for(const field of ['baseUrl','jobsApiUrl','canonicalLink'])changed[field]=changed[field].replace('/'+segment,'/'+segment+encoded+'Other')
 assert.equal(matchesWorkdayListingRoleUrl(changed),false)
})

for(const field of ['baseUrl','jobsApiUrl','canonicalLink'])
test('raw context cannot hide tenant traversal in '+field,()=>{
 assert.equal(matchesWorkdayListingRoleUrl({...recruiting,[field]:recruiting[field].replace('/tenant/','/Other/%2e%2e/tenant/')}),false)
})

for(const field of ['baseUrl','jobsApiUrl','canonicalLink'])
test('already-normalized URL objects cannot replace raw '+field+' evidence',()=>{
 assert.equal(matchesWorkdayListingRoleUrl({...recruiting,[field]:new URL(recruiting[field])}),false)
})
