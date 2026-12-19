import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {extractListingCards} from './script.js'

const capture=JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-careers-20261206.json.gz',import.meta.url))))
const html=Buffer.from(capture.responses.find(row=>row.status===200).rawBodyBase64,'base64').toString('utf8')
const anchor=html.match(/<a\b[^>]*href="https:\/\/attentiveos\.keka\.com\/careers\/jobdetails\/171019"[^>]*>[\s\S]*?<\/a>/)[0]
const expectedIds=['171019','138041','75208','130016','105579','132695','158975','158971','143786','135792']

test('current careers anchors retain all ten distinct declared native roles',()=>{
 const cards=extractListingCards(html)
 assert.deepEqual(cards.map(card=>card.url.split('/').at(-1)),expectedIds)
 assert.equal(cards[0].title,'Account Executive')
 assert.equal(cards[0].location,'Remote')
 assert.ok(cards.every(card=>card.description.length>100))
 assert.deepEqual(cards.filter(card=>card.location==='India').map(card=>card.url.split('/').at(-1)),['138041','143786'])
})

test('identical cards repeated in country filters are deduplicated by the native URL',()=>{
 assert.equal(extractListingCards(anchor+anchor).length,1)
})

test('different metadata for the same native role cannot be silently discarded',()=>{
 assert.throws(()=>extractListingCards(anchor+anchor.replace('>Account Executive<','>Unrelated title<')),/conflict|disagree/i)
})

test('current cards do not authorize another tenant or an unexpected native route',()=>{
 for(const mutation of [anchor.replace('attentiveos.keka.com','unrelated.keka.com'),anchor.replace('/jobdetails/171019','/apply/171019')]){
  assert.throws(()=>extractListingCards(mutation),/handoff|tenant|native.*URL/i)
 }
})

test('hidden and template cards cannot add a role or conflicting metadata',()=>{
 const unrelated=anchor.replaceAll('171019','999999').replace('>Account Executive<','>Hidden title<')
 const cards=extractListingCards('<div hidden>'+unrelated+'</div><template>'+unrelated+'</template>'+anchor)
 assert.equal(cards.length,1)
 assert.equal(cards[0].title,'Account Executive')
})

test('ambiguous visible title fields keep the current card unqualified',()=>{
 assert.throws(()=>extractListingCards(anchor.replace('</h4>','</h4><h4 class="job-card-title">Other title</h4>')),/title|ambiguous/i)
})

test('the previously supported listing-card shape still extracts its own native role',()=>{
 const old='<div class="careers-page-jobs-listing-card"><p fs-list-field="job-title" class="careers-page-jobs-listing-card-title">Engineer</p><p fs-list-field="job-type" class="careers-page-jobs-listing-card-type">India</p><p fs-list-field="job-description" class="careers-page-jobs-listing-card-description">An original listing summary.</p><a href="https://attentiveos.keka.com/careers/jobdetails/123">Apply</a></div>'
 assert.deepEqual(extractListingCards(old),[{title:'Engineer',location:'India',description:'An original listing summary.',url:'https://attentiveos.keka.com/careers/jobdetails/123'}])
})
