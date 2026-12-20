import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {parse} from 'acorn'
import {run,ASHBY_JOB_BOARD_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const packets=['careers','board','detail'].map(n=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+n+'-20261220.json.gz',import.meta.url))))),ROLE=packets[2].url,ID=ROLE.split('/').at(-1)
function changeDetail(html,mutate){const d=readNativeDocument(html),script=d.nodes(n=>n.tag==='script'&&!n.attrs.src&&/window\.__appData\s*=/.test(n.raw??''))[0],ast=parse(script.raw,{ecmaVersion:'latest'}),assignment=ast.body.find(n=>n.type==='ExpressionStatement'&&n.expression.type==='AssignmentExpression'&&n.expression.left.object?.name==='window'&&n.expression.left.property?.name==='__appData').expression,app=JSON.parse(script.raw.slice(assignment.right.start,assignment.right.end)),schemaNode=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0],schema=JSON.parse(schemaNode.raw);mutate(app,schema);return html.replace(script.raw,script.raw.slice(0,assignment.right.start)+JSON.stringify(app)+script.raw.slice(assignment.right.end)).replace(schemaNode.raw,JSON.stringify(schema))}
async function acquire({address,scalar=false,secondary=false,expected}){
 let reads=0
 const jobs=await run({requestIntervalMs:0,fetchImpl:async url=>{
  reads++;const packet=packets.find(p=>p.url===url);assert(packet);let html=Buffer.from(packet.bodyBase64,'base64').toString()
  if(url===ASHBY_JOB_BOARD_URL&&secondary){const api=JSON.parse(html);api.jobs.find(r=>r.id===ID).secondaryLocations.push({location:'Guinea-Bissau',address:{postalAddress:{addressCountry:'GW',addressLocality:'Bissau, Guinea-Bissau'}}});html=JSON.stringify(api)}
  if(url===ROLE)html=changeDetail(html,(app,schema)=>{const place={'@type':'Place',address};if(secondary){app.posting.secondaryLocationNames.push('Guinea-Bissau');schema.jobLocation=[...(Array.isArray(schema.jobLocation)?schema.jobLocation:[schema.jobLocation]),place]}else schema.jobLocation=scalar?place:[place]})
  return Object.defineProperty(new Response(html,{headers:packet.headers}),'url',{value:url})
 }})
 assert.equal(reads,6);assert.equal(jobs.length,expected);const audit=jobs.nativeCollectionEvidence;assert.equal(audit.observedRecordCount,70);assert.equal(audit.holds.filter(h=>h.reason==='country-unknown').length,9)
 const original=JSON.parse(Buffer.from(packets[1].bodyBase64,'base64')).jobs.filter(r=>r.id!==ID)
 for(const phase of ['opening','closing']){assert.deepEqual(audit[phase].board.model.jobs.filter(r=>r.id!==ID),original);assert.equal(audit[phase].details.length,1);assert(audit[phase].details[0].text.length>1000)}
 if(expected){assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceDetailComplete,true)}else assert(audit.holds.some(h=>h.jobId===ID))
}
test('missing schema country still reconciles a written foreign country against native India',async()=>{await acquire({address:{addressLocality:'Tokyo: Japan'},expected:0})})
test('missing schema country preserves an ordinary place name',async()=>{await acquire({address:{addressLocality:'Japan Nagar'},expected:1})})
test('missing schema country does not infer a country from Tokyo',async()=>{await acquire({address:{addressLocality:'Tokyo'},expected:1})})
test('scalar schema worksite reconciles its written address region',async()=>{await acquire({address:{addressRegion:'Tokyo: Japan'},scalar:true,expected:0})})
test('schema postal wrapper cannot state a foreign typed country',async()=>{await acquire({address:{postalAddress:{addressCountry:'Japan',addressLocality:'Tokyo'}},expected:0})})
test('schema direct and postal wrapper country declarations must agree',async()=>{await acquire({address:{addressCountry:'India',postalAddress:{addressCountry:'Japan',addressLocality:'Tokyo'}},expected:0})})
test('missing schema country accepts a written country evidenced by a native secondary worksite',async()=>{await acquire({address:{addressLocality:'Bissau, Guinea-Bissau'},secondary:true,expected:1})})
