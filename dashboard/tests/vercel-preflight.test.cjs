const test=require('node:test');
const assert=require('node:assert/strict');
const {validate}=require('../scripts/vercel-preflight.cjs');
const fixture=()=>({VERCEL:'1',VERCEL_GIT_COMMIT_REF:'main',CLOUDTIX_VERCEL_ACTIVATED:'1',
 NEXTAUTH_URL:'https://example.test',API_BASE_URL:'https://api.example.test/api/v1',
 DASHBOARD_API_KEY:'synthetic-'+ 'a'.repeat(40),NEXTAUTH_SECRET:'synthetic-'+ 'b'.repeat(40),
 UNIVERSITY_DISCORD_CLIENT_ID:'123456789012345678',UNIVERSITY_DISCORD_CLIENT_SECRET:'synthetic-oauth'});
test('the authorized main branch passes production checks',()=>assert.doesNotThrow(()=>validate(fixture())));
test('previous, preview and raw-SHA references cannot deploy',()=>{
 for(const ref of ['kostenlos','feature/unreviewed','e54b8eaf9e266d272b20b573a9bdcae80f657ecc'])
  assert.throws(()=>validate({...fixture(),VERCEL_GIT_COMMIT_REF:ref}),/Only the main branch/);
});
test('branch migration preserves the activation guard',()=>assert.throws(()=>validate({...fixture(),CLOUDTIX_VERCEL_ACTIVATED:'0'}),/not activated/));
test('branch migration preserves HTTPS and public-origin checks',()=>{
 for(const url of ['http://example.test','https://localhost','https://name:password@example.test','https://example.test/path'])
  assert.throws(()=>validate({...fixture(),NEXTAUTH_URL:url}),/public HTTPS/);
});
test('branch migration preserves server-only secret requirements',()=>assert.throws(()=>validate({...fixture(),DASHBOARD_API_KEY:'short'}),/server-only secret/));
test('branch migration preserves OAuth and public-secret checks',()=>{
 assert.throws(()=>validate({...fixture(),UNIVERSITY_DISCORD_CLIENT_SECRET:''}),/OAuth/);
 assert.throws(()=>validate({...fixture(),NEXT_PUBLIC_TEST_SECRET:'synthetic'}),/NEXT_PUBLIC_/);
});
test('local builds remain outside the Vercel-only guard',()=>assert.doesNotThrow(()=>validate({VERCEL:'0'})));
