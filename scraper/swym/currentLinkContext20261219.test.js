import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {readCurrentBoard} from './currentConfiguredBoard20261120.js'
import {readPositiveDetail} from './currentPositiveBoard20261206.js'

const BOARD='https://wellfound.com/company/swym/jobs',culture='https://stories.getswym.com/p/swymming-not-sinking-a-guide-to-our?utm_source=publication-search'
const load=file=>{const f=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/'+file,import.meta.url)))),packets=f.packets??f.responses,body=url=>Buffer.from(packets.find(p=>p.requestedUrl===url).bodyBase64,'base64').toString('utf8'),board=readCurrentBoard(body(BOARD)),entry=board.nativeJobs[0];return{board,entry,html:body(entry.url)}}
const genuine=load('current-facets-full-20261219.json.gz')
function changeOriginalCriteria(transform){
 let html=genuine.html;const node=readNativeDocument(html).nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0],schema=JSON.parse(node.raw)
 const changed=transform(schema.description);assert.notEqual(changed,schema.description);schema.description=changed
 html=html.replace(node.raw,JSON.stringify(schema).replaceAll('<','\\u003c'))
 const rendered=readNativeDocument(html,{sourceRanges:true}).nodes(n=>n.attrs.id==='job-description')[0]
 return html.slice(0,rendered.sourceOpenEnd)+changed+html.slice(rendered.sourceCloseStart)
}
function reference(html,replace){
 const d=readNativeDocument(html,{sourceRanges:true}),nodes=d.nodes(n=>n.tag==='p'&&d.nodes(a=>a.tag==='a'&&a.attrs.href===culture,n).length===1)
 assert.equal(nodes.length,1);const n=nodes[0],original=html.slice(n.sourceStart,n.sourceEnd)
 assert.ok(original.startsWith('<p>')&&original.endsWith('</p>'))
 return html.slice(0,n.sourceStart)+replace(original)+html.slice(n.sourceEnd)
}
for(const file of ['current-facets-full-20261219.json.gz','current-positive-20261206.json.gz'])test('reviewed whole informational context preserves original full criteria: '+file,()=>{
 const {html,entry,board}=load(file),copy=html,value=readPositiveDetail(html,entry,board)
 assert.equal(value.fullOriginalCriteriaQualified,true);assert.equal(value.descriptionHTML,value.model.description);assert.ok(value.description.includes(culture));assert.ok(value.description.includes('Round 6 - HR Call'));assert.ok(value.description.includes('We are an equal opportunity employer committed to building a diverse, inclusive team.'));assert.equal(html,copy)
})
for(const [name,edit] of [
 ['original reviewer list ancestor',html=>reference(html,p=>'<ul><li><p><strong>Mandatory job eligibility requirements:</strong> all required qualifications are defined by the linked document below and must be met to qualify.</p>'+p+'</li></ul>')],
 ['new ancestor without any trigger words',html=>reference(html,p=>'<ul><li>'+p+'</li></ul>')],
 ['nonadjacent preceding requirements',html=>'<p>Eligibility for this vacancy depends on satisfying every condition in the culture guide referenced later in this description.</p>'+html],
 ['nonadjacent following requirements',html=>html+'<p>The linked culture document above defines further required qualifications for this role.</p>'],
 ['changed informational section before otherwise untouched paragraph',html=>reference(html,p=>'<p><strong>Full role specification</strong></p>'+p)],
 ['relocated unchanged standalone paragraph',html=>{let saved;const rest=reference(html,p=>{saved=p;return''});return saved+rest}],
])test('whole native criteria context holds '+name,()=>{
 const html=changeOriginalCriteria(edit),d=readNativeDocument(html),s=JSON.parse(d.nodes(n=>n.tag==='script'&&n.attrs.type==='application/ld+json')[0].raw),rendered=d.nodes(n=>n.attrs.id==='job-description')[0]
 const authored=readNativeDocument(s.description);assert.equal(authored.text(authored.nodes(n=>n.tag==='root')[0]),d.text(rendered));assert.ok(s.description.includes(culture));assert.throws(()=>readPositiveDetail(html,genuine.entry,genuine.board),e=>e.failureKind==='parser_or_contract_error')
})
