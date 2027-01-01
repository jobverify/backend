import test from 'node:test';
import assert from 'node:assert/strict';
import { ABOUT, BOARD, PORTAL, parseListing } from './parser.js';
import { redirectURL } from './transport.js';
import { listedLocations, isOutsideIndia, roleLocationScope } from './locationScope.js';

test('Garena follows the published About redirect only from the brand portal', () => {
  assert.equal(redirectURL(PORTAL, '/global/about'), ABOUT);
  assert.throws(() => redirectURL(BOARD, ABOUT), /redirect changes source or role identity/);
  assert.throws(() => redirectURL(PORTAL, 'https://other.example/global/about'), /Unapproved Garena read path/);
});

test('Garena matches a rendered title with collapsed whitespace and still requires the exact posting ID', () => {
  const record = { id: 'J01234567', title: 'Platform  Engineer', description: '',
    tags: { location: ['Bangalore'], jobCategory: [], jobType: ['Experienced'] } };
  const model = { serverRendered: true, routePath: '/global/careers', config: { ATS_HOST: 'https://ats.workatsea.com' },
    state: { Event: { currentOffice: 'global' }, Job: { jobList: [record] } } };
  const board = (id, title) => `<a class="job-item" href="/global/careers/${id}"><div class="title">${title}</div></a>
    <div class="page-desc">1 of 1</div><script>window.__NUXT__=(function(){return ${JSON.stringify(model)}}());</script>`;
  const result = parseListing(board(record.id, 'Platform Engineer'));
  assert.equal(result.serializedRecordCount, 1);
  assert.equal(result.records[0].id, record.id);
  assert.equal(result.records[0].title, record.title);
  assert.throws(() => parseListing(board('J01234568', 'Platform Engineer')), /inventory identity mismatch/);
  assert.throws(() => parseListing(board(record.id, 'Different Engineer')), /inventory identity mismatch/);
});

test('Garena uses the published Bangalore worksite and still holds conflicting assignments', () => {
  const bangalore = listedLocations(['Bangalore']);
  assert.deepEqual(roleLocationScope({ nativeJobDescriptionHTML: '<p>Own the local launch plan.</p>' }, bangalore), {
    state: 'india', indiaLocations: ['Bangalore'], worksiteClaims: [],
  });
  const foreignAssignment = { nativeJobRequirementsHTML: '<p>This is a part-time position based in Europe and offered on an independent contractor basis.</p>' };
  assert.equal(roleLocationScope(foreignAssignment, bangalore).state, 'unresolved');
  assert.equal(isOutsideIndia(listedLocations(['Hanoi', 'Jakarta'])), true);
});

test('Garena checks explicit remote worksite terms in the full role requirements', () => {
  const remote = listedLocations(['Remote']);
  assert.deepEqual(roleLocationScope({
    nativeJobRequirementsHTML: '<p>This is a part-time position based in Europe and offered on an independent contractor basis.</p>',
  }, remote), { state: 'outside-india', worksiteClaims: ['Europe'] });
  assert.equal(roleLocationScope({
    nativeJobDescriptionHTML: '<p>Manage projects in Europe and India.</p>',
  }, remote).state, 'unresolved');
  assert.equal(isOutsideIndia(listedLocations(['Unreviewed worksite'])), false);
});
