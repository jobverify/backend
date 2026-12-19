import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewRecruitmentHandoffs} from './configuredScope20261206.js'
const page='https://www.crestdata.ai/careers/'
test('an unreviewed recruiting alternate without a media type is not a same-page representation',()=>{
 assert.throws(()=>reviewRecruitmentHandoffs('<link rel="alternate" href="https://jobs.example.invalid/other/">',page),/additional recruiting handoff/)
})
test('only the exact reviewed same-page oEmbed URL and media type are accepted',()=>{
 const url='https://www.crestdata.ai/wp-json/oembed/1.0/embed?url='+encodeURIComponent(page)
 assert.deepEqual(reviewRecruitmentHandoffs('<link rel="alternate" type="application/json+oembed" href="'+url+'">',page),[])
 assert.throws(()=>reviewRecruitmentHandoffs('<link rel="alternate" href="'+url+'">',page),/additional recruiting handoff/)
})
