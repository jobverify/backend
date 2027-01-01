import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'

export const CAREERS_URL = 'https://www.zimyo.com/about/career/'
const WIDGET_URL = 'https://ats.zimyo.work/jobwidget.js'
const RECRUIT_ROOT = 'https://zimyo.work/recruit/'
const WIDGET_SCRIPT = RECRUIT_ROOT + 'jobwidget.js'
const ROSTER_URL = 'https://ats.zimyo.work/ats/ats/widget/joblist2'

function check(condition, detail) {
  if (!condition) throw new Error('Zimyo public careers widget: ' + detail)
}

function readPublisher(html) {
  const doc = readNativeDocument(html)
  const widgets = doc.nodes(node => node.tag === 'script' && node.attrs.src === WIDGET_URL)
  const organizations = doc.nodes(node => node.tag === 'script' && !node.attrs.src)
    .map(node => /^\s*var\s+USERID\s*=\s*([1-9]\d{0,11})\s*;?\s*$/.exec(node.raw || ''))
    .filter(Boolean)
  check(activeHead(html).titles.some(title => /\bCareer at Zimyo\b/.test(title))
    && widgets.length === 1 && organizations.length === 1
    && doc.nodes(node => node.attrs.id === 'job-listing').length === 1, 'the publisher widget declaration changed')
  return organizations[0][1]
}

function publishedAsset(matches, label) {
  check(matches.length === 1, 'the deployed ' + label + ' changed')
  return RECRUIT_ROOT + 'assets/' + matches[0]
}

function readRoster(text) {
  const { data, code, error } = JSON.parse(text)
  check(code === 200 && error === false && data?.page === 1 && Array.isArray(data.result)
    && Number.isSafeInteger(data.totalCount) && data.totalCount >= 0
    && data.result.length === Math.min(20, data.totalCount), 'the first published roster page did not reconcile')
  return data.totalCount
}

export async function runCurrentWidget({ fetch: fetcher = globalThis.fetch, now = () => new Date().toISOString(), signal } = {}) {
  const deadline = AbortSignal.timeout(35000)
  const activeSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
  async function request(url, fresh = false) {
    activeSignal.throwIfAborted()
    const response = await fetcher(url, { method: 'GET', signal: activeSignal, redirect: 'manual', credentials: 'omit', ...(fresh ? { cache: 'no-store' } : {}) })
    activeSignal.throwIfAborted()
    check(response.url === url, 'unexpected response address')
    return response
  }
  async function get(url, fresh) {
    const response = await request(url, fresh)
    check(response.status === 200, 'HTTP ' + response.status + ' for ' + url)
    const body = await response.text()
    activeSignal.throwIfAborted()
    check(body.trim(), 'empty public response')
    return body
  }

  const organization = readPublisher(await get(CAREERS_URL))
  const migration = await request(WIDGET_URL)
  const target = migration.headers.get('location')
  await migration.body?.cancel()
  check([301, 302, 307, 308].includes(migration.status) && target === WIDGET_SCRIPT,
    'the publisher widget migration changed')
  const widget = await get(WIDGET_SCRIPT)
  check(/\bvar SITE_URL\s*=\s*['"]https:\/\/zimyo\.work\/recruit\/['"]/.test(widget)
    && /\bvar orgId\s*=\s*window\.USERID\b/.test(widget)
    && /document\.getElementById\(['"]job-listing['"]\)/.test(widget)
    && /iframe\.src\s*=\s*SITE_URL\s*\+\s*['"]careerJoblist\/['"]\s*\+\s*btoa\(String\(orgId\)\)/.test(widget),
  'the organization handoff changed')

  const board = RECRUIT_ROOT + 'careerJoblist/' + Buffer.from(organization).toString('base64')
  const page = readNativeDocument(await get(board))
  const shell = publishedAsset(page.nodes(node => node.tag === 'script' && node.attrs.type === 'module')
    .flatMap(node => /^\/recruit\/assets\/(index-[\w-]+\.js)$/.exec(node.attrs.src || '')?.slice(1) || []), 'board shell')
  const client = await get(shell)
  const routes = [...client.matchAll(/\bCareerJoblist=[^;]{0,90}import\(["']\.\/(CareerJoblist-[\w-]+\.js)["']\)/g)]
  check(/\bbaseURL\$1=["']https:\/\/ats\.zimyo\.work\/ats\/ats\/["']/.test(client)
    && /\bWIDGET_JOB_LIST=["']widget\/joblist2["']/.test(client), 'the public roster endpoint changed')
  const route = await get(publishedAsset(routes.map(([, name]) => name), 'board route'))
  check(/\{orgId:([\w$]+)\}=[\w$]+\(\),[\w$]+=atob\(\1\)/.test(route), 'the board no longer decodes the published organization')
  const views = [...route.matchAll(/\bfrom["']\.\/(CareerPage-[\w-]+\.js)["']/g)]
  const view = await get(publishedAsset(views.map(([, name]) => name), 'board view'))
  check(view.includes('.useState(20)') && /\breturn\{id:[\w$]+,per_page:[\w$]+,page:[\w$]+,/.test(view)
    && /\{token:null,url:null==\([\w$]+=[\w$]+\)\?void 0:[\w$]+\.WIDGET_JOB_LIST,params:[\w$]+\}/.test(view),
  'the public roster request changed')

  const params = new URLSearchParams({ id: organization, per_page: '20', page: '1', search_text: '' })
  const url = ROSTER_URL + '?' + params
  const openingCount = readRoster(await get(url))
  const closingCount = readRoster(await get(url, true))
  const sameOrganization = readPublisher(await get(CAREERS_URL, true)) === organization
  const verifiedEmpty = sameOrganization && openingCount === 0 && closingCount === 0
  const observedAt = typeof now === 'function' ? now() : now
  check(Number.isFinite(Date.parse(observedAt)), 'invalid observation clock')
  return attachInventoryEvidence([], {
    status: verifiedEmpty ? 'verified-empty' : 'coverage-gap', surface: board,
    firstParty: sameOrganization, listingComplete: verifiedEmpty, lifecycleCleanupAllowed: false,
    pagesFetched: 2, reportedTotal: sameOrganization && openingCount === closingCount ? closingCount : null,
    indiaFacetCount: verifiedEmpty ? 0 : null, verifiedAt: observedAt,
    reason: verifiedEmpty ? 'Two public widget responses confirm an empty roster for the published organization.'
      : 'The widget roster changed or contains positions whose public details are unverified.',
  })
}
