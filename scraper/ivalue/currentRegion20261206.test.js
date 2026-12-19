import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import {validateIValueFeed,resolveNativeLocations} from './nativeContract.js'

const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./test-data/current-region-20261206.json.gz',import.meta.url))))
const payload=fragment=>JSON.parse(Buffer.from(fixture.responses.find(row=>row.url.includes(fragment)).rawBodyBase64,'base64').toString('utf8'))
const categories=payload('emp-category'),listing=payload('published_jobs')
const regional=listing.data.find(job=>job.locations.includes('1565'))

test('current iValue South Asia role remains country-unqualified without rejecting 28 country-qualified India rows',()=>{
 const feed=validateIValueFeed(listing,categories,{now:fixture.capturedAt})
 assert.equal(feed.total,34)
 assert.equal(feed.rows.filter(row=>row.scope.indiaLocations.length).length,28)
 const unknown=feed.rows.filter(row=>row.scope.unresolvedLocations?.length)
 assert.equal(unknown.length,1)
 assert.equal(unknown[0].record.id,'6e348f94-ecff-4688-b9e9-5b0deff010b1')
 assert.deepEqual(unknown[0].scope.locations,[{id:'1565',name:'South Asia',countryCode:null}])
 assert.equal(unknown[0].scope.indiaLocations.length,0)
 assert.deepEqual(unknown[0].scope.unresolvedLocations,unknown[0].scope.locations)
})

test('an unsupported iValue location still cannot become India',()=>{
 const changed=structuredClone(categories)
 changed.value['1565'].name='Unreviewed office'
 assert.throws(()=>resolveNativeLocations(regional,changed),/Unreviewed native location/)
})

test('a country assertion cannot silently override the unqualified regional workplace',()=>{
 assert.throws(()=>resolveNativeLocations({...regional,country:'IN'},categories),/country conflicts/)
})
