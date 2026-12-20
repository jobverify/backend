import test from 'node:test'
import assert from 'node:assert/strict'
import {extractCareersListings, CAREERS_URL} from './script.js'

test('an apply-labelled anchor must declare its href before it can supply a public role route', () => {
  const body = '<div class="role-card"><p style="color:#000f32">Current Role</p>'
    + '<p>Build products.</p><p>Remote (India)</p><p>Full-time</p>'
    + '<a aria-label="Apply Now">Apply Now</a></div>'
  assert.deepEqual(extractCareersListings(body), [])
  const declared = body.replace('<a ', '<a href="' + CAREERS_URL + 'current-role/" ')
  assert.equal(extractCareersListings(declared)[0].sourceUrl, CAREERS_URL + 'current-role/')
})
