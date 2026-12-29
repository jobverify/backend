import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual as equal } from 'node:util'

import { activeHead, activeRecruitmentNavigationDeclarations, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js'
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js'
import { hasClientDocumentBase } from '../../scraper-support/utils/reviewedClientProgram.js'
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js'
import { currentTransport } from './currentTransport20261117.js'
import { check, unavailable, wholeHeldModel } from './currentModels20261117.js'

const p = JSON.parse(readFileSync(new URL('./currentProfile20261117.json', import.meta.url), 'utf8'))
const source = 'mcmenonengineeringservices'
const view = p.publishedCareersView

function matchesReviewedCareersView(nativelyRendered, page, main, model, claimPublished) {
  if (!claimPublished || createHash('sha256').update(JSON.stringify(main)).digest('hex') !== view.mainSHA256) return false
  const preloads = nativelyRendered.nodes((node) => node.tag === 'link' && node.attrs.rel === 'modulepreload').map((node) => node.attrs.href)
  const moduleSources = model.wholeExecutableDeclarations.filter(({ attrs }) => attrs.src).map(({ attrs }) => attrs.src)
  const allowedHiringLinks = new Set(['/careers/', p.careers, p.genericHR.attrs.href])
  return equal(preloads, view.modulePreloads) && equal(moduleSources, [view.entryModule])
    && model.activeRecruitmentDeclarations.every(({ attrs }) => allowedHiringLinks.has(attrs.href))
    && model.fullJSONModels.length === 0 && model.fullActiveForms.length === 0
    && !nativelyRendered.nodes((node) => node.tag === 'iframe' || /JobPosting/i.test(node.attrs.itemtype ?? '')).length
    && !activeRecruitmentNavigationDeclarations(page.text).length
    && !model.wholeExecutableDeclarations.some(({ raw }) => /\bJobPosting\b|\/api\/(?:jobs|vacancies|positions)\b/i.test(raw))
}

export async function runCurrentMcMenon(options = {}) {
  options.signal?.throwIfAborted()
  const io = currentTransport({ ...options, label: 'McMenon', allowedURL: (url) => [p.root, p.careers, view.careersModule].includes(url) })
  try {
    const acquire = async () => {
      const home = await io.read(p.root)
      const document = readNativeDocument(home.text)
      const links = document.nodes((node) => node.tag === 'a' && document.text(node) === 'Careers')
      check(!hasClientDocumentBase(home.text) && equal(activeHead(home.text).titles, p.rootTitles)
        && links.length > 0 && links.every((node) => new URL(node.attrs.href, p.root).href === p.careers), 'active current McMenon employer/recruitment handoff')

      const page = await io.read(p.careers)
      const native = readNativeDocument(page.text)
      const hr = native.nodes((node) => node.tag === 'a' && node.attrs.href === p.genericHR.attrs.href)
      const main = native.nodes((node) => node.tag === 'main')
      check(!hasClientDocumentBase(page.text) && equal(activeHead(page.text).titles, p.careersTitles)
        && hr.length === 1 && equal(hr[0].attrs, p.genericHR.attrs) && native.text(hr[0]) === p.genericHR.text
        && main.length === 1, 'active current own careers/general HR carrier')
      const empty = native.nodes((node) => node.tag === 'p' && native.text(node) === 'There are no current vacancies at the moment.', main[0])
      const careers = wholeHeldModel(page)
      const publishedNoCurrentVacanciesClaim = empty.length === 1
      io.checkpoint()
      return { corporate: wholeHeldModel(home), careers, fullNativeMain: main[0], publishedNoCurrentVacanciesClaim,
        publishedClaimIsCompanyInventoryProof: false, currentGeneralHR: { attrs: hr[0].attrs, text: native.text(hr[0]), perRoleApplication: false },
        reviewedPublishedCareersView: matchesReviewedCareersView(native, page, main[0], careers, publishedNoCurrentVacanciesClaim),
        clientFlightAndOtherProgrammeContextUnexecuted: true, hrMessageSent: false }
    }

    const opening = await acquire()
    const closing = await acquire()
    io.checkpoint()
    if (opening.reviewedPublishedCareersView && closing.reviewedPublishedCareersView) {
      const module = await io.read(view.careersModule, 'js')
      if (module.bodyBytes === view.careersModuleBytes && module.bodySHA256 === view.careersModuleSHA256) {
        const jobs = attachInventoryEvidence([], { status: 'verified-empty', surface: p.careers, firstParty: true,
          listingComplete: true, lifecycleCleanupAllowed: false, pagesFetched: io.receipts.length, reportedTotal: 0,
          verifiedAt: module.completedAt, reason: 'Matched published Careers views and their reviewed route module declare no current vacancies',
        })
        const observations = { source, recordKind: 'hiring-signals', observedRecordCount: 1, observedVacancyCount: 0,
          companyIndiaTotal: null, companyGlobalTotal: null, sourceScopeComplete: false }
        attachSourceObservationEvidence(jobs, observations)
        Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: { ...observations,
          observedSurface: p.careers, matchedActiveCareersMain: true, reviewedRouteModule: view.careersModule,
          publishedClaimIsCompanyInventoryProof: false, lifecycleCleanupAllowed: false, retainedResponses: io.receipts, hrMessageSent: false } })
        return jobs
      }
    }
    throw unavailable(source, 'McMenon current own careers publication retains its no-current-vacancies statement and general HR inbox; complete native/browser/company vacancy scope is not established',
      io, opening, closing, { closingFullNativeModelMatches: equal(opening, closing), publishedEmptyClaimNotPromotedToCompanyZero: true, hrMessageSent: false })
  } finally {
    io.close()
  }
}
