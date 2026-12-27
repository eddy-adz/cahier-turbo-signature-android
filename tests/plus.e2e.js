// Lancer : node tests/plus.e2e.js  (navigateur réel, serveur IA simulé)
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const PUB = path.join(__dirname, '..', 'public');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', woff2: 'font/woff2' };
const shots = process.env.SHOTS;
let ocr = 0;
const srv = http.createServer((q, s) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (p.startsWith('/api/')) {
    let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
      const r = p.split('/').pop();
      const questions = [{ type: 'qcm', q: 'Q1', options: ['a', 'b', 'c', 'd'], points: 1 }];
      const out = r === 'notes' ? { notes: '## La **photosynthèse**\n- La plante capte la lumière. Elle produit du sucre.\n\n## L\'essentiel à retenir\nLa chlorophylle est verte.', cards: [{ q: 'Q un', a: 'R un' }, { q: 'Q deux', a: 'R deux' }, { q: 'Q trois', a: 'R trois' }] }
        : r === 'ocr' ? { text: 'Texte lu ' + ++ocr } : r === 'status' ? { premium: true, until: Date.now() + 9e8 }
        : r === 'quiz' ? { id: 'q' + Math.random(), questions, secondsLeft: null } : r === 'submit' ? { result: { score: 1, max: 1, details: [{ points: 1, max: 1, correct: 0, why: 'ok' }] }, answers: [0] } : {};
      s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(out));
    }); return;
  }
  const f = path.join(PUB, p);
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); s.end(fs.readFileSync(f));
});
const COURSE = 'La photosynthèse permet aux plantes de fabriquer du sucre avec la lumière du soleil, de l\'eau et du gaz carbonique.';
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const base = 'http://localhost:' + srv.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'fr-FR', acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` });
  const step = async (name, fn) => { try { await fn(); console.log('✓', name); } catch (e) { console.log('✗', name, '\n  ', e.message); process.exitCode = 1; } };
  await page.clock.install({ time: new Date('2026-12-26T10:00:00') });
  await page.goto(base + '/app.html');

  await step('générer puis noter les cartes', async () => {
    await page.fill('#courseTitle', 'Photosynthèse'); await page.fill('#courseText', COURSE);
    await page.click('#btnGenerate'); await page.waitForSelector('#notesTools:visible'); await shot('notes');
    await page.click('[data-sub=cards]');
    for (const r of ['hard', 'easy', 'good']) await page.click(`[data-rate=${r}]`);
    const c = await page.evaluate(() => state.courses[0].srs);
    assert.deepEqual(Object.values(c).map((x) => x.b), [0, 0, 0]);
    for (let i = 0; i < 6 && await page.isVisible('#rateRow'); i++) await page.click('[data-rate=easy]');
    assert.ok(await page.isVisible('#btnRestart')); assert.ok(!(await page.isVisible('#btnNextDue')));
  });
  await step('intervalles de révision', async () => {
    const r = await page.evaluate(() => { let s, d = 100, out = []; for (let i = 0; i < 7; i++) { s = Plus.schedule(s, 'easy', d); out.push(s.due - d); d = s.due; } const early = Plus.schedule(s, 'easy', d - 5); return { out, same: early === s, lapse: Plus.schedule(s, 'hard', d).due - d }; });
    assert.deepEqual(r, { out: [1, 3, 7, 16, 35, 70, 70], same: true, lapse: 1 });
  });
  await step('retour Android : revient au cours sans quitter', async () => {
    await page.goBack(); assert.ok(await page.isVisible('#tab-cours'));
    await page.click('#badgePlan'); assert.ok(await page.isVisible('#premiumModal'));
    await page.goBack(); assert.ok(!(await page.isVisible('#premiumModal'))); assert.ok(page.url().includes('/app.html'));
    await page.click('[data-tab=biblio]'); await page.click('#badgePlan'); await page.waitForTimeout(50);
    await page.goBack(); await page.waitForTimeout(50); assert.ok(await page.isVisible('#tab-biblio')); assert.ok(!(await page.isVisible('#premiumModal')));
    await page.goBack(); await page.waitForTimeout(50); assert.ok(await page.isVisible('#tab-cours'));
  });
  await step('le lendemain : rappel des cartes et série de jours', async () => {
    await page.clock.setFixedTime(new Date('2026-12-27T10:00:00')); await page.reload();
    const t = await page.textContent('#todayText'); assert.match(t, /1 jour de suite, 3 cartes à revoir/); await shot('accueil');
    await page.click('#btnToday'); assert.ok(await page.isVisible('#view-cards')); await shot('cartes');
    await page.click('[data-rate=easy]'); assert.equal(await page.evaluate(() => state.courses[0].queue.length), 2);
    assert.match(await page.textContent('#todayText'), /2 jours de suite, 2 cartes/);
  });
  await step('sauvegarde sans secret, restauration, pas de doublon', async () => {
    await page.evaluate(() => { store.set('ct_code', 'CT-SECRET'); });
    await page.click('[data-tab=biblio]');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Télécharger une copie')]);
    const file = await dl.path(), raw = fs.readFileSync(file, 'utf8');
    assert.ok(!raw.includes('SECRET')); assert.equal(JSON.parse(raw).courses.length, 1);
    const inp = page.locator('#tab-biblio input[type=file]');
    const give = (s) => inp.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(s) });
    await give(raw); await page.waitForFunction(() => $('toast').textContent.includes('déjà')); assert.equal(await page.evaluate(() => state.courses.length), 1);
    await page.click('#library .mini.danger'); assert.equal(await page.evaluate(() => state.courses.length), 0);
    await give(raw); await page.waitForFunction(() => state.courses.length === 1);
    assert.equal(await page.evaluate(() => state.courses[0].srs[0].b + state.courses[0].cards.length), 4);
    await give('{"app":"autre"}'); await page.waitForFunction(() => $('toast').textContent.includes('n\'est pas une sauvegarde'));
    await give(JSON.stringify({ app: 'cahier-turbo', courses: [null, 5, { id: '<x>', title: '<img src=x onerror=alert(1)>', text: 'Économie', cards: 'non', queue: [9] }] }));
    await page.waitForFunction(() => state.courses.length === 2); assert.equal(await page.locator('#library img').count(), 0);
  });
  await step('recherche sans accents', async () => {
    await page.fill('#libSearch', 'economie'); assert.equal(await page.locator('#library .book:visible').count(), 1);
    await page.fill('#libSearch', 'zzz'); assert.ok(await page.isVisible('#libNone')); await page.fill('#libSearch', ''); await shot('cahiers');
  });
  await step('lecture à voix haute : phrases courtes', async () => {
    const s = await page.evaluate(() => Plus.sentences('Bonjour. ' + 'mot '.repeat(150)));
    assert.equal(s[0], 'Bonjour.'); assert.ok(s.every((x) => x.length <= 200)); assert.equal(s.join(' ').split(' ').length, 151);
  });
  await step('historique des notes de quiz', async () => {
    await page.evaluate(() => { state.currentId = state.courses[0].id; state.courses[0].text += ' mot'.repeat(80); store.set('ct_premium', { until: Date.now() + 9e8 }); fillEditor(); });
    await page.click('[data-tab=reviser]'); await page.click('[data-sub=quiz]');
    for (let i = 0; i < 2; i++) { await page.click('text=Commencer un quiz'); await page.click('.opt >> nth=0'); await page.click('text=Corriger mon quiz'); await page.waitForSelector('.score'); if (!i) await page.click('text=Nouveau quiz'); }
    assert.match(await page.textContent('#quizBody'), /1\/1 → 1\/1/);
  });
  await step('partage depuis une autre appli (texte puis photo)', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForFunction(() => navigator.serviceWorker.controller);
    const share = (kind) => page.evaluate(async (k) => {
      const f = document.createElement('form'); f.method = 'POST'; f.enctype = 'multipart/form-data'; f.action = '/share-target';
      const i = document.createElement('input'); i.name = k === 'text' ? 'text' : 'files';
      if (k === 'text') i.value = 'Texte de WhatsApp'; else { i.type = 'file'; const c = document.createElement('canvas'); c.width = c.height = 50; const b = await new Promise((r) => c.toBlob(r, 'image/png')); const d = new DataTransfer(); d.items.add(new File([b], 'é.png', { type: 'image/png' })); i.files = d.files; }
      f.append(i); document.body.append(f); f.submit();
    }, kind);
    await share('text'); await page.waitForFunction(() => typeof state !== 'undefined' && state.courses.some((c) => c.text === 'Texte de WhatsApp'));
    await share('photo'); await page.waitForFunction(() => typeof state !== 'undefined' && state.courses[0].text === 'Texte lu 1'); assert.ok(!page.url().includes('partage'));
  });
  await step('version Play Store : aucun paiement externe affiché', async () => {
    await page.goto(base + '/app.html?src=play'); await page.reload(); await page.evaluate(() => { store.del('ct_code'); store.del('ct_premium'); }); await page.click('#badgePlan');
    const t = await page.textContent('#premiumModal'); assert.doesNotMatch(t, /MonCash|gourdes|WhatsApp/); assert.ok(await page.isVisible('#codeInput'));
    const p2 = await (await browser.newContext()).newPage(); await p2.goto(base + '/app.html'); await p2.click('#badgePlan'); assert.match(await p2.textContent('#premiumModal'), /MonCash/);
    await page.click('[data-close=premiumModal]');
  });
  await step('thème sombre gardé après rechargement', async () => {
    await page.click('#btnTheme'); await page.click('#btnTheme'); await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark'); await shot('sombre');
    await page.click('[data-tab=biblio]'); await shot('sombre-cahiers'); await page.click('[data-tab=reviser]'); await page.click('#badgePlan'); await shot('sombre-premium'); await page.click('[data-close=premiumModal]');
  });
  await step('hors ligne : l\'appli s\'ouvre', async () => { await ctx.setOffline(true); await page.reload(); assert.ok(await page.isVisible('#offline')); await ctx.setOffline(false); });
  await step('écran de lancement : une fois, puis plus ; jamais sur un raccourci', async () => {
    const c3 = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }), p = await c3.newPage(), there = () => p.locator('#lancement').count();
    await p.goto(base + '/app.html', { waitUntil: 'commit' }); await p.waitForSelector('#lancement');
    await p.waitForSelector('#lancement', { state: 'detached', timeout: 3000 });
    await p.reload(); assert.equal(await there(), 0);
    // Toucher pour passer : rien d'autre ne se déclenche, et le toucher suivant marche.
    let picked = 0; p.on('filechooser', () => picked++);
    const photo = await p.locator('.photo').boundingBox(), size = p.viewportSize();
    for (const [x, y] of [[photo.x + 60, photo.y + 60], [size.width / 2, size.height / 2], [size.width / 2, size.height - 25]]) {
      await p.evaluate(() => sessionStorage.clear()); await p.reload(); assert.equal(await there(), 1);
      await p.touchscreen.tap(x, y); await p.waitForTimeout(150);
      assert.equal(await there(), 0); assert.equal(picked, 0); assert.ok(await p.locator('[data-tab=cours].on').count());
    }
    await p.touchscreen.tap(size.width / 2, size.height - 25); await p.waitForSelector('[data-tab=reviser].on');
    await p.evaluate(() => sessionStorage.clear()); await p.goto(base + '/app.html?go=nouveau'); assert.equal(await there(), 0);
    await p.evaluate(() => sessionStorage.clear()); await p.emulateMedia({ reducedMotion: 'reduce' }); await p.goto(base + '/app.html'); assert.ok(!(await p.locator('#lancement').isVisible()));
    await c3.close();
  });
  await step('raccourci, page propriétaire, plus.js absent', async () => {
    await page.goto(base + '/app.html?go=nouveau'); assert.equal(await page.inputValue('#courseText'), '');
    const c2 = await browser.newContext({ serviceWorkers: 'block' }), p = await c2.newPage(); p.on('pageerror', (e) => errors.push('prop ' + e.message));
    await p.goto(base + '/prop.html'); await p.waitForSelector('#ownerModal:visible'); assert.ok(await p.locator('#btnTheme').count());
    await p.route('**/plus.js', (r) => r.abort()); await p.goto(base + '/app.html'); await p.click('[data-tab=biblio]'); assert.ok(await p.isVisible('#tab-biblio'));
  });
  await step('premier essai : exemple prêt sans appeler l\'IA', async () => {
    const c3 = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }), p = await c3.newPage(); let calls = 0;
    p.on('pageerror', (e) => errors.push('exemple ' + e.message)); p.on('request', (r) => { if (/ct\/(notes|ocr)/.test(r.url())) calls++; });
    await p.goto(base + '/app.html'); await p.click('[data-tab=reviser]'); await p.click('text=Ajouter un cours'); assert.ok(await p.isVisible('#courseText'));
    await p.click('text=Voir un exemple'); assert.match(await p.textContent('#notesOutput'), /chlorophylle/);
    await p.click('[data-sub=cards]'); assert.match(await p.textContent('[data-rate=easy]'), /demain/); await p.click('[data-rate=easy]');
    assert.equal(await p.evaluate(() => $('jauge').value), 1); await p.click('[data-tab=cours]'); assert.ok(!(await p.isVisible('#welcome'))); assert.equal(calls, 0);
  });
  await step('clavier : importer un fichier est accessible', async () => { await page.focus('#fileInput'); assert.equal(await page.evaluate(() => document.activeElement.id), 'fileInput'); });
  await step('police du titre chargée, aucun texte de bouton coupé', async () => {
    const r = await page.evaluate(async () => { await document.fonts.ready; return { font: document.fonts.check('800 20px Titre'), cut: [...document.querySelectorAll('button')].filter((b) => b.checkVisibility() && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)).map((b) => b.textContent) }; });
    assert.deepEqual(r, { font: true, cut: [] });
  });
  await step('page de bienvenue : photo animée, cartes, lien vers l\'appli', async () => {
    const c4 = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' }), p = await c4.newPage();
    p.on('pageerror', (e) => errors.push('bienvenue ' + e.message));
    await p.goto(base + '/bienvenue.html'); await p.click('#declic'); await p.waitForFunction(() => document.querySelectorAll('.vol').length === 6); await p.waitForFunction(() => !document.querySelector('.vol'));
    await p.click('#carte'); await p.click('[data-n="0"]'); await p.waitForFunction(() => /newton/.test($('reponse').textContent)); assert.match(await p.textContent('#compte'), /^0 sur 5/);
    for (let i = 0; i < 5; i++) { await p.click('#carte'); await p.click('[data-n="1"]'); await p.waitForFunction(() => !$('carte').classList.contains('tournee')); }
    assert.match(await p.textContent('#compte'), /toutes/); await p.click('.une .bouton'); await p.waitForSelector('#courseText');
  });
  await step('aucune erreur JavaScript', async () => assert.deepEqual(errors, []));
  await browser.close(); srv.close();
})();
