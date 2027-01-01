import {createPublishedRmkScraper,nativeMetadata as metadata,readNativeListing as listing,readNativePosting as posting} from '../../scraper-support/native-sources/publicRmkRoleSources.js';
const immutable=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(immutable);Object.freeze(value)}return value};
export const nativeProfile=immutable({"source":"volvo","company":"Volvo Group","companyDomain":"volvogroup.com","origin":"https://jobs.volvogroup.com","primaryURL":"https://www.volvogroup.com/en/careers.html","publishedHandoffURL":"https://jobs.volvogroup.com/?locale=en-EN","searchURL":"https://jobs.volvogroup.com/search/?q=&locationsearch=India","rolePath":"/job/","companyToken":"volvoinfor","kind":"table","criteriaLanguageNeutral":true,"nativeEmployer":"Volvo Group","schemaEmployers":["Volvo Group"],"jobIDField":null,"identityPolicy":"public-url-and-application","departmentField":null,"businessField":null,"employerField":null,"employmentField":null,"remoteField":null,"contractField":"customfield5","categoryField":"department","facilityRole":"organization","rangePagination":true,"verifyScopedIndiaInventory":true,"tableQuery":{"initial":{"q":"","locationsearch":"India"},"continuation":{"q":"","locationsearch":"India"},"optionalSort":{"sortColumn":["referencedate","title","location","facility"],"sortDirection":["asc","desc"]}},"tableHeaders":{"hdrTitle":"Title","hdrLocation":"Location","hdrFacility":"Organization"},"extraCareerFields":{"shifttype":{"labels":["Position Type"],"output":"sourceNativePositionType"},"customfield5":{"labels":["Permanent/Temporary"],"output":"sourceNativeContractType"},"department":{"labels":["Job Category"],"output":"sourceNativeJobCategory"},"facility":{"labels":["Organization"],"output":"sourceNativeOrganization"},"travel":{"labels":["Travel Required"],"output":"sourceNativeTravelRequired"}},"timeoutMS":180000});
export const nativeMetadata={
 ...metadata(nativeProfile),
 jobsBoardUrl:nativeProfile.searchURL,
 verifiedOn:'2026-12-30',
 verifiedAt:'2026-12-29T20:56:28.502Z',
 verifiedIndiaJobCount:37,
 verifiedInventoryStatus:'complete-inventory',
 zeroResultPolicy:'evidence-required',
 backfillMode:'live-parser',
 boardIdentityVerified:true,
 bindingEvidence:{verified:true,checkedAt:'2026-12-29T20:56:28.502Z',officialURL:nativeProfile.primaryURL,
  matchedLinks:[nativeProfile.publishedHandoffURL],bindingMethod:'official Volvo Group careers handoff and SuccessFactors tenant identity'},
 verificationDisposition:'verified-configured-india-roster',
};
export const readNativeListing=(html,url=nativeProfile.searchURL,priorModel)=>listing(html,url,priorModel,nativeProfile);
export const readNativePosting=(html,row,observedAt=new Date().toISOString())=>posting(html,row,observedAt,nativeProfile);
export const createNativeScraper=defaults=>createPublishedRmkScraper(nativeProfile,defaults);
