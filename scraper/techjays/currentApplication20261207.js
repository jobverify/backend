import { createHash } from 'node:crypto'
import profile from './currentApplication20261207.json' with { type: 'json' }
import { activeHead, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'

const origin = 'https://hireflow.techjays.com'
const norm = value => String(value).replace(/\s+/g, ' ').trim()
const sha = value => createHash('sha256').update(value).digest('hex')
const need = (condition, message) => {
  if (!condition) throw Object.assign(new Error('Techjays public application: ' + message), { failureKind: 'parser_or_contract_error', abortRetries: true })
}
const one = (values, label) => { need(values.length === 1, 'expected one ' + label); return values[0] }
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)

const verifyEntity = (page, expected) => {
  if (page?.status !== 200) throw Object.assign(new Error('Techjays public application: HTTP ' + page?.status + ' for ' + expected.url), {
    status: page?.status, failureKind: [401, 403, 429].includes(page?.status) ? 'blocked_or_access_denied' : 'upstream_unavailable', abortRetries: true,
  })
  need(page.url === expected.url && typeof page.html === 'string', 'original public response identity changed')
  need(sha(page.html) === expected.sha256, 'unreviewed complete original document or dependency: ' + expected.url)
  const headers = page.responseHeaders ?? page.headers ?? {}
  need((headers['content-security-policy'] ?? '') === expected.csp
    && (headers['content-security-policy-report-only'] ?? '') === expected.cspReportOnly, 'original response CSP changed')
  return { url: page.url, sha256: expected.sha256 }
}

const reviewForm = (page, model) => {
  const expected = one(profile.documents.filter(row => row.id === model.id), 'reviewed own application')
  need(model.title === expected.title && model.publicToken === expected.publicToken
    && model.applyUrl === expected.url && model.applyUrl === origin + '/apply/' + model.publicToken, 'corporate role and own application disagree')
  verifyEntity(page, expected)
  const document = readNativeDocument(page.html)
  const byId = id => one(document.nodes(node => node.attrs.id === id), id)
  need(same(activeHead(page.html).titles, ['Apply — ' + model.title + ' — HireFlow'])
    && one(document.nodes(node => node.tag === 'h1'), 'active application title')
    && document.text(one(document.nodes(node => node.tag === 'h1'), 'active application title')) === model.title, 'own application title changed')
  const form = one(document.nodes(node => node.tag === 'form'), 'public application form')
  need(form.attrs.id === 'apply-form' && form.attrs['data-token'] === model.publicToken
    && !form.attrs.action && !form.attrs.method, 'reviewed form token or activation changed')
  need(document.nodes(node => node.tag === 'script' && !node.attrs.src).length === 0
    && document.nodes(node => ['iframe', 'object', 'embed'].includes(node.tag)).length === 0, 'unreviewed application programme or embedded criteria')
  const controls = document.nodes(node => ['input', 'select', 'textarea'].includes(node.tag), form)
  need(same(controls.map(node => node.attrs.id), profile.fields.map(field => field.id)), 'public input inventory changed')
  const requirements = controls.map((node, index) => {
    const expected = profile.fields[index]
    need(node.tag === expected.tag && (node.attrs.type ?? null) === expected.type
      && (node.attrs.name ?? null) === expected.name && Object.hasOwn(node.attrs, 'required') === expected.required
      && !Object.hasOwn(node.attrs, 'disabled'), 'public field contract changed: ' + expected.id)
    const labels = document.nodes(label => label.tag === 'label' && label.attrs.for === node.attrs.id, form)
    const label = labels.length ? document.text(one(labels, 'own field label')) : node.attrs['aria-label'] ?? null
    need(label === expected.label, 'public field label changed')
    return { ...expected, attrs: { ...node.attrs }, ...(node.tag === 'select' ? {
      options: document.nodes(option => option.tag === 'option', node).map(option => ({ value: option.attrs.value, label: document.text(option), selected: Object.hasOwn(option.attrs, 'selected'), disabled: Object.hasOwn(option.attrs, 'disabled') })),
    } : {}) }
  })
  const buttons = document.nodes(node => node.tag === 'button', form)
  // Remove belongs to the initially hidden selected-file row. Its reviewed
  // change handler and complete markup remain in the retained originals.
  need(same(buttons.map(node => [node.attrs.id, node.attrs.type, document.text(node)]), [
    ['apply-submit-btn', 'submit', 'Submit Application'],
  ]) && buttons.every(node => !Object.hasOwn(node.attrs, 'disabled')), 'public form activation controls changed')
  need(byId('apply-resume').attrs.accept === '.pdf,.doc,.docx'
    && document.text(one(document.nodes(node => document.hasClass(node, 'apply-dropzone__hint')), 'published resume limit')) === 'PDF, DOC, or DOCX (max 5MB)', 'published resume requirements changed')
  let completeDescription = ''
  if (model.description) {
    const toggle = byId('apply-jd-toggle')
    need(toggle.tag === 'button' && toggle.attrs.type === 'button' && toggle.attrs['aria-expanded'] === 'false'
      && toggle.attrs['aria-controls'] === 'apply-jd-panel' && document.text(toggle) === 'Show more', 'description reveal control changed')
    // Only this exact original, reviewed panel is made readable. The complete
    // pinned apply.js toggles this one hidden attribute on the matching button.
    const openings = [...page.html.matchAll(/<div\b[^>]*\bid="apply-jd-panel"[^>]*>/g)]
    const opening = one(openings, 'reviewed description panel')[0]
    need(opening === '<div class="jd-accordion__panel" id="apply-jd-panel" hidden>', 'description panel visibility changed')
    const projected = readNativeDocument(page.html.replace(opening, '<div class="jd-accordion__panel" id="apply-jd-panel">'))
    const panel = one(projected.nodes(node => node.attrs.id === 'apply-jd-panel'), 'revealed own description')
    completeDescription = projected.text(panel)
    need(completeDescription === norm(model.description), 'full corporate and own application descriptions disagree')
  } else need(!page.html.includes('id="apply-jd-panel"') && !page.html.includes('id="apply-jd-toggle"'), 'empty native description gained unreviewed criteria')
  const declarations = document.nodes(node => node.tag === 'script' && node.attrs.src
    || node.tag === 'link' && node.attrs.rel === 'stylesheet').map(node => new URL(node.attrs.src || node.attrs.href, page.url).href)
  need(new Set(declarations).size === declarations.length
    && same([...declarations].sort(), profile.assets.map(asset => asset.url).sort()), 'complete declared application dependency cohort changed')
  return {
    url: expected.url, activationVerified: true, activationEvidence: 'reviewed-complete-literal-FormData-submit-handler',
    allControlsQualified: true, submitted: false, browserExecuted: false,
    requirements, acceptedResumeExtensions: [...profile.acceptedResumeExtensions], publishedResumeLimit: profile.publishedResumeLimit,
    submissionMethod: profile.submissionMethod, submissionUrl: origin + profile.submissionPathPrefix + model.publicToken,
    completeDescription, originalHTML: page.html, originalSHA256: expected.sha256, closingQualified: false,
  }
}

export const qualifyCurrentApplications = async ({ models, publicationProfile, fetchPage, signal }) => {
  if (publicationProfile.profile !== profile.corporateProfile) return null
  need(models.length === profile.documents.length, 'corporate application population changed')
  const proofs = new Map(), evidence = { profile: profile.profile, documents: [], assets: [], publicFormsQualified: 0, submissionRequests: 0, publisherJavaScriptExecuted: false }
  const read = async url => { signal?.throwIfAborted(); const page = await fetchPage(url); signal?.throwIfAborted(); return page }
  for (const model of models) {
    const proof = reviewForm(await read(model.applyUrl), model)
    proofs.set(model.id, proof)
    evidence.documents.push({ url: proof.url, sha256: proof.originalSHA256, phase: 'opening' })
  }
  for (const asset of profile.assets) evidence.assets.push({ ...verifyEntity(await read(asset.url), asset), phase: 'opening' })
  for (const model of models) {
    const closing = reviewForm(await read(model.applyUrl), model), opening = proofs.get(model.id)
    need(same(opening, closing), 'complete closing application criteria changed')
    evidence.documents.push({ url: closing.url, sha256: closing.originalSHA256, phase: 'closing' })
  }
  for (const asset of profile.assets) evidence.assets.push({ ...verifyEntity(await read(asset.url), asset), phase: 'closing' })
  signal?.throwIfAborted()
  for (const proof of proofs.values()) proof.closingQualified = true
  evidence.publicFormsQualified = proofs.size
  return { proofs, evidence }
}
