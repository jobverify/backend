import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
export const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/current-contract-20261206.json.gz',import.meta.url))))
export const currentSystechReplay=()=>({requestIntervalMs:0,
 fetchImpl:async()=>assert.fail('Current fixture replay cannot use live transport'),
 fetchText:async url=>{assert.ok(['https://systechusa.com/careers/','https://systechusa.com/careers-us/'].includes(url));return url.endsWith('/careers-us/')?fixture.us:fixture.careers},
 fetchJson:async(url,options)=>{
  assert.equal(options.method,'POST')
  if(url.includes('prod-171.')){assert.equal(options.body,undefined);return structuredClone(fixture.list)}
  const id=JSON.parse(options.body).cr21b_id
  if(url.includes('prod-125.')){const match=fixture.details.find(r=>r.id===id);assert.ok(match);return structuredClone(match.detail)}
  assert.ok(url.includes('prod-133.'));const match=fixture.details.find(r=>r.detail[0]._cr21b_roleid_value===id);assert.ok(match);return structuredClone(match.roles)
 },
})
