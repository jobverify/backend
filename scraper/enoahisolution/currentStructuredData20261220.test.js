import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
const {run,CAREERS_URL,JOBS_PAGE_URL}=await import('./script.js')
const {readInventoryEvidence}=await import('../../scraper-support/utils/inventoryEvidence.js')
const packets=['careers','jobs'].map(name=>JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-'+name+'-20261220.json.gz',import.meta.url)))))
const markup=(value,attrs='type="application/ld+json"')=>'<script '+attrs+'>'+value+'</script>'
async function control(extra,{closingOnly=false}={}){let reads=0,jobs,error;try{jobs=await run({requestIntervalMs:0,fetchImpl:async url=>{reads++;assert([CAREERS_URL,JOBS_PAGE_URL].includes(url));const p=packets[url===CAREERS_URL?0:1],original=Buffer.from(p.bodyBase64,'base64').toString('utf8'),body=url===JOBS_PAGE_URL&&(!closingOnly||reads===4)?original.replace('</head>',extra+'</head>'):original;if(url===JOBS_PAGE_URL&&(!closingOnly||reads===4))assert.notEqual(body,original,'Mutation must alter genuine job-page bytes');return Object.defineProperty(new Response(body,{status:200,headers:p.headers}),'url',{value:url})}})}catch(e){error=e}return{reads,jobs,error}}
const conflicts=[
 ['array type',JSON.stringify({'@context':'https://schema.org','@type':['JobPosting'],title:'Synthetic contradictory vacancy'})],
 ['mixed type array',JSON.stringify({'@type':['Thing','JobPosting']})],
 ['root array',JSON.stringify([{'@type':'Organization'},{'@type':['JobPosting']}])],
 ['nested graphs',JSON.stringify({'@context':'https://schema.org','@graph':[{'@graph':[{'@type':['JobPosting']}]}]})],
 ['full HTTPS type IRI',JSON.stringify({'@type':['https://schema.org/JobPosting']})],
 ['full HTTP type IRI',JSON.stringify({'@type':'http://schema.org/JobPosting'})],
 ['escaped JSON type','{"@type":"Job\\u0050osting"}'],
 ['malformed JSON','{"@type":["JobPosting"]'],
 ['unqualified type shape',JSON.stringify({'@type':{unread:'JobPosting'}})],
 ['empty structured document',''],
 ['unqualified root primitive','"JobPosting"'],
 ['excessive nested structured context','{"@graph":'.repeat(70)+'{}'+'}'.repeat(70)]
]
for(const[label,value]of conflicts)test('eNoah holds '+label+' before zero qualification and retains complete raw conflict',async()=>{const extra=markup(value),r=await control(extra);assert(r.error,label+' cannot qualify empty/cleanup');assert.match(r.error.message,/native.*(?:vacancy|structured)/i);assert.equal(r.reads,2);const audit=r.error.nativeCollectionEvidence;assert.equal(audit.lifecycleCleanupAllowed,false);assert.equal(audit.sourceListingComplete,false);assert.equal(audit.rawNativeDocuments.length,2);assert(audit.rawNativeDocuments[1].text.includes(extra));assert.equal(r.jobs,undefined)})
test('eNoah unread external JSON-LD cannot authorize zero or trigger an asset read',async()=>{const extra=markup('','type="application/ld+json" src="https://other.example/mandatory-jobs.jsonld"'),r=await control(extra);assert(r.error);assert.match(r.error.message,/structured/);assert.equal(r.reads,2);assert(r.error.nativeCollectionEvidence.rawNativeDocuments[1].text.includes(extra))})
test('eNoah JSON-LD MIME casing and charset preserve typed vacancy semantics',async()=>{const extra=markup('{"@type":["JobPosting"]}','type="Application/LD+JSON; charset=utf-8"'),r=await control(extra);assert(r.error);assert.equal(r.reads,2);assert.equal(r.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)})
test('eNoah closing-only array vacancy invalidates the complete native zero',async()=>{const extra=markup('{"@graph":[{"@type":["JobPosting"]}]}'),r=await control(extra,{closingOnly:true});assert(r.error);assert.equal(r.reads,4);assert.equal(r.error.nativeCollectionEvidence.rawNativeDocuments.length,4);assert(r.error.nativeCollectionEvidence.rawNativeDocuments[3].text.includes(extra));assert.equal(r.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)})
test('eNoah valid organization arrays and breadcrumb graphs preserve the configured native zero',async()=>{const value=[{'@context':'https://schema.org','@type':['Organization','Corporation'],name:'eNoah'},{'@graph':[{'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',name:'Jobs',position:1}]}]}],r=await control(markup(JSON.stringify(value)));assert.ifError(r.error);assert.equal(r.reads,4);assert.equal(readInventoryEvidence(r.jobs).status,'verified-empty');assert.equal(r.jobs.nativeCollectionEvidence.lifecycleCleanupAllowed,true);assert.equal(r.jobs.nativeCollectionEvidence.companyGlobalTotal,null)})
test('eNoah ordinary text mentioning JobPosting is not itself a typed vacancy',async()=>{const r=await control(markup(JSON.stringify({'@type':'Organization',description:'JobPosting is a structured vocabulary term, not an advertised vacancy.'})));assert.ifError(r.error);assert.equal(r.reads,4);assert.equal(readInventoryEvidence(r.jobs).status,'verified-empty')})
test('eNoah an empty valid structured array does not invent vacancies or weaken native zero checks',async()=>{const r=await control(markup('[]'));assert.ifError(r.error);assert.equal(r.reads,4);assert.equal(readInventoryEvidence(r.jobs).status,'verified-empty')})
test('eNoah unread remote type context cannot silently redefine a zero-compatible type',async()=>{const r=await control(markup(JSON.stringify({'@context':'https://other.example/unread-vacancy-context.jsonld','@type':'AdvertisedRole'})));assert(r.error);assert.match(r.error.message,/structured.*context/);assert.equal(r.reads,2);assert.equal(r.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)})
test('eNoah unreviewed local alias context cannot hide an explicit schema vacancy type',async()=>{const r=await control(markup(JSON.stringify({'@context':{Role:'https://schema.org/JobPosting'},'@type':['Role']})));assert(r.error);assert.match(r.error.message,/structured.*context/);assert.equal(r.reads,2);assert.equal(r.error.nativeCollectionEvidence.lifecycleCleanupAllowed,false)})
test('eNoah literal schema contexts in an array preserve harmless organization semantics',async()=>{const r=await control(markup(JSON.stringify({'@context':['https://schema.org/'],'@type':['Organization']})));assert.ifError(r.error);assert.equal(r.reads,4);assert.equal(readInventoryEvidence(r.jobs).status,'verified-empty')})
