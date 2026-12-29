import { isDeepStrictEqual } from 'node:util';
import { decodeNativeEntities, extractActiveDescription, readNativeDocument } from '../../scraper-support/utils/activeNativeHtml.js';

const normalize = value => value.replace(/\s+/g, ' ').trim();
const fail = message => { throw Error(`Mondelez native role: ${message}`); };
const requireValue = (value, message) => { if (!value) fail(message); };
const populated = value => value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0);
const meaningful = value => typeof value === 'string' && /[\p{L}\p{N}]/u.test(decodeNativeEntities(value));

// Public JSON cannot carry executable accessors, inherited/hidden criteria,
// sparse arrays or non-finite values. Validate descriptors before reading data.
const requireData = input => {
  const seen = new WeakSet();
  let count = 0;
  const visit = (value, depth) => {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
    if (typeof value === 'number' && Number.isFinite(value)) return;
    if (!value || typeof value !== 'object' || depth > 64 || ++count > 200000 || seen.has(value)) fail('non-data record');
    const array = Array.isArray(value), prototype = Object.getPrototypeOf(value);
    if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) fail('non-data record');
    seen.add(value);
    for (const key of Reflect.ownKeys(value)) {
      if (array && key === 'length') continue;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key !== 'string' || !descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')
        || array && !/^(?:0|[1-9]\d*)$/.test(key)) fail('non-data record');
      visit(descriptor.value, depth + 1);
    }
    if (array && Object.keys(value).length !== value.length) fail('non-data record');
    seen.delete(value);
  };
  visit(input, 0);
};

const nativeFields = ['Job_Posting_ID', 'Job_Posting_Title', 'Job_Posting_Description', 'Job_Posting_Site_Reference',
  'External_Job_Path', 'External_Apply_URL', 'Job_Requisition_Reference', 'Job_Requisition_ID', 'Job_Posting_Location_Data',
  'Job_Posting_Start_Date', 'Job_Posting_End_Date', 'Primary_Posting', 'Forecasted_Payout', 'Job_Family_Reference',
  'Time_Type_Reference', 'Job_Type_Reference', 'Supervisory_Organization_Reference', 'Hiring_Requirement_Data', 'Job_Requisition_Detail_Data'];
const listingFields = ['Job_Posting_Title', 'Job_Posting_Description', 'Job_Posting_Start_Date', 'Time_Type_Reference',
  'Job_Type_Reference', 'Hiring_Requirement_Data', 'Job_Requisition_Detail_Data', '_highlightResult', 'Job_Posting_ID',
  'Job_Posting_End_Date', 'countryCode', 'objectID', 'Job_Requisition_ID', 'Job_Posting_Location_Data', 'Job_Family_Reference'];
const hiringFields = ['Recruiting_Start_Date', 'Target_Hire_Date', 'Job_Profile_Reference', 'Worker_Type_Reference',
  'Position_Worker_Type_Reference', 'Primary_Location_Reference', 'Primary_Job_Posting_Location_Reference',
  'Time_Type_Reference', 'Scheduled_Weekly_Hours', 'Spotlight_Job', 'Referral_Payment_Plan_Reference'];
const requisitionFields = ['Job_Posting_Title', 'Positions_Allocated', 'Positions_Available', 'Academic_Tenure_Eligible',
  'Job_Description_Summary', 'Job_Description', 'Additional_Job_Description', 'Recruiting_Instruction_Data',
  'Available_for_Recruiting', 'Replacement_for_Worker_Reference', 'Confidential_Job_Requisition', 'Job_Application_Template_Reference'];
const tags = new Set(['root', 'h2', 'h3', 'p', 'b', 'i', 'li', 'span', 'ul', 'br']);
const blocks = new Set(['h2', 'h3', 'p', 'li', 'ul']);
const embedded = new Set(['script', 'style', 'template', 'iframe', 'object', 'embed', 'img', 'noscript', 'textarea',
  'xmp', 'noembed', 'noframes', 'plaintext']);

const descriptionViews = (html, label, holds) => {
  if (typeof html !== 'string' || !extractActiveDescription(html)) {
    holds.add(`${label}-description-unavailable`);
    return null;
  }
  try {
    const document = readNativeDocument(html), root = document.nodes(node => node.tag === 'root')[0];
    requireValue(root, 'description tree unavailable');
    for (const comment of html.matchAll(/<!--([\s\S]*?)(?:-->|$)/g)) {
      if (meaningful(comment[1])) holds.add(`${label}-inert-comment-criteria`);
    }
    const visit = node => {
      let hasContent = meaningful(node.raw);
      const literal = [], readable = [];
      for (const child of node.children) {
        if (typeof child === 'string') {
          const decoded = decodeNativeEntities(child);
          hasContent = meaningful(child) || hasContent;
          literal.push(decoded); readable.push(decoded);
        } else {
          const result = visit(child);
          hasContent = result.hasContent || hasContent;
          literal.push(result.literal); readable.push(result.readable);
        }
      }
      const attrs = node.attrs;
      const style = (attrs.style || '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
      const supportedStyle = !style || /^text-align\s*:\s*(?:inherit|left)\s*;?$/i.test(style);
      const supportedClass = !attrs.class || attrs.class === 'emphasis';
      if (hasContent && (node.inert || node.nativeTagUnqualified)) holds.add(`${label}-hidden-or-inert-criteria`);
      if (hasContent && (!supportedStyle || !supportedClass)) holds.add(`${label}-style-dependent-criteria`);
      if (hasContent && !tags.has(node.tag)) holds.add(`${label}-unqualified-markup-criteria`);
      if (embedded.has(node.tag) && (hasContent || ['src', 'data', 'srcdoc'].some(field => populated(attrs[field])))) {
        holds.add(`${label}-embedded-criteria-unresolved`);
      }
      for (const key of Object.keys(attrs)) {
        if (!['style', 'class'].includes(key) && populated(attrs[key])) holds.add(`${label}-unqualified-attribute:${key}`);
      }
      if (node.inert || embedded.has(node.tag)) return { literal: '', readable: '', hasContent };
      const text = readable.join('');
      // The captured native renderer suppresses BR. Only the display view adds
      // block separators; index reconciliation never removes actual text spaces.
      return { literal: literal.join(''), readable: blocks.has(node.tag) ? `\n${text}\n` : text, hasContent };
    };
    const result = visit(root);
    return { literal: normalize(result.literal), readable: normalize(result.readable) };
  } catch {
    holds.add(`${label}-description-unqualified`);
    return null;
  }
};

export const inspectNativeMondelezRole = (input, identity) => {
  requireData(input);
  requireValue(input && !Array.isArray(input) && typeof input === 'object', 'non-data input');
  const { listing, detail, locations, observedAt } = input;
  requireValue(listing && detail && !Array.isArray(listing) && !Array.isArray(detail)
    && typeof listing === 'object' && typeof detail === 'object' && Array.isArray(locations), 'non-data native record');
  requireValue(identity?.source === 'mondelez' && identity.company === 'Mondelez'
    || identity?.source === 'mondelezinternational' && identity.company === 'Mondelez International', 'source identity changed');
  requireValue(typeof observedAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(observedAt)
    && Number.isFinite(Date.parse(observedAt)), 'observation time unavailable');
  const holds = new Set();
  const unknown = (record, fields, label) => {
    for (const key of Object.keys(record || {})) {
      if (!fields.includes(key) && populated(record[key])) holds.add(`${label}-unknown-criteria:${key}`);
    }
  };
  const strings = (value, label, { empty = false } = {}) => {
    if (!Array.isArray(value) || !value.every(item => typeof item === 'string' && (empty || item.length > 0))) {
      holds.add(`native-field-unqualified:${label}`);
      return [];
    }
    return value;
  };
  const scalar = (value, label, options) => {
    const values = strings(value, label, options);
    if (values.length !== 1) { holds.add(`native-field-unqualified:${label}`); return null; }
    return values[0];
  };
  const oneRecord = (value, label) => {
    if (!Array.isArray(value) || value.length !== 1 || !value[0] || Array.isArray(value[0]) || typeof value[0] !== 'object') {
      holds.add(`native-field-unqualified:${label}`);
      return {};
    }
    return value[0];
  };
  const references = (value, type, label, optional = false) => {
    if (optional && value === undefined) return [];
    if (!Array.isArray(value) || (!optional && value.length === 0)) { holds.add(`native-reference-unqualified:${label}`); return []; }
    const result = [];
    for (const reference of value) {
      if (!reference || Array.isArray(reference) || typeof reference !== 'object') { holds.add(`native-reference-unqualified:${label}`); continue; }
      unknown(reference, ['ID'], label);
      if (!Array.isArray(reference.ID)) { holds.add(`native-reference-unqualified:${label}`); continue; }
      const selected = [];
      for (const id of reference.ID) {
        if (!id || Array.isArray(id) || typeof id !== 'object') { holds.add(`native-reference-unqualified:${label}`); continue; }
        unknown(id, ['_', 'type'], label);
        if (typeof id._ !== 'string' || !id._ || !Array.isArray(id.type) || id.type.length !== 1
          || !['WID', type].includes(id.type[0])) { holds.add(`native-reference-unqualified:${label}`); continue; }
        if (id.type[0] === type) selected.push(id._);
      }
      if (selected.length !== 1) holds.add(`native-reference-unqualified:${label}`);
      else result.push(selected[0]);
    }
    if (new Set(result).size !== result.length) holds.add(`native-reference-ambiguous:${label}`);
    return result;
  };
  const equal = (left, right, label) => { if (!isDeepStrictEqual(left, right)) holds.add(label); };
  const hardScalar = value => Array.isArray(value) && value.length === 1 && typeof value[0] === 'string' ? value[0] : null;
  const id = hardScalar(listing.Job_Requisition_ID);
  requireValue(id && /^R-\d+$/.test(id) && listing.objectID === id && hardScalar(detail.Job_Requisition_ID) === id,
    'requisition identity changed');
  const nativeID = references(detail.Job_Requisition_Reference, 'Job_Requisition_ID', 'Job_Requisition_Reference');
  requireValue(nativeID.length === 1 && nativeID[0] === id, 'requisition identity changed');
  const postingID = hardScalar(listing.Job_Posting_ID);
  requireValue(postingID && /^JOB_POSTING-\d+-\d+$/.test(postingID) && hardScalar(detail.Job_Posting_ID) === postingID,
    'posting identity changed');
  requireValue(isDeepStrictEqual(references(detail.Job_Posting_Site_Reference, 'Job_Posting_Site_ID', 'Job_Posting_Site_Reference'), ['External']),
    'posting site identity changed');
  const jobPath = hardScalar(detail.External_Job_Path), apply = hardScalar(detail.External_Apply_URL);
  try {
    const url = new URL(jobPath);
    requireValue(url.protocol === 'https:' && url.hostname === 'wd3.myworkdaysite.com' && !url.port && !url.username && !url.password
      && !url.search && !url.hash && url.href === jobPath
      && new RegExp(`^/recruiting/mdlz/External/job/[^/]+/[^/]+_${id}(?:-[1-9][0-9]*)?$`).test(decodeURIComponent(url.pathname))
      && apply === `${jobPath}/apply`, 'application identity changed');
  } catch { fail('application identity changed'); }

  unknown(listing, listingFields, 'indexed');
  unknown(detail, nativeFields, 'native');
  const hiring = oneRecord(detail.Hiring_Requirement_Data, 'Hiring_Requirement_Data');
  const requisition = oneRecord(detail.Job_Requisition_Detail_Data, 'Job_Requisition_Detail_Data');
  const indexedDetail = oneRecord(listing.Job_Requisition_Detail_Data, 'indexed.Job_Requisition_Detail_Data');
  unknown(hiring, hiringFields, 'hiring');
  unknown(requisition, requisitionFields, 'requisition');
  unknown(indexedDetail, ['Replacement_for_Worker_Reference', 'Job_Application_Template_Reference'], 'indexed-requisition');
  unknown(listing._highlightResult, ['Job_Posting_Title', 'Job_Posting_Description', 'Job_Requisition_ID'], 'indexed-highlight');
  const title = scalar(detail.Job_Posting_Title, 'Job_Posting_Title');
  equal(title && normalize(title), scalar(listing.Job_Posting_Title, 'indexed.Job_Posting_Title'), 'title-conflict');
  equal(title && normalize(title), scalar(requisition.Job_Posting_Title, 'requisition.Job_Posting_Title'), 'title-conflict');

  const type = references(detail.Job_Type_Reference, 'Employee_Type_ID', 'Job_Type_Reference');
  const time = references(detail.Time_Type_Reference, 'Position_Time_Type_ID', 'Time_Type_Reference');
  const family = references(detail.Job_Family_Reference, 'Job_Family_ID', 'Job_Family_Reference');
  equal(type, strings(listing.Job_Type_Reference, 'indexed.Job_Type_Reference'), 'type-conflict');
  equal(type, references(hiring.Position_Worker_Type_Reference, 'Employee_Type_ID', 'hiring.Position_Worker_Type_Reference'), 'type-conflict');
  equal(time, strings(listing.Time_Type_Reference, 'indexed.Time_Type_Reference'), 'type-conflict');
  equal(time, references(hiring.Time_Type_Reference, 'Position_Time_Type_ID', 'hiring.Time_Type_Reference'), 'type-conflict');
  equal(family, strings(listing.Job_Family_Reference, 'indexed.Job_Family_Reference'), 'family-conflict');
  equal(references(hiring.Job_Profile_Reference, 'Job_Profile_ID', 'hiring.Job_Profile_Reference'),
    strings(listing.Hiring_Requirement_Data, 'indexed.Hiring_Requirement_Data'), 'job-profile-conflict');
  references(hiring.Worker_Type_Reference, 'Worker_Type_ID', 'hiring.Worker_Type_Reference');
  references(hiring.Referral_Payment_Plan_Reference, 'One-Time_Payment_Plan_ID', 'hiring.Referral_Payment_Plan_Reference');
  references(detail.Supervisory_Organization_Reference, 'Organization_Reference_ID', 'Supervisory_Organization_Reference');
  equal(references(requisition.Job_Application_Template_Reference, 'Job_Application_Template_Reference_ID', 'Job_Application_Template_Reference'),
    strings(indexedDetail.Job_Application_Template_Reference, 'indexed.Job_Application_Template_Reference'), 'application-template-conflict');
  references(requisition.Replacement_for_Worker_Reference, 'Employee_ID', 'Replacement_for_Worker_Reference');
  equal(requisition.Replacement_for_Worker_Reference, indexedDetail.Replacement_for_Worker_Reference, 'requisition-criteria-conflict');

  const date = (value, label) => {
    const text = scalar(value, label);
    if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(Date.parse(text))
      || new Date(text).toISOString().slice(0, 10) !== text) { holds.add(`date-unqualified:${label}`); return null; }
    return text;
  };
  const start = date(detail.Job_Posting_Start_Date, 'Job_Posting_Start_Date');
  const end = date(detail.Job_Posting_End_Date, 'Job_Posting_End_Date');
  equal(start && Date.parse(start), listing.Job_Posting_Start_Date, 'date-conflict');
  equal(detail.Job_Posting_End_Date, listing.Job_Posting_End_Date, 'date-conflict');
  date(hiring.Recruiting_Start_Date, 'hiring.Recruiting_Start_Date');
  date(hiring.Target_Hire_Date, 'hiring.Target_Hire_Date');
  if (start && end && (start > end || start > observedAt.slice(0, 10) || end < observedAt.slice(0, 10))) holds.add('publication-unavailable:dates');
  const available = scalar(requisition.Available_for_Recruiting, 'Available_for_Recruiting');
  if (available !== '1') holds.add('publication-unavailable:Available_for_Recruiting');
  if (scalar(requisition.Confidential_Job_Requisition, 'Confidential_Job_Requisition') !== '0') holds.add('publication-state-unresolved:Confidential_Job_Requisition');
  const instruction = oneRecord(requisition.Recruiting_Instruction_Data, 'Recruiting_Instruction_Data');
  unknown(instruction, ['Recruiting_Instruction_Reference', 'Do_Not_Send_To_Recruiting_System', 'Name'], 'recruiting-instruction');
  references(instruction.Recruiting_Instruction_Reference, 'Recruiting_Instruction_ID', 'Recruiting_Instruction_Reference');
  scalar(instruction.Name, 'Recruiting_Instruction_Data.Name');
  if (scalar(instruction.Do_Not_Send_To_Recruiting_System, 'Do_Not_Send_To_Recruiting_System') !== '0') holds.add('publication-state-unresolved:Do_Not_Send_To_Recruiting_System');
  const weeklyHours = scalar(hiring.Scheduled_Weekly_Hours, 'Scheduled_Weekly_Hours');
  if (!weeklyHours || !/^\d+(?:\.\d+)?$/.test(weeklyHours)) holds.add('hiring-hours-unqualified');
  for (const [record, key] of [[detail, 'Primary_Posting'], [detail, 'Forecasted_Payout'], [hiring, 'Spotlight_Job'],
    [requisition, 'Positions_Allocated'], [requisition, 'Positions_Available'], [requisition, 'Academic_Tenure_Eligible']]) {
    scalar(record[key], key); // Retained values, never vacancy-closure counters.
  }

  const nativePosting = oneRecord(detail.Job_Posting_Location_Data, 'Job_Posting_Location_Data');
  const indexedPosting = oneRecord(listing.Job_Posting_Location_Data, 'indexed.Job_Posting_Location_Data');
  unknown(nativePosting, ['Primary_Location_Reference', 'Additional_Location_Reference'], 'posting-location');
  unknown(indexedPosting, ['Primary_Location_Reference', 'Additional_Location_Reference'], 'indexed-posting-location');
  const posting = references(nativePosting.Primary_Location_Reference, 'Location_ID', 'posting.Primary_Location_Reference');
  const additional = references(nativePosting.Additional_Location_Reference, 'Location_ID', 'posting.Additional_Location_Reference', true);
  const hiringPosting = references(hiring.Primary_Job_Posting_Location_Reference, 'Location_ID', 'hiring.Primary_Job_Posting_Location_Reference');
  const hiringLocation = references(hiring.Primary_Location_Reference, 'Location_ID', 'hiring.Primary_Location_Reference');
  equal(posting, strings(indexedPosting.Primary_Location_Reference, 'indexed.Primary_Location_Reference'), 'location-conflict');
  equal(additional, strings(indexedPosting.Additional_Location_Reference, 'indexed.Additional_Location_Reference'), 'location-conflict');
  equal(posting, hiringPosting, 'location-conflict');
  const countryEvidence = [];
  for (const locationID of new Set([...posting, ...additional, ...hiringPosting, ...hiringLocation])) {
    const matches = [];
    for (const [countryIndex, country] of locations.entries()) {
      if (!country || typeof country !== 'object' || Array.isArray(country) || !Array.isArray(country.locations)
        || !Array.isArray(country.stateWithLocations)) { holds.add('country-table-unqualified'); continue; }
      const candidates = [...country.locations.map(location => ({ location, state: null })), ...country.stateWithLocations.flatMap(state =>
        Array.isArray(state?.locations) ? state.locations.map(location => ({ location, state })) : [])];
      for (const { location, state } of candidates) {
        if (location?.value !== locationID) continue;
        unknown(country, ['countryCode', 'countryName', 'locations', 'stateWithLocations'], 'location-country');
        unknown(location, ['value', 'label'], 'location-reference');
        if (state) unknown(state, ['stateCode', 'stateName', 'locations'], 'location-state');
        matches.push({ countryIndex, countryCode: country.countryCode, countryName: country.countryName,
          stateCode: state?.stateCode ?? null, stateName: state?.stateName ?? null, location });
      }
    }
    const keys = new Set(matches.map(row => JSON.stringify([row.countryCode, row.countryName, row.location.label])));
    const qualified = matches.length > 0 && matches.every(row => typeof row.countryCode === 'string' && /^[A-Z]{2}$/.test(row.countryCode)
      && typeof row.countryName === 'string' && row.countryName.trim()
      && (row.countryCode === 'IN') === (row.countryName === 'India')
      && typeof row.location.label === 'string' && row.location.label.trim());
    if (!qualified) holds.add(`country-unresolved:${locationID}`);
    if (keys.size > 1) holds.add(`country-ambiguous:${locationID}`);
    countryEvidence.push({ id: locationID, countryCode: qualified && keys.size === 1 ? matches[0].countryCode : null,
      countryName: qualified && keys.size === 1 ? matches[0].countryName : null, locations: matches });
  }
  const countries = new Set(countryEvidence.filter(row => row.countryCode).map(row => `${row.countryCode}:${row.countryName}`));
  if (countries.size > 1) holds.add('country-conflict');
  let country = countryEvidence.length > 0 && countryEvidence.every(row => row.countryCode) && countries.size === 1
    ? countryEvidence[0].countryName : null;
  if (countryEvidence.every(row => row.countryCode === 'IN' && row.countryName === 'India') && countryEvidence.length) country = 'India';
  else if (country !== null) holds.add('country-outside-selected-scope');
  if (typeof listing.countryCode !== 'string' || listing.countryCode && countryEvidence.some(row => row.countryCode !== listing.countryCode)) holds.add('country-conflict:indexed');

  const html = scalar(detail.Job_Posting_Description, 'Job_Posting_Description', { empty: true });
  const description = descriptionViews(html, 'native', holds);
  const indexedText = scalar(listing.Job_Posting_Description, 'indexed.Job_Posting_Description');
  const comparison = { equal: !!description && typeof indexedText === 'string'
    && description.literal === normalize(decodeNativeEntities(indexedText)), method: 'native-text-nodes-and-indexed-text' };
  if (description && !comparison.equal) holds.add('indexed-native-description-conflict');
  for (const field of ['Job_Description_Summary', 'Job_Description', 'Additional_Job_Description']) {
    const section = scalar(requisition[field], field, { empty: true });
    if (section && !descriptionViews(section, field, holds)) holds.add('description-section-unqualified');
    if (typeof section !== 'string' || typeof html !== 'string' || !html.includes(section)) holds.add(`description-section-conflict:${field}`);
  }
  const scope = { sourceScopeComplete: false, companyGlobalTotal: null, companyIndiaTotal: null, lifecycleCleanupAllowed: false };
  const criteria = { hiring, requisition, primaryPosting: detail.Primary_Posting, forecastedPayout: detail.Forecasted_Payout,
    jobFamily: detail.Job_Family_Reference, timeType: detail.Time_Type_Reference, jobType: detail.Job_Type_Reference,
    supervisoryOrganization: detail.Supervisory_Organization_Reference, postingLocation: detail.Job_Posting_Location_Data };
  const job = holds.size || country !== 'India' ? null : {
    source: identity.source, company: identity.company, jobId: id, requisitionId: id, title, country,
    location: countryEvidence.find(row => row.id === posting[0])?.locations[0]?.location.label ?? null,
    countryEvidence, jobUrl: jobPath, sourceUrl: jobPath, applyUrl: apply, link: jobPath,
    sourceDescription: description.readable, jobDescription: description.readable, sourceRawDescriptionHtml: html,
    sourceNativeRecord: detail, sourceListingRecord: listing, sourceStructuredCriteria: criteria,
    employmentType: type[0], timeType: time[0], department: family[0], scheduledWeeklyHours: weeklyHours,
    postingDate: start, closingDate: end, scrapedAt: observedAt, sourceListingComplete: false,
    companyDomain: 'mondelezinternational.com', companyCareerPage: 'https://www.mondelezinternational.com/careers/',
    atsPlatform: 'mondelez-current-native', ...scope,
  };
  return { source: identity.source, id, listing, detail, locationTable: locations, country, countryEvidence, criteria,
    descriptionSections: requisition, descriptionComparison: comparison, holds: [...holds], job, ...scope };
};
