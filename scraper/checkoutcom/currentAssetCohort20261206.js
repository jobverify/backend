// Exact publisher-declared release, observed on 2026-12-06. The job producer,
// inline dependencies, templates and default paging remain independently checked.
// Downloaded asset bytes matched the publisher's SHA-384 integrity declarations.
// This is a declaration cohort, not a claim about executing the browser runtime.
import {reviewedTemplateContract} from './currentTemplateContract20261127.js'

export const currentAssetCohort={
 externalScripts:reviewedTemplateContract.externalScripts.map((attributes,index)=>index===2?{
  crossorigin:'anonymous',
  integrity:'sha384-t906toCZPQaSvXwHKa3Swhpbs5i4mVCs+t7UjDQdGz6yPYcCWAer3KL/A8TOzUrZ',
  src:'https://cdn.prod.website-files.com/64db80a5e88c6b1723ff760b/js/checkout-x-flow-ninja-rebrand.c5ccbf58.0fdcf8fc565bc85f.js',
  type:'text/javascript',
 }:attributes),
 stylesheets:[{
  crossorigin:'anonymous',
  href:'https://cdn.prod.website-files.com/64db80a5e88c6b1723ff760b/css/checkout-x-flow-ninja-rebrand.shared.c1d225a53.min.css',
  integrity:'sha384-wdIlpT8sFmRL+siQBs4OAGEGRrovCCn+VFfnHJ3S574wmqVX/KPhw6azY9n+oU/O',
  rel:'stylesheet',type:'text/css',
 },{
  crossorigin:'anonymous',
  href:'https://cdn.prod.website-files.com/64db80a5e88c6b1723ff760b/css/checkout-x-flow-ninja-rebrand.65270f1cc6df9b25d8538fb1.dcef942e5.opt.min.css',
  integrity:'sha384-3O+ULlgHM2lOULUaQKG/f/zmev1Dna6GR3Dv4QD9MsIvLaExg2F33iLNcqpG/hdA',
  rel:'stylesheet',type:'text/css',
 }],
}
