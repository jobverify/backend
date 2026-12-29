import { createHash } from 'node:crypto'
import { parse } from 'acorn'
import { firstPartyFailure } from '../../scraper-support/native-sources/boundedFirstPartyDocuments.js'
import { createCurrentNativeReader } from '../../scraper-support/native-sources/boundedCurrentNativeRead20261106.js'
import { activeIframeDeclarations, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { ACCEDERE_CATALOG } from './catalog.js'

const { source, companyCareerPage: homepage, aboutPageUrl: about, contactPageUrl: contact } = ACCEDERE_CATALOG
const knownPages = [homepage, about, contact]
const recruitingPath = /(?:^|\/)(?:careers?|jobs?|vacanc(?:y|ies)|openings|hiring|work-with-us|join-us)(?:[-/]|$)/i
const recruitingLabel = /\b(?:careers?|vacancies|open roles|current openings|open positions|work with us|join our team)\b/i
const recruitingHost = /(?:^|\.)(?:greenhouse\.io|ashbyhq\.com|lever\.co|myworkdayjobs\.com|smartrecruiters\.com)$/i
const fail = (message, fields) => firstPartyFailure(source, message, {
  failureKind: 'coverage_gap', sourceScopeComplete: false, ...fields,
})

const one = (items, label) => {
  if (items.length !== 1) throw fail('Expected one ' + label)
  return items[0]
}
const ident = (node, name) => node?.type === 'Identifier' && node.name === name
const literal = (node, value) => node?.type === 'Literal' && node.value === value
const method = (call, object, name) => call?.type === 'CallExpression' && call.callee.type === 'MemberExpression'
  && !call.callee.computed && ident(call.callee.object, object) && ident(call.callee.property, name)
const property = (node, name) => one((node?.properties ?? []).filter(prop => prop.type === 'Property'
  && !prop.computed && (ident(prop.key, name) || literal(prop.key, name))), name + ' property').value

function readRoutes(program) {
  let body
  try { body = parse(program, { sourceType: 'module', ecmaVersion: 'latest' }).body } catch (cause) {
    throw fail('Required public router module could not be decoded', { cause })
  }
  const vars = body.filter(node => node.type === 'VariableDeclaration').flatMap(node => node.declarations)
  const routes = one(vars.filter(node => ident(node.id, 'routes')), 'public route table').init
  const router = one(vars.filter(node => ident(node.id, 'router')), 'public router').init
  const appCalls = body.filter(node => node.type === 'ExpressionStatement').map(node => node.expression)
  if (routes?.type !== 'ArrayExpression' || !method(router, 'VueRouter', 'createRouter')
    || !ident(property(router.arguments[0], 'routes'), 'routes')
    || !appCalls.some(call => method(call, 'app', 'use') && ident(call.arguments[0], 'router'))
    || !appCalls.some(call => method(call, 'app', 'mount') && literal(call.arguments[0], '#app'))) {
    throw fail('Public route table is no longer bound to the active site')
  }
  const paths = routes.elements.map(entry => {
    const path = property(entry, 'path')
    if (path.type !== 'Literal' || typeof path.value !== 'string'
      || !/^\/(?:[a-z0-9._-]+(?:\/[a-z0-9._-]+)*\/?)?$/i.test(path.value)
      || new URL(path.value, homepage).pathname !== path.value) {
      throw fail('Public route table includes a dynamic or unsupported path')
    }
    return path.value
  })
  if (new Set(paths).size !== paths.length
    || !knownPages.every(url => paths.includes(new URL(url).pathname))) {
    throw fail('Public company route table changed')
  }
  return paths
}

const declaresRecruitingLink = (href, label) => {
  if (!href || href.startsWith('#') || !URL.canParse(href, homepage)) return false
  const url = new URL(href, homepage)
  return ['https:', 'http:'].includes(url.protocol)
    && (recruitingPath.test(url.pathname) || recruitingHost.test(url.hostname) || recruitingLabel.test(label))
}

function inspect(page, validate, publicJobsSignal) {
  const doc = readNativeDocument(page.body, { sourceRanges: true })
  const title = one(doc.nodes(node => node.tag === 'title' && node.sourceNamespace !== 'svg'), 'public page title').raw.trim()
  if (/^(?:just a moment|access denied|verify you are human)\b/i.test(title)
    || doc.nodes(node => node.tag === 'form' && node.attrs.id === 'challenge-form').length) {
    throw fail('Public company route returned an access challenge', { httpStatus: page.status, responseUrl: page.url,
      accessChallenge: true, upstreamOutage: true, failureKind: 'blocked_or_access_denied' })
  }
  if (title !== 'Accedere' || !validate(page.body)) throw fail('Official Accedere company identity changed')
  const app = one(doc.nodes(node => node.tag === 'div' && node.attrs.id === 'app'), 'public app element')
  const declared = doc.nodes(node => node.tag === 'router-link', app)
  for (const [path, label] of [['/about', /^(?:About|About Us)$/i], ['/contact', /^Contact$/i]]) {
    if (!declared.some(node => node.attrs.to === path && label.test(doc.text(node)))) {
      throw fail('Expected authored company navigation changed')
    }
  }
  const module = one(doc.nodes(node => node.tag === 'script' && node.attrs.type === 'module'
    && !node.attrs.src), 'inline Vue router program')
  const paths = readRoutes(module.raw)
  const links = doc.nodes(node => node.tag === 'a' || node.tag === 'router-link', app)
  if (paths.some(path => recruitingPath.test(path))
    || links.some(node => declaresRecruitingLink(node.attrs.href ?? node.attrs.to, doc.text(node)))
    || activeIframeDeclarations(page.body).some(frame => declaresRecruitingLink(frame.href, frame.label))
    || activeRecruitmentNavigationDeclarations(page.body).length || publicJobsSignal(page.body)) {
    throw fail('Current publisher declares recruiting information')
  }
  return { routeCount: paths.length, routerSHA256: createHash('sha256').update(module.raw).digest('hex') }
}

export async function readCurrentAccederePublisher(options, { validators, publicJobsSignal }) {
  const reader = createCurrentNativeReader(options, { source, admitted: knownPages.map(url => [url, 'html']) })
  const audit = () => ({
    source, sourceScopeComplete: false, lifecycleCleanupAllowed: false,
    originalResponses: reader.stats().receipts.map(({ requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 }) =>
      ({ requestedUrl, finalUrl, status, bodyComplete, bytes, sha256 })),
  })
  try {
    const current = inspect(await reader.read(homepage), validators[0], publicJobsSignal)
    for (const [index, url] of knownPages.entries()) {
      if (index === 0) continue
      const observed = inspect(await reader.read(url), validators[index], publicJobsSignal)
      if (observed.routerSHA256 !== current.routerSHA256) throw fail('Public routes do not share the same current router')
    }
    reader.check()
    const jobs = attachInventoryEvidence([], {
      status: 'coverage-gap', surface: homepage, firstParty: true, listingComplete: false, pagesFetched: 3,
      lifecycleCleanupAllowed: false, verifiedAt: new Date().toISOString(),
      reason: 'current-authored-company-navigation-without-verified-vacancy-inventory',
    })
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { value: { ...audit(), ...current }, configurable: true })
    return jobs
  } catch (error) {
    options.signal?.throwIfAborted()
    if (error && typeof error === 'object' && Object.isExtensible(error)) {
      Object.defineProperty(error, 'nativeCollectionEvidence', { value: audit(), configurable: true })
    }
    throw error
  } finally {
    reader.close()
  }
}
