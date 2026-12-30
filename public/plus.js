'use strict';
/* Cahier Turbo, suppléments : révision espacée, sauvegarde, partage, lecture à voix haute, thème, bouton retour.
   Chargé avant app.js, qui l'appelle par « window.Plus?. » : si ce fichier manque, l'appli marche quand même.
   Les boutons sont créés ici : rien ne dépend d'une copie plus ancienne de app.html gardée hors ligne. */
window.Plus = (() => {
  /* ---------- révision espacée ---------- */
  const DAYS = [1, 3, 7, 16, 35, 70]; // jours avant de revoir une carte, selon le nombre de réussites
  const dayNum = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  function schedule(old, level, today) {
    const next = (b) => ({ b, due: today + DAYS[b], day: today });
    if (level === 'hard') return next(0);
    // Déjà notée aujourd'hui, ou revue en avance : la date prévue ne bouge pas.
    if (old && (old.day === today || old.due > today)) return old;
    const b = old ? old.b : -1;
    return next(level === 'easy' ? Math.min(b + 1, DAYS.length - 1) : Math.max(b, 0));
  }
  const dueCards = (c, today = dayNum()) => (c?.cards || []).map((_, i) => i).filter((i) => c.srs?.[i] && c.srs[i].due <= today);
  const dueTotal = () => state.courses.reduce((n, c) => n + dueCards(c).length, 0);
  const hints = {}; // sous chaque bouton de note : quand la carte reviendra
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

  function streak() {
    const s = store.get('ct_streak', null), t = dayNum();
    if (!s || !Number.isInteger(s.last) || !Number.isInteger(s.n) || t - s.last > 1) return { n: 0, today: 0 };
    return { n: s.n, today: s.last === t ? s.today || 0 : 0 };
  }
  /* La carte notée quitte la pile : à droite si elle est sue, à gauche sinon. */
  function leave(level) {
    const card = $('card'), pile = card.closest('.pile');
    if (!pile || !card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ghost = card.cloneNode(true), side = level === 'easy' ? 1 : -1;
    ghost.classList.add('part');
    ghost.inert = true;
    for (const n of [ghost, ...ghost.querySelectorAll('[id]')]) n.removeAttribute('id');
    pile.append(ghost);
    const done = () => ghost.remove();
    ghost.animate([{}, { transform: `translate(${side * 125}%, -4%) rotate(${side * 16}deg)` }], { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished.then(done, done);
  }
  function rated(c, i, level) {
    leave(level);
    const t = dayNum(), s = streak();
    c.srs = c.srs && typeof c.srs === 'object' ? c.srs : {};
    c.srs[i] = schedule(c.srs[i], level, t);
    store.set('ct_streak', { last: t, n: s.today ? s.n : s.n + 1, today: s.today + 1 });
  }
  function reviewDue() {
    const c = dueCards(current()).length ? current() : state.courses.find((x) => dueCards(x).length);
    if (!c) { toast('Aucune carte à revoir aujourd\'hui.'); return; }
    stopVoice();
    flush();
    const due = dueCards(c);
    // Les cartes pas encore vues d'une session en cours restent dans la pile, après celles du jour.
    c.queue = due.concat((Array.isArray(c.queue) ? c.queue : []).filter((i) => !due.includes(i)));
    state.currentId = c.id;
    state.sub = 'cards';
    state.flipped = false;
    fillEditor();
    persist();
    showTab('reviser');
  }
  function paintToday() {
    $('welcome').hidden = !!state.courses.length || !!$('courseText').value.trim();
    const n = dueTotal(), s = streak();
    $('today').hidden = !n && !s.n;
    $('todayText').textContent = [
      s.n ? plural(s.n, 'jour de suite', 'jours de suite') : '',
      n ? plural(n, 'carte à revoir aujourd\'hui', 'cartes à revoir aujourd\'hui') : 'Rien à revoir aujourd\'hui',
    ].filter(Boolean).join(', ');
    $('btnToday').hidden = !n;
  }
  const inDays = (n) => (n <= 1 ? 'demain' : `dans ${n} j`);
  function cards(c) {
    paintToday();
    const total = c?.cards?.length || 0, i = c?.queue?.[0], t = dayNum();
    $('jauge').hidden = !total;
    $('jauge').max = total || 1;
    $('jauge').value = total - (c?.queue?.length || 0);
    if (i !== undefined) for (const [level, small] of Object.entries(hints)) small.textContent = inDays(schedule(c.srs?.[i], level, t).due - t);
    const other = c?.queue?.length ? null : state.courses.find((x) => dueCards(x).length);
    $('btnNextDue').hidden = !other;
    if (other) $('btnNextDue').textContent = `Continuer : ${plural(dueCards(other).length, 'carte', 'cartes')} dans « ${titleOf(other)} »`;
  }

  /* ---------- premier essai : un cahier d'exemple déjà prêt, sans utiliser l'IA ni les limites du jour ---------- */
  const EXAMPLE = {
    title: 'Exemple : la photosynthèse',
    text: 'La photosynthèse est la façon dont les plantes vertes fabriquent leur nourriture. Elle se passe surtout dans les feuilles, dans de petits éléments appelés chloroplastes. Les chloroplastes contiennent un pigment vert, la chlorophylle, qui capte l\'énergie de la lumière.\n\nPour faire la photosynthèse, la plante a besoin d\'eau, de gaz carbonique (dioxyde de carbone) et de lumière. L\'eau est prise dans le sol par les racines. Le gaz carbonique vient de l\'air et entre dans la feuille par de minuscules ouvertures, les stomates.\n\nAvec l\'énergie de la lumière, la plante transforme l\'eau et le gaz carbonique en glucose, un sucre qui lui sert de réserve d\'énergie. Elle rejette aussi de l\'oxygène dans l\'air.',
    notes: '## Qu\'est-ce que la photosynthèse ?\nC\'est la façon dont les plantes vertes **fabriquent leur nourriture**. Elle se passe surtout dans les **feuilles**.\n- Les **chloroplastes** sont de petits éléments dans les cellules des feuilles.\n- Ils contiennent la **chlorophylle**, un pigment vert qui capte la lumière.\n## Ce qu\'il faut à la plante\n- De l\'**eau**, prise dans le sol par les racines.\n- Du **gaz carbonique**, pris dans l\'air par les **stomates**.\n- De la **lumière**, qui apporte l\'énergie.\n## Ce que la plante produit\n- Du **glucose**, un sucre qui lui sert de réserve d\'énergie.\n- De l\'**oxygène**, rejeté dans l\'air.\n## L\'essentiel à retenir\nEau + gaz carbonique + lumière → glucose + oxygène.',
    cards: [
      { q: 'À quoi sert la photosynthèse ?', a: 'À fabriquer la nourriture de la plante.' },
      { q: 'Où se passe-t-elle surtout ?', a: 'Dans les feuilles, dans les chloroplastes.' },
      { q: 'Quel pigment vert capte la lumière ?', a: 'La chlorophylle.' },
      { q: 'De quoi la plante a-t-elle besoin ?', a: 'D\'eau, de gaz carbonique et de lumière.' },
      { q: 'Par où entre le gaz carbonique ?', a: 'Par les stomates, de petites ouvertures de la feuille.' },
      { q: 'Que produit la photosynthèse ?', a: 'Du glucose et de l\'oxygène.' },
    ],
  };
  function openExample() {
    flush();
    const c = createCourse(EXAMPLE.title, EXAMPLE.text);
    Object.assign(c, { notes: EXAMPLE.notes, cards: EXAMPLE.cards.map((x) => ({ ...x })), queue: EXAMPLE.cards.map((_, i) => i), srs: {}, source: EXAMPLE.text });
    state.sub = 'notes';
    state.flipped = false;
    fillEditor();
    persist();
    showTab('reviser');
  }

  /* ---------- sauvegarde des cahiers (jamais le code Premium ni les mots de passe) ---------- */
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  /* Le fichier peut venir de n'importe où : on ne garde que ce qu'on reconnaît. */
  function cleanCourse(x) {
    if (!x || typeof x !== 'object') return null;
    const c = { id: /^[\w-]{3,60}$/.test(x.id) ? x.id : newId(), title: text(x.title, 200), text: text(x.text, 2000000), updatedAt: text(x.updatedAt, 20) };
    if (typeof x.notes === 'string' && x.notes) c.notes = x.notes.slice(0, 1000000);
    if (typeof x.source === 'string') c.source = x.source.slice(0, 2000000);
    if (Array.isArray(x.cards)) {
      c.cards = x.cards.slice(0, 500).map((k) => ({ q: text(k?.q, 1000), a: text(k?.a, 3000) }));
      const ok = (i) => Number.isInteger(i) && i >= 0 && i < c.cards.length;
      c.queue = Array.isArray(x.queue) ? [...new Set(x.queue.filter(ok))] : c.cards.map((_, i) => i);
      c.srs = {};
      for (const [i, s] of Object.entries(x.srs && typeof x.srs === 'object' ? x.srs : {})) {
        if (ok(Number(i)) && Number.isInteger(s?.b) && DAYS[s.b] && Number.isInteger(s.due) && Number.isInteger(s.day)) c.srs[Number(i)] = { b: s.b, due: s.due, day: s.day };
      }
    }
    if (Array.isArray(x.chat)) c.chat = x.chat.slice(-40).map((m) => ({ role: m?.role === 'user' ? 'user' : 'model', text: text(m?.text, 40000) })).filter((m) => m.text);
    if (Array.isArray(x.scores)) c.scores = x.scores.slice(-30).filter((s) => ['quiz', 'exam'].includes(s?.kind) && Number.isFinite(s.score) && s.max > 0).map((s) => ({ id: text(s.id, 60), kind: s.kind, score: s.score, max: s.max }));
    return c.title || c.text || c.notes ? c : null;
  }
  function backupFile() {
    return JSON.stringify({ app: 'cahier-turbo', version: 1, date: new Date().toISOString(), courses: state.courses.map(cleanCourse).filter(Boolean) });
  }
  function saveBackup() {
    flush();
    if (!state.courses.length) { toast('Aucun cahier à sauvegarder.', true); return; }
    saveFile('', 'json', backupFile());
    toast('Sauvegarde téléchargée. Garde ce fichier (Drive, WhatsApp, ordinateur...).');
  }
  /* Ajoute sans jamais écraser un cahier déjà présent sur ce téléphone. */
  function mergeCourses(mine, theirs) {
    const list = mine.slice();
    let added = 0;
    for (const c of theirs) {
      const same = list.find((x) => x.id === c.id);
      if (same && (same.title || '') === c.title && (same.text || '') === c.text && (same.notes || !c.notes)) continue;
      if (list.some((x) => x.id !== c.id && x.title === c.title && x.text === c.text && (x.notes || '') === (c.notes || ''))) continue;
      list.push(same ? { ...c, id: newId() } : c);
      added++;
    }
    return { list, added };
  }
  async function restoreBackup(ev) {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    let courses = null;
    try {
      const d = JSON.parse(await file.text());
      if (d?.app === 'cahier-turbo' && Array.isArray(d.courses)) courses = d.courses.slice(0, 1000).map(cleanCourse).filter(Boolean);
    } catch { /* refusé plus bas */ }
    if (!courses) { toast('Ce fichier n\'est pas une sauvegarde Cahier Turbo.', true); return; }
    flush();
    const before = state.courses, { list, added } = mergeCourses(before, courses);
    state.courses = list;
    if (!persist()) { state.courses = before; persist(); renderLibrary(); return; } // mémoire pleine : on revient en arrière
    renderLibrary();
    paintToday();
    toast(added ? `${plural(added, 'cahier ajouté', 'cahiers ajoutés')} !` : 'Tous ces cahiers sont déjà sur ce téléphone.');
  }

  /* ---------- bibliothèque : recherche et cartes à revoir ---------- */
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function library() {
    const q = plain($('libSearch').value.trim());
    $('libSearch').hidden = state.courses.length < 2;
    let shown = 0;
    document.querySelectorAll('#library .book').forEach((row, i) => {
      const c = state.courses[i], n = dueCards(c).length;
      row.hidden = !!q && !plain(c.title + ' ' + c.text).includes(q);
      if (!row.hidden) shown++;
      if (n && !row.querySelector('.due')) row.querySelector('.open').append(h('span', { class: 'pill due' }, plural(n, 'carte à revoir', 'cartes à revoir')));
    });
    $('libNone').hidden = !q || shown > 0;
  }

  /* ---------- notes : écouter, partager, imprimer ---------- */
  const spoken = (notes) => String(notes || '').replace(/^#{1,6}\s*/gm, '').replace(/\*\*/g, '').replace(/^\s*[-•*]\s+/gm, '');
  // Android coupe les longues lectures : on lit phrase par phrase.
  function sentences(s) {
    const out = [];
    for (const line of s.split('\n')) {
      for (const part of line.match(/[^.!?;:]+[.!?;:]*\s*/g) || []) {
        let rest = part.trim();
        while (rest.length > 200) { const at = rest.lastIndexOf(' ', 200); const cut = at > 0 ? at : 200; out.push(rest.slice(0, cut)); rest = rest.slice(cut).trim(); }
        if (/[\p{L}\p{N}]/u.test(rest)) out.push(rest);
      }
    }
    return out;
  }
  let reading = null;
  function stopReading() {
    if (!reading) return;
    reading = null;
    speechSynthesis.cancel();
    $('btnListen').textContent = 'Écouter';
    $('btnListen').dataset.ic = 'ecouter';
  }
  function listenNotes() {
    if (reading) { stopReading(); return; }
    const list = sentences(spoken(current()?.notes));
    if (!list.length) return;
    const run = reading = { id: state.currentId };
    $('btnListen').textContent = 'Arrêter';
    $('btnListen').dataset.ic = 'stop';
    const next = () => {
      if (reading !== run) return;
      if (!list.length) { stopReading(); return; }
      const u = new SpeechSynthesisUtterance(list.shift());
      u.lang = 'fr-FR';
      u.onend = next;
      u.onerror = () => { if (reading === run) { stopReading(); toast('La lecture à voix haute n\'est pas disponible sur ce téléphone.', true); } };
      run.u = u; // sans cette référence, Chrome peut oublier la phrase et ne jamais finir
      speechSynthesis.speak(u);
    };
    next();
  }
  async function shareNotes() {
    const c = current();
    if (!c?.notes) return;
    const body = `${titleOf(c)}\n\n${spoken(c.notes)}`;
    try {
      if (navigator.share) await navigator.share({ title: titleOf(c), text: body });
      else { await navigator.clipboard.writeText(body); toast('Fiche copiée.'); }
    } catch (e) { if (e?.name !== 'AbortError') toast('Impossible de partager cette fiche.', true); }
  }
  function notes(c) {
    $('notesTools').hidden = !c?.notes;
    $('btnRegen').hidden = !c?.notes;
    if (reading && reading.id !== state.currentId) stopReading();
  }

  /* ---------- progression des notes ---------- */
  function scored(c, kind, id, r) {
    if (!c || !r || r.late) return;
    c.scores = Array.isArray(c.scores) ? c.scores : [];
    if (!c.scores.some((s) => s.id === id)) c.scores = c.scores.concat({ id, kind, score: r.score, max: r.max }).slice(-30);
  }
  function scores(c, kind, body) {
    const list = (Array.isArray(c?.scores) ? c.scores : []).filter((s) => s.kind === kind).slice(-6);
    if (list.length > 1) body.prepend(h('p', { class: 'muted' }, `Tes dernières notes : ${list.map((s) => `${fr(s.score)}/${s.max}`).join(' → ')}`));
  }

  /* ---------- thème ---------- */
  const THEMES = { auto: 'Thème : auto', light: 'Thème : clair', dark: 'Thème : sombre' };
  const theme = () => { const t = store.get('ct_theme', 'auto'); return Object.hasOwn(THEMES, t) ? t : 'auto'; };
  const night = matchMedia('(prefers-color-scheme: dark)');
  function paintTheme() {
    const t = theme();
    document.documentElement.dataset.theme = t === 'auto' ? (night.matches ? 'dark' : 'light') : t;
    $('btnTheme').textContent = THEMES[t];
  }

  /* ---------- bouton retour d'Android : ferme la fenêtre ou revient au cours, au lieu de quitter l'appli ---------- */
  const MODALS = ['premiumModal', 'ownerModal'];
  const openModal = () => MODALS.find((id) => !$(id).hidden);
  let armed = false;
  function arm() {
    if (armed || (state.tab === 'cours' && !openModal())) return;
    history.pushState({ ct: 1 }, '');
    armed = true;
  }
  function onBack() {
    if (!armed) return;
    armed = false;
    const id = openModal();
    if (id) document.querySelector(`[data-close="${id}"]`).click();
    else if (state.tab !== 'cours') showTab('cours');
    else { history.back(); return; }
    arm();
  }
  function sync() {
    document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('on'))));
    if (reading && (state.tab !== 'reviser' || state.sub !== 'notes')) stopReading();
    paintToday();
    arm();
  }
  let lastFocus = null;
  function modalChanged(list) {
    for (const m of list) {
      if (!m.target.hidden) { lastFocus = document.activeElement; m.target.querySelector('.close').focus(); } else lastFocus?.focus?.();
    }
    arm();
  }

  /* ---------- fichiers reçus d'une autre appli (WhatsApp, Drive, Galerie...) et raccourcis ---------- */
  async function takeShared() {
    const cache = await caches.open('ct-share');
    const files = [];
    let said = '';
    for (const req of await cache.keys()) {
      const res = await cache.match(req);
      if (new URL(req.url).pathname === '/shared/text') said = await res.text();
      else files.push(new File([await res.blob()], decodeURIComponent(res.headers.get('x-name') || 'cours'), { type: res.headers.get('content-type') || '' }));
      await cache.delete(req);
    }
    return { files, said };
  }
  async function receive() {
    const { files, said } = await takeShared();
    if (!files.length && !said) { toast('Rien reçu. Réessaie de partager le fichier.', true); return; }
    newCourse(); // le partage arrive toujours dans un nouveau cahier
    showTab('cours');
    if (said) { appendText(target('Texte partagé'), said); toast('Texte ajouté dans un nouveau cahier.'); }
    for (const f of files.filter((x) => !x.type.startsWith('image/'))) await onFile({ target: { files: [f] } });
    const photos = files.filter((x) => x.type.startsWith('image/'));
    if (photos.length) await onPhotos({ target: { files: photos } });
  }
  function onLaunch() {
    const p = new URLSearchParams(location.search);
    // « ?src=play » : version du Play Store. Google interdit d'y proposer un autre paiement que le sien : on n'y garde que la saisie du code.
    if (p.get('src') === 'play') { try { sessionStorage.setItem('ct_src', 'play'); } catch { /* indisponible */ } }
    let play = p.get('src') === 'play';
    try { play = play || sessionStorage.getItem('ct_src') === 'play'; } catch { /* indisponible */ }
    if (play) {
      const pay = document.querySelector('#premiumModal .pay');
      document.querySelector('#premiumModal .prixp').textContent = 'Le Premium ajoute les quiz corrigés, l\'examen blanc chronométré noté sur 20, le Tuteur IA, 60 fiches et 150 lectures de photos par jour.';
      pay.remove();
      $('btnRenew').remove();
    }
    if (location.search) history.replaceState(history.state, '', location.pathname);
    if (p.has('partage')) receive().catch(() => toast('Impossible de lire le fichier partagé.', true));
    else if (p.get('go') === 'cartes') reviewDue();
    else if (p.get('go') === 'nouveau') newCourse();
  }

  /* ---------- démarrage ---------- */
  function build() {
    $('tab-cours').prepend(h('div', { id: 'today', class: 'today', hidden: true }, h('span', { id: 'todayText' }), button('Réviser', 'btn primary', reviewDue, { id: 'btnToday' })));
    $('today').after(h('div', { id: 'welcome', class: 'welcome', hidden: true }, h('h2', {}, 'Première visite ?'), h('p', {}, 'Photographie une page de ton cahier. Tu auras une fiche et des cartes pour réviser.'), button('Voir un exemple', 'btn', openExample)));
    // Safari peut effacer les données d'un site après 7 jours sans visite, sauf dans l'appli ajoutée à l'écran d'accueil (standalone : true). Un Mac n'a pas d'écran tactile.
    if (navigator.standalone === false && navigator.maxTouchPoints) $('welcome').after(h('details', { id: 'iphone', class: 'iphone' },
      h('summary', {}, 'Sur iPhone, ajoute l\'appli pour ne pas perdre tes cahiers'),
      h('p', {}, 'Safari peut effacer tes cahiers si tu n\'ouvres pas Cahier Turbo pendant 7 jours. Dans l\'appli, ils restent.'),
      h('ol', {},
        h('li', {}, 'Dans Safari, touche «\u00a0Partager\u00a0». Si tu ne le vois pas, touche d\'abord «\u00a0•••\u00a0».'),
        h('li', {}, 'Choisis «\u00a0Sur l\'écran d\'accueil\u00a0».'),
        h('li', {}, 'Active «\u00a0Ouvrir comme app web\u00a0» si on te le propose, puis touche «\u00a0Ajouter\u00a0».'),
        h('li', {}, 'Ouvre Cahier Turbo avec sa nouvelle icône. Mets ton code Premium là-bas, pas ici.')),
      h('p', {}, 'Déjà des cahiers ici ? Ils ne passent pas tout seuls dans l\'appli. Ici, va dans «\u00a0Cahiers\u00a0» et touche «\u00a0Télécharger une copie\u00a0». Puis, dans l\'appli, touche «\u00a0Restaurer une copie\u00a0».')));
    ($('card').closest('.pile') || $('card')).before(h('progress', { id: 'jauge', class: 'jauge', ariaLabel: 'Cartes maîtrisées', hidden: true }));
    for (const b of document.querySelectorAll('[data-rate]')) b.append(hints[b.dataset.rate] = h('small'));
    $('btnRestart').after(button('', 'btn primary', reviewDue, { id: 'btnNextDue', hidden: true }));
    const tools = h('div', { id: 'notesTools', class: 'tools', hidden: true });
    if ('speechSynthesis' in window) tools.append(button('Écouter', 'mini', listenNotes, { id: 'btnListen', ic: 'ecouter' }));
    tools.append(button('Partager', 'mini', shareNotes, { ic: 'partager' }), button('Imprimer', 'mini', () => window.print(), { ic: 'imprimer' }));
    $('notesOutput').before(tools);
    $('library').before(h('input', { id: 'libSearch', type: 'search', placeholder: 'Chercher dans mes cahiers', ariaLabel: 'Chercher dans mes cahiers', hidden: true, oninput: library }));
    const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: restoreBackup });
    $('library').after(h('p', { id: 'libNone', class: 'muted', hidden: true }, 'Aucun cahier trouvé.'), h('div', { class: 'box stack' },
      h('h3', {}, 'Sauvegarde'),
      h('p', { class: 'muted' }, 'Tes cahiers sont seulement sur ce téléphone. Télécharge une copie pour ne rien perdre ou pour changer d\'appareil. Les quiz et examens en cours n\'y sont pas.'),
      h('div', { class: 'row' }, button('Télécharger une copie', 'mini', saveBackup), button('Restaurer une copie', 'mini', () => pick.click()), pick)));
    document.querySelector('footer .row').prepend(button('', 'link', () => {
      const all = Object.keys(THEMES);
      store.set('ct_theme', all[(all.indexOf(theme()) + 1) % all.length]);
      paintTheme();
    }, { id: 'btnTheme' }));
    document.querySelector('.top').after(h('p', { id: 'offline', class: 'warn', role: 'status', ic: 'horsligne', hidden: true }, ' Hors ligne : tes cahiers, notes et cartes restent disponibles.'));
  }
  function init() {
    build();
    paintTheme();
    night.addEventListener('change', paintTheme);
    const net = () => { $('offline').hidden = navigator.onLine !== false; };
    window.addEventListener('online', net);
    window.addEventListener('offline', net);
    net();
    armed = !!history.state?.ct;
    window.addEventListener('popstate', onBack);
    const watch = new MutationObserver(modalChanged);
    for (const id of MODALS) watch.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') paintToday(); }); // un nouveau jour a pu commencer
    navigator.storage?.persist?.().catch(() => {}); // demande au téléphone de ne pas effacer les cahiers
    sync();
    onLaunch();
  }
  return { init, rated, cards, library, notes, scored, scores, sync, schedule, dueCards, cleanCourse, mergeCourses, sentences, dayNum };
})();
