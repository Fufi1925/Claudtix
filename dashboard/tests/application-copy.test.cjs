require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const catalog = require('../lib/application-copy.json');
const { applicationQuestion, applicationRole, applicationError } = require('../lib/application-copy.ts');
const { applicationDraftKey } = require('../lib/team-application.ts');
const { publicPageDesign } = require('../lib/public-page-design.ts');

const plain = (text) => text.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

test('every current backend application question has an English translation in the same order', () => {
  const code = 'import ast,json,sys\nt=ast.parse(open(sys.argv[1]).read())\nv=next(n.value for n in t.body if isinstance(n,ast.AnnAssign) and getattr(n.target,"id",None)=="ROLES")\nprint(json.dumps(ast.literal_eval(v)))';
  const roles = JSON.parse(execFileSync('python', ['-c', code, path.resolve(__dirname, '../../bot/utils/web_apply_store.py')], { encoding: 'utf8' }));
  let count = 0;
  for (const [key, role] of Object.entries(roles)) {
    assert.equal(catalog[key].questions.length, role.questions.length);
    role.questions.forEach((question, index) => {
      assert.equal(plain(catalog[key].questions[index].de), plain(question));
      assert.equal(applicationQuestion(question, 'en'), catalog[key].questions[index].en);
      assert.notEqual(applicationQuestion(question, 'en'), question);
      // The bot stores "fuer"; people read "für".
      assert.equal(applicationQuestion(question, 'de'), catalog[key].questions[index].de);
      assert.doesNotMatch(applicationQuestion(question, 'de'), /\b(fuer|ungefaehr|koennen|laeuft|wuerdest|haeltst|loest)\b/);
      count++;
    });
    assert.notEqual(applicationRole({ ...role, short: role.short }, 'en').short, role.short);
  }
  assert.equal(count, 25);
});
test('legacy German umlauts are supported; language changes do not mutate questions or user text', () => {
  const question = catalog.moderator.questions[3];
  assert.equal(applicationQuestion(question.de, 'en'), question.en);
  assert.equal(applicationQuestion(plain(question.de), 'en'), question.en);
  const original = JSON.stringify(catalog);
  for (const role of Object.values(catalog)) for (const q of role.questions) {
    applicationQuestion(q.de, 'en'); applicationQuestion(q.de, 'de');
  }
  assert.equal(JSON.stringify(catalog), original);
  assert.equal(applicationQuestion('A custom question for our team?', 'en'), 'A custom question for our team?');
});
test('drafts are separate for every account and role, regardless of UI language', () => {
  assert.notEqual(applicationDraftKey('111', 'tester'), applicationDraftKey('222', 'tester'));
  assert.notEqual(applicationDraftKey('111', 'tester'), applicationDraftKey('111', 'designer'));
  assert.equal(applicationDraftKey('111', 'tester'), applicationDraftKey('111', 'tester'));
});
test('application errors and known role copy are localized without overwriting custom content', () => {
  assert.equal(applicationError('Diese Rolle gibt es nicht.', 'en'), 'This role does not exist.');
  assert.equal(applicationError('Diese Rolle gibt es nicht.', 'de'), 'Diese Rolle gibt es nicht.');
  assert.equal(applicationRole({ key: 'tester', label: 'Custom label', short: 'Custom description' }, 'en').short, 'Custom description');
});
test('every public page has a route identity; dashboard and API paths stay excluded', () => {
  const paths = ['/docs','/commands','/premium','/status','/team','/team/apply','/team/111','/privacy','/terms','/imprint','/growth','/ideas','/ideas/new','/ideas/me','/ideas/123','/honeypot/stats','/konto','/auth/login','/auth/error','/auth/check','/verify/123','/wartung','/firewall-blocked'];
  for (const route of paths) assert.ok(publicPageDesign(route), route);
  for (const route of ['/dashboard','/dashboard/guild/123/music','/dashboard/admin','/api/bot','/api/auth/session']) assert.equal(publicPageDesign(route), null);
  assert.equal(publicPageDesign('/'), 'home'); assert.equal(publicPageDesign('/new-homepage'), 'home');
  assert.notEqual(publicPageDesign('/docs'), publicPageDesign('/commands'));
  assert.notEqual(publicPageDesign('/team'), publicPageDesign('/team/apply'));
});
