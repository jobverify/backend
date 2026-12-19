import assert from 'node:assert/strict'
import test from 'node:test'
import {HOMEPAGE_URL,CAREER_PAGE_URL,run} from './script.js'

test('uses the Aculife HTTPS apex hostname covered by its native certificate',()=>{
  assert.equal(HOMEPAGE_URL,'https://aculife.co.in/resource/home.aspx')
  assert.equal(CAREER_PAGE_URL,'https://aculife.co.in/resource/career.aspx')
})

test('does not trust copied company markup returned from the broken www origin',async()=>{
  let calls=0
  await assert.rejects(run({fetchPage:async()=>{
    calls++
    return {status:200,url:'https://www.aculife.co.in/resource/home.aspx',html:'<h1>Aculife Healthcare Private Limited</h1><p>Health is Happiness. We supply1 in every 6 IV fluids &amp; diluents in India.</p><a href="/resource/career.aspx">Career</a><p>corporate@aculife.co.in</p>'}
  }}),/official.*homepage.*authority/i)
  assert.equal(calls,1)
})
