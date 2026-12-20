import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {parse} from 'acorn'
import {run,ASHBY_JOB_BOARD_URL} from './script.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
const packets=['careers','board','detail'].map(n=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+n+'-20261220.json.gz',import.meta.url))))),ROLE=packets[2].url,ID=ROLE.split('/').at(-1)
function changeDetail(html,mutate){const d=readNativeDocument(html),script=d.nodes(n=>n.tag==='script'&&!n.attrs.src&&/window\.__appData\s*=/.test(n.raw??''))[0],ast=parse(script.raw,{ecmaVersion:'latest'}),assignment=ast.body.find(n=>n.type==='ExpressionStatement'&&n.expression.type==='AssignmentExpression'&&n.expression.left.object?.name==='window'&&n.expression.left.property?.name==='__appData').expression,app=JSON.parse(script.raw.slice(assignment.right.start,assignment.right.end)),schemaNode=d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0],schema=JSON.parse(schemaNode.raw);mutate(app,schema);return html.replace(script.raw,script.raw.slice(0,assignment.right.start)+JSON.stringify(app)+script.raw.slice(assignment.right.end)).replace(schemaNode.raw,JSON.stringify(schema))}
async function acquire({locality,secondary,expected}) {
 let reads=0
 const jobs=await run({requestIntervalMs:0,fetchImpl:async url=>{
  reads++;const packet=packets.find(p=>p.url===url);assert(packet);let html=Buffer.from(packet.bodyBase64,'base64').toString()
  if(url===ASHBY_JOB_BOARD_URL){const api=JSON.parse(html),row=api.jobs.find(r=>r.id===ID);if(locality)row.address={postalAddress:{addressCountry:'India',addressLocality:locality}};if(secondary)row.secondaryLocations.push({location:secondary.name,address:{postalAddress:{addressCountry:secondary.code,addressLocality:secondary.locality}}});html=JSON.stringify(api)}
  if(url===ROLE)html=changeDetail(html,(app,schema)=>{
   if(locality){app.posting.locationAddress={postalAddress:{addressCountry:'India',addressLocality:locality}};schema.jobLocation=[{'@type':'Place',address:{'@type':'PostalAddress',addressCountry:'India',addressLocality:locality}}]}
   if(secondary){app.posting.secondaryLocationNames.push(secondary.name);schema.jobLocation=[...(Array.isArray(schema.jobLocation)?schema.jobLocation:[schema.jobLocation]),{'@type':'Place',address:{'@type':'PostalAddress',addressCountry:secondary.code,addressLocality:secondary.locality}}]}
  })
  return Object.defineProperty(new Response(html,{headers:packet.headers}),'url',{value:url})
 }})
 assert.equal(reads,6);assert.equal(jobs.length,expected);const audit=jobs.nativeCollectionEvidence;assert.equal(audit.observedRecordCount,70);assert.equal(audit.opening.board.model.jobs.length,70);assert.equal(audit.closing.board.model.jobs.length,70);assert.equal(audit.opening.details.length,1);assert.equal(audit.closing.details.length,1);assert.equal(audit.holds.filter(h=>h.reason==='country-unknown').length,9)
 if(!expected)assert(audit.holds.some(h=>h.jobId===ID));else{assert.equal(jobs[0].sourceDetailComplete,true);assert.equal(jobs[0].country,'India');if(secondary)assert.equal(jobs[0].nativeSourceRecord.countries[1].address.postalAddress.addressLocality,secondary.locality)}
}
for(const [name,locality] of [['colon','Tokyo: Japan'],['bullet','Tokyo \u2022 Japan'],['symbol boundary','Tokyo \u2295 Japan'],['hyphenated full country','Tokyo: Guinea-Bissau'],['apostrophe full country','Tokyo \u2022 C\u00f4te d\u2019Ivoire']])test('explicit full country at '+name+' boundary is held',async()=>{await acquire({locality,expected:0})})
for(const secondary of [{code:'GW',name:'Guinea-Bissau',locality:'Bissau, Guinea-Bissau'},{code:'CI',name:'C\u00f4te d\u2019Ivoire',locality:'Abidjan, C\u00f4te d\u2019Ivoire'},{code:'GS',name:'South Georgia & South Sandwich Islands',locality:'Grytviken, South Georgia & South Sandwich Islands'}])test('full native country punctuation and nested names preserve '+secondary.name,async()=>{await acquire({secondary,expected:1})})
test('same native India after a punctuation boundary remains qualified',async()=>{await acquire({locality:'New Delhi: India',expected:1})})
