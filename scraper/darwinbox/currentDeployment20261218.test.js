import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { selectReviewedCandidateClient } from './reviewedCandidateClient.js'
const path = '/ms/candidatev2/main.5415e727b50901be.js'
for (const [source, origin] of Object.entries({keyence:'https://keyence.darwinbox.in',stanplus:'https://redhealth.darwinbox.in',perfios:'https://perfios.darwinbox.in'})) {
 const review=JSON.parse(readFileSync(new URL('../'+source+'/reviewedNativeScope.json',import.meta.url)))
 test(source+' admits the current exact previously reviewed read-only client while preserving source shell authority',()=>{
  const release=selectReviewedCandidateClient({source,origin,review},[origin+path])
  assert.ok(release,'Current employer-declared client must reach native inventory reads')
  assert.equal(release.clientSha256,'75e10b5756dd96b1f779d404c8b071664fc6e3453b38ea7389db73565463a17e')
  assert.equal(release.apiContract,'candidate-v2-post-alljobs-v1')
  assert.equal(release.rendererSha256,review.rendererSha256)
  assert.notEqual(release.rendererSha256,'6ee297147c35c95699556a9408537e0558e859bbab6a7232cafba7badc4b4415','Changed shell remains unqualified')
 })
 test(source+' cannot lend its current reviewed client to an unknown tenant or query',()=>{
  assert.equal(selectReviewedCandidateClient({source:'unreviewed',origin,review:{}},[origin+path]),undefined)
  assert.equal(selectReviewedCandidateClient({source,origin:'https://foreign.invalid',review:{}},['https://foreign.invalid'+path]),undefined)
  assert.equal(selectReviewedCandidateClient({source,origin,review},[origin+path+'?changed=1']),undefined)
 })
}
