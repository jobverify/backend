import { isDeepStrictEqual } from 'node:util';
import { attachInventoryEvidence } from '../../scraper-support/utils/inventoryEvidence.js';
import { attachSourceObservationEvidence } from '../../scraper-support/utils/sourceObservationEvidence.js';
import { inspectNativeMondelezRole } from './nativeRole20261221.js';
import { createMondelezRead } from './nativeRead20261221.js';
import { JOBS, LOCATION_API, DETAIL_API, need, readListingAuthority, readDetailAuthority, indiaSelection, searchBody, apiHeaders } from './nativeAuthority20261221.js';

const semanticListing = value => {
  if (!value) return value;
  const result = { ...value }; delete result._highlightResult; return result;
};
const withHold = (row, reason) => { if (!row.holds.includes(reason)) row.holds.push(reason); };
const decode = packet => JSON.parse(packet.rawText);
export async function collectCurrentMondelez(options = {}, identity) {
  need(identity && ['mondelez', 'mondelezinternational'].includes(identity.source), 'source identity unavailable');
  const audit = { source: identity.source, recordKind: 'vacancy-rows', observedRecordCount: 0, observedVacancyCount: 0,
    sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false,
    filteredCensusComplete: false, configuredSurface: JOBS, selectedCountry: 'India', receipts: [], observations: [],
    opening: {}, closing: {}, holds: [], failure: null };
  const reader = createMondelezRead(options, audit.receipts), byID = new Map();
  const retain = (listing, phase) => {
    const id = typeof listing?.objectID === 'string' ? listing.objectID : null;
    let row = id && byID.get(id);
    if (!row) {
      row = { id, openingListing: null, closingListing: null, openingDetail: null, closingDetail: null,
        openingDetailEnvelope: null, closingDetailEnvelope: null, openingModel: null, closingModel: null, job: null, holds: [] };
      audit.observations.push(row); if (id) byID.set(id, row);
    }
    if (!row[`${phase}Listing`]) row[`${phase}Listing`] = listing;
    audit.observedRecordCount = audit.observedVacancyCount = audit.observations.length;
    return row;
  };
  const census = async (authority, ids, phase) => {
    const state = { pages: [], rows: [], reportedTotal: null, complete: false };
    audit[phase].census = state;
    const seen = new Set();
    let expectedPages = 1;
    for (let page = 0; page < expectedPages; page++) {
      const packet = await reader.read(authority.searchURL, 'json', { method: 'POST', headers: authority.searchHeaders, body: searchBody(ids, page) });
      const envelope = decode(packet); state.pages.push(envelope);
      need(envelope && Array.isArray(envelope.hits), 'native census rows unavailable');
      for (const listing of envelope.hits) retain(listing, phase);
      need(Number.isSafeInteger(envelope.nbHits) && envelope.nbHits >= 0 && envelope.nbHits <= 60
        && Number.isSafeInteger(envelope.nbPages) && envelope.nbPages >= 0 && envelope.nbPages <= 3
        && envelope.hitsPerPage === 20 && envelope.page === page, 'native census page/count bound');
      const pages = Math.ceil(envelope.nbHits / 20);
      need(envelope.nbPages === pages && envelope.hits.length === Math.min(20, Math.max(0, envelope.nbHits - page * 20)), 'native census page/count contradiction');
      if (state.reportedTotal === null) { state.reportedTotal = envelope.nbHits; expectedPages = Math.max(1, pages); }
      need(state.reportedTotal === envelope.nbHits && envelope.nbPages === Math.ceil(state.reportedTotal / 20), 'native census count changed across pages');
      for (const listing of envelope.hits) {
        need(listing && /^R-\d+$/.test(listing.objectID) && Array.isArray(listing.Job_Requisition_ID)
          && listing.Job_Requisition_ID.length === 1 && listing.Job_Requisition_ID[0] === listing.objectID, 'native census requisition identity');
        need(!seen.has(listing.objectID), 'duplicate native census requisition'); seen.add(listing.objectID);
        state.rows.push(listing);
      }
    }
    need(state.rows.length === state.reportedTotal, 'native census incomplete'); state.complete = true; return state;
  };
  const locations = async (authority, phase) => {
    const packet = await reader.read(LOCATION_API, 'json', { method: 'POST', headers: apiHeaders(authority.appid), body: '{}' });
    const value = decode(packet); audit[phase].locations = value;
    const ids = indiaSelection(value); audit[phase].selectedLocationIds = ids; return ids;
  };
  const detail = async (row, authority, phase) => {
    const packet = await reader.read(DETAIL_API, 'json', { method: 'POST', headers: apiHeaders(authority.appid),
      body: JSON.stringify({ siteId: authority.siteId, jobId: row.id }) });
    const records = decode(packet); row[`${phase}DetailEnvelope`] = records;
    need(Array.isArray(records), 'native detail envelope changed');
    if (records.length === 0) { withHold(row, `${phase}-detail-unavailable`); return; }
    need(records.length === 1, 'native detail record identity ambiguous'); row[`${phase}Detail`] = records[0];
    // Hard identity failures deliberately leave the complete received record on
    // the observation before the model raises the terminal error.
    const model = inspectNativeMondelezRole({ listing: row.openingListing, detail: records[0],
      locations: audit.opening.locations, observedAt: audit.observedAt }, identity);
    row[`${phase}Model`] = model;
    for (const reason of model.holds) withHold(row, `${phase}:${reason}`);
  };
  try {
    reader.signal.throwIfAborted();
    audit.observedAt = options.observedAt ?? new Date().toISOString();
    need(typeof audit.observedAt === 'string' && Number.isFinite(Date.parse(audit.observedAt)), 'source observation clock');
    const openingAuthority = await readListingAuthority(reader); audit.opening.authority = openingAuthority.proof;
    const selected = await locations(openingAuthority, 'opening');
    const opening = await census(openingAuthority, selected, 'opening');
    const selectedRole = opening.rows.find(row => row.countryCode !== 'US');
    let detailAuthority;
    if (selectedRole) {
      detailAuthority = await readDetailAuthority(reader, openingAuthority, selectedRole); audit.opening.detailAuthority = detailAuthority.proof;
    }
    const openingRows = opening.rows.map(row => byID.get(row.objectID));
    for (const row of openingRows) {
      if (row.openingListing.countryCode === 'US' || !detailAuthority) { withHold(row, 'country-specific-native-client-unqualified'); continue; }
      await detail(row, detailAuthority, 'opening');
    }
    // A second independent phase is required; no response object is reused as
    // a closing native observation.
    for (const row of openingRows) {
      if (row.holds.includes('country-specific-native-client-unqualified')) continue;
      await detail(row, detailAuthority, 'closing');
      if (!isDeepStrictEqual(row.openingDetail, row.closingDetail)) withHold(row, 'closing-detail-record-changed');
    }
    const closingAuthority = await readListingAuthority(reader); audit.closing.authority = closingAuthority.proof;
    if (selectedRole) {
      const closingDetailAuthority = await readDetailAuthority(reader, closingAuthority, selectedRole);
      audit.closing.detailAuthority = closingDetailAuthority.proof;
      need(isDeepStrictEqual(detailAuthority.proof, closingDetailAuthority.proof), 'closing native detail authority changed');
    }
    const closingSelected = await locations(closingAuthority, 'closing');
    need(isDeepStrictEqual(selected, closingSelected), 'closing native selected country locations changed');
    const closing = await census(closingAuthority, closingSelected, 'closing');
    const openingIDs = opening.rows.map(row => row.objectID).sort(), closingIDs = closing.rows.map(row => row.objectID).sort();
    const sameMembership = isDeepStrictEqual(openingIDs, closingIDs);
    const sameLocations = isDeepStrictEqual(audit.opening.locations, audit.closing.locations);
    const sameAuthority = isDeepStrictEqual(audit.opening.authority, audit.closing.authority);
    if (!sameMembership) audit.holds.push('closing-filtered-census-membership-changed');
    if (!sameLocations) audit.holds.push('closing-native-location-table-changed');
    if (!sameAuthority) audit.holds.push('closing-native-authority-changed');
    audit.filteredCensusComplete = sameMembership && sameLocations && sameAuthority && opening.complete && closing.complete;
    const jobs = [];
    for (const row of audit.observations) {
      if (!row.openingListing) withHold(row, 'closing-listing-new-unpaired');
      if (!row.closingListing) withHold(row, 'closing-listing-missing');
      if (row.openingListing && row.closingListing && !isDeepStrictEqual(semanticListing(row.openingListing), semanticListing(row.closingListing))) withHold(row, 'closing-listing-record-changed');
      if (!sameLocations) withHold(row, 'closing-native-location-table-changed');
      if (!sameAuthority) withHold(row, 'closing-native-authority-changed');
      if (row.openingListing && row.closingListing && row.closingDetail) {
        const model = inspectNativeMondelezRole({ listing: row.closingListing, detail: row.closingDetail,
          locations: audit.closing.locations, observedAt: audit.observedAt }, identity);
        row.closingModel = model; for (const reason of model.holds) withHold(row, `closing:${reason}`);
      }
      if (!row.holds.length && row.openingModel?.job && row.closingModel?.job) {
        row.job = { ...row.closingModel.job, sourceListingComplete: audit.filteredCensusComplete,
          sourceDetailComplete: true, sourceOpeningNativeRecord: row.openingDetail, sourceClosingNativeRecord: row.closingDetail,
          sourceOpeningListingRecord: row.openingListing, sourceClosingListingRecord: row.closingListing };
        jobs.push(row.job);
      }
    }
    attachSourceObservationEvidence(jobs, audit);
    Object.defineProperty(jobs, 'nativeCollectionEvidence', { configurable: true, value: audit });
    attachInventoryEvidence(jobs, { status: 'discovery-only', surface: JOBS, firstParty: true, listingComplete: false,
      pagesFetched: opening.pages.length + closing.pages.length, reportedTotal: opening.reportedTotal, indiaFacetCount: null,
      verifiedAt: audit.observedAt, lifecycleCleanupAllowed: false,
      reason: audit.filteredCensusComplete ? 'configured-india-query-observed-company-scope-unknown' : 'configured-india-query-incomplete' });
    return jobs;
  } catch (error) {
    // Caller-owned cancellation reasons retain their identity and descriptors.
    // The runner's caller signal already stops retries at that boundary.
    if (options.signal?.aborted) throw options.signal.reason;
    audit.filteredCensusComplete = false;
    audit.failure = { name: error?.name, message: error?.message, code: error?.code, httpStatus: error?.httpStatus ?? null,
      requestedUrl: error?.requestedUrl ?? null, responseUrl: error?.responseUrl ?? null };
    const terminal = error && typeof error === 'object' && Object.isExtensible(error)
      ? error : new Error(error?.message || String(error), { cause: error });
    // Transport errors were already marked by the bounded reader. Native JSON,
    // model and census contract errors must also stop the outer runner chain.
    if (!terminal.abortRetries && !terminal.failureKind) terminal.failureKind = 'parser_or_contract_error';
    Object.assign(terminal, { abortRetries: true, sourceScopeComplete: false, lifecycleCleanupAllowed: false });
    Object.defineProperty(terminal, 'nativeCollectionEvidence', { configurable: true, value: audit });
    throw terminal;
  } finally { reader.close(); }
}
