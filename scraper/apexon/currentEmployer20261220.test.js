import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readNativeRole} from './nativeInventory.js'
import {createApexonScraper} from './script.js'
import {readInventoryEvidence} from '../../scraper-support/utils/inventoryEvidence.js'
import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-employer-20261220.json.gz',import.meta.url))))
const packets=fixture.packets,firstURL=packets[3].url
const body=packet=>Buffer.from(packet.bodyBase64,'base64').toString('utf8')
const first=body(packets[3])
const prefix='Apexon is a digital-first technology services firm specialising in accelerating business transformation'
const currentApplication='https://apexon.talentrecruit.com/career-page/apply/U2FsdGVkX18Qtoq2P1nCIWIvxses7yzqxAkHKr1oJhI%253D'
const replay=async(change=html=>html)=>{
  const calls=[]
  const jobs=await createApexonScraper().run({now:()=>packets[0].startedAt,fetchText:async(url,options)=>{
    calls.push(url);assert.equal(options.includeResponseMetadata,true)
    const packet=packets.find(p=>p.url===url)
    if(!packet)throw Object.assign(Error('Recorded response boundary: next role is not in this four-response fixture'),{abortRetries:true})
    return {status:packet.status,url:packet.finalURL,html:url===firstURL?change(body(packet)):body(packet)}
  }})
  return {jobs,calls}
}

test('December20 employer fixture retains four original complete responses and provenance',()=>{
  assert.equal(packets.length,4)
  assert.equal(fixture.provenance.phase,'before-production-repair')
  for(const packet of packets){
    const bytes=Buffer.from(packet.bodyBase64,'base64')
    assert.equal(packet.status,200);assert.equal(packet.finalURL,packet.url)
    assert.equal(bytes.length,packet.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.sha256)
  }
})

test('current original British-spelling employer statement retains full native criteria',()=>{
  const role=readNativeRole(first)
  assert.equal(role.title,'Senior Solution Architect – M&A Integration')
  assert.equal(role.requisitionId,'7708')
  assert.equal(role.location,'Bengaluru, Karnataka, India')
  assert.ok(role.employerStatement.startsWith(prefix))
  assert.equal(role.applyUrl,currentApplication)
  assert.ok(role.description.length>6200)
  for(const criterion of ['10+ years in IT','5+ years supporting M&A','AWS and Microsoft Azure',
    'Laboratory Information Management Systems (LIMS)','Job Location','All genuine openings are listed on our official Careers page.']){
    assert.ok(role.description.includes(criterion),criterion)
  }
})

test('the previously accepted US spelling remains accepted in a labelled synthetic control',()=>{
  const role=readNativeRole(first.replace(prefix,prefix.replace('specialising','specializing')))
  assert.equal(role.requisitionId,'7708')
  assert.ok(role.employerStatement.startsWith(prefix.replace('specialising','specializing')))
})

test('a new mandatory criterion remains in the complete description',()=>{
  const criterion='Additional mandatory qualification: proven regulated manufacturing integration experience.'
  const changed=first.replace('Mandatory Skills Required','Mandatory Skills Required</p><p>'+criterion)
  assert.ok(readNativeRole(changed).description.includes(criterion))
})

for(const [label,change] of [
  ['an unrelated employer',html=>html.replace(prefix,prefix.replace('Apexon','Other Company'))],
  ['an unreviewed employer formulation',html=>html.replace(prefix,'Apexon is a staffing intermediary recruiting for unrelated employers')],
  ['duplicate active employer evidence',html=>html.replace(prefix,prefix+'</p><p>'+prefix)],
  ['a different application tenant',html=>html.replace(currentApplication,currentApplication.replace('apexon.talentrecruit.com','other.talentrecruit.com'))],
  ['an application query',html=>html.replace(currentApplication,currentApplication+'?tenant=other')],
  ['an application fragment',html=>html.replace(currentApplication,currentApplication+'#other')],
]){
  test('current employer profile rejects '+label,()=>{
    assert.throws(()=>readNativeRole(change(first)),/native employer, application or full criteria changed/)
  })
}

test('acquisition retains the verified first role at the genuine recorded boundary',async()=>{
  const {jobs,calls}=await replay()
  assert.equal(jobs.length,1);assert.equal(jobs[0].requisitionId,'7708')
  assert.equal(jobs[0].country,'India');assert.equal(jobs[0].sourceDetailComplete,true)
  assert.ok(jobs[0].jobDescription.includes('Laboratory Information Management Systems (LIMS)'))
  assert.equal(jobs[0].sourceScopeComplete,false);assert.equal(jobs[0].lifecycleCleanupAllowed,false)
  assert.equal(jobs[0].nativeBoardListingComplete,false)
  assert.match(jobs[0].nativeCollectionFailures[0].reason,/Recorded response boundary/)
  assert.equal(jobs[0].nativeCollectionFailures[0].requisitionId,'7099')
  assert.equal(calls.length,5)
  assert.equal(readInventoryEvidence(jobs).listingComplete,false)
})

test('current employer wording cannot override contradictory role country',async()=>{
  await assert.rejects(replay(html=>html.replaceAll('Bengaluru, Karnataka, India','Bengaluru, Karnataka, Canada')),
    /native detail requisition, title or country identity changed/)
})

test('current employer wording cannot override another requisition',async()=>{
  await assert.rejects(replay(html=>{
    const doc=readNativeDocument(html,{sourceRanges:true})
    const refs=doc.nodes(node=>node.tag==='p'&&doc.hasClass(node,'job-code-text'))
    assert.equal(refs.length,1)
    const node=refs[0],original=html.slice(node.sourceStart,node.sourceEnd)
    const changed=original.replace('7708','9999');assert.notEqual(changed,original)
    const updated=html.slice(0,node.sourceStart)+changed+html.slice(node.sourceEnd)
    assert.equal(readNativeRole(updated).requisitionId,'9999')
    return updated
  }),
    /native detail requisition, title or country identity changed/)
})
