import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {embeddedListing} from './currentEmbedded20261220.js'

const bytes = readFileSync(new URL('./fixtures/current-listing20261220.html', import.meta.url))
assert.equal(createHash('sha256').update(bytes).digest('hex'), '6bee6443d7b7910c8ed52bfd96539d14a988d48165dfa78eacb4cb0cf3acdd85')
const html = bytes.toString('utf8')
function mutateRows(change) {
  const match = /self\.__next_f\.push\((\[1,.*?\])\)<\/script>/.exec(html)
  const [type, stream] = JSON.parse(match[1])
  let changed = false
  const modified = stream.split('\n').map(line => {
    if (!line.startsWith('6:')) return line
    const value = JSON.parse(line.slice(2))
    const visit = node => {
      if (!node || typeof node !== 'object') return
      if (Object.hasOwn(node, 'jobOpenings')) { change(node.jobOpenings); changed = true }
      else Object.values(node).forEach(visit)
    }
    visit(value)
    return '6:' + JSON.stringify(value)
  }).join('\n')
  assert.equal(changed, true)
  return html.replace(match[0], `self.__next_f.push(${JSON.stringify([type, modified]).replace(/</g, '\\u003c')})</script>`)
}

test('genuine embedded consumer retains 35 rendered summaries separately from 49 advertised openings', () => {
  const view = embeddedListing(html)
  assert.equal(view.rows.length, 35)
  assert.equal(view.advertisedOpenings, 49)
  assert.equal(view.categories.length, 6)
  assert.equal(view.companyIndiaTotal, null)
  assert.equal(view.companyGlobalTotal, null)
  assert.equal(view.lifecycleCleanupAllowed, false)
  assert.equal(view.rows[0].id, '60')
  assert.equal(view.rows[0].url, 'https://webandcrafts.com/careers/job-openings/business-development-manager')
  assert.equal(view.rows.filter(row => row.holds.length === 0).length, 35)
})

test('unreviewed eligibility on one summary holds only that row and preserves its full native record', () => {
  const view = embeddedListing(mutateRows(categories => { categories[0].job_post[0].additionalMandatoryEligibility = 'Professional certification required' }))
  assert.equal(view.rows.length, 35)
  assert.equal(view.rows[0].originalRecord.additionalMandatoryEligibility, 'Professional certification required')
  assert.match(view.rows[0].holds.join(' '), /unreviewed.*additionalMandatoryEligibility/i)
  assert.equal(view.rows.slice(1).every(row => row.holds.length === 0), true)
})

test('a missing literal title/apply href holds its own row without suppressing 34 healthy siblings', () => {
  const changed = html.replaceAll('href="/careers/job-openings/business-development-manager"', 'href="/careers/job-openings/unreviewed-target"')
  const view = embeddedListing(changed)
  assert.match(view.rows[0].holds.join(' '), /native.*(?:anchor|link|href)/i)
  assert.equal(view.rows.slice(1).every(row => row.holds.length === 0), true)
})

test('duplicate native identifiers hold both affected summaries without manufacturing replacement IDs', () => {
  const view = embeddedListing(mutateRows(categories => { categories[0].job_post[1].id = 60 }))
  assert.equal(view.rows.length, 35)
  assert.equal(view.rows.filter(row => row.id === '60').length, 2)
  assert.equal(view.rows.filter(row => row.holds.some(reason => /duplicate/i.test(reason))).length, 2)
  assert.equal(view.rows.slice(2).every(row => row.holds.length === 0), true)
})
