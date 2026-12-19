import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {buildSourceDescriptionDisplay, publicDescriptionFields} from '../src/utils/jobDescriptionDisplay.js';
import {getSourceDescription} from '../src/utils/jobSourceContent.js';
import {buildDescriptionSourceUpdate} from '../src/services/jobDescriptionPolicy.js';
import {extractionDetailHealth} from '../scraper-support/utils/extractionDetailHealth.js';
import {readNativeDocument, extractActiveDescription} from '../scraper-support/utils/activeNativeHtml.js';

const fixture=JSON.parse(fs.readFileSync(new URL('./test-data/bounteous-original-mixed-list-20261219.json',import.meta.url),'utf8'));
const payload=value=>value.replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+)/gm,'').replace(/\s+/g,' ').trim();

test('the genuine eligible Bounteous mixed-list role retains all authored criteria and healthy display without mutating source',()=>{
 const job=structuredClone(fixture.job),before=structuredClone(job),source=getSourceDescription(job);
 assert.equal(job.jobId,'t__7fb22447-20d9-4c17-8318-7fbcf1b82c04');assert.equal(job.title,'Lead Cloud Engineer');
 assert.equal(source.length,3676);assert.equal(source,job.sourceNativeRecord.description);
 assert.equal(createHash('sha256').update(source).digest('hex'),fixture.sourceDescriptionSHA256);
 const native=readNativeDocument(source),outer=native.nodes(n=>n.tag==='root')[0].children.find(n=>typeof n!=='string');
 assert.equal(outer.tag,'ul');assert.equal(outer.children.some(n=>typeof n!=='string'&&n.tag==='li'),false);
 const display=buildSourceDescriptionDisplay(source);
 assert.equal(typeof display.description,'string');
 assert.equal(payload(display.description),extractActiveDescription(source));
 assert.equal(publicDescriptionFields(job).description,display.description);
 const update=buildDescriptionSourceUpdate(job,null);
 assert.equal(update.sourceDescription,source);assert.equal(update.description,display.description);
 assert.equal(extractionDetailHealth([job]).missingDescriptions,0);
 assert.equal(extractionDetailHealth([job]).failureKinds['missing-content'],undefined);
 assert.deepEqual(job,before);
});

test('mixed list containers keep direct text, inline words, headings, paragraphs and nested items in authored order',()=>{
 const source='<ul>Opening <strong>native</strong> words.<h2>Engineering scope</h2><p>Build reliable systems.</p><ul><li>Review designs.</li><li>Test changes.</li></ul><p>Apply only if invited.</p></ul>';
 const display=buildSourceDescriptionDisplay(source);
 assert.equal(display.description,'Opening native words.\n\n## Engineering scope\n\nBuild reliable systems.\n\n- Review designs.\n- Test changes.\n\nApply only if invited.');
 assert.equal(payload(display.description),extractActiveDescription(source));
});

test('mixed ordered lists preserve start, explicit values and sequence across direct non-item blocks',()=>{
 const source='<ol start="3"><h2>Delivery steps</h2><li>Plan the work.</li><p>Approval is required before release.</p><li value="8">Release only after approval.</li><ul><li>Monitor the release.</li></ul><li>Record results.</li></ol>';
 assert.equal(buildSourceDescriptionDisplay(source).description,'## Delivery steps\n\n3. Plan the work.\n\nApproval is required before release.\n\n8. Release only after approval.\n\n- Monitor the release.\n\n9. Record results.');
});

test('mixed containers inside a list item retain nested numbering, continuation text and sibling order',()=>{
 const source='<ul><li>Plan work.<ol start="4"><p>Client-approved sequence.</p><li>Review criteria.</li><li value="7">Obtain consent.</li></ol>Proceed only with consent.</li><li>Record the result.</li></ul>';
 const display=buildSourceDescriptionDisplay(source).description;
 assert.equal(display,'- Plan work.\n  Client-approved sequence.\n\n  4. Review criteria.\n  7. Obtain consent.\n  Proceed only with consent.\n- Record the result.');
 assert.equal(payload(display),extractActiveDescription(source));
});

test('inactive list children and hidden ancestors stay excluded while visible non-item criteria survive',()=>{
 const source='<ul><h2>Visible criteria</h2><p>Visible opening.</p><div hidden><p>Hidden ancestor secret.</p><ul><li>Hidden nested secret.</li></ul></div><p style="display:none">Hidden style secret.</p><p aria-hidden="true">Hidden aria secret.</p><template><p>Template secret.</p></template><script>Script secret.</script><li hidden>Hidden item secret.</li><li>Visible item.</li><p>Visible closing.</p></ul>';
 const display=buildSourceDescriptionDisplay(source).description;
 assert.equal(display,'## Visible criteria\n\nVisible opening.\n\n- Visible item.\n\nVisible closing.');
 assert.doesNotMatch(display,/secret/);
});
