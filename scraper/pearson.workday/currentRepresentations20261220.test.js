import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { listingRow, nativeDetail } from './currentModel20261220.js'

const fixture = JSON.parse(gunzipSync(fs.readFileSync(new URL('./fixtures/current-record-packets-20261220.json.gz', import.meta.url))))
const decoded = fixture.packets.map(packet => JSON.parse(Buffer.from(packet.bodyBase64, 'base64')))
const byIndex = new Map(fixture.provenance.capturedPackets.map((packet, index) => [packet.index, decoded[index]]))
const rows = decoded.filter(value => Array.isArray(value.jobs)).flatMap(value => value.jobs)
const byGuid = new Map(rows.map(row => [row.guid, row]))
const records = decoded.filter(value => typeof value.html_description === 'string')
const config = { buids: [53296, 43695] }, observedAt = '2026-12-20T21:46:57.098Z'
const clone = value => structuredClone(value)
const check = (record, row = byGuid.get(record.guid)) => {
  const beforeRecord = clone(record), beforeRow = clone(row)
  listingRow(row, config)
  const model = nativeDetail(record, row, config, observedAt)
  assert.equal(model.native, record)
  assert.deepEqual(record, beforeRecord)
  assert.deepEqual(row, beforeRow)
  assert.ok(model.html.length > 100 && model.text.length > 100)
  return model
}

test('genuine uppercase and lowercase application GUIDs retain exact native links and full criteria', () => {
  for (const index of [16, 18]) {
    const record = byIndex.get(index)
    const model = check(record)
    assert.equal(model.native.link, record.link)
    assert.equal(model.native.html_description, record.html_description)
  }
})

test('genuine empty optional workplace values remain explicit context beside full native criteria', () => {
  for (const index of [17, 34, 47, 48, 49]) {
    const record = byIndex.get(index)
    assert.equal(JSON.parse(record.other).WorkPlaceTypeCode, '')
    const model = check(record)
    assert.match(model.html, /<dt>WorkPlaceTypeCode<\/dt><dd><\/dd>/)
    assert.equal(model.native.other, record.other)
  }
})

test('genuine India virtual records reconcile absent listing city with native empty city and None fragment', () => {
  for (const index of [19, 50, 66]) {
    const record = byIndex.get(index), row = byGuid.get(record.guid)
    assert.equal(Object.hasOwn(row, 'city_exact'), false)
    assert.equal(record.city_exact, '')
    assert.equal(record.location_exact, 'Virtual, IND')
    assert.equal(record.full_loc, 'city::None@@state::None@@location::Virtual, IND@@country::India')
    check(record, row)
  }
})

test('genuine equal date instants retain both original fractional-second spellings', () => {
  const record = byIndex.get(29), row = byGuid.get(record.guid)
  assert.notEqual(record.date_added, row.date_added)
  assert.equal(Date.parse(record.date_added), Date.parse(row.date_added))
  check(record, row)
})

test('genuine literal F&S occupational code is retained without interpreting a candidate requirement', () => {
  const record = byIndex.get(25)
  assert.ok(record.mapped_moc.includes('F&S-coast-guard'))
  assert.ok(check(record).native.mapped_moc.includes('F&S-coast-guard'))
})

test('five genuine listing asset arrays qualify only for a bounded full native read', () => {
  const assetRows = rows.filter(row => Object.hasOwn(row, 'assets'))
  assert.equal(assetRows.length, 5)
  for (const row of assetRows) {
    const before = clone(row)
    assert.equal(listingRow(row, config), row)
    assert.deepEqual(row, before)
  }
  for (const assets of ['unread attachment', [null], Array(101).fill('<p>text</p>')]) {
    const row = clone(assetRows[0]); row.assets = assets
    assert.throws(() => listingRow(row, config), /native listing assets/)
  }
})

test('listing assets require exact full native asset equality before complete criteria are accepted', () => {
  const record = clone(byIndex.get(16)), row = clone(byGuid.get(record.guid))
  // This synthetic listing variant uses the complete genuine native asset bytes.
  row.assets = Object.values(record.assets)
  check(record, row)
  row.assets = [...row.assets, '<p>Mandatory professional licence required.</p>']
  assert.throws(() => check(record, row), /listing\/native assets differ/)
})

test('application GUID case support does not admit wrong identity, extra query or other authority', () => {
  const original = byIndex.get(16)
  for (const link of [
    'https://de.jobsyn.org/' + '0'.repeat(32) + '10',
    original.link + '?application=other', original.link + '#other',
    original.link.replace('de.jobsyn.org', 'example.com'),
  ]) {
    const record = clone(original); record.link = link
    assert.throws(() => check(record), /native application identity differs/)
  }
})

test('virtual location support keeps independent country, written-location and ambiguity guards', () => {
  const original = byIndex.get(19)
  for (const change of [
    record => { record.country = 'United States' },
    record => { record.full_loc = record.full_loc.replace('city::None', 'city::Singapore') },
    record => { record.all_locations = ['India', 'Singapore'] },
    record => { record.city_exact = ' ' },
  ]) {
    const record = clone(original); change(record)
    assert.throws(() => check(record), /native (?:country|written location)|ambiguous native/)
  }
})

test('equal-date support rejects a changed instant and invalid native date', () => {
  const original = byIndex.get(16)
  for (const value of [new Date(Date.parse(original.date_added) + 1).toISOString(), 'not a date']) {
    const record = clone(original)
    assert.notEqual(Date.parse(value), Date.parse(record.date_added))
    record.date_added = record.date_added_exact = value
    assert.throws(() => check(record), /native\/listing identity or criteria differ: date_added/)
  }
})

test('optional workplace and occupational support still reject unknown criteria and nontext context', () => {
  const original = byIndex.get(16)
  for (const change of [
    record => { record.other = JSON.stringify({ ...JSON.parse(record.other), WorkPlaceTypeCode: false }) },
    record => { record.other = JSON.stringify({ ...JSON.parse(record.other), MandatoryLicence: 'Required' }) },
    record => { record.mapped_moc.push('Mandatory professional licence required') },
  ]) {
    const record = clone(original), row = clone(byGuid.get(record.guid))
    change(record); row.other = record.other
    assert.throws(() => check(record, row), /unreviewed|nontext/)
  }
})

test('genuine inline-closing punctuation is compared without inventing a separating space', () => {
  const record = byIndex.get(71)
  assert.ok(record.assets.asset1.includes('Benefits</a>.'))
  assert.equal(check(record).native.html_description, record.html_description)
})

test('genuine record 31 stays held when its literal asset adds whitespace before punctuation', () => {
  const record = byIndex.get(31)
  assert.ok(record.html_description.includes('Quality Assurance position.'))
  assert.ok(record.description.includes('Quality Assurance position.'))
  assert.ok(record.assets.asset1.includes('Quality Assurance position </a> .'))
  assert.throws(() => check(record), /native Markdown and full HTML criteria differ/)
})

test('inline-boundary comparison does not hide a changed numerical qualification', () => {
  const record = clone(byIndex.get(16)), row = clone(byGuid.get(record.guid)), before = record.description
  record.description = record.description.replace('6+ years', '5+ years')
  assert.notEqual(record.description, before)
  record.text = record.text.replace(before, record.description); row.description = record.description
  assert.throws(() => check(record, row), /native Markdown and full HTML criteria differ/)
})

test('genuine unread images and unexplained literal Markdown remain individual holds', () => {
  for (const index of [28, 52]) assert.throws(() => check(byIndex.get(index)), /unread native criteria element/)
  assert.throws(() => check(byIndex.get(63)), /native (?:other requirement context|Markdown and full HTML criteria differ)/)
})

test('all 57 genuine native records retain 53 complete models and the four explained holds', () => {
  const held = new Set([28, 31, 52, 63].map(index => byIndex.get(index).guid))
  assert.equal(records.length, 57)
  let complete = 0
  for (const record of records) {
    if (held.has(record.guid)) assert.throws(() => check(record))
    else { check(record); complete++ }
  }
  assert.equal(complete, 53)
})
