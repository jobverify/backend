import assert from 'node:assert/strict'
import test from 'node:test'
import { document } from '../../scraper-support/shared/rmkNativePairHtml.js'
import { createSourceConfig, hasCompleteBallDescription } from './parser.js'

const company = '<p>We make packaging for customers worldwide. Our manufacturing teams build reliable production processes across many plants.</p>'.repeat(3)
const duties = '<p>Inspect machining fixtures, calibrate gauges, and clean tools at the start of each shift. Document tolerances and coordinate repairs with maintenance staff.</p>'
const requirements = '<p>Experience with precision measurement, mechanical fitting, and documented safety procedures is required.</p>'
const check = html => {
  const doc = document('<div itemprop="description">' + html + '</div>')
  return hasCompleteBallDescription(doc, doc.nodes(node => node.attrs.itemprop === 'description')[0])
}

test('Ball accepts an authored Accountabilities and Qualifications layout', () => {
  assert.equal(check(company + '<strong>Accountabilities</strong>' + duties
    + '<strong>Qualifications &amp; Experience</strong>' + requirements), true)
})

test('Ball still requires content under both headings in its alternative layout', () => {
  assert.equal(check(company + '<strong>Accountabilities</strong><strong>Qualifications &amp; Experience</strong>' + requirements), false)
  assert.equal(check(company + '<strong>Accountabilities</strong>' + duties + '<strong>Qualifications &amp; Experience</strong>'), false)
})

test('Ball closing checks tolerate tied listing order and detect a changed posting', () => {
  const { pageFingerprint } = createSourceConfig()
  const first = { id: '100001', title: 'Tooling Engineer', country: 'India' }
  const second = { id: '100002', title: 'Quality Engineer', country: 'India' }
  const page = records => ({ records, reportedTotal: 2, errors: [] })
  assert.equal(pageFingerprint(page([first, second])), pageFingerprint(page([second, first])))
  assert.notEqual(pageFingerprint(page([first, second])),
    pageFingerprint(page([second, { ...first, country: 'United States' }])))
})
