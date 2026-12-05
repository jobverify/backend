import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {CAREERS_URL,hasOfficialCareersSignal,extractPublicListings} from './script.js'
const {packet}=JSON.parse(gunzipSync(fs.readFileSync(new URL('./test-data/current-tls-failure-20261129.json.gz',import.meta.url)))),bytes=Buffer.from(packet.bodyBase64,'base64')
test('the genuine configured-entry TLS failure has no origin HTTP status or current page body',()=>{assert.equal(packet.url,CAREERS_URL);assert.equal(packet.method,'GET');assert.equal(packet.exitCode,60);assert.equal(packet.status,0);assert.equal(packet.metadata.response_code,0);assert.equal(packet.bodyComplete,false);assert.match(packet.stderr,/SEC_E_UNTRUSTED_ROOT/);assert.equal(bytes.length,0);assert.equal(createHash('sha256').update(bytes).digest('hex'),packet.bodySHA256);assert.equal(packet.terminalAccessDenial,false)})
test('absent current employer and native role evidence cannot produce empty or qualified job rows',()=>{assert.equal(hasOfficialCareersSignal(bytes.toString('utf8')),false);assert.throws(()=>extractPublicListings(bytes.toString('utf8')),/verified Ausweg careers surface/);assert.equal(packet.bodyOriginalRetained,true)})
