import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createFirstPartyDocumentReader, firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { requireNativeHttpResponse } from '../../scraper-support/shared/nativeHttpResponse.js'
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { isHttpAccessChallenge } from '../../scraper-support/utils/fetch.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'

export const SOURCE = 'ntt'
export const COMPANY = 'NTT'
export const CAREERS_URL = 'https://group.ntt/jp/careers_group/message/'
export const RESEARCH_CAREERS_URL = 'https://www.ntt-labs.jp/saiyo/'
export const MID_CAREER_URL = 'https://www.ntt-labs.jp/saiyo/career/index.html'
export const BOARD_URL = 'https://ntt-rd.snar.jp/index.aspx'
export const DISPOSITION = 'official-parent-research-board-observed'
export const VERIFIED_ON = '2026-12-29'
export const VERIFIED_SURFACE_SUMMARY = 'NTT’s group recruiter publishes a separate NTT R&D hiring board. The reader reconciles its visible role cards and holds their worksites and criteria until they can be verified.'

const groupTitle = 'NTTグループ採用メッセージ | NTTグループ採用情報 | NTT'
const boardTitle = 'NTT R&D 経験者採用'
const intakeTitle = 'NTT R&D mid-career recruitment (3+ years of work experience)'
const check = (condition, message) => {
  if (!condition) throw firstPartyFailure(SOURCE, message, { failureKind: 'coverage_gap' })
}

function publisherDocument(page, title) {
  const challenge = isHttpAccessChallenge({ headers: { get: name => page.headers[name] } })
  if (challenge) throw firstPartyFailure(SOURCE, 'Public recruiting response requires access verification', {
    status: page.status, httpStatus: page.status, accessChallenge: true, failureKind: 'blocked_or_access_denied', upstreamOutage: true,
  })
  const titles = activeHead(page.body).titles
  check(titles.length === 1 && titles[0] === title, 'Recruiting publisher title changed')
  return readNativeDocument(page.body)
}

function declaresLink(doc, base, url, label) {
  return doc.nodes(node => node.tag === 'a' && node.attrs.href && URL.canParse(node.attrs.href, base))
    .some(node => new URL(node.attrs.href, base).href === url && (!label || doc.text(node) === label))
}

function readBoard(page) {
  const doc = publisherDocument(page, boardTitle)
  const main = doc.nodes(node => node.tag === 'main')
  check(main.length === 1, 'Public research listing container changed')
  const cards = doc.nodes(node => node.tag === 'div' && /^rpt_GroupItem_customBg_\d+$/.test(node.attrs.id ?? ''), main[0])
  const counts = new Set(doc.nodes(node => ['span', 'div', 'p'].includes(node.tag)).flatMap(node =>
    [...doc.text(node).matchAll(/フィルターで絞り込む\s*\(\s*(\d+)件\s*\)/g)].map(match => Number(match[1]))))
  check(counts.size === 1 && counts.has(cards.length), 'Visible role-card count disagrees with the public board total')

  const titles = cards.map((card, index) => {
    const headings = doc.nodes(node => node.tag === 'h3', card)
    check(card.attrs.id === `rpt_GroupItem_customBg_${index}` && headings.length === 1, 'Duplicate or malformed public role card')
    const title = doc.text(headings[0])
    const links = doc.nodes(node => node.tag === 'a' && /^javascript:__doPostBack\('[^']+\$lkb_Title',''\)$/i.test(node.attrs.href ?? ''), headings[0])
    check(title && links.length === 1, 'Public role title control changed')
    return title
  })
  check(new Set(titles).size === titles.length, 'Public board repeated a role title')
  return titles
}

export async function run(options = {}) {
  const fetchPage = options.fetchImpl || globalThis.fetch
  const transport = options.fetchPage || options.fetchText ? options : {
    ...options,
    async fetchImpl(url, init) {
      const response = await fetchPage(url, init)
      await requireNativeHttpResponse(response, url, { context: 'NTT R&D public recruiting', signal: init.signal, callerSignal: options.signal })
      return response
    },
  }
  const io = createFirstPartyDocumentReader(transport, { source: SOURCE, urls: [CAREERS_URL, RESEARCH_CAREERS_URL, MID_CAREER_URL, BOARD_URL] })
  try {
    const directory = publisherDocument(await io.read(CAREERS_URL), groupTitle)
    const parent = directory.nodes(node => node.tag === 'td' || node.tag === 'p')
      .some(node => /NTT R&Dは[^。]*持株会社・NTT株式会社に所属/.test(directory.text(node)))
    check(parent && declaresLink(directory, CAREERS_URL, RESEARCH_CAREERS_URL, 'NTT R&D 新卒採用情報'),
      'The parent’s research recruiting declaration changed')

    const research = publisherDocument(await io.read(RESEARCH_CAREERS_URL), 'NTT R&D 採用')
    check(declaresLink(research, RESEARCH_CAREERS_URL, 'https://group.ntt/jp/rd/')
      && declaresLink(research, RESEARCH_CAREERS_URL, MID_CAREER_URL, '経験者採用TOP'), 'The NTT R&D careers handoff changed')
    const midCareer = publisherDocument(await io.read(MID_CAREER_URL), '経験者採用｜NTT R&D 採用')
    check(declaresLink(midCareer, MID_CAREER_URL, BOARD_URL, '現在募集中のポジション'), 'The mid-career board declaration changed')

    const opening = readBoard(await io.read(BOARD_URL))
    const closing = readBoard(await io.read(BOARD_URL))
    check(opening.length === closing.length && opening.every((title, index) => title === closing[index]), 'Public research roster changed during collection')
    const vacancyTitles = opening.filter(title => title !== intakeTitle)
    const stats = io.stats()
    const now = typeof options.now === 'function' ? options.now() : options.now
    const checkedAt = new Date(now ?? Date.now()).toISOString()
    const result = attachSourceObservationEvidence([], { source: SOURCE, recordKind: 'mixed', observedRecordCount: opening.length,
      observedVacancyCount: vacancyTitles.length, sourceScopeComplete: false })
    attachInventoryEvidence(result, { status: 'coverage-gap', surface: BOARD_URL, firstParty: true, listingComplete: false,
      pagesFetched: stats.requests, reportedTotal: null, indiaFacetCount: null, verifiedAt: checkedAt,
      reason: 'NTT R&D public roster reconciled; original role criteria and worksites remain unverified' })
    await options.onAudit?.({ source: SOURCE, checkedAt, observedNativeRecords: opening.length,
      observedVacancyTitles: vacancyTitles.length, generalIntakeRows: opening.length - vacancyTitles.length,
      confirmedIndiaJobs: 0, companyIndiaTotal: null, companyPublicTotal: null, lifecycleCleanupAllowed: false, ...stats })
    io.check()
    return result
  } finally {
    io.close()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { saveToDB, saveToFile } = await import('../../scraper-support/utils/saveToDB.js')
  const jobs = await run()
  if (process.argv.includes('--dry-run')) saveToFile(jobs, path.join(path.dirname(fileURLToPath(import.meta.url)), 'jobs.json'))
  else await saveToDB(jobs, SOURCE)
}
