require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const team = require('../lib/team-application.ts');
const { applicationError } = require('../lib/application-copy.ts');
const { applicationDraftKey } = team;
const { isTeamPath } = require('../lib/team-paths.ts');
const limits = { min: 10, max: 2000 };
const role = { key: 'tester', question_list: ['A?', 'B?', 'C?'] };
const memory = (entries = {}) => {
  const data = new Map(Object.entries(entries));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
};

test('answers are measured like the bot does: trimmed and by character', () => {
  assert.equal(team.answerLength('  😀😀😀😀😀  '), 5);
  assert.equal(team.answered('😀😀😀😀😀', limits), false);
  assert.equal(team.answered('zehn Zeich', limits), true);
  assert.equal(team.answered('          ', limits), false);
  assert.equal(team.answered(undefined, limits), false);
  assert.equal(team.firstMissing(['lang genug für uns', 'kurz', ''], limits), 1);
  assert.equal(team.firstMissing(['lang genug für uns'], limits), -1);
});
test('the address keeps role and question and ignores nonsense', () => {
  const href = 'https://cloudtix.vercel.app/team/apply?lang=de&rolle=content#x';
  assert.equal(team.writePlace(href, 'tester', 2), '/team/apply?lang=de&rolle=tester&frage=3#x');
  assert.equal(team.writePlace(href, 'tester', 'review'), '/team/apply?lang=de&rolle=tester&frage=pruefen#x');
  assert.equal(team.writePlace(href, '', null), '/team/apply?lang=de#x');
  assert.deepEqual(team.readPlace('?rolle=tester&frage=3'), { role: 'tester', step: 2 });
  assert.deepEqual(team.readPlace('?rolle=tester&frage=pruefen'), { role: 'tester', step: 'review' });
  for (const bad of ['0', '-1', '1e3', '999', 'abc', '']) assert.equal(team.readPlace('?frage=' + bad).step, null, bad);
  assert.equal(team.clampStep(50, 6), 5); assert.equal(team.clampStep('review', 6), 'review'); assert.equal(team.clampStep(null, 6), null);
});
test('drafts survive damage, stay separate per account and leave nothing behind', () => {
  const key = applicationDraftKey('111', 'tester'), store = memory({ [key]: JSON.stringify(['eins', 2, 'drei']) });
  assert.deepEqual(team.readDraft(store, '111', role), ['eins', '', 'drei']);
  assert.deepEqual(team.readDraft(store, '222', role), ['', '', '']);
  for (const broken of ['{', '[]', '["nur eine"]', '{"a":1}']) assert.deepEqual(team.readDraft(memory({ [key]: broken }), '111', role), ['', '', '']);
  assert.equal(team.writeDraft(store, '111', 'tester', ['', ' ', '']), true);
  assert.equal(store.data.has(key), false, 'an empty draft is not stored');
  team.writeDraft(store, '111', 'tester', ['a', '', '']); team.writeDraft(store, '111', 'content', ['b']); team.writeDraft(store, '222', 'tester', ['c', '', '']);
  team.clearDrafts(store, '111', ['tester', 'content']);
  assert.deepEqual([...store.data.keys()], [applicationDraftKey('222', 'tester')]);
  const refusing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('blocked'); } };
  assert.deepEqual(team.readDraft(refusing, '111', role), ['', '', '']);
  assert.equal(team.writeDraft(refusing, '111', 'tester', ['text', '', '']), false);
  assert.doesNotThrow(() => team.clearDrafts(refusing, '111', ['tester']));
});
test('applicants see their decision without the staff account behind it', () => {
  const application = { ticket: 'BW-1', reason: 'Text', decided_at: 5, decided_by: '1', decided_by_name: 'Name', granted_role_id: '2' };
  const clean = { ticket: 'BW-1', reason: 'Text', decided_at: 5 };
  assert.deepEqual(team.ownApplicationView({ application }), { application: clean });
  assert.deepEqual(team.ownApplicationView({ detail: { message: 'm', application } }), { detail: { message: 'm', application: clean } });
  assert.deepEqual(team.ownApplicationView({ application: null }), { application: null });
  assert.equal(team.ownApplicationView({ detail: 'Nur Text' }).detail, 'Nur Text');
  assert.equal(application.decided_by, '1', 'the source stays untouched');
});
test('every role has a sky, also one the website does not know yet', () => {
  for (const [index, key] of ['content', 'designer', 'moderator', 'tester', 'neu', 'constructor'].entries()) assert.ok(team.ROLE_SKIES.includes(team.roleSky(key, index)), key);
});
test('the bot\'s length message is translated with its numbers', () => {
  assert.equal(applicationError('Frage 7 ist zu kurz — bitte mindestens 10 Zeichen.', 'en'), 'The answer to question 7 is too short. Please write at least 10 characters.');
});
test('only the two team pages bring their own Cloudy', () => {
  assert.ok(isTeamPath('/team') && isTeamPath('/team/apply/'));
  for (const path of ['/team/111', '/dashboard', '/teams', '/']) assert.equal(isTeamPath(path), false, path);
});
