/** Withdrawal page in the real production build with a local session and a synthetic bot.
 *  cd dashboard && npm run build && cd .. && node tools/check_boost_withdrawal.cjs
 *  Creates no images and contacts no external service. */
const http = require("node:http"), path = require("node:path"), assert = require("node:assert/strict"), { spawn } = require("node:child_process"), { randomBytes } = require("node:crypto");
const dashboard = path.resolve(__dirname, "../dashboard"), modules = path.join(dashboard, "node_modules");
const { encode } = require(path.join(modules, "next-auth/jwt")), { chromium } = require(process.env.FIXTURE_PLAYWRIGHT || "playwright");
const fs = require("node:fs"), key = () => randomBytes(48).toString("base64url"), uid = "222222222222222222";
const VERSION = fs.readFileSync(path.join(dashboard, "lib/discord-oauth.ts"), "utf8").match(/DASHBOARD_AUTH_VERSION = "([^"]+)"/)[1];
const now = () => Math.floor(Date.now() / 1000);
const contract = (letter, extra = {}) => ({ id: letter.repeat(32), user_id: uid, plan: "one", boosts: 1, months: 2, status: "active", created_at: now() - 86400, withdrawable: true, ...extra });
let orders = [], fail = "", received = [];
const backend = http.createServer((request, response) => {
  let body = ""; request.on("data", part => { body += part; }).on("end", () => {
    const url = new URL(request.url, "http://x"), route = url.pathname.replace("/api/v1", ""), send = (data, status = 200) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(data)); };
    if (route === "/firewall/check") return send({ allowed: true });
    if (route.includes("/session-valid")) return send({ valid: true, revoked_before_ms: 0 });
    if (route.startsWith("/access/check/")) return send({ banned: false, reason: "" });
    if (route === "/premium/boosts") return fail === "load" ? send({ detail: "Unavailable" }, 503) : send({ plans: [], terms: {}, enabled: false, orders });
    const match = /^\/premium\/boosts\/orders\/([a-f0-9]{32})\/withdraw$/.exec(route);
    if (match) {
      if (fail === "submit") return send({ detail: "This redemption has already ended. Contact the operator for withdrawal requests." }, 400);
      const data = JSON.parse(body); received.push({ id: match[1], ...data });
      orders = orders.map(order => order.id === match[1] ? { ...order, status: "withdrawn", withdrawable: false } : order);
      return send({ order: {}, withdrawal: { received_at: 1798480800, name: data.name }, receipt: `Eingangsbestätigung ${match[1]} ${data.name}` });
    }
    send({ detail: "Synthetic backend" }, 503);
  });
});
(async () => {
  await new Promise(done => backend.listen(0, "127.0.0.1", done));
  const probe = http.createServer(); await new Promise(done => probe.listen(0, "127.0.0.1", done));
  const port = probe.address().port; await new Promise(done => probe.close(done));
  const origin = `http://127.0.0.1:${port}`, secret = key();
  const env = { ...process.env, NEXTAUTH_URL: origin, NEXTAUTH_SECRET: secret, DASHBOARD_API_KEY: key(), INTERNAL_ACTOR_SECRET: key(), API_BASE_URL: `http://127.0.0.1:${backend.address().port}/api/v1`, WARTUNG: "false", NEXT_TELEMETRY_DISABLED: "1" };
  for (const name of ["VERCEL", "VERCEL_ENV", "BACKEND_TLS_CA_CERT"]) delete env[name];
  let log = "";
  const server = spawn(process.execPath, [path.join(modules, "next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], { cwd: dashboard, env });
  for (const stream of [server.stdout, server.stderr]) stream.on("data", part => { log += part; });
  let browser;
  try {
    for (let i = 0; ; i++) { try { if ((await fetch(origin + "/robots.txt")).ok) break; } catch {} if (i > 60) throw new Error(log); await new Promise(done => setTimeout(done, 300)); }
    const token = await encode({ secret, token: { sub: uid, name: "Alex Beispiel", accessToken: "synthetic", accessTokenExpires: Date.now() + 864e5, authVersion: VERSION, sessionIssuedAtMs: Date.now(), scope: "identify guilds" } });
    browser = await chromium.launch();
    const errors = [];
    const start = async (language, theme, width) => {
      const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true, isMobile: width < 800, hasTouch: width < 800 });
      await context.addCookies([{ name: "next-auth.session-token", value: token, url: origin }, { name: "website-language", value: language, url: origin }, { name: "ub_cookie_hinweis", value: "2026-12-1", url: origin }]);
      await context.addInitScript(([language, theme]) => { localStorage.setItem("language", language); localStorage.setItem("dashboard-theme", theme); }, [language, theme]);
      const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message));
      await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      return page;
    };
    const measure = page => page.evaluate(() => {
      const rgb = value => value.match(/[\d.]+/g).map(Number), light = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const low = [];
      for (const e of document.querySelectorAll("[data-withdrawal] *")) {
        if (![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) || !e.getClientRects().length) continue;
        const layers = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] !== 0) { layers.push(c); if ((c[3] ?? 1) === 1) break; } }
        const back = layers.reverse().reduce((under, c) => [0, 1, 2].map(i => c[i] * (c[3] ?? 1) + under[i] * (1 - (c[3] ?? 1))), [128, 128, 128]);
        const [a, b] = [light(rgb(getComputedStyle(e).color).slice(0, 3)), light(back)].sort((x, y) => y - x);
        if ((a + .05) / (b + .05) < 4.5) low.push(`${((a + .05) / (b + .05)).toFixed(2)} ${e.textContent.slice(0, 40)}`);
      }
      return { low, overflow: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll("[data-withdrawal] :is(button,input:not([type=radio]))")].filter(e => e.getBoundingClientRect().height < 43.5).length };
    });
    const sound = async (page, label) => assert.deepEqual(await measure(page), { low: [], overflow: 0, small: 0 }, label);

    // One contract, German, dark, from the redemption list to the saved acknowledgement.
    orders = [contract("a")]; let page = await start("de", "dark", 1440);
    await page.goto(origin + "/dashboard/premium/widerruf?order=" + "a".repeat(32)); await page.getByRole("heading", { level: 1, name: "Vertrag widerrufen" }).waitFor();
    const confirm = page.getByRole("button", { name: "Widerruf bestätigen", exact: true }); await confirm.waitFor();
    assert.equal(await page.getByLabel("Dein Name").inputValue(), "Alex Beispiel"); await page.getByText("a".repeat(32)).waitFor();
    await sound(page, "form dark");
    for (const link of ["Impressum", "Datenschutz", "Nutzungsbedingungen", "Cookies"]) assert.equal(await page.getByRole("navigation", { name: "Rechtliche Informationen" }).getByRole("link", { name: link }).count(), 1, link);
    fail = "submit"; await confirm.click(); await page.getByText("Diese Einlösung ist bereits beendet.").waitFor();
    assert.match(await page.locator('[role="alert"] a[href^="mailto:"]').first().getAttribute("href"), new RegExp("a".repeat(32))); assert.equal(received.length, 0); await sound(page, "error");
    fail = ""; await page.getByLabel("Dein Name").fill("Alex Muster"); await confirm.click();
    await page.getByRole("heading", { name: "Dein Widerruf ist eingegangen" }).waitFor();
    assert(await page.evaluate(() => document.activeElement?.textContent === "Dein Widerruf ist eingegangen"), "focus moves to the result");
    assert.deepEqual([received[0].id, received[0].name, received[0].language, received[0].actor], ["a".repeat(32), "Alex Muster", "de", uid]);
    await sound(page, "done"); const saved = page.waitForEvent("download"); await page.getByRole("button", { name: "Eingangsbestätigung speichern" }).click();
    const file = await saved; assert.equal(file.suggestedFilename(), `widerruf-${"a".repeat(32)}.txt`); assert.match(fs.readFileSync(await file.path(), "utf8"), /Alex Muster/);
    await page.reload(); await page.getByRole("heading", { name: "Kein Vertrag zum Widerrufen" }).waitFor(); await page.context().close();

    // Several contracts, English, light, phone.
    orders = [contract("b"), contract("c", { plan: "two", boosts: 2, months: 5, status: "verification_gap" }), contract("d", { status: "revoked", withdrawable: false })]; page = await start("en", "light", 390);
    await page.goto(origin + "/dashboard/premium/widerruf"); await page.getByRole("radio").first().waitFor(); assert.equal(await page.getByRole("radio").count(), 2);
    await page.getByRole("radio", { name: /5 months/ }).check(); await sound(page, "form light"); await page.getByRole("button", { name: "Confirm withdrawal", exact: true }).click();
    await page.getByRole("heading", { name: "We received your withdrawal" }).waitFor(); assert.equal(received[1].id, "c".repeat(32));
    // An unreachable bot leaves a complete way by email.
    fail = "load"; await page.goto(origin + "/dashboard/premium/widerruf"); await page.getByRole("heading", { name: "Your contracts could not be loaded" }).waitFor();
    assert.match(decodeURIComponent(await page.locator('a[href^="mailto:"]').first().getAttribute("href")), /I hereby withdraw/); fail = ""; await page.context().close();

    // Signed out: the target survives the sign-in, and the footer offers the function.
    const guest = await browser.newContext(); const visitor = await guest.newPage();
    await visitor.goto(origin + "/terms?lang=de"); assert.equal(await visitor.locator("[data-public-footer]").getByRole("link", { name: "Vertrag widerrufen" }).getAttribute("href"), "/dashboard/premium/widerruf");
    await visitor.goto(origin + "/dashboard/premium/widerruf"); assert.match(decodeURIComponent(visitor.url()), /\/auth\/login.*\/dashboard\/premium\/widerruf/);
    assert.deepEqual(errors, []); console.log("Widerruf: alle Prüfungen bestanden.");
  } finally { await browser?.close(); server.kill(); backend.closeAllConnections(); backend.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
