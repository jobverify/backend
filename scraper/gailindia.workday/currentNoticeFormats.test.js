import assert from 'node:assert/strict'
import test from 'node:test'
import JSZip from 'jszip'
import { readInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { collectNativeNotices } from './collector.js'
import { BOARD, readBoard, readGateRecruitmentNotice, readMedicalNotice } from './parser.js'

const id = 'GAIL/Ranchi/Part time/Doctor/2026'
const title = 'WALK-IN INTERVIEW FOR A PART-TIME MEDICAL CONSULTANT ON TEMPORARY TENURE BASIS'
const detailURL = 'https://www.gailonline.com/careers/currentOpnning/Detailed-Advertisement.docx'
const formURL = 'https://www.gailonline.com/careers/currentOpnning/Application_format.docx'
const board = Buffer.from('<title>GAIL India Limited</title><script>const careerData = { current: ' +
  '`<div class="vacancy-card"><h3>' + title + '</h3><p>ADVERTISEMENT NO: ' + id +
  '</p><p>Post Date: 12.12.2026</p><a href="' + detailURL + '">Detailed Advertisement</a>' +
  '<a href="' + formURL + '">Application Form</a></div>`, events: "" }</script>')

async function makeDocxTransport() {
  const paragraphs = [
    'GAIL (India) Limited(A Government of India Undertaking)',
    'Advt. No.: ' + id + 'Date: 12.12.2026',
    title,
    'GAIL (India) Limited intends to engage a part-time Medical Professional for its Office at Ranchi for the following post.',
    'Post', 'No. of Vacancies', 'Minimum Essential Qualification', 'No. of Visits and Duration', 'Method of Selection',
    'Part-Time Medical Consultant', '1', 'MBBS and post-qualification experience.', 'One visit of 02 hours duration.', 'Walk-in Interview',
    'Date', '28.12.2026', 'Reporting Time', '1100 Hrs.', 'Place of Reporting', 'GAIL office, District Ranchi, Jharkhand – 835303.',
  ]
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<Types/>')
  zip.file('word/document.xml',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    paragraphs.map(value => '<w:p><w:r><w:t>' + value + '</w:t></w:r></w:p>').join('') +
    '</w:body></w:document>')
  const document = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  const reads = []
  const transport = async url => {
    assert.ok([BOARD, detailURL].includes(url))
    reads.push(url)
    const listing = url === BOARD
    return { url, status: 200, bodyComplete: true, body: listing ? board : document,
      headers: { 'content-type': listing ? 'text/html' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } }
  }
  return { reads, transport }
}

const archiveID = 'GAIL/BHOPAL/MED/PART CONSL/01/2026'
const archiveURL = 'https://www.gailonline.com/careers/currentOpnning/Regional-Medical.pdf'
const archiveBoard = '<title>GAIL India Limited</title><script>const careerData = { current: ' +
  '`<div class="vacancy-card"><h3>ENGAGEMENT OF MEDICAL CONSULTANT – WALK-IN MODE</h3>' +
  '<p>ADVERTISEMENT NO: ' + archiveID + '</p><p>Post Date: 09.09.2026</p>' +
  '<a href="' + archiveURL + '">Detailed Advertisement</a></div>`, events: "" }</script>'

function regionalPDF(tableDate = '30 .09.2026') {
  return { pages: [
    'GAIL (INDIA) LIMITED BHOPAL ZONAL OFFICE ENGAGEMENT OF MEDICAL CONSULTANT ADVT NO. ' + archiveID,
    'Temporary visiting medical consultant',
    '# DATE VENUE REPORTING TIME 1 ' + tableDate + ' (Wednesday) ' +
      'GAIL Bhopal Zonal Office, Bhopal, Madhya Pradesh - 462026 11:30 Hrs – 17:00 Hrs 7.3 Candidates',
    '8.9 IMPORTANT DATES # Activity Date 1 Date of Walk-In Interview 30 .09.2026 (Wednesday) 9. IMPORTANT INSTRUCTIONS',
  ].map((text, index) => ({ page: index + 1, text })) }
}

test('GAIL reconciles an older regional medical PDF and counts its ended walk-in separately from unresolved cards', async () => {
  const reads = []
  const transport = async url => {
    reads.push(url)
    assert.ok([BOARD, archiveURL].includes(url))
    return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? archiveBoard : '%PDF-test'),
      headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
  }
  const jobs = await collectNativeNotices({ transport, parsePdf: async () => regionalPDF(), now: () => '2026-12-30T00:00:00Z' })
  assert.deepEqual(reads, [BOARD, archiveURL, BOARD])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
  assert.deepEqual(jobs.nativeCollectionEvidence.archivedMedicalClosures.map(row => row.id), [archiveID])
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('GAIL leaves conflicting regional schedule dates and ongoing walk-in days unresolved', () => {
  const row = readBoard(archiveBoard, '2026-12-30T00:00:00Z').archivedMedicalCandidates[0]
  assert.throws(() => readMedicalNotice(regionalPDF('29.09.2026'), row, '2026-12-30T00:00:00Z'), /does not reconcile/)
  assert.throws(() => readMedicalNotice(regionalPDF(), row, '2026-09-30T18:29:59Z'), /still current/)
  assert.equal(readMedicalNotice(regionalPDF(), row, '2026-09-30T18:30:00Z').kind, 'walk-in-day-ended')
})

test('GAIL reads a detailed DOCX and retains the source posting day and unknown closing time', async () => {
  const { reads, transport } = await makeDocxTransport()
  const jobs = await collectNativeNotices({ transport, now: () => '2026-12-24T07:00:00Z' })
  assert.deepEqual(reads, [BOARD, detailURL, BOARD])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].city, 'Ranchi')
  assert.equal(jobs[0].postingDate, '2026-12-12T00:00:00.000Z')
  assert.equal(jobs[0].closingDate, null)
  assert.equal(jobs[0].nativeFacts.nativeApplicationFormURL, formURL)
  assert.equal(jobs[0].sourceDetailComplete, true)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
})

test('GAIL excludes a DOCX interview once the advertised local day ends', async () => {
  const { reads, transport } = await makeDocxTransport()
  const jobs = await collectNativeNotices({ transport, now: () => '2026-12-28T18:30:00Z' })
  assert.deepEqual(reads, [BOARD, detailURL, BOARD])
  assert.equal(jobs.length, 0)
  assert.equal(jobs.nativeCollectionEvidence.exclusions[0].kind, 'walk-in-day-ended')
  assert.deepEqual(jobs.nativeCollectionEvidence.failures, [])
  assert.equal(jobs.nativeCollectionEvidence.closingInventoryMatches, true)
  assert.equal(jobs.nativeCollectionEvidence.verifiedZeroInventory, false)
  assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
  assert.equal(readInventoryEvidence(jobs).pagesFetched, 3)
  assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
})

test('GAIL excludes a Vijaipur notice only after both reporting days end', () => {
  const row = { id: 'GAIL/VIJP/MED/CONSUL/2/2026', title: 'ENGAGEMENT OF MEDICAL CONSULTANTS ON TEMPORARY TENURE BASIS',
    postedDate: { iso: '2026-12-12T00:00:00.000Z' } }
  const pdf = { pages: Array.from({ length: 8 }, (_, i) => ({
    page: i + 1, text: 'GAIL (INDIA) LIMITED\nPage: ' + (i + 1) + '\nNotice section\n',
  })) }
  pdf.pages[4].text += 'GAIL Hospital, Vijaipur , District - Guna – 473 112 (Madhya Pradesh)'
  pdf.pages[7].text += '10.15 IMPORTANT DATES # Activity Date 1 Walk in Interview for SDMO/GDMO Dec 21, 2026 (10.00 hrs.) ' +
    '2 Walk in Interview for Medical Consultants-Part Time Dec 22, 2026 (10.00 hrs.) 10.16 ADVT: ' + row.id
  assert.throws(() => readMedicalNotice(pdf, row, '2026-12-22T18:29:00Z'), /upcoming walk-in date/)
  const result = readMedicalNotice(pdf, row, '2026-12-22T18:30:00Z')
  assert.equal(result.kind, 'walk-in-days-ended')
  assert.equal(result.nativeFacts.nativeWalkInDates.length, 2)
})

const gateDisciplines = ['Chemical', 'Instrumentation', 'Electrical', 'Mechanical']
const gateTitle = cycle => `CAREER OPPORTUNITIES AS EXECUTIVE TRAINEE THROUGH GATE‐${cycle}`
const advance = { id: 'GAIL/OPEN/ET/1/2026', title: gateTitle(2027), posted: '01.09.2026',
  url: 'https://www.gailonline.com/careers/currentOpnning/GATE-2027-1st-Advertisement.pdf' }
const detailed = { id: 'GAIL/OPEN/ET/2A/2025', title: gateTitle(2026), posted: '20.02.2026', lastDate: '18.03.2026',
  url: 'https://www.gailonline.com/careers/currentOpnning/GATE-2026-Detailed-Advertisement.pdf' }

function gateBoard(...notices) {
  const cards = notices.map(notice => `<div class="vacancy-card"><h3>${notice.title}</h3>` +
    `<p>ADVERTISEMENT NO: ${notice.id}</p><p>Post Date: ${notice.posted}</p>` +
    (notice.lastDate ? `<p>Last Date: ${notice.lastDate} (18:00 Hrs onwards)</p>` : '') +
    `<a href="${notice.url}">Detailed Advertisement</a>${notice.extraLink ?? ''}</div>`).join('')
  return '<title>GAIL India Limited</title><script>const careerData = {current: `' + cards + '`, events: ""}</script>'
}

function gateAdvertisement({ notice, cycle, preview, firstDay, signedDate, vacancyTable }) {
  const employer = 'GAIL (India) Limited (A Government of India Undertaking)'
  const stage = preview ? `GAIL will publish a subsequent advertisement in February ${cycle}.`
    : `GAIL invites applications in the Executive cadre by using GATE‐${cycle} marks.`
  const opening = preview ? 'GAIL website' : 'portal on GAIL’s website'
  return { pages: [
    { page: 1, text: `Page 1 of 2 ${employer} ${notice.title} ${stage} Table‐I Sl. No. ${vacancyTable}` },
    { page: 2, text: `Page 2 of 2 7. IMPORTANT DATES 1 Opening of ${opening} for online submission of application ` +
      `by candidates indicating GATE‐${cycle} Registration Number ${firstDay} February, ${cycle} (1100 Hrs onwards) ` +
      `2 Last date for submission of online application in GAIL by candidates 18 th March, ${cycle} (Till 1800 Hrs) ` +
      `Advt. No.: ${notice.id} Date :${signedDate}` },
  ] }
}

test('GAIL reviews an older advance notice and holds it even during the proposed application window', async () => {
  const vacancyTable = gateDisciplines.map((discipline, index) =>
    `${index + 1} Executive Trainee (${discipline}) Bachelor Degree in Engineering in ${discipline} Category B : HH`).join(' ')
  const pdf = gateAdvertisement({ notice: advance, cycle: 2027, preview: true, firstDay: '17 th',
    signedDate: '01 st September 2026', vacancyTable })

  for (const [clock, state] of [['2026-12-30T09:00:00Z', 'scheduled'], ['2027-02-17T05:30:00Z', 'open']]) {
    const reads = []
    const transport = async url => {
      assert.ok([BOARD, advance.url].includes(url))
      reads.push(url)
      return { url, status: 200, bodyComplete: true, body: Buffer.from(url === BOARD ? gateBoard(advance) : 'native PDF'),
        headers: { 'content-type': url === BOARD ? 'text/html' : 'application/pdf' } }
    }
    const jobs = await collectNativeNotices({ transport, parsePdf: async () => pdf, now: () => clock })
    assert.deepEqual(reads, [BOARD, advance.url, BOARD])
    assert.equal(jobs.length, 0)
    const evidence = jobs.nativeCollectionEvidence
    assert.equal(evidence.nativeNoticeInventory.recentNoticeCards, 0)
    assert.equal(evidence.nativeNoticeInventory.ageExcludedNoticeCards, 0)
    assert.equal(evidence.nativeNoticeInventory.olderApplicationNoticeCards, 1)
    assert.equal(evidence.closingInventoryMatches, true)
    assert.deepEqual(evidence.failures, [])
    const [notice] = evidence.exclusions
    assert.equal(notice.kind, 'advance-recruitment-notice')
    assert.equal(notice.nativeFacts.nativeAdvertisementURL, advance.url)
    assert.equal(notice.nativeFacts.nativePostedDate.iso, '2026-09-01T00:00:00.000Z')
    assert.deepEqual(notice.nativeFacts.applicationWindow, { opensAt: '2027-02-17T05:30:00.000Z',
      closesAt: '2027-03-18T12:30:00.000Z', timezone: 'Asia/Kolkata', state })
    assert.deepEqual(notice.nativeFacts.disciplines.map(role => role.discipline), gateDisciplines)
    assert.ok(notice.nativeFacts.disciplines.every(role => role.minimumQualification && role.nativeVacancyCount === null))
    assert.equal(notice.nativeFacts.nativeVacancyCount, null)
    assert.equal(readInventoryEvidence(jobs).status, 'coverage-gap')
    assert.equal(readInventoryEvidence(jobs).lifecycleCleanupAllowed, false)
  }
})

test('GAIL follows the later deadline card from a GATE cycle until the advertised local day ends', () => {
  const newer = { ...detailed, id: 'GAIL/OPEN/ET/1A/2026', title: gateTitle(2027),
    posted: '16.02.2027', lastDate: '18.04.2027' }
  const html = gateBoard(advance, newer)
  const active = readBoard(html, '2027-04-18T18:29:59Z')
  assert.deepEqual(active.candidates.map(notice => notice.id), [newer.id])
  assert.equal(active.nativeNoticeInventory.recentNoticeCards, 0)
  assert.equal(active.nativeNoticeInventory.ageExcludedNoticeCards, 1)
  const closed = readBoard(html, '2027-04-18T18:30:00Z')
  assert.deepEqual(closed.candidates, [])
  assert.equal(closed.nativeNoticeInventory.ageExcludedNoticeCards, 1)
  assert.equal(closed.nativeNoticeInventory.olderElapsedBoardDeadlineNoticeCards, 1)
  assert.deepEqual(closed.elapsedBoardDeadlines.map(row => [row.id, row.localDeadlineDayEndedAt]),
    [[newer.id, '2027-04-18T18:30:00.000Z']])
})

test('GAIL leaves older dates unresolved when a card has a corrigendum or its ID appears again', () => {
  const revision = { ...detailed, id: 'GAIL/OPEN/ET/3/2025',
    extraLink: '<a href="/careers/currentOpnning/update.pdf">Corrigendum</a>' }
  const copy = { ...detailed, id: detailed.id.toLowerCase() }
  const listing = readBoard(gateBoard(detailed, revision, copy), '2026-12-30T09:00:00Z')
  assert.deepEqual(listing.elapsedBoardDeadlines, [])
  assert.equal(listing.nativeNoticeInventory.ageExcludedNoticeCards, 3)
})

test('GAIL reconciles detailed GATE counts and holds a role without a specific worksite', () => {
  const vacancyRows = ['8 1 4 2 2 17', '9 2 6 3 1 21', '7 1 5 3 0 16', '8 1 3 4 0 16']
  const vacancyTable = gateDisciplines.map((discipline, index) =>
    `${index + 1} Post Name: Executive Trainee (${discipline}) Grade: E2 Pay Scale: ₹ 60,000‐180,000/‐ ` +
    vacancyRows[index] + ' Category B : HH').join(' ') + ' TOTAL 32 5 18 12 3 70 Out of the above 70 vacancies'
  const pdf = gateAdvertisement({ notice: detailed, cycle: 2026, firstDay: '20 nd', signedDate: '-20.02.2026', vacancyTable })
  const clock = '2026-03-18T12:29:59Z'
  const [row] = readBoard(gateBoard(detailed), clock).candidates
  const open = readGateRecruitmentNotice(pdf, row, clock)
  assert.equal(open.kind, 'online-application-worksite-unqualified')
  assert.equal(open.nativeFacts.nativeVacancyCount, 70)
  assert.deepEqual(open.nativeFacts.disciplines.map(role => role.nativeVacancyCount), [17, 21, 16, 16])
  assert.equal(readGateRecruitmentNotice(pdf, row, '2026-03-18T12:30:00Z').kind, 'online-application-window-ended')

  const [wrongDate] = readBoard(gateBoard({ ...detailed, lastDate: '19.03.2026' }), clock).candidates
  assert.throws(() => readGateRecruitmentNotice(pdf, wrongDate, clock), /deadlines disagree/)
  pdf.pages[0].text = pdf.pages[0].text.replace('Out of the above 70', 'Out of the above 71')
  assert.throws(() => readGateRecruitmentNotice(pdf, row, clock), /vacancy total does not reconcile/)
})
