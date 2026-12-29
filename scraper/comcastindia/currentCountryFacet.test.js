import assert from 'node:assert/strict'
import test from 'node:test'

import { currentNativeSearchPage } from './currentNative20261120.js'

const button = '<button data-facet-type="2" data-id="1269750" aria-label="Remove Country: India Filter">Country: India</button>'
const input = '<input type="checkbox" data-facet-type="2" data-id="1269750" data-display="India" checked>'
const page = (chip, filters, card = '') => `<section id="search-results" data-current-page="1" data-total-pages="1" data-total-job-results="${card ? 1 : 0}" data-records-per-page="10">
  ${chip}<ul id="search-results-list">${card}</ul></section><section id="search-filters">${filters}</section>`

test('the current Comcast applied country and selected checkbox agree on India', () => {
  const result = currentNativeSearchPage(page(button, input))
  assert.equal(result.model.appliedCountry[0].text, 'Country: India')
  assert.equal(result.model.appliedCountry[0].attributes['data-id'], '1269750')
})

test('a missing, differently identified or conflicting checked country cannot authorize the initial India scope', () => {
  const foreign = '<input type="checkbox" data-facet-type="2" data-id="6251999" data-display="Canada" checked>'
  for (const filters of [input.replace(' checked', ''), input.replace('1269750', '42'), input + foreign]) {
    assert.throws(() => currentNativeSearchPage(page(button, filters)), /selected India country facet unavailable/)
  }
})

test('the previous Comcast country-chip contract remains supported', () => {
  const historic = '<button data-facet-type="2" data-facet-display="Country: India">India</button>'
  assert.equal(currentNativeSearchPage(page(historic, input)).model.appliedCountry[0].text, 'India')
})

test('the modern card keeps its anchored title and sibling worksite', () => {
  const card = `<li><div class="search-results-list__content"><h3 class="search-results-list__job-title">
    <a class="search-results-list__job-link" id="job-123" data-job-id="123" href="/job/chennai/analyst/45483/123">Analyst</a>
    </h3><ul><li class="job-location">Chennai, Tamil Nadu</li></ul></div></li>`
  const [role] = currentNativeSearchPage(page(button, input, card)).rows
  assert.equal(role.title, 'Analyst')
  assert.deepEqual(role.nativeLocationLabels, ['Chennai, Tamil Nadu'])
  assert.throws(() => currentNativeSearchPage(page(button, input, card.replace('job-123', 'job-456'))), /current role card title unavailable/)
})
