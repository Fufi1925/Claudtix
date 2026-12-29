require('./security-fixture.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recoverSession } = require('../lib/session-recovery.ts');

function setup(t, statuses) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const states = [], redirects = [], store = new Map();
  const target = '/konto?tab=profile';
  const original = global.location;
  global.location = { origin: 'https://cloudtix.vercel.app', replace: url => redirects.push(url) };
  t.after(() => { global.location = original; });
  Object.defineProperty(global,"sessionStorage",{configurable:true,value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
  t.after(() => { delete global.sessionStorage; });
  const fetch = t.mock.method(global, 'fetch', async (url, opts) => {
    assert.equal(url, '/api/session-ready');
    assert.equal(opts.redirect, 'manual');
    const status = statuses.shift();
    return status ? {status} : new Promise(() => {});
  });
  const start = manual => recoverSession(target, state => states.push(state), manual);
  return {states,redirects,fetch,start,target};
}

test('recovery accepts only 204 and stops a redirect loop until manual retry', async t => {
  const {states,redirects,start,target} = setup(t,[503,204,204]);
  start(false); await Promise.resolve();
  t.mock.timers.tick(2000); await Promise.resolve();
  assert.deepEqual(redirects,[target]);
  start(false); await Promise.resolve();
  assert.equal(states.at(-1),'unavailable');
  start(true); await Promise.resolve();
  assert.deepEqual(redirects,[target,target]);
});
test('a hanging probe is aborted after 18 seconds', async t => {
  const {states,fetch,start} = setup(t,[]);
  start(false); t.mock.timers.tick(18000);
  assert.equal(states.at(-1),'unavailable');
  assert.ok(fetch.mock.calls[0].arguments[1].signal.aborted);
});
for (const [status,state,count] of [[401,'login',2],[403,'denied',1],[503,'unavailable',4]]) {
  test('bounded recovery for '+status,async t => {
    const {states,redirects,start,fetch} = setup(t,Array(6).fill(status));
    start(false);
    for(let i=0;i<10;i++){await Promise.resolve();t.mock.timers.tick(2000);}
    assert.equal(states.at(-1),state);
    assert.deepEqual(redirects,[]);
    assert.equal(fetch.mock.callCount(),count);
  });
}
