import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse} from 'acorn'
import {decorateJobsWithProviderMetadata,getScraperCatalog} from '../../scraper-support/providers/index.js'
import {analyzePublishableJobs} from '../../scraper-support/utils/publishableJobMetrics.js'
import {extractionRawJobMetrics} from '../../scraper-support/utils/extractionRawJobMetrics.js'
import {readInventoryEvidence,isCompleteScraperAttempt,sourceLifecycleCleanupForbidden} from '../../scraper-support/utils/inventoryEvidence.js'
import {readInventoryDelegationEvidence} from '../../scraper-support/utils/inventoryDelegationEvidence.js'
import {readSourceObservationEvidence} from '../../scraper-support/utils/sourceObservationEvidence.js'
import {extractionDetailHealth} from '../../scraper-support/utils/extractionDetailHealth.js'
import {jobIdentityHashes} from '../../scraper-support/utils/jobYield.js'
import {finishScraperProcessing,inventoryCleanupOptions,scraperTaskOutcome} from '../../scraper-support/utils/scraperOutcome.js'

// Compile only the trusted local pure diagnostics declaration. Importing the
// runner itself would load environment/database effects and is not permitted.
const sourceText=readFileSync(new URL('../../scraper-support/runner.js',import.meta.url),'utf8')
const program=parse(sourceText,{ecmaVersion:'latest',sourceType:'module'}).body
const own=program.filter(n=>n.type==='VariableDeclaration').flatMap(n=>n.declarations).find(n=>n.id.name==='readOwnRecoveryDiagnostics')
const readOwnRecoveryDiagnostics=new Function('return ('+sourceText.slice(own.init.start,own.init.end)+')')()
const declaration=program.filter(n=>n.type==='ExportNamedDeclaration').flatMap(n=>n.declaration?.declarations||[]).find(n=>n.id.name==='buildScraperAttemptDiagnostics')
const diagnostics=new Function('analyzePublishableJobs','extractionRawJobMetrics','readInventoryEvidence','extractionDetailHealth','readInventoryDelegationEvidence','readSourceObservationEvidence','jobIdentityHashes','readOwnRecoveryDiagnostics',
 'return ('+sourceText.slice(declaration.init.start,declaration.init.end)+')')(analyzePublishableJobs,extractionRawJobMetrics,readInventoryEvidence,extractionDetailHealth,readInventoryDelegationEvidence,readSourceObservationEvidence,jobIdentityHashes,readOwnRecoveryDiagnostics)

export const verifyCurrentRegisteredCompletion=(jobs,source,clock,expectedRecords)=>{
 const provider=getScraperCatalog().find(p=>p.source===source)
 assert.ok(provider,'Source must remain registered')
 const decorated=decorateJobsWithProviderMetadata(jobs,provider)
 assert.equal(sourceLifecycleCleanupForbidden(decorated),false)
 assert.equal(decorated.nativeCollectionEvidence?.publicInventoryComplete,true)
 const diagnostic=diagnostics(decorated,analyzePublishableJobs(decorated,{now:new Date(clock)}),provider)
 assert.equal(diagnostic.rawRecords,expectedRecords)
 assert.deepEqual(inventoryCleanupOptions(diagnostic),{})
 const outcome=finishScraperProcessing({source,success:true,...diagnostic,completedAt:clock})
 assert.equal(scraperTaskOutcome(outcome),'succeeded')
 assert.equal(outcome.partial,undefined)
 assert.equal(isCompleteScraperAttempt(outcome,{now:new Date(clock)}),true)
 return {source,providerMode:provider.scraperMode,diagnostic,outcome,cleanupQualified:true}
}
