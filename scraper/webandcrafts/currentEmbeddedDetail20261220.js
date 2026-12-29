import {readNativeDocument} from '../../scraper-support/utils/activeNativeHtml.js'
import {flightField} from './currentProtocol20261120.js'
import {all, authoredLines, cls, constraints, disabled, nativeCountryName, norm, page, props, qualifyApplicationAncestors, retainDateModels} from './currentFacts20261120.js'

const nativeFields = new Set(['id', 'title', 'wac_pro_job_dept', 'department_id', 'designation', 'designation_data', 'job_type', 'about', 'responsibilities', 'requirements', 'join_team_content', 'technology', 'slug', 'experience_range_from', 'experience_range_to', 'location', 'is_incremental', 'pre_requirements', 'benefits', 'number_of_openings', 'pace', 'is_active', 'requisition_id', 'formatted_experience_range', 'created_at', 'updated_at', 'total_applicants'])
const categoryFields = new Set(['id', 'category_name', 'sequence', 'total_openings', 'is_active', 'total_applicants', 'job_post'])
const summaryFields = new Set(['id', 'title', 'slug', 'formatted_experience_range', 'is_active'])
const namedFields = new Set(['id', 'name'])
const selectedCriteria = [['about', 'About'], ['responsibilities', 'Responsibilities'], ['requirements', 'Requirements'], ['join_team_content', 'Join the team']]
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const positiveId = value => Number.isSafeInteger(value) && value > 0
const nativeClass = (node, name) => (node.attrs.class ?? '').split(/\s+/).some(value => /^jobSingle-module[^\s]*__/.test(value) && value.endsWith('__' + name))
const text = node => authoredLines(node).join(' ')
const allText = node => typeof node === 'string' ? node : (node.raw ?? '') + node.children.map(allText).join(' ')
const isHidden = node => node.inert || node.inactive || cls(node, 'hidden') || cls(node, 'sr-only')
const fragment = value => {
  const doc = readNativeDocument(value), root = doc.nodes(node => node.tag === 'root')[0]
  return {lines: authoredLines(root), hidden: all(root, node => isHidden(node) && /[\p{L}\p{N}]/u.test(allText(node))).length > 0,
    embedded: all(root, node => ['iframe', 'object', 'embed', 'script', 'template', 'noscript', 'img'].includes(node.tag)).length > 0}
}

// Current native owner 618434 renders these four jobData criteria fields. The
// separate CMS data record is only a breadcrumb-title fallback when jobData has
// no title. Retain that entire record, but do not merge its unselected duties or
// workplace into the independently bound current role.
export function embeddedRole(html, row, {responseUrl = row.url, observedAt} = {}) {
  const holds = [...(row.holds ?? [])]
  const job = {
    source: 'webandcrafts', company: 'Webandcrafts', sourceNativePublisher: 'Webandcrafts', nativeEmployer: 'Webandcrafts',
    nativeLegalEmployer: null, title: row.title, jobId: row.id, nativePublicJobId: row.id, requisitionId: null,
    sourceUrl: row.url, applyUrl: row.url, link: row.url, country: null, location: null, city: null,
    department: row.department, remoteStatus: null, employmentType: null, experienceRequired: row.originalRecord?.formatted_experience_range ?? null,
    sourceDescription: null, jobDescription: null, sourceRawDescriptionHtml: null, sourceNativeMainHtml: null,
    sourceNativeResponseHtml: html, sourceNativeOwnerProps: null, sourceNativeRoleModel: null,
    sourceUnselectedCmsModel: null, sourceResolvedCmsModel: null, sourceLiteralFlightTextRecords: {},
    sourceNativeCriteriaAuthority: 'rendered-jobData-fields-and-complete-native-role-HTML',
    sourceNativeRecord: structuredClone(row), sourceNativeResolvedUrl: responseUrl, sourceCriteriaHolds: holds,
    sourceDetailComplete: false, sourceDetailStatus: 'partial', sourceHiddenCriteriaUnreviewed: false,
    sourceCountryScopeUnresolved: true, sourceCompanyInventoryUnresolved: true, sourceListingComplete: false,
    sourceScopeComplete: false, lifecycleCleanupAllowed: false, detailClosingQualified: false,
    sourceDetailClosingQualified: false, sourcePostingDateIsExact: null, sourceClosingDateIsExact: null,
    postingDate: null, closingDate: null, sourceNativeDates: {datePostedRaw: null, validThroughRaw: null, recognizedPostingFields: [], recognizedExpiryFields: []},
    sourceRawUnassertedDates: {}, sourceNativeApplication: {url: row.url, activationVerified: false, submitted: false, nativeEnabledControlsObserved: false, controls: [], closingQualified: false},
    scrapedAt: observedAt,
  }
  const require = (condition, reason) => { if (!condition) holds.push(reason) }
  const fields = (value, allowed, label) => {
    if (!object(value)) { holds.push(`malformed native ${label}`); return }
    for (const name of Object.keys(value)) if (!allowed.has(name)) holds.push(`unreviewed ${label} field ${name}`)
  }
  try {
    const f = flightField(html, 'jobData'), owner = f.owner.props, model = f.value
    job.sourceNativeOwnerProps = structuredClone(owner)
    job.sourceNativeRoleModel = structuredClone(model)
    job.sourceUnselectedCmsModel = structuredClone(owner.data ?? null)
    job.sourceResolvedCmsModel = structuredClone(owner.data ?? null)
    for (const name of Object.keys(owner)) if (!['data', 'jobData', 'slug'].includes(name)) holds.push(`unreviewed role owner field ${name}`)
    const resolve = value => {
      const reference = typeof value === 'string' && /^\$([a-f0-9]+)$/.exec(value)
      if (!reference) return value
      const resolved = f.texts.get(reference[1])
      require(typeof resolved === 'string', 'native criteria text reference unresolved')
      if (typeof resolved === 'string') job.sourceLiteralFlightTextRecords[reference[1]] = resolved
      return resolved
    }
    if (object(job.sourceResolvedCmsModel)) for (const name of ['about', 'responsibilities', 'requirements', 'benefits', 'pre_requirements', 'join_the_team_content']) job.sourceResolvedCmsModel[name] = resolve(job.sourceResolvedCmsModel[name])
    fields(model, nativeFields, 'jobData')
    if (!object(model)) throw Error('Native current role model unavailable')
    require(positiveId(model.id) && String(model.id) === row.id && model.slug === row.slug && owner.slug === row.slug, 'native detail identity differs from listed role')
    require(typeof model.title === 'string' && norm(model.title) === norm(row.title), 'native model title differs from listed role')
    require(model.is_active === true, 'native current role is not explicitly active')
    fields(model.wac_pro_job_dept, categoryFields, 'role category')
    require(model.wac_pro_job_dept?.id === row.departmentId && norm(model.wac_pro_job_dept?.category_name) === norm(row.department) && model.wac_pro_job_dept?.is_active === true, 'native detail category identity differs')
    const summaries = model.wac_pro_job_dept?.job_post
    require(Array.isArray(summaries) && summaries.length > 0 && summaries.length <= 1000, 'native detail category summaries unavailable')
    if (Array.isArray(summaries)) {
      const own = summaries.filter(value => value?.id === model.id)
      require(own.length === 1, 'native detail category public ID missing or duplicated')
      if (own.length === 1) {
        fields(own[0], summaryFields, 'same-role category summary')
        require(own[0].title === model.title && own[0].slug === model.slug && own[0].formatted_experience_range === model.formatted_experience_range && own[0].is_active === true, 'native same-role category summary differs')
      }
    }
    fields(model.department_id, namedFields, 'native department')
    fields(model.designation_data, namedFields, 'native designation')
    require(positiveId(model.department_id?.id) && typeof model.department_id?.name === 'string' && norm(model.department_id.name), 'native application department unavailable')
    require(positiveId(model.designation) && model.designation_data?.id === model.designation
      && typeof model.designation_data?.name === 'string' && norm(model.designation_data.name), 'native designation identity differs')
    require(model.requisition_id == null || typeof model.requisition_id === 'string' && model.requisition_id.length <= 512, 'native requisition identifier malformed')
    job.requisitionId = typeof model.requisition_id === 'string' && norm(model.requisition_id) ? model.requisition_id : null
    require(typeof model.formatted_experience_range === 'string' && norm(model.formatted_experience_range) === norm(row.originalRecord?.formatted_experience_range), 'native formatted experience differs from listed role')
    const from = model.experience_range_from, to = model.experience_range_to
    const boundedRange = /^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s+years?$/i.exec(norm(model.formatted_experience_range))
    const openRange = /^(\d+(?:\.\d+)?)\+\s+years?$/i.exec(norm(model.formatted_experience_range))
    const numericRange = typeof from === 'number' && Number.isFinite(from) && from >= 0
      && (to === null || typeof to === 'number' && Number.isFinite(to) && to >= from)
    require(numericRange, 'native numeric experience range is malformed or reversed')
    require(Boolean(boundedRange || openRange), 'native formatted experience range is unreviewed')
    require(numericRange && (openRange && Number(openRange[1]) === from && to === null
      || boundedRange && Number(boundedRange[1]) === from && Number(boundedRange[2]) === to), 'native numeric experience range differs from selected rendered label')
    require(typeof model.location === 'string' && norm(model.location), 'native workplace label unavailable')
    require(typeof model.job_type === 'string' && norm(model.job_type), 'native work arrangement unavailable')
    job.location = typeof model.location === 'string' ? model.location : null
    job.remoteStatus = typeof model.job_type === 'string' ? model.job_type : null
    job.experienceRequired = typeof model.formatted_experience_range === 'string' ? model.formatted_experience_range : null
    const countries = [...new Set((job.location ?? '').split(/[,;/|]/).map(value => nativeCountryName(value.trim())).filter(Boolean))]
    job.country = countries.length === 1 ? countries[0] : null
    job.sourceCountryScopeUnresolved = !job.country
    job.sourceCountryEvidence = {kind: job.country ? 'literal-country-token-in-native-workplace' : 'native-workplace-country-unresolved', nativeLabel: job.location, literalCountries: countries, inferredFromCityOrCorporateAddress: false}
    require(countries.length <= 1, 'native workplace has conflicting explicit countries')
    if (model.number_of_openings != null) require(Number.isSafeInteger(model.number_of_openings) && model.number_of_openings > 0, 'native opening count is not positive')
    require(Array.isArray(model.technology), 'native technology field malformed')
    if (Array.isArray(model.technology) && model.technology.length) holds.push('unrendered native technology criteria require review')
    for (const name of ['pre_requirements', 'benefits']) {
      require(model[name] == null || typeof model[name] === 'string', `native ${name} malformed`)
      if (typeof model[name] === 'string' && norm(model[name]) && model[name] !== '<p></p>') holds.push(`unrendered native ${name} criteria require review`)
    }
    job.sourceRawUnassertedDates = {created_at: model.created_at ?? null, updated_at: model.updated_at ?? null}
    const transport = new URL(responseUrl), canonical = new URL(row.url)
    require(['http:', 'https:'].includes(transport.protocol) && transport.hostname === canonical.hostname && transport.pathname === canonical.pathname && !transport.port && !transport.username && !transport.password && !transport.hash, 'native redirect identity differs')
    const query = [...transport.searchParams]
    require(!query.length || query.length === 2 && transport.searchParams.getAll('job_id').length === 1 && transport.searchParams.get('job_id') === row.id && transport.searchParams.getAll('dept').length === 1 && transport.searchParams.get('dept') === String(row.departmentId), 'native redirect query identity differs')

    const p = page(html, row.url), mains = p.d.nodes(node => node.tag === 'main')
    if (mains.length !== 1) throw Error('Native role main owner missing or ambiguous')
    const main = mains[0], descriptions = all(main, node => nativeClass(node, 'description'))
    if (descriptions.length !== 1) throw Error('Native role criteria owner missing or ambiguous')
    const description = descriptions[0], descriptionNodes = new Set(all(description, () => true))
    const titles = all(main, node => node.tag === 'h1' && !descriptionNodes.has(node))
    require(titles.length === 1 && !isHidden(titles[0]) && norm(text(titles[0])) === norm(row.title), 'native rendered title identity differs')
    const originalDescriptions = p.raw.nodes(node => nativeClass(node, 'description'))
    require(originalDescriptions.length === 1, 'original native criteria HTML unavailable')
    job.sourceRawDescriptionHtml = originalDescriptions.length === 1 ? p.raw.outer(originalDescriptions[0]) : null
    const originalMains = p.raw.nodes(node => node.tag === 'main')
    job.sourceNativeMainHtml = originalMains.length === 1 ? p.raw.outer(originalMains[0]) : null
    job.sourceDescription = authoredLines(main).join('\n') || null
    job.jobDescription = job.sourceDescription
    require(Boolean(job.sourceDescription), 'native rendered role criteria are empty')
    const labels = all(main, node => nativeClass(node, 'job_spec'))
    const metadata = labels.length === 1 ? all(labels[0], node => node.tag === 'span').map(text) : []
    job.sourceNativeMetadataLabels = metadata
    require(metadata.length === 3 && metadata.every((value, index) => norm(value) === norm([model.formatted_experience_range, model.job_type, model.location][index])), 'native rendered role metadata differs')
    const expected = [], criteria = {}
    for (const [name, label] of selectedCriteria) {
      const value = resolve(model[name])
      criteria[name] = {original: structuredClone(model[name] ?? null), resolved: value ?? null}
      require(value == null || typeof value === 'string', `native ${name} criteria malformed`)
      const parsed = typeof value === 'string' && value ? fragment(value) : null
      if (['responsibilities', 'requirements'].includes(name)) require(parsed && parsed.lines.some(line => /[\p{L}\p{N}]/u.test(line)), `native ${name} criteria missing or empty`)
      if (!parsed) continue
      if (parsed.hidden || parsed.embedded) holds.push(`hidden or embedded native ${name} criteria require review`)
      // Native renderer 386144 removes these tags without adding whitespace.
      // Validate and retain the original fragment before comparing its rendering.
      expected.push(label, ...fragment(value.replace(/(<p[^>]*>|<\/p>)/gi, '')).lines)
    }
    job.sourceNativeSelectedCriteria = criteria
    require(expected.length > 0 && norm(expected.join(' ')) === norm(text(description)), 'rendered role criteria differ from complete native input')
    job.sourceHiddenCriteriaUnreviewed = all(description, node => isHidden(node) && /[\p{L}\p{N}]/u.test(allText(node))).length > 0
    if (job.sourceHiddenCriteriaUnreviewed) holds.push('hidden or inert native criteria require review')
    if (all(description, node => ['iframe', 'object', 'embed', 'script', 'template', 'noscript', 'img'].includes(node.tag)).length) holds.push('unreviewed embedded native criteria')
    const joinText = criteria.join_team_content?.resolved ? fragment(criteria.join_team_content.resolved).lines.join(' ') : ''
    const employer = /becoming a part of\s+([^.!?]+)/i.exec(joinText)
    if (employer) require(norm(employer[1]) === 'Webandcrafts', 'native role employer differs')
    const controls = all(main, node => ['a', 'button'].includes(node.tag) && norm(text(node)).toLowerCase() === 'apply now')
    job.sourceNativeApplication.controls = controls.map(node => ({tag: node.tag, attributes: structuredClone(node.attrs), label: text(node), inactive: Boolean(node.inert || node.inactive)}))
    require(controls.length > 0 && controls.every(node => !isHidden(node) && !disabled(node)), 'native Apply application control missing or disabled')
    try { qualifyApplicationAncestors(p, controls) } catch (error) { holds.push(error.message) }
    job.sourceNativeApplication.nativeEnabledControlsObserved = controls.length > 0 && controls.every(node => !isHidden(node) && !disabled(node))
    job.sourceNativeApplication.nativeBinding = {departmentId: model.department_id?.id ?? null, publicJobId: model.id, designationId: model.designation}
    const schemas = p.d.nodes(node => node.tag === 'script' && (node.attrs.type ?? '').toLowerCase() === 'application/ld+json')
    job.sourceUnreviewedSchemaScripts = schemas.map(node => node.raw ?? '')
    if (schemas.some(node => /JobPosting/i.test(node.raw ?? ''))) holds.push('unreviewed native JobPosting criteria require reconciliation')
    const configuration = {employer: 'Webandcrafts', observedAt, countryAlternatives: job.country ? [job.country] : []}
    try { retainDateModels(job, constraints(props(all(main, () => true)), authoredLines(main), configuration)) } catch (error) { holds.push(error.message) }
  } catch (error) {
    holds.push(error.message)
  }
  job.sourceCriteriaHolds = [...new Set(holds)]
  job.sourceDetailComplete = job.sourceCriteriaHolds.length === 0 && Boolean(job.sourceDescription)
  job.sourceDetailStatus = job.sourceDetailComplete ? 'complete' : 'partial'
  job.sourceDetailFailureKind = job.sourceDetailComplete ? null : 'native-role-criteria-or-identity-hold'
  job.sourceCriteriaStatus = job.sourceDescription ? 'present' : 'missing'
  return job
}
