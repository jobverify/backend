import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {HOME,BOARD,currentPrimary,currentOwnRole,currentBoard} from './currentCollection20261121.js'
import {qualifyFlightProgramme} from './currentFlight20261206.js'

const fixture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-flight-20261206.json.gz',import.meta.url))))
const at=fixture.sourceNow,text=url=>Buffer.from(fixture.responses.find(r=>r.requestedUrl===url).bodyBase64,'base64').toString()
const id='94219943-d32c-4315-8a8e-b84a91cde616'

test('Hightouch reads the original current Flight careers model and all 86 advertised cards',()=>{
 const primary=currentPrimary(text(HOME),at)
 assert.equal(primary.rows.length,86)
 assert.equal(primary.state.kind,'flight')
 assert.equal(primary.state.component.exportName,'Careers')
 assert.equal(new Set(primary.rows.map(row=>row.id)).size,86)
 assert.equal(primary.rows.find(row=>row.id===id).locationName,'Remote (Asia-Pacific)')
})
test('Hightouch resolves the original role description Flight references and matches rendered schema',()=>{
 const primary=currentPrimary(text(HOME),at),row=primary.rows.find(r=>r.id===id)
 const role=currentOwnRole(text(HOME+'/'+id),row,at)
 assert.equal(role.state.kind,'flight')
 assert.equal(role.state.component.exportName,'JobPostingPage')
 assert.equal(role.posting.id,id)
 assert.equal(role.applyLink,BOARD+'/'+id)
 assert.ok(role.posting.descriptionHtml.length>3000)
 assert.ok(role.posting.descriptionPlain.length>2000)
 assert.equal(role.posting.linkedData.description,role.posting.descriptionHtml)
 assert.equal(role.model.posting.descriptionHtml,'$38','retains the original unresolved model separately')
})
test('Hightouch current native board retains all 86 declared native roles',()=>{
 const board=currentBoard(text(BOARD),at)
 assert.equal(board.rows.length,86)
 assert.equal(board.organizationBinding.name,'Hightouch')
 assert.equal(board.organizationBinding.slug,'hightouch-inc')
})

const programmes=()=>fixture.responses.filter(r=>r.requestedUrl.endsWith('.js')).map(r=>({url:r.requestedUrl,text:Buffer.from(r.bodyBase64,'base64').toString()}))
test('Hightouch connects the current role producer to the original native account declaration without execution',()=>{
 const primary=currentPrimary(text(HOME),at),role=currentOwnRole(text(HOME+'/'+id),primary.rows.find(r=>r.id===id),at)
 const proof=qualifyFlightProgramme(primary,role,programmes(),BOARD)
 assert.equal(proof.boardURL,BOARD)
 assert.equal(proof.roleId,id)
 assert.equal(proof.producerModuleId,948928)
 assert.equal(proof.consumerModuleId,716722)
 assert.equal(proof.programmesExecuted,false)
})
for(const[label,from,to]of[
 ['different native account','/hightouch-inc','/other-company'],
 ['different native origin','https://jobs.ashbyhq.com','https://other.invalid'],
 ['different native form mode','application-form-only','job-board'],
 ['detached native job identity','jobPostingId:e,autoLoad','jobPostingId:"unrelated",autoLoad'],
 ['detached producer role identity','jobPostingId:t.id,applyLink:t.applyLink','jobPostingId:t.title,applyLink:t.applyLink'],
 ['detached producer application','jobPostingId:t.id,applyLink:t.applyLink','jobPostingId:t.id,applyLink:t.title'],
])test('Hightouch rejects '+label,()=>{
 const primary=currentPrimary(text(HOME),at),role=currentOwnRole(text(HOME+'/'+id),primary.rows.find(r=>r.id===id),at)
 const scripts=programmes();let changes=0
 for(const script of scripts){if(script.text.includes(from)){script.text=script.text.replace(from,to);changes++}}
 assert.equal(changes,1,'mutation changes the intended original programme')
 assert.throws(()=>qualifyFlightProgramme(primary,role,scripts,BOARD),error=>error.nativeContradiction===true)
})

function editFlight(html,field,edit){
 let changes=0
 const altered=html.replace(/<script>(self\.__next_f\.push\(([\s\S]*?)\));?<\/script>/g,(whole,_call,json)=>{
  const frame=JSON.parse(json)
  if(frame[0]!==1)return whole
  frame[1]=frame[1].replace(/^([a-f\d]+):([[{].*)$/gmi,(line,recordID,raw)=>{
   let value;try{value=JSON.parse(raw)}catch{return line}
   if(!Array.isArray(value)||value[0]!=='$'||!value[3]||!Object.hasOwn(value[3],field))return line
   edit(value[3]);changes++
   return recordID+':'+JSON.stringify(value)
  })
  return '<script>self.__next_f.push('+JSON.stringify(frame).replaceAll('<','\\u003c')+')</script>'
 })
 assert.equal(changes,1,'mutates the unique original recruitment model')
 return altered
}
for(const[label,edit]of[
 ['duplicate listing identity',props=>{props.jobPostings[1].id=props.jobPostings[0].id}],
 ['missing advertised role',props=>{props.jobPostings.pop()}],
 ['different advertised title',props=>{props.jobPostings[0].title='Unrelated title'}],
 ['different advertised location',props=>{props.jobPostings[0].locationName='India'}],
])test('Hightouch current Flight listing rejects '+label,()=>{
 const html=editFlight(text(HOME),'jobPostings',edit)
 assert.throws(()=>currentPrimary(html,at),error=>error.nativeContradiction===true)
})
for(const[label,edit]of[
 ['different role identity',props=>{props.posting.id='11111111-1111-1111-1111-111111111111'}],
 ['missing description reference',props=>{props.posting.descriptionHtml='$fffffff'}],
 ['description control token',props=>{props.posting.descriptionHtml='$undefined'}],
 ['different linked employer',props=>{props.posting.linkedData.hiringOrganization.name='Other Employer'}],
 ['different native apply link',props=>{props.posting.applyLink='https://jobs.ashbyhq.com/other/'+id}],
])test('Hightouch current Flight role rejects '+label,()=>{
 const primary=currentPrimary(text(HOME),at),html=editFlight(text(HOME+'/'+id),'posting',edit)
 assert.throws(()=>currentOwnRole(html,primary.rows.find(r=>r.id===id),at),error=>error.nativeContradiction===true)
})
for(const attr of['hidden','type="application/json"'])test('Hightouch refuses an inactive Flight carrier '+attr,()=>{
 const html=text(HOME).replace('<script>self.__next_f.push','<script '+attr+'>self.__next_f.push')
 assert.notEqual(html,text(HOME))
 assert.throws(()=>currentPrimary(html,at),error=>error.nativeContradiction===true)
})
