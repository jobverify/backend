import {createPublishedRmkScraper,nativeMetadata as metadata,readNativeListing as listing,readNativePosting as posting} from '../../scraper-support/native-sources/publicRmkRoleSources.js';
export const nativeProfile=Object.freeze({
 "source":"tataelectronics","company":"TATA Electronics Private Limited","companyDomain":"tataelectronics.com",
 "origin":"https://careers.tataelectronics.com","primaryURL":"https://www.tataelectronics.com/work-with-us",
 "searchURL":"https://careers.tataelectronics.com/search","rolePath":"/job/","companyToken":"TEPLP","kind":"tiles",
 "tileQuery":"?q=&sortColumn=referencedate&sortDirection=desc",
 "apiPrefix":"https://careers.tataelectronics.com/tile-search-results/?q=&sortColumn=referencedate&sortDirection=desc&startrow=",
 "clientSHA256":"3f866be28d14d1b31eb3420fae10074d99f5de8c5d398f40d94cece392985569",
 "nativeEmployer":"Tata Electronics Private Limited","schemaEmployers":["Tata Electronics Private Limited"],
 "jobIDField":"customfield2","departmentField":"dept","businessField":"customfield1","employerField":null,
 "employmentField":null,"remoteField":null,"contractField":null,"timeoutMS":600000,
 // A paired five-page roster and 116 role pages need 129 public reads.
 "publicRequestLimit":148,"verifyGlobalBoardCountryScope":true,"retryTransientPublicRead":true,
 "retainVerifiedPostingsWithoutCriteria":true,
 // Manufacturing descriptions can list specific duties without using section headings.
 additionalRoleCriteria:/\b(?:responsible for|production review|new product introduction|manufacturing layouts|capacity planning|technical training|teaching plans)\b/i,
});
export const nativeMetadata=metadata(nativeProfile);
export const readNativeListing=(html,url=nativeProfile.searchURL,priorModel)=>listing(html,url,priorModel,nativeProfile);
export const readNativePosting=(html,row,observedAt=new Date().toISOString())=>posting(html,row,observedAt,nativeProfile);
export const createNativeScraper=defaults=>createPublishedRmkScraper(nativeProfile,defaults);
