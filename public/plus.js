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
    if (!$('today')) return; // réseau lent : le téléphone peut afficher une ancienne page, sans ces blocs
    $('welcome').hidden = !!state.courses.length || !!$('courseText').value.trim();
    const n = dueTotal(), s = streak();
    $('today').hidden = !n && !s.n;
    $('todayText').textContent = [
      s.n ? plural(s.n, 'jour de suite', 'jours de suite') : '',
      n ? plural(n, 'carte à revoir aujourd\'hui', 'cartes à revoir aujourd\'hui') : 'Rien à revoir aujourd\'hui',
    ].filter(Boolean).join(', ');
    $('btnToday').hidden = !n;
    const alone = state.courses.filter((c) => c.text && !c.example && !c.saved).length; // même règle dans app.html
    if (!$('copie')) return;
    $('copie').hidden = alone < 3 || store.get('ct_copie', 0) > dayNum(); // ct_copie : jour où le rappel revient après « Plus tard »
    $('copieText').textContent = `${alone} cours sont seulement sur ce téléphone. Garde une copie.`;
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
    text: 'La photosynthèse est la façon dont les plantes vertes fabriquent leur nourriture. Elle se passe surtout dans les feuilles, dans de petits éléments appelés chloroplastes. Les chloroplastes contiennent un pigment vert, la chlorophylle, qui capte l\'énergie de la lumière.\n\nPour faire la photosynthèse, la plante a besoin d\'eau, de gaz carbonique (dioxyde de carbone) et de lumière. L\'eau est prise dans le sol par les racines. Le gaz carbonique vient de l\'air et entre dans la feuille par de minuscules ouvertures, les stomates.\n\nAvec l\'énergie de la lumière, la plante transforme l\'eau et le gaz carbonique en glucose, un sucre qui lui sert de source d\'énergie. Elle rejette aussi de l\'oxygène dans l\'air.',
    notes: '## Qu\'est-ce que la photosynthèse ?\nC\'est la façon dont les plantes vertes **fabriquent leur nourriture**. Elle se passe surtout dans les **feuilles**.\n- Les **chloroplastes** sont de petits éléments dans les cellules des feuilles.\n- Ils contiennent la **chlorophylle**, un pigment vert qui capte la lumière.\n## Ce qu\'il faut à la plante\n- De l\'**eau**, prise dans le sol par les racines.\n- Du **gaz carbonique**, pris dans l\'air par les **stomates**.\n- De la **lumière**, qui apporte l\'énergie.\n## Ce que la plante produit\n- Du **glucose**, un sucre qui lui sert de source d\'énergie.\n- De l\'**oxygène**, rejeté dans l\'air.\n## L\'essentiel à retenir\nEau + gaz carbonique + lumière → glucose + oxygène.',
    cards: [
      { q: 'À quoi sert la photosynthèse ?', a: 'À fabriquer la nourriture de la plante.' },
      { q: 'Où se passe-t-elle surtout ?', a: 'Dans les feuilles, dans les chloroplastes.' },
      { q: 'Quel pigment vert capte la lumière ?', a: 'La chlorophylle.' },
      { q: 'De quoi la plante a-t-elle besoin ?', a: 'D\'eau, de gaz carbonique et de lumière.' },
      { q: 'Par où entre le gaz carbonique ?', a: 'Par les stomates, de petites ouvertures de la feuille.' },
      { q: 'Que produit la photosynthèse ?', a: 'Du glucose et de l\'oxygène.' },
    ],
    // [question, propositions, position de la bonne, explication] ; dans l'examen, la réponse de l'étudiant suit quand elle est fausse.
    quiz: [
      ['À quoi sert la photosynthèse pour la plante ?', ['À absorber les minéraux du sol', 'À fabriquer sa nourriture', 'À se protéger du froid', 'À attirer les insectes'], 1, 'La plante verte fabrique elle-même sa nourriture, un sucre.'],
      ['Où se passe surtout la photosynthèse ?', ['Dans les feuilles', 'Dans les racines', 'Dans les fleurs', 'Dans les graines'], 0, 'Les feuilles contiennent beaucoup de chloroplastes.'],
      ['Comment s\'appelle le pigment vert des feuilles ?', ['Le glucose', 'Le stomate', 'La chlorophylle', 'Le chloroplaste'], 2, 'La chlorophylle est le pigment. Le chloroplaste est l\'élément qui la contient.'],
      ['Par où le gaz carbonique entre-t-il dans la feuille ?', ['Par les chloroplastes', 'Par les racines', 'Par les nervures', 'Par les stomates'], 3, 'Les stomates sont de minuscules ouvertures de la feuille.'],
      ['D\'où vient l\'eau que la plante utilise ?', ['Du sol, par les racines', 'De l\'air, par les fleurs', 'Du glucose', 'De la chlorophylle'], 0, 'Les racines prennent l\'eau dans le sol.'],
      ['Quel gaz la plante rejette-t-elle pendant la photosynthèse ?', ['L\'azote', 'L\'oxygène', 'Le gaz carbonique', 'L\'hydrogène'], 1, 'La plante prend du gaz carbonique et rejette de l\'oxygène.'],
      ['À quoi sert le glucose fabriqué par la plante ?', ['À capter la lumière', 'À ouvrir les stomates', 'À lui donner de l\'énergie', 'À colorer les feuilles'], 2, 'Le glucose est un sucre. C\'est une source d\'énergie pour la plante.'],
      ['On met une plante dans le noir complet. Que devient la photosynthèse ?', ['Elle continue, car il reste de l\'eau', 'Elle va plus vite', 'Elle continue avec l\'air seul', 'Elle s\'arrête'], 3, 'Sans lumière, la plante n\'a plus l\'énergie nécessaire.'],
    ],
    qcm: [
      ['Que fabrique la plante grâce à la photosynthèse ?', ['Du glucose', 'De l\'azote', 'Des minéraux', 'De l\'eau'], 0, 'Le glucose est un sucre qui nourrit la plante.'],
      ['Où se trouve la chlorophylle ?', ['Dans les racines', 'Dans les chloroplastes', 'Dans les stomates', 'Dans le sol'], 1, 'Les chloroplastes des feuilles contiennent la chlorophylle.'],
      ['Quelle partie de la plante prend l\'eau du sol ?', ['La tige', 'Les feuilles', 'Les racines', 'Les fleurs'], 2, 'L\'eau entre par les racines, puis monte jusqu\'aux feuilles.'],
      ['Quel gaz la plante prend-elle dans l\'air pour fabriquer son sucre ?', ['Le dioxygène', 'Le dioxyde de carbone', 'L\'azote', 'L\'hydrogène'], 1, 'La plante prend du dioxyde de carbone et rejette du dioxygène.', 0],
      ['Qu\'est-ce qu\'un stomate ?', ['Un sucre', 'Un pigment', 'Une petite racine', 'Une minuscule ouverture de la feuille'], 3, 'Les gaz passent par les stomates.'],
      ['Qu\'est-ce qui apporte l\'énergie de la photosynthèse ?', ['La lumière', 'Le vent', 'Le sol', 'L\'azote'], 0, 'La chlorophylle capte l\'énergie de la lumière.'],
      ['Quel gaz est rejeté dans l\'air pendant la photosynthèse ?', ['L\'azote', 'L\'hélium', 'Le dioxygène', 'Le dioxyde de carbone'], 2, 'C\'est le dioxygène, souvent appelé oxygène.'],
      ['Une plante a de l\'eau et de l\'air, mais elle reste dans le noir. Que fabrique-t-elle ?', ['Beaucoup de glucose', 'Pas de glucose', 'Du dioxygène seulement', 'De la lumière'], 1, 'Sans lumière, il n\'y a pas de photosynthèse.'],
      ['On bouche les stomates d\'une feuille éclairée. Que ne reçoit-elle plus de l\'air ?', ['L\'eau du sol', 'La lumière', 'La chlorophylle', 'Le dioxyde de carbone'], 3, 'Le dioxyde de carbone entre par les stomates.', 0],
      ['Quelle phrase résume la photosynthèse ?', ['Glucose + oxygène → eau + lumière', 'Eau + oxygène + lumière → glucose + azote', 'Eau + gaz carbonique + lumière → glucose + oxygène', 'Eau + glucose → gaz carbonique + oxygène'], 2, 'À gauche, ce que la plante prend. À droite, ce qu\'elle produit.'],
    ],
    // [points possibles, points obtenus, question, réponse de l'étudiant, commentaire, corrigé]
    open: [
      [1, 0.5, 'Cite les trois éléments dont la plante a besoin pour la photosynthèse.', 'L\'eau et la lumière.', 'Deux éléments justes sur trois. Il manque le dioxyde de carbone.', 'L\'eau, la lumière et le dioxyde de carbone (gaz carbonique).'],
      [1, 1, 'Définis le mot « chlorophylle ».', 'C\'est le pigment vert des feuilles. Il capte la lumière.', 'Définition complète.', 'Pigment vert contenu dans les chloroplastes, qui capte l\'énergie de la lumière.'],
      [1, 1, 'Pourquoi dit-on que le glucose est une source d\'énergie pour la plante ?', 'Parce que c\'est un sucre et la plante l\'utilise pour avoir de l\'énergie.', 'Bonne explication.', 'Le glucose est un sucre qui contient de l\'énergie. La plante l\'utilise quand elle en a besoin.'],
      [2, 2, 'Compare les plantes A et B. Que montrent-elles ?', 'La plante B n\'a pas fait de sucre et elle était dans le noir. La plante A avait la lumière. Donc il faut de la lumière.', 'Comparaison juste et conclusion claire.', 'Seule la lumière change entre A et B. A fabrique du sucre, B n\'en fabrique pas : la lumière est nécessaire.'],
      [2, 1, 'Explique le résultat de la plante C.', 'Sous la cloche, la plante manque d\'air, alors elle ne fabrique pas de sucre.', 'L\'idée est bonne, mais il faut être précis : c\'est le dioxyde de carbone qui manque, pas l\'air.', 'La plante C a de l\'eau et de la lumière, mais pas de dioxyde de carbone. Sans lui, elle ne peut pas fabriquer de sucre.'],
      [2, 1.5, 'Le lendemain, la plante B est mise à la lumière, à l\'air libre et avec de l\'eau. Que va-t-il se passer ? Justifie.', 'Elle va fabriquer du sucre, car elle a de la lumière.', 'Bonne prévision. Cite aussi l\'eau et le dioxyde de carbone.', 'Elle va fabriquer du sucre : elle a maintenant la lumière, l\'eau et le dioxyde de carbone de l\'air.'],
      [6, 3, 'Explique le rôle de la lumière dans la photosynthèse.', 'La lumière donne de l\'énergie à la plante pour qu\'elle grandisse.', 'Tu as bien parlé de l\'énergie. Il manque le rôle de la chlorophylle et la fabrication du sucre.', 'La chlorophylle capte la lumière. Cette énergie sert à fabriquer du sucre avec l\'eau et le dioxyde de carbone.'],
    ],
    parts: {
      0: { part: 'Partie 1 : choix multiples' },
      10: { part: 'Partie 2 : questions courtes' },
      13: { part: 'Partie 3 : exercice', statement: 'Un étudiant place trois plantes identiques pendant une journée. Au départ, leurs feuilles ne contiennent pas de sucre.\nPlante A : à la lumière, à l\'air libre, avec de l\'eau.\nPlante B : dans le noir, à l\'air libre, avec de l\'eau.\nPlante C : à la lumière, avec de l\'eau, sous une cloche où l\'air n\'a plus de dioxyde de carbone.\nLe soir, il cherche du sucre dans les feuilles. Il en trouve seulement dans la plante A.' },
      16: { part: 'Partie 4 : réponse rédigée' },
    },
    chat: [
      { role: 'user', text: 'Je ne comprends pas : est-ce que la plante mange la lumière ?' },
      { role: 'model', text: 'Non. La lumière n\'est pas une nourriture, elle apporte **l\'énergie**.\n\nPense à une cuisine : l\'eau et le gaz carbonique sont les ingrédients, la lumière est le feu, et le glucose est le plat.\n\nÀ toi : que se passe-t-il si on éteint le feu ?' },
    ],
  };
  /* Quiz à faire, corrigé dans le téléphone ; examen déjà corrigé, car des réponses rédigées demandent l'IA. */
  function exampleTests() {
    const { quiz, qcm, open, parts } = EXAMPLE;
    const choice = (points) => ([q, options]) => ({ type: 'qcm', q, options, points });
    const details = [
      ...qcm.map(([, , correct, why, wrong]) => ({ type: 'qcm', points: wrong === undefined ? 0.5 : 0, max: 0.5, correct, why })),
      ...open.map(([max, points, , , comment, model]) => ({ type: 'open', points, max, comment, model })),
    ];
    return {
      quiz: { id: 'exemple', questions: quiz.map(choice(1)), key: quiz.map(([, , correct, why]) => ({ correct, why })), draft: [], result: null, endsAt: null, note: 'Quiz d\'exemple. Avec Premium, tu fais des quiz sur tes propres cours.' },
      exam: {
        id: 'exemple',
        questions: [...qcm.map(choice(0.5)), ...open.map(([points, , q]) => ({ type: 'open', q, points }))].map((q, i) => ({ ...q, ...parts[i] })),
        draft: [...qcm.map(([, , correct, , wrong]) => wrong ?? correct), ...open.map((x) => x[3])],
        result: { score: details.reduce((n, d) => n + d.points, 0), max: 20, late: false, details },
        endsAt: 0,
        note: 'Copie d\'exemple inventée, déjà corrigée. Avec Premium, tu passes des examens sur tes propres cours.',
      },
    };
  }
  function mark(t) {
    const details = t.key.map((k, i) => ({ type: 'qcm', points: t.draft[i] === k.correct ? 1 : 0, max: 1, ...k }));
    return { score: details.reduce((n, d) => n + d.points, 0), max: details.length, late: false, details };
  }
  function openExample() {
    flush();
    const c = createCourse(EXAMPLE.title, EXAMPLE.text);
    Object.assign(c, { notes: EXAMPLE.notes, cards: EXAMPLE.cards.map((x) => ({ ...x })), queue: EXAMPLE.cards.map((_, i) => i), srs: {}, source: EXAMPLE.text, chat: EXAMPLE.chat, ...exampleTests(), example: true });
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
    for (const c of state.courses) c.saved = true;
    persist();
    paintToday();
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
      if (d?.app === 'cahier-turbo' && Array.isArray(d.courses)) courses = d.courses.slice(0, 1000).map(cleanCourse).filter(Boolean).map((c) => ({ ...c, saved: true }));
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
    $('btnToday')?.addEventListener('click', reviewDue);
    $('btnExample')?.addEventListener('click', openExample);
    $('btnCopie')?.addEventListener('click', saveBackup);
    $('btnPlusTard')?.addEventListener('click', () => { store.set('ct_copie', dayNum() + 7); paintToday(); toast('D\'accord. Le rappel revient dans 7 jours.'); });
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
  return { init, mark, rated, cards, library, notes, scored, scores, sync, schedule, dueCards, cleanCourse, mergeCourses, sentences, dayNum };
})();
