/** Invented answers for the team pages. One application per user id, kept in memory only. */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const catalog = require('../../lib/application-copy.json');
const ascii = (text) => text.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const ROLES = Object.entries(catalog).map(([key, role]) => ({
  key, label: role.label, short: ascii(role.short.de), colour: '#888888', questions: role.questions.length,
  open: true, question_list: role.questions.map((question) => ascii(question.de)),
}));
const applicationOf = (userId, roleKey, answers, more = {}) => {
  const role = ROLES.find((entry) => entry.key === roleKey);
  return { user_id: userId, user_name: 'Prüfkonto', avatar: '', role_key: role.key, role_label: role.label, role_colour: '#888888', questions: role.question_list, answers,
    status: 'open', decided_by: '', decided_by_name: '', decided_at: 0, reason: '', created_at: 1798000000, updated_at: 1798000000, granted_role_id: '', ticket: 'BW-04711', ...more };
};
/** The last digits of a test account choose its starting point. */
const STARTS = {
  '01': { status: 'accepted', decided_at: 1798300000, reason: 'Deine Beispiele haben uns überzeugt.\nWir freuen uns auf dich.', decided_by: '111111111111111111', decided_by_name: 'Interner Name' },
  '02': { status: 'denied', decided_at: 1798300000, reason: 'Zurzeit brauchen wir mehr Zeit pro Woche.' },
  '03': { status: 'withdrawn', updated_at: 1798200000 },
  '04': {},
};

function teamBackend() {
  const applications = new Map(), unknown = new Set(), control = { roles: ROLES, down: false, submits: {}, loseAnswer: false };
  const server = http.createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : {}, url = new URL(request.url, 'http://fixture'), route = url.pathname.replace('/api/v1', '');
    const send = (data, status = 200) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(data)); };
    const id = route.split('/').at(-1);
    if (route === '/firewall/check') return send({ allowed: true, reason: '', reusable: true });
    if (/\/session-valid$/.test(route)) return send({ valid: true, revoked_before_ms: 0 });
    if (/^\/access\/check\//.test(route)) return send({ banned: false, reason: '' });
    if (control.down && /^\/(webapply|bot\/(profiles|growth))/.test(route)) return send({ detail: 'Außer Betrieb' }, 500);
    if (route === '/bot/profiles') return send({ profiles: Object.fromEntries(url.searchParams.get('ids').split(',').map((user, index) => [user, { id: user, name: ['Fufi', 'Vexo'][index] || null, avatar: index ? null : `https://cdn.discordapp.com/avatars/${user}/fixture.png?size=128` }])) });
    if (route === '/bot/growth') return send({ team: [{ id: '1303627964734246944', actions: 1234 }, { id: '1033826242270609449', actions: 1 }] });
    if (route === '/webapply/roles') return send({ roles: control.roles, min_answer: 10, max_answer: 2000 });
    if (/^\/webapply\/me\//.test(route)) {
      const start = STARTS[id.slice(-2)];
      if (start && !applications.has(id)) applications.set(id, applicationOf(id, 'tester', ROLES.find((role) => role.key === 'tester').question_list.map((_, index) => `Antwort ${index + 1} aus dem Testkonto.`), start));
      return send({ application: applications.get(id) || null });
    }
    if (route === '/webapply/submit') {
      control.submits[body.user_id] = (control.submits[body.user_id] || 0) + 1;
      if (applications.has(body.user_id)) return send({ detail: { message: 'Schon vorhanden', application: applications.get(body.user_id) } }, 409);
      const role = ROLES.find((entry) => entry.key === body.role_key);
      const short = role.question_list.findIndex((_, index) => [...String(body.answers[index] || '').trim()].length < 10);
      if (short >= 0) return send({ detail: `Frage ${short + 1} ist zu kurz — bitte mindestens 10 Zeichen.` }, 400);
      applications.set(body.user_id, applicationOf(body.user_id, body.role_key, body.answers));
      if (control.loseAnswer) { control.loseAnswer = false; return request.socket.destroy(); }
      return send({ status: 'success', application: applications.get(body.user_id) });
    }
    if (/^\/webapply\/withdraw\//.test(route)) {
      const own = applications.get(id);
      if (own?.status !== 'open') return send({ detail: 'Da ist keine offene Bewerbung.' }, 400);
      applications.set(id, { ...own, status: 'withdrawn', updated_at: 1798400000 });
      return send({ status: 'success' });
    }
    unknown.add(`${request.method} ${route}`);
    return send({ detail: 'Nicht Teil der Prüfung' }, 404);
  });
  return { server, control, applications, unknown };
}
const avatar = fs.readFileSync(path.join(__dirname, '../../public/icon-192.png'));
module.exports = { teamBackend, avatar, ROLES };
