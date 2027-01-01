import {createPublishedRmkScraper,nativeMetadata as metadata,readNativeListing as listing,readNativePosting as posting} from '../../scraper-support/native-sources/publicRmkRoleSources.js';
const immutable=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(immutable);Object.freeze(value)}return value};
export const nativeProfile=immutable({"source":"lupin","company":"Lupin","companyDomain":"lupin.com","origin":"https://careers.lupin.com","primaryURL":"https://careers.lupin.com/content/Current-Opportunities/","searchURL":"https://careers.lupin.com/search/?createNewAlert=false&q=&locationsearch=","rolePath":"/job/","companyToken":"C0001119306P","kind":"table","nativeEmployer":"Lupin","schemaEmployers":["Lupin"],"jobIDField":null,"identityPolicy":"public-url-and-application","departmentField":null,"businessField":null,"employerField":null,"employmentField":null,"remoteField":null,"contractField":null,"rangePagination":true,"verifyGlobalBoardCountryScope":true,"retryTransientPublicRead":true,"tableQuery":{"initial":{"createNewAlert":"false","q":"","locationsearch":""},"continuation":{"q":"","sortColumn":"referencedate","sortDirection":"desc"}},"tableHeaders":{"hdrTitle":"Title","hdrLocation":"Location","hdrDate":"Date"},"classicPresentation":true,"localityIncludesRegion":true,"criteriaSectionLabels":["Job Description","Work Experience","Education","Competencies"],"timeoutMS":240000});
export const nativeMetadata={
 ...metadata(nativeProfile),
 jobsBoardUrl:nativeProfile.searchURL,
 verifiedOn:'2026-12-30',
 verifiedAt:'2026-12-29T21:24:13.976Z',
 verifiedIndiaJobCount:43,
 verifiedInventoryStatus:'complete-inventory',
 sourceObservedNativeGlobalRecords:66,
 zeroResultPolicy:'evidence-required',
 backfillMode:'live-parser',
 boardIdentityVerified:true,
 bindingEvidence:{verified:true,checkedAt:'2026-12-29T21:24:13.976Z',officialURL:nativeProfile.primaryURL,
  matchedLinks:[nativeProfile.searchURL],bindingMethod:'official Lupin public opportunities handoff and SuccessFactors tenant identity'},
 verificationDisposition:'verified-configured-india-roster',
 verifiedSurfaceSummary:'Both reads of the official Lupin board reconciled to 66 postings. Native role pages confirmed every worksite country and supplied complete details for 43 India postings.',
};
export const readNativeListing=(html,url=nativeProfile.searchURL,priorModel)=>listing(html,url,priorModel,nativeProfile);
export const readNativePosting=(html,row,observedAt=new Date().toISOString())=>posting(html,row,observedAt,nativeProfile);
export const createNativeScraper=defaults=>createPublishedRmkScraper(nativeProfile,defaults);
