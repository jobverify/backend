import assert from 'node:assert/strict'
import test from 'node:test'

import { worksiteDisplay } from '../../scraper/blueconic/nativeBamboo.js'
import { matchesRenderedSkillsHeadings } from '../../scraper/eptura/nativeRun.js'
import { groupWidgetPostings } from '../../scraper/fortanix/parser.js'
import { roleWorksiteSentences } from '../../scraper/gigamon/native.js'
import { extractActiveDescription, readNativeDocument } from '../utils/activeNativeHtml.js'

test('BlueConic uses the Pune municipality in a compound India address', () => {
  const address = { city: 'Veerbhadra Nagar', state: 'Baner, Pune, Maharashtra' }
  assert.deepEqual(worksiteDisplay(address, 'India'), {
    city: 'Pune', state: 'Maharashtra', location: 'Veerbhadra Nagar, Baner, Pune, Maharashtra, India',
  })
  assert.deepEqual(worksiteDisplay({ city: 'Pune', state: 'Maharashtra' }, 'India'), {
    city: 'Pune', state: 'Maharashtra', location: 'Pune, Maharashtra, India',
  })
})

const requirements = 'Build and maintain reliable integrations and test them with the operations team.'
const preferred = 'Experience with troubleshooting complex integrations is preferred.'
const outcomes = 'Document integrations and measure how often support requests are resolved.'
const skills = '<h3>What You Will Bring</h3><p>' + requirements + '</p><h3>Preferred Qualifications</h3><p>'
  + preferred + '</p><h2>What Success Looks Like</h2><p>' + outcomes + '</p>'
const schemaSkills = '<h3>About You</h3><p>' + requirements + '</p><p>' + preferred + '</p><p>' + outcomes + '</p>'
  + '<h3>Benefits</h3><p>Native benefits section.</p>'
const renderSkills = value => readNativeDocument('<div id="skills-body"><script type="application/json" '
  + 'data-component-name="External::Careerspage::Renderrichtrixcontent">'
  + JSON.stringify({ htmlString: value }) + '</script></div>')

test('Eptura corroborates multiple rendered headings even when the structured section omits them', () => {
  const section = { key: 'skills_knowledge_expertise', header: 'About You', html: skills, text: extractActiveDescription(skills) }
  assert.ok(matchesRenderedSkillsHeadings(renderSkills(skills), section, schemaSkills))
  assert.ok(!matchesRenderedSkillsHeadings(renderSkills(skills.replace('Preferred Qualifications', 'Other')), section, schemaSkills))
  assert.ok(!matchesRenderedSkillsHeadings(renderSkills(skills), section, schemaSkills.replace(preferred, 'Different qualifications.')))
  assert.ok(!matchesRenderedSkillsHeadings(renderSkills(skills.replace('<h2>', '<p>').replace('</h2>', '</p>')), section, schemaSkills))
})

const workableVariant = (region, country, countryCode) => ({
  shortcode: 'ABCDEF1234', title: 'Support Engineer', code: '42', country, city: '', state: region,
  url: 'https://apply.workable.com/j/ABCDEF1234', application_url: 'https://apply.workable.com/j/ABCDEF1234/apply',
  published_on: '2026-12-22',
  locations: [{ country, countryCode, region, city: '', hidden: false }],
})

test('Fortanix groups distinct location variants by the unchanged native requisition identity', () => {
  const germany = workableVariant('Berlin', 'Germany', 'DE')
  const austria = workableVariant('Vienna', 'Austria', 'AT')
  const [role] = groupWidgetPostings([germany, austria])
  assert.deepEqual(role.locations.map(location => location.country), ['Austria', 'Germany'])
  assert.equal(role.variants.length, 2)
  assert.throws(() => groupWidgetPostings([germany, { ...austria, title: 'Different role' }]), /conflicting non-location fields/)
  assert.throws(() => groupWidgetPostings([germany, germany]), /Duplicate native primary location variant/)
})

test('Gigamon distinguishes a worksite statement from a word inside a technical description', () => {
  assert.deepEqual(roleWorksiteSentences('Develop JSON-based integrations. This position is in Chennai, Tamil Nadu.'), [
    { context: 'This position is in Chennai, Tamil Nadu.', assignedPlace: 'Chennai' },
  ])
  assert.deepEqual(roleWorksiteSentences('The role is based in Melbourne, Australia.'), [
    { context: 'The role is based in Melbourne, Australia.', assignedPlace: 'Melbourne' },
  ])
})
