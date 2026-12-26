'use strict';
/* Cahier Turbo : la page n'a aucun secret. Le serveur décide du Premium et corrige les épreuves.
   Tout texte (cours, IA, noms) est affiché avec textContent : jamais interprété comme du HTML. */
const $ = (id) => document.getElementById(id);
const MAX_TEXT = 120000;
const MAX_FILE = 25 * 1024 * 1024;

function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'ic') n.dataset.ic = v; // icône dessinée par app.css
    else n[k] = v;
  }
  n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}
const button = (label, cls, onclick, extra) => h('button', { type: 'button', class: cls, onclick, ...extra }, label);

/* ---------- mémoire du téléphone ---------- */
const store = {
  get(k, fallback) { try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* indisponible */ } },
};
const state = { courses: [], currentId: null, tab: 'cours', sub: 'notes', busy: new Set(), flipped: false };

function loadCourses() {
  const list = store.get('ct_courses', []);
  state.courses = Array.isArray(list) ? list.filter((c) => c && typeof c.id === 'string') : [];
}
function persist() {
  const ok = store.set('ct_courses', state.courses);
  store.set('ct_current', state.currentId);
  $('libCount').textContent = state.courses.length;
  if (!ok) toast('Impossible d\'enregistrer : la mémoire est pleine ou bloquée. Supprime d\'anciens cahiers.', true);
  return ok;
}
const find = (id) => state.courses.find((c) => c.id === id) || null;
const current = () => find(state.currentId);
const today = () => new Date().toLocaleDateString('fr-FR');
const titleOf = (c) => c.title || 'Cours sans titre';
const wordCount = (t) => (t && t.trim() ? t.trim().split(/\s+/).length : 0);

function newId() { return 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function createCourse(title, text) {
  const c = { id: newId(), title, text, updatedAt: today() };
  state.courses.unshift(c);
  state.currentId = c.id;
  return c;
}

let saveTimer = null;
function saveLater() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 500); }
/* Recopie les champs dans le cahier ouvert et enregistre. */
function flush() {
  clearTimeout(saveTimer);
  const title = $('courseTitle').value.trim();
  const text = $('courseText').value;
  let c = current();
  if (!c && (title || text.trim())) c = createCourse(title, text);
  else if (c && (c.title !== title || c.text !== text)) { c.title = title; c.text = text; c.updatedAt = today(); }
  persist();
  return c;
}
function fillEditor() {
  const c = current();
  $('courseTitle').value = c ? c.title || '' : '';
  $('courseText').value = c ? c.text || '' : '';
  updateWords();
}
function updateWords() {
  const n = wordCount($('courseText').value);
  $('wordCounter').textContent = n + (n > 1 ? ' mots' : ' mot');
}

/* ---------- messages ---------- */
let toastTimer = null;
const LIMIT_FREE = 'Limite gratuite du jour atteinte';
function toast(msg, bad, keep) {
  const t = $('toast');
  clearTimeout(toastTimer);
  t.textContent = msg;
  const offer = msg.includes(LIMIT_FREE);
  if (offer) t.append(' ', h('button', { type: 'button', class: 'toastbtn', onclick: (ev) => { ev.stopPropagation(); t.hidden = true; openPremium(); } }, 'Voir le Premium'));
  t.className = bad ? 'toast bad' : 'toast';
  t.hidden = false;
  if (!keep) toastTimer = setTimeout(() => { t.hidden = true; }, offer ? 20000 : bad ? 9000 : 4500);
}

const ERRORS = {
  offline: 'Pas de connexion internet. Réessaie quand tu es connecté.',
  network: 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.',
  not_configured: 'L\'IA n\'est pas encore configurée. Préviens le propriétaire du site.',
  ai_busy: 'L\'IA est très demandée en ce moment. Attends une minute puis réessaie.',
  ai_day: 'La limite du jour de l\'IA est atteinte. Elle revient vers 3 h du matin (heure d\'Haïti).',
  ai_slow: 'L\'IA a mis trop de temps à répondre. Réessaie dans une minute ; si le cours est très long, découpe-le en deux cahiers.',
  ai_error: 'L\'IA n\'a pas pu répondre. Réessaie.',
  ai_invalid: 'L\'IA a mal préparé la réponse. Réessaie.',
  refused: 'L\'IA a refusé ce contenu.',
  too_large: 'Ce contenu est trop gros.',
  no_text: 'Aucun texte lisible sur cette image. Reprends la photo bien éclairée et à plat.',
  bad_image: 'Image non prise en charge.',
  db_error: 'Problème du serveur. Réessaie dans un instant.',
  server_error: 'Problème du serveur. Réessaie dans un instant.',
  invalid: 'Ce code n\'existe pas. Vérifie chaque caractère.',
  revoked: 'Ce code a été désactivé par le propriétaire.',
  expired: 'Ton abonnement a expiré. Renouvelle-le pour continuer.',
  other_device: 'Ce code est déjà utilisé sur un autre appareil. Si tu as changé de téléphone, demande au propriétaire de le libérer.',
  not_activated: 'Saisis à nouveau ton code pour l\'activer sur cet appareil.',
  none: 'Cette fonction est réservée au Premium.',
  unauthorized: 'Mot de passe incorrect.',
  owner_denied: 'Mot de passe propriétaire refusé : reconnecte-toi.',
  admin_not_configured: 'Ajoute d\'abord le secret ADMIN_PASSWORD dans Lovable.',
  admin_weak: 'Le secret ADMIN_PASSWORD doit contenir au moins 12 caractères.',
  missing_fields: 'Écris le nom de l\'élève et le numéro de transaction (4 caractères minimum).',
  not_found: 'Introuvable sur le serveur.',
};
class ApiError extends Error {
  constructor(code, data) { super(code); this.code = code; this.data = data || {}; }
}
function explain(e) {
  if (!(e instanceof ApiError)) return 'Une erreur est survenue. Réessaie.';
  const d = e.data;
  if (e.code === 'rate_limited') {
    if (!(d.window >= 86400)) return 'Trop d\'essais. Attends quelques minutes.';
    return isPremium() ? 'Limite du jour atteinte. Elle revient chaque soir.' : LIMIT_FREE + ' : elle revient chaque soir. Premium : 60 fiches et 150 lectures de photos par jour.';
  }
  if (e.code === 'too_short') return `Ajoute un cours plus long (au moins ${d.min} mots).`;
  if (e.code === 'ref_used') return `Ce numéro de transaction a déjà servi (élève : ${d.student}).`;
  if (e.code === 'premium_required') return ERRORS[d.why] || ERRORS.none;
  if (e.code === 'ai_busy' || e.code === 'ai_error') {
    const tail = Array.isArray(d.trace) && d.trace.length ? ' [' + d.trace.join(' ').slice(0, 220) + ']' : '';
    return (e.code === 'ai_busy' && ERRORS['ai_' + d.why] || ERRORS[e.code]) + tail;
  }
  return ERRORS[e.code] || 'Une erreur est survenue. Réessaie.';
}

/* ---------- serveur ---------- */
let device = null;
function deviceId() {
  if (device) return device;
  device = store.get('ct_device', null);
  if (typeof device !== 'string' || !/^[A-Za-z0-9_-]{24,100}$/.test(device)) {
    device = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    store.set('ct_device', device);
  }
  return device;
}
// Page privée du propriétaire (prop.html) : connexion par mot de passe, tout est débloqué, aucune limite.
const OWNER_SITE = /\/prop(\.html)?$/.test(location.pathname);
const ownerPw = () => (OWNER_SITE ? String(store.get('ct_owner_pw', '') || '') : '');
async function api(route, body, opts = {}) {
  const headers = { 'content-type': 'application/json', 'x-ct-device': deviceId() };
  const code = store.get('ct_code', null);
  if (code) headers['x-ct-code'] = code;
  if (opts.admin) headers['x-ct-admin'] = encodeURIComponent(opts.admin);
  else if (ownerPw()) headers['x-ct-admin'] = encodeURIComponent(ownerPw());
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 125000);
  let res, data;
  try {
    res = await fetch('/api/public/ct/' + route, { method: 'POST', headers, body: JSON.stringify(body || {}), signal: ctrl.signal });
    data = await res.json();
  } catch {
    throw new ApiError(navigator.onLine === false ? 'offline' : 'network');
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    if (data.error === 'premium_required') refreshPremium();
    if (OWNER_SITE && data.error === 'unauthorized' && !opts.admin) { ownerLogout(ERRORS.owner_denied); throw new ApiError('owner_denied', data); }
    throw new ApiError(data.error || 'server_error', data);
  }
  return data;
}

/* ---------- Premium (affichage seulement : le serveur revérifie à chaque demande) ---------- */
let premiumWhy = '';
const premiumUntil = () => Number(store.get('ct_premium', null)?.until) || 0;
const isPremium = () => (OWNER_SITE ? !!ownerPw() : premiumUntil() > Date.now());
const daysLeft = () => Math.max(1, Math.ceil((premiumUntil() - Date.now()) / 86400000));
function paintPremium() {
  const on = isPremium(), badge = $('badgePlan');
  const soon = !OWNER_SITE && on && daysLeft() <= 3;
  badge.textContent = OWNER_SITE ? (on ? 'Propriétaire' : 'Se connecter')
    : on ? `Premium (${daysLeft()} j)` : 'Passer Premium';
  badge.dataset.ic = on ? (soon ? 'sablier' : 'couronne') : OWNER_SITE ? 'cadenas' : 'etoile';
  badge.className = on ? (soon ? 'chip orange' : 'chip green') : 'chip gold';
  document.querySelectorAll('.lock').forEach((x) => { x.hidden = on; });
  $('cardUpsell').hidden = on || !deckDone(current());
}
async function refreshPremium() {
  if (OWNER_SITE) { paintPremium(); return; }
  if (!store.get('ct_code', null)) { store.del('ct_premium'); premiumWhy = ''; paintPremium(); return; }
  try {
    const r = await api('status');
    if (r.premium) { store.set('ct_premium', { until: r.until }); premiumWhy = ''; }
    else { store.del('ct_premium'); premiumWhy = r.why; }
  } catch { /* hors ligne : on garde le dernier état connu */ }
  paintPremium();
}
function openPremium() {
  if (OWNER_SITE) { openOwnerSpace(); return; }
  const end = new Date(premiumUntil()).toLocaleDateString('fr-FR'), n = daysLeft();
  $('pmState').textContent = !isPremium() ? ERRORS[premiumWhy] || ''
    : n > 3 ? `Premium actif jusqu'au ${end}.`
    : `Premium actif jusqu'au ${end} (${n} jour${n > 1 ? 's' : ''} restant${n > 1 ? 's' : ''}). Pour ne pas être coupé : paie maintenant, garde le code reçu et saisis-le après cette date. Les jours ne s'additionnent pas.`;
  $('pmState').hidden = !$('pmState').textContent;
  $('activationMsg').textContent = '';
  $('premiumModal').hidden = false;
}
async function activate(ev) {
  ev.preventDefault();
  const msg = $('activationMsg'), btn = $('btnActivate');
  const code = $('codeInput').value.trim();
  if (!code) { msg.textContent = 'Écris ton code.'; msg.className = 'msg bad'; return; }
  const bare = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^CT(?=.{16}$)/, '');
  if (isPremium() && bare(code) !== bare(store.get('ct_code', ''))) {
    const end = new Date(premiumUntil()).toLocaleDateString('fr-FR');
    if (!confirm(`Ton Premium est encore actif jusqu'au ${end}. Les jours ne s'additionnent pas : si tu actives ce nouveau code maintenant, tu perds les jours restants. Garde-le et saisis-le après cette date.\n\nL'activer quand même maintenant ?`)) return;
  }
  btn.disabled = true;
  msg.textContent = 'Vérification...'; msg.className = 'msg';
  try {
    const r = await api('activate', { code });
    store.set('ct_code', r.code);
    store.set('ct_premium', { until: r.until });
    premiumWhy = '';
    paintPremium();
    msg.textContent = `Premium activé jusqu'au ${new Date(r.until).toLocaleDateString('fr-FR')} !`;
    $('codeInput').value = '';
    setTimeout(() => { $('premiumModal').hidden = true; }, 1200);
  } catch (e) {
    msg.textContent = explain(e); msg.className = 'msg bad';
  } finally { btn.disabled = false; }
}

/* ---------- navigation ---------- */
function showTab(tab) {
  flush();
  state.tab = tab;
  for (const t of ['cours', 'reviser', 'biblio']) $('tab-' + t).hidden = t !== tab;
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'reviser') renderReview();
  if (tab === 'biblio') renderLibrary();
  window.Plus?.sync();
  window.scrollTo(0, 0);
}
function canOpen(sub) {
  if (sub === 'notes' || sub === 'cards' || isPremium()) return true;
  const c = current();
  // Une copie en cours ou déjà corrigée reste consultable, même après expiration.
  return (sub === 'exam' && !!c?.exam) || (sub === 'quiz' && !!c?.quiz?.result);
}
function showSub(sub) {
  if (!canOpen(sub)) { openPremium(); return; }
  state.sub = sub;
  renderReview();
}
function renderReview() {
  const c = current();
  if (!canOpen(state.sub)) state.sub = 'notes';
  $('reviewTitle').textContent = c ? titleOf(c) : '';
  for (const s of ['notes', 'cards', 'quiz', 'exam', 'tutor']) $('view-' + s).hidden = s !== state.sub;
  document.querySelectorAll('[data-sub]').forEach((b) => b.classList.toggle('on', b.dataset.sub === state.sub));
  ({ notes: renderNotes, cards: renderCards, quiz: renderQuiz, exam: renderExam, tutor: renderChat })[state.sub]();
  paintPremium();
  window.Plus?.sync();
}
const repaint = (id) => { if (state.tab === 'reviser' && state.currentId === id) renderReview(); };

/* ---------- import de fichiers ---------- */
const scripts = {};
function loadScript(src) {
  scripts[src] ||= new Promise((resolve, reject) => {
    const s = h('script', { src });
    s.onload = resolve;
    s.onerror = () => { delete scripts[src]; s.remove(); reject(new ApiError('network')); };
    document.head.append(s);
  });
  return scripts[src];
}
function target(defaultTitle) {
  let c = flush();
  if (!c) { c = createCourse(defaultTitle, ''); fillEditor(); persist(); }
  if (!c.title && defaultTitle) { c.title = defaultTitle; if (c.id === state.currentId) $('courseTitle').value = defaultTitle; persist(); }
  return c.id;
}
/* Ajoute du texte au bon cahier, même si l'élève en a ouvert un autre pendant la lecture. */
function appendText(id, added, separator = '\n\n') {
  if (id === state.currentId) flush();
  const c = find(id);
  added = added.replace(/\r\n?/g, '\n').trim();
  if (!c || !added) return false;
  c.text = (c.text && c.text.trim() ? c.text.replace(/\s+$/, '') + separator : '') + added;
  c.updatedAt = today();
  if (id === state.currentId) { $('courseText').value = c.text; updateWords(); }
  persist();
  return true;
}
const longNote = (id) => ((find(id)?.text.length || 0) > MAX_TEXT ? ' Cours très long : l\'IA n\'utilisera que les 120 000 premiers caractères. Découpe-le en plusieurs cahiers.' : '');
function decodeText(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
function pageText(items) {
  let out = '', prev = null;
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    if (prev && !prev.hasEOL && it.str) {
      const size = Math.hypot(it.transform[0], it.transform[1]) || 10;
      if (Math.abs(it.transform[5] - prev.transform[5]) > size * 0.6) out += '\n';
      else if (it.transform[4] - (prev.transform[4] + prev.width) > size * 0.15 && !/\s$/.test(out) && !/^\s/.test(it.str)) out += ' ';
    }
    out += it.str;
    if (it.hasEOL) out += '\n';
    prev = it;
  }
  return out.trim();
}
async function readPdf(buf) {
  await loadScript('/vendor/pdf.min.js');
  const lib = window.pdfjsLib;
  lib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js';
  // isEvalSupported: false bloque l'exécution de code cachée dans un PDF piégé.
  const pdf = await lib.getDocument({ data: buf, isEvalSupported: false }).promise;
  const total = Math.min(pdf.numPages, 300);
  const pages = [];
  for (let i = 1; i <= total; i++) {
    toast(`Lecture du PDF : page ${i} / ${total}`, false, true);
    const page = await pdf.getPage(i);
    pages.push(pageText((await page.getTextContent()).items));
  }
  const empty = pages.filter((p) => p.length < 20).length;
  if (empty < total) return { text: pages.filter(Boolean).join('\n\n'), note: empty ? ` ${empty} page(s) sans texte (images) : prends-les en photo.` : '' };
  const count = Math.min(total, 10);
  if (!confirm(`Ce PDF est scanné (des images). Lire ${count} page(s) avec l'IA ?`)) return { text: '', cancelled: true };
  const out = [];
  let note = total > count ? ` Seules les ${count} premières pages ont été lues.` : '';
  for (let i = 1; i <= count; i++) {
    toast(`L'IA lit la page ${i} / ${count}...`, false, true);
    const page = await pdf.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2.5, 1600 / Math.max(base.width, base.height)) });
    const canvas = h('canvas', { width: Math.round(viewport.width), height: Math.round(viewport.height) });
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    try {
      out.push((await api('ocr', { mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.82).split(',')[1] })).text);
    } catch (e) {
      if (e.code === 'no_text') continue;
      if (!out.length) throw e;
      note = ` Lecture arrêtée à la page ${i} : ${explain(e)}`;
      break;
    }
  }
  return { text: out.join('\n\n'), note };
}
async function readPptx(buf) {
  await loadScript('/vendor/jszip.min.js');
  const zip = await window.JSZip.loadAsync(buf);
  const xml = async (name) => new DOMParser().parseFromString(await zip.file(name).async('string'), 'application/xml');
  const number = (n) => Number(n.match(/(\d+)\.xml$/)[1]);
  let names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => number(a) - number(b));
  if (zip.file('ppt/presentation.xml') && zip.file('ppt/_rels/presentation.xml.rels')) {
    const targets = {};
    for (const r of (await xml('ppt/_rels/presentation.xml.rels')).getElementsByTagName('Relationship')) {
      targets[r.getAttribute('Id')] = 'ppt/' + r.getAttribute('Target').replace(/^\/?(ppt\/)?/, '');
    }
    const ordered = [...(await xml('ppt/presentation.xml')).getElementsByTagName('p:sldId')].map((s) => targets[s.getAttribute('r:id')]).filter((n) => names.includes(n));
    if (ordered.length) names = ordered;
  }
  const slides = [];
  for (const [i, name] of names.entries()) {
    const lines = [...(await xml(name)).getElementsByTagName('a:p')].map((p) => [...p.getElementsByTagName('a:t')].map((t) => t.textContent).join('').trim()).filter(Boolean);
    if (lines.length) slides.push(`Diapo ${i + 1}\n${lines.join('\n')}`);
  }
  return slides.join('\n\n');
}
async function readFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'doc' || ext === 'ppt') return { text: '', error: 'Ancien format non lisible. Enregistre-le en .docx, .pptx ou PDF.' };
  if (!['pdf', 'docx', 'pptx', 'txt', 'md'].includes(ext)) return { text: '', error: 'Format non pris en charge. Utilise PDF, .docx, .pptx ou .txt.' };
  if (file.size > MAX_FILE) return { text: '', error: 'Fichier trop gros (25 Mo maximum).' };
  const buf = await file.arrayBuffer();
  if (ext === 'pdf') return readPdf(buf);
  if (ext === 'pptx') return { text: await readPptx(buf) };
  if (ext === 'docx') {
    await loadScript('/vendor/mammoth.browser.min.js');
    return { text: (await window.mammoth.extractRawText({ arrayBuffer: buf })).value.replace(/\n{3,}/g, '\n\n') };
  }
  return { text: decodeText(buf) };
}
function importing(on) {
  state.busy[on ? 'add' : 'delete']('import');
  for (const id of ['fileInput', 'cameraInput', 'galleryInput']) { $(id).disabled = on; $(id).parentElement.classList.toggle('busy', on); }
}
async function onFile(ev) {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file || state.busy.has('import')) return;
  importing(true);
  toast('Lecture du fichier...', false, true);
  try {
    const r = await readFile(file);
    if (r.cancelled) toast('Lecture annulée.');
    else if (r.error) toast(r.error, true);
    else if (!r.text.trim()) toast('Aucun texte trouvé dans ce fichier. Essaie avec des photos.', true);
    else {
      const id = target(file.name.replace(/\.[^.]+$/, '').slice(0, 200));
      if (appendText(id, r.text)) { const note = (r.note || '') + longNote(id); toast('Fichier importé !' + note, !!note); }
    }
  } catch (e) {
    toast(e instanceof ApiError ? explain(e) : e?.name === 'PasswordException' ? 'Ce PDF est protégé par un mot de passe.' : 'Impossible de lire ce fichier. Il est peut-être abîmé.', true);
  } finally { importing(false); }
}

/* ---------- photos ---------- */
async function photoPayload(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = h('canvas', { width: Math.max(1, Math.round(img.naturalWidth * scale)), height: Math.max(1, Math.round(img.naturalHeight * scale)) });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.82).split(',')[1] };
  } catch {
    // Photos HEIC que le navigateur ne sait pas afficher : l'IA peut les lire directement.
    if (/^image\/hei[cf]$/.test(file.type) && file.size < 4.5e6) {
      const data = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result.split(',')[1]); r.onerror = reject; r.readAsDataURL(file); });
      return { mime: file.type, data };
    }
    throw new ApiError('bad_image');
  } finally { URL.revokeObjectURL(url); }
}
async function onPhotos(ev) {
  const all = Array.from(ev.target.files || []);
  ev.target.value = '';
  if (!all.length || state.busy.has('import')) return;
  const files = all.slice(0, 10);
  const id = target('');
  importing(true);
  let done = 0, problem = '';
  for (const [i, file] of files.entries()) {
    toast(`L'IA lit la photo ${i + 1} / ${files.length}...`, false, true);
    try {
      const r = await api('ocr', await photoPayload(file));
      if (appendText(id, r.text)) done++;
    } catch (e) {
      problem = `Photo ${i + 1} : ${explain(e)}`;
      if (!['no_text', 'bad_image', 'refused'].includes(e.code)) break;
    }
  }
  importing(false);
  if (problem) toast(`${done} photo(s) lue(s) sur ${files.length}. ${problem}${longNote(id)}`, true);
  else toast(`${done} photo(s) lue(s). Relis le texte avant de générer.` + (all.length > 10 ? ' (10 photos maximum à la fois)' : '') + longNote(id));
}

/* ---------- dictée ---------- */
const voice = { on: false, rec: null, id: null, quick: 0 };
function stopVoice() {
  if (!voice.on) return;
  voice.on = false;
  voice.rec?.stop();
}
function voiceEnded() {
  voice.on = false;
  $('btnVoice').textContent = 'Dicter le cours à l\'oral';
  $('btnVoice').dataset.ic = 'micro';
}
function listen() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = voice.rec = new Speech();
  const started = Date.now();
  const id = voice.id;
  rec.lang = 'fr-FR';
  rec.continuous = false; // redémarrage manuel : évite le texte en double sur Android
  rec.interimResults = false;
  rec.onresult = (e) => {
    let said = '';
    for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) said += e.results[i][0].transcript + ' ';
    appendText(id, said, ' ');
  };
  rec.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    voiceEnded();
    toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Autorise le micro pour dicter ton cours.' : 'La dictée s\'est arrêtée. Vérifie ta connexion et réessaie.', true);
  };
  rec.onend = () => {
    if (voice.rec !== rec) return;
    voice.quick = Date.now() - started < 800 ? voice.quick + 1 : 0;
    if (voice.on && voice.quick < 5) setTimeout(() => { if (voice.on && voice.rec === rec) listen(); }, 200);
    else { voiceEnded(); toast('Dictée terminée.'); }
  };
  try { rec.start(); } catch { voiceEnded(); toast('Impossible de démarrer la dictée.', true); }
}
function toggleVoice() {
  if (voice.on) { stopVoice(); return; }
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) { toast('La dictée vocale n\'est pas disponible sur ce navigateur. Utilise Chrome.', true); return; }
  voice.id = target('');
  voice.on = true;
  voice.quick = 0;
  $('btnVoice').textContent = 'Arrêter la dictée';
  $('btnVoice').dataset.ic = 'stop';
  toast('Parle maintenant, ton cours s\'écrit.');
  listen();
}

/* ---------- notes et cartes ---------- */
/* ---------- fiches : un long cours est traité partie par partie, chaque partie finie est gardée ---------- */
const GEN_PART = 26000; // un peu moins que le serveur (30 000 signes), pour qu'une partie reste une seule demande
function splitCourse(text) {
  const parts = [];
  let rest = text;
  for (let left = Math.ceil(text.length / GEN_PART); left > 1; left--) {
    const aim = Math.ceil(rest.length / left);
    let cut = aim;
    for (const mark of ['\n\n', '\n', '. ', ' ']) {
      const at = rest.lastIndexOf(mark, aim + 3000);
      if (at >= aim - 3000) { cut = at + mark.length; break; }
    }
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  parts.push(rest);
  return parts.filter(Boolean);
}
function hashText(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return (x >>> 0).toString(36) + ':' + s.length;
}
// Parties déjà prêtes pour CE cours (même texte), gardées 48 h sur le téléphone.
function loadProgress(key, n) {
  const p = store.get('ct_gen', null), fresh = { key, n, at: Date.now(), done: {} };
  if (!p || p.key !== key || p.n !== n || !(Date.now() - p.at < 48 * 3600000) || !p.done || typeof p.done !== 'object') return fresh;
  for (const [i, d] of Object.entries(p.done)) {
    if (Number.isInteger(Number(i)) && i >= 0 && i < n && d && typeof d.notes === 'string' && d.notes.length >= 20 && Array.isArray(d.cards)) fresh.done[i] = { notes: d.notes, cards: d.cards };
  }
  return fresh;
}
async function inLanes(items, width, work) {
  let next = 0, failure = null;
  const lane = async () => {
    while (!failure && next < items.length) {
      const item = items[next++];
      try { await work(item); } catch (e) { failure = failure || e; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, lane));
  if (failure) throw failure;
}
// Écran allumé pendant la génération (le téléphone ne coupe plus la connexion en se verrouillant).
let wake = null;
async function keepAwake() {
  if (wake || !navigator.wakeLock) return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!state.busy.has('notes')) { lock.release().catch(() => {}); return; }
    lock.addEventListener('release', () => { if (wake === lock) wake = null; });
    wake = lock;
  } catch { /* refusé par le téléphone : tant pis */ }
}
function letSleep() {
  const lock = wake;
  wake = null;
  try { lock?.release().catch(() => {}); } catch { /* déjà libéré */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.busy.has('notes')) keepAwake(); });
// Après une coupure (appli quittée, réseau perdu) : on attend le retour de l'élève et du réseau, puis on reprend.
const comeBack = () => new Promise((resolve) => {
  const ready = () => document.visibilityState === 'visible' && navigator.onLine !== false;
  if (ready()) { setTimeout(resolve, 1500); return; }
  let timer = null;
  const done = () => {
    if (!ready()) return;
    document.removeEventListener('visibilitychange', done); window.removeEventListener('online', done); clearTimeout(timer);
    setTimeout(resolve, 1000);
  };
  document.addEventListener('visibilitychange', done); window.addEventListener('online', done);
  timer = setTimeout(() => { document.removeEventListener('visibilitychange', done); window.removeEventListener('online', done); resolve(); }, 300000);
});
async function generate() {
  if (state.busy.has('notes')) return;
  const c = flush();
  if (!c || c.text.trim().length < 40 || wordCount(c.text) < 8) { toast('Ajoute d\'abord ton cours (au moins quelques phrases).', true); return; }
  const { id, text } = c;
  state.busy.add('notes');
  for (const b of [$('btnGenerate'), $('btnRegen')]) { b.disabled = true; b.ariaBusy = 'true'; }
  const title = titleOf(c), parts = splitCourse(text.slice(0, MAX_TEXT)), n = parts.length;
  const prog = loadProgress(hashText(title + '\n' + parts.join('\n')), n);
  const kept = () => Object.keys(prog.done).length;
  const say = () => toast(n > 1
    ? `⏳ L'IA lit ton cours partie par partie : ${kept()} sur ${n} prêtes. Garde l'écran ouvert, ça continue même si la connexion coupe.`
    : '⏳ L\'IA lit tout ton cours et prépare tes révisions... (1 à 2 minutes pour un long document)', false, true);
  say();
  keepAwake();
  try {
    const todo = parts.map((_, i) => i).filter((i) => !prog.done[i]);
    await inLanes(todo, 2, async (i) => {
      for (let tries = 0; ; tries++) {
        try {
          const r = await api('notes', n > 1 ? { title, text: parts[i], part: i, of: n } : { title, text: parts[i] }, { timeout: 150000 });
          prog.done[i] = { notes: r.notes, cards: r.cards };
          if (n > 1) { prog.at = Date.now(); store.set('ct_gen', prog); say(); }
          return;
        } catch (e) {
          if (e instanceof ApiError && e.code === 'network' && tries < 2) { await comeBack(); continue; }
          throw e;
        }
      }
    });
    const list = parts.map((_, i) => prog.done[i]);
    const notes = list.map((d) => d.notes).join('\n\n'), cards = list.flatMap((d) => d.cards);
    store.del('ct_gen');
    const now = find(id);
    if (!now) return;
    Object.assign(now, { notes, cards, queue: cards.map((_, i) => i), srs: {}, source: text });
    persist();
    toast(`Révisions prêtes : ${titleOf(now)}`);
    if (state.currentId === id) { state.sub = 'notes'; state.flipped = false; showTab('reviser'); }
  } catch (e) {
    const k = kept();
    toast(explain(e) + (n > 1 && k ? ` ${k} partie${k > 1 ? 's' : ''} sur ${n} déjà prête${k > 1 ? 's' : ''} et gardée${k > 1 ? 's' : ''} : appuie encore sur « Générer » pour continuer.` : ''), true);
  } finally {
    state.busy.delete('notes');
    letSleep();
    for (const b of [$('btnGenerate'), $('btnRegen')]) { b.disabled = false; b.ariaBusy = 'false'; }
  }
}
const rich = (line) => line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? h('strong', {}, part) : part));
function renderNotes() {
  const c = current(), box = $('notesOutput');
  box.replaceChildren();
  window.Plus?.notes(c);
  if (!c?.notes) {
    const ready = !!c?.text?.trim();
    box.append(h('div', { class: 'empty' },
      h('p', {}, ready ? 'Ton cours est prêt. L\'IA peut en faire une fiche et des cartes mémoire.' : 'Ajoute d\'abord un cours : une photo, un fichier ou du texte.'),
      ready ? button('Générer mes révisions', 'btn primary', generate, { ic: 'eclair' }) : button('Ajouter un cours', 'btn primary', () => showTab('cours'), { ic: 'plus' })));
    return;
  }
  if (c.source !== undefined && c.source !== c.text) box.append(h('p', { class: 'warn' }, 'Ton cours a changé. Appuie sur « Actualiser » pour mettre les notes à jour.'));
  let list = null;
  for (const raw of String(c.notes).split('\n')) {
    const line = raw.trim();
    if (!line) { list = null; continue; }
    const item = line.match(/^(?:[-•]|\*(?!\*))\s*(.*)/);
    if (item) { if (!list) box.append(list = h('ul')); list.append(h('li', {}, rich(item[1]))); continue; }
    list = null;
    const head = line.match(/^(#{1,6})\s*(.*)/);
    box.append(head ? h(head[1].length > 2 ? 'h5' : 'h4', {}, rich(head[2])) : h('p', {}, rich(line)));
  }
}
function deckDone(c) { return !!(c?.cards?.length && Array.isArray(c.queue) && !c.queue.length); }
function renderCards() {
  const c = current(), cards = c?.cards || [];
  if (c && !Array.isArray(c.queue)) c.queue = cards.map((_, i) => i);
  const card = cards[c?.queue?.[0]];
  const done = deckDone(c);
  $('cardProgress').textContent = cards.length ? `${cards.length - c.queue.length} / ${cards.length} maîtrisées` : '';
  $('cardProgress').hidden = !cards.length;
  $('card').className = 'flash' + (state.flipped && card ? ' back' : '');
  $('cardSide').textContent = !card ? '' : state.flipped ? 'Réponse' : 'Question (touche pour retourner)';
  $('cardText').textContent = card ? (state.flipped ? card.a : card.q) : done ? 'Bravo ! Toutes les cartes sont maîtrisées 🎉' : 'Génère d\'abord tes révisions.';
  $('rateRow').hidden = !card;
  $('btnRestart').hidden = !done;
  $('cardUpsell').hidden = isPremium() || !done;
  window.Plus?.cards(c);
}
function rate(level) {
  const c = current();
  if (!c?.queue?.length) return;
  const i = c.queue.shift();
  if (level === 'hard') c.queue.splice(Math.min(2, c.queue.length), 0, i);
  if (level === 'good') c.queue.push(i);
  state.flipped = false;
  window.Plus?.rated(c, i, level);
  persist();
  renderCards();
}

/* ---------- quiz et examen ---------- */
const sending = new Set();
function questionList(c, kind, locked) {
  const t = c[kind], r = t.result;
  return t.questions.map((q, i) => {
    const d = r?.details[i];
    const answer = t.draft[i];
    const box = h('div', { class: 'q' }, h('p', {}, `${i + 1}. ${q.q} (${q.points} pt${q.points > 1 ? 's' : ''})`));
    if (q.type === 'qcm') {
      q.options.forEach((option, n) => {
        const cls = !d ? 'opt' : n === d.correct ? 'opt right' : n === answer ? 'opt wrong' : 'opt';
        box.append(h('label', { class: cls },
          h('input', { type: 'radio', name: `${kind}_${i}`, checked: answer === n, disabled: locked, onchange: () => { t.draft[i] = n; persist(); } }),
          h('span', {}, option)));
      });
      if (d) box.append(h('p', { class: 'explain' }, `${d.points ? '✅ Bonne réponse' : answer === null || answer === undefined ? '❌ Sans réponse' : '❌ Mauvaise réponse'} (${d.points}/${d.max}). ${d.why}`));
    } else {
      box.append(h('textarea', { rows: 5, maxLength: 4000, placeholder: 'Rédige ta réponse ici...', value: answer || '', disabled: locked, oninput: (e) => { t.draft[i] = e.target.value; saveLater(); } }));
      if (d) box.append(h('p', { class: 'explain' }, `📝 ${d.points}/${d.max} — ${d.comment}\n\nCorrigé : ${d.model}`));
    }
    return box;
  });
}
function emptyAnswers(t) {
  return t.questions.filter((q, i) => (q.type === 'qcm' ? !Number.isInteger(t.draft[i]) : !String(t.draft[i] || '').trim())).length;
}
async function startTest(kind) {
  if (!isPremium()) { openPremium(); return; }
  const c = flush();
  if (!c || wordCount(c.text) < 60) { toast('Il faut un cours d\'au moins 60 mots.', true); return; }
  const { id } = c;
  const key = kind + ':' + id;
  if (state.busy.has(key)) return;
  if (kind === 'exam' && !confirm('Examen de 30 minutes, noté sur 20. Une fois rendue, la copie ne peut plus changer. Commencer ?')) return;
  state.busy.add(key);
  repaint(id);
  try {
    const r = await api(kind, { title: titleOf(c), text: c.text.slice(0, MAX_TEXT) });
    const now = find(id);
    if (!now) return;
    now[kind] = { id: r.id, questions: r.questions, draft: [], result: null, endsAt: r.secondsLeft === null ? null : Date.now() + r.secondsLeft * 1000 };
    persist();
    toast(kind === 'exam' ? 'Examen prêt. Le temps tourne !' : 'Quiz prêt !');
  } catch (e) {
    toast(explain(e), true);
  } finally {
    state.busy.delete(key);
    repaint(id);
    tick();
  }
}
async function submitTest(courseId, kind, auto) {
  const t = find(courseId)?.[kind];
  if (!t || t.result || sending.has(t.id)) return;
  if (!auto) {
    flush();
    const missing = emptyAnswers(t);
    if (!t.done && missing && !confirm(`${missing} question(s) sans réponse. Rendre quand même ?`)) return;
  }
  t.done = true; // la copie est figée
  t.error = '';
  sending.add(t.id);
  persist();
  repaint(courseId);
  try {
    const r = await api('submit', { id: t.id, answers: t.draft });
    const now = find(courseId)?.[kind];
    if (now && now.id === t.id) { Object.assign(now, { result: r.result, draft: r.answers || now.draft }); window.Plus?.scored(find(courseId), kind, t.id, r.result); persist(); }
    if (kind === 'exam') toast(`Examen corrigé : ${r.result.score} / ${r.result.max}`);
  } catch (e) {
    const c = find(courseId);
    if (c?.[kind]?.id === t.id) {
      if (e.code === 'not_found') delete c[kind];
      else c[kind].error = explain(e);
      persist();
    }
    toast(explain(e), true);
  } finally {
    sending.delete(t.id);
    repaint(courseId);
    tick();
  }
}
function discard(kind) {
  const c = current();
  if (!c) return;
  delete c[kind];
  persist();
  renderReview();
  tick();
}
function renderTest(kind) {
  const c = current(), body = $(kind + 'Body'), t = c?.[kind];
  body.replaceChildren();
  const exam = kind === 'exam';
  if (!t) {
    const busy = state.busy.has(kind + ':' + c?.id);
    body.append(
      h('p', {}, exam ? '10 questions à choix multiples et 2 questions rédigées, en 30 minutes. Corrigé par le serveur et noté sur 20.' : '8 questions créées par l\'IA à partir de ton cours, avec explications.'),
      button(busy ? 'L\'IA prépare les questions...' : exam ? 'Démarrer l\'examen blanc' : 'Générer un quiz', 'btn primary', () => startTest(kind), { disabled: busy, ariaBusy: String(busy) }));
    window.Plus?.scores(c, kind, body);
    return;
  }
  const busy = sending.has(t.id);
  if (t.result) {
    const r = t.result;
    body.append(h('div', { class: 'score' },
      h('strong', {}, exam ? `Note : ${r.score} / ${r.max}` : `Résultat : ${r.score} / ${r.max}`),
      h('p', {}, r.late ? '⚠️ Copie rendue hors délai : cette note ne compte pas.' : r.score >= r.max * 0.8 ? 'Excellent travail !' : r.score >= r.max * 0.5 ? 'Bon début. Relis les corrections ci-dessous.' : 'Notions fragiles : révise tes cartes puis recommence.')));
    body.append(...questionList(c, kind, true), button(exam ? 'Nouvel examen' : 'Nouveau quiz', 'btn dark', () => discard(kind)));
    window.Plus?.scores(c, kind, body);
    return;
  }
  const timeUp = exam && t.endsAt <= Date.now();
  const locked = busy || !!t.done || timeUp;
  if (busy) body.append(h('p', { class: 'warn' }, '⏳ Correction en cours...'));
  else if (t.error) body.append(h('p', { class: 'warn' }, `La correction n'a pas abouti : ${t.error} Tes réponses sont gardées.`));
  else if (timeUp) body.append(h('p', { class: 'warn' }, 'Temps écoulé.'));
  body.append(...questionList(c, kind, locked));
  body.append(button(busy ? 'Correction en cours...' : locked ? 'Relancer la correction' : exam ? 'Rendre ma copie' : 'Corriger mon quiz', 'btn primary', () => submitTest(c.id, kind), { disabled: busy }));
  if (!busy && (!exam || t.error)) body.append(button('Abandonner et recommencer', 'link', () => { if (confirm('Abandonner cette épreuve ?')) discard(kind); }));
}
const renderQuiz = () => renderTest('quiz');
const renderExam = () => { renderTest('exam'); paintTimer(); };
function paintTimer() {
  const t = current()?.exam;
  const left = !t ? 1800 : t.result || t.done ? 0 : Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
  $('examTimer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  $('examTimer').hidden = !!(t && (t.result || t.done));
}
/* Chaque seconde : rend automatiquement toute copie dont le temps est écoulé. */
const autoTried = new Set();
function tick() {
  for (const c of state.courses) {
    const t = c.exam;
    if (!t || t.result || t.endsAt > Date.now() || autoTried.has(t.id) || sending.has(t.id)) continue;
    autoTried.add(t.id);
    toast('Temps écoulé : ta copie est envoyée.');
    submitTest(c.id, 'exam', true);
  }
  paintTimer();
}
/* Après un rechargement, l'heure du serveur fait foi. */
async function syncExams() {
  for (const c of state.courses) {
    const t = c.exam;
    if (!t || t.result) continue;
    try {
      const r = await api('attempt', { id: t.id });
      const now = find(c.id)?.exam;
      if (!now || now.id !== t.id) continue;
      if (r.result) Object.assign(now, { result: r.result, draft: r.answers || now.draft });
      else if (r.submitted) Object.assign(now, { done: true, draft: r.answers || now.draft, endsAt: 0 }); // reçue mais pas encore corrigée
      else now.endsAt = Date.now() + r.secondsLeft * 1000;
      persist();
      repaint(c.id);
    } catch { /* hors ligne : on garde l'heure locale */ }
  }
}

/* ---------- tuteur ---------- */
function renderChat() {
  const c = current(), box = $('chat');
  box.replaceChildren(h('div', { class: 'bubble' }, 'Bonjour ! Pose-moi une question sur ton cours, je t\'explique simplement.'));
  for (const m of c?.chat || []) box.append(h('div', { class: m.role === 'user' ? 'bubble me' : 'bubble' }, m.text));
  const waiting = c && state.busy.has('chat:' + c.id);
  if (waiting) box.append(h('div', { class: 'bubble' }, '⏳ Je réfléchis...'));
  $('chatSend').disabled = !!waiting;
  box.scrollTop = box.scrollHeight;
}
async function askTutor(ev) {
  ev.preventDefault();
  const question = $('chatInput').value.trim();
  if (!question) return;
  if (!isPremium()) { openPremium(); return; }
  let c = flush();
  if (!c) { c = createCourse('', ''); persist(); }
  const { id } = c;
  if (state.busy.has('chat:' + id)) return;
  const history = (c.chat || []).slice(-8);
  const mine = { role: 'user', text: question };
  c.chat = (c.chat || []).concat(mine);
  $('chatInput').value = '';
  state.busy.add('chat:' + id);
  persist();
  repaint(id);
  try {
    const r = await api('chat', { title: titleOf(c), text: c.text.slice(0, MAX_TEXT), history, question });
    const now = find(id);
    if (now) now.chat = (now.chat || []).concat({ role: 'model', text: r.answer }).slice(-40);
  } catch (e) {
    const now = find(id);
    if (now) now.chat = (now.chat || []).filter((m) => !(m.role === 'user' && m.text === question && m === now.chat[now.chat.length - 1]));
    if (state.currentId === id && !$('chatInput').value) $('chatInput').value = question;
    toast(explain(e), true);
  } finally {
    state.busy.delete('chat:' + id);
    persist();
    repaint(id);
  }
}

/* ---------- bibliothèque ---------- */
function openCourse(id) {
  stopVoice();
  flush();
  if (!find(id)) return;
  state.currentId = id;
  state.sub = 'notes';
  state.flipped = false;
  fillEditor();
  persist();
  showTab('cours');
  toast('Cahier ouvert : ' + titleOf(find(id)));
}
function newCourse() {
  stopVoice();
  flush();
  state.currentId = null;
  state.sub = 'notes';
  state.flipped = false;
  fillEditor();
  persist();
  toast('Nouvelle page blanche prête.');
}
function renderLibrary() {
  const box = $('library');
  box.replaceChildren();
  if (!state.courses.length) {
    box.append(h('div', { class: 'empty' }, h('p', {}, 'Aucun cahier pour le moment. Ils apparaîtront ici dès que tu ajoutes un cours.'), button('Ajouter un cours', 'btn primary', () => showTab('cours'), { ic: 'plus' })));
    window.Plus?.library();
    return;
  }
  for (const c of state.courses) {
    box.append(h('div', { class: 'book' },
      h('button', { type: 'button', class: 'open', onclick: () => openCourse(c.id) }, h('strong', {}, titleOf(c)), h('span', { class: 'muted' }, `Modifié le ${c.updatedAt || ''}`)),
      button('', 'mini', () => {
        const next = prompt('Nouveau nom du cahier :', titleOf(c));
        if (!next || !next.trim()) return;
        c.title = next.trim().slice(0, 200);
        if (c.id === state.currentId) $('courseTitle').value = c.title;
        persist(); renderLibrary();
      }, { ariaLabel: `Renommer « ${titleOf(c)} »`, ic: 'crayon' }),
      button('', 'mini danger', () => {
        if (!confirm(`Supprimer « ${titleOf(c)} » définitivement ?`)) return;
        clearTimeout(saveTimer);
        state.courses = state.courses.filter((x) => x.id !== c.id);
        if (state.currentId === c.id) { stopVoice(); state.currentId = null; fillEditor(); }
        persist(); renderLibrary();
      }, { ariaLabel: `Supprimer « ${titleOf(c)} »`, ic: 'poubelle' })));
  }
  window.Plus?.library();
}

/* ---------- espace propriétaire (tout est vérifié par le serveur) ---------- */
let adminPass = ownerPw();
let licenses = [];
const adminApi = (route, body) => api('admin/' + route, body, { admin: adminPass });
function closeOwner() {
  if (!OWNER_SITE) adminPass = ''; // sur la page propriétaire, la connexion reste enregistrée sur ce téléphone
  licenses = [];
  $('ownerPass').value = '';
  $('ownerErr').textContent = '';
  $('issueMsg').textContent = '';
  $('newCode').hidden = true;
  $('newCode').replaceChildren();
  $('codes').replaceChildren();
  $('ownerDash').hidden = true;
  $('ownerLogin').hidden = false;
}
async function loginOwner(ev) {
  ev.preventDefault();
  const pass = $('ownerPass').value;
  if (!pass) return;
  $('btnLogin').disabled = true;
  $('ownerErr').textContent = '';
  adminPass = pass;
  try {
    const r = await adminApi('ping');
    if (OWNER_SITE) { store.set('ct_owner_pw', pass); paintPremium(); }
    $('ownerPass').value = '';
    $('ownerLogin').hidden = true;
    $('ownerDash').hidden = false;
    $('aiStatus').textContent = r.ai ? '' : '⚠️ Ajoute le secret GEMINI_API_KEY dans Lovable.';
    await loadLicenses();
  } catch (e) {
    adminPass = '';
    $('ownerErr').textContent = explain(e);
  } finally { $('btnLogin').disabled = false; }
}
// Raison courte d'un échec, sans jamais afficher le texte brut du fournisseur : le code HTTP, plus un mot clair.
const FAIL_HINTS = { 400: 'demande refusée', 401: 'clé refusée', 402: 'paiement requis', 403: 'clé refusée', 404: 'modèle introuvable', 410: 'accès ou modèle retiré', 429: 'quota atteint' };
function failWhy(p) {
  const tr = (p.trace || []).join(' ');
  const word = /:clé/.test(tr) ? 'clé : caractère interdit' : (tr.match(/:(délai|réseau|vide|temps)/) || [])[1];
  if (p.status) return p.status + (FAIL_HINTS[p.status] ? ' : ' + FAIL_HINTS[p.status] : '');
  return word || ERRORS[p.error] || p.error;
}
async function testAi() {
  $('btnTestAi').disabled = true;
  $('aiStatus').textContent = 'Test en cours...';
  try {
    const r = await adminApi('test');
    const labels = { gemini: 'Gemini', gemini2: 'Gemini 2', mistral: 'Mistral', nvidia: 'NVIDIA', groq: 'Groq', openrouter: 'OpenRouter', cloudflare: 'Cloudflare' };
    $('aiStatus').textContent = r.providers?.length > 1
      ? r.providers.map((p) => (p.ok ? '✅ ' : '❌ ') + (labels[p.name] || p.name) + (p.ok ? '' : ' (' + failWhy(p) + ')')).join(' · ')
      : r.ok ? `✅ L'IA répond (${r.model}${r.own ? ', clé propriétaire' : ''})` : `❌ ${ERRORS[r.error] || r.error} ${r.status || ''} ${r.detail || ''}`;
  } catch (e) { $('aiStatus').textContent = '❌ ' + explain(e); }
  finally { $('btnTestAi').disabled = false; }
}
// Ouvre l'espace propriétaire ; déjà connecté sur la page propriétaire : directement le tableau de bord.
async function openOwnerSpace() {
  $('ownerModal').hidden = false;
  if (OWNER_SITE && adminPass && $('ownerDash').hidden) {
    $('ownerLogin').hidden = true; $('ownerDash').hidden = false;
    $('aiStatus').textContent = '';
    await loadLicenses();
  }
}
function ownerLogout(message) {
  store.del('ct_owner_pw');
  adminPass = '';
  closeOwner();
  paintPremium();
  if (message) { toast(message, true); $('ownerModal').hidden = false; }
}
async function loadLicenses() {
  try { licenses = (await adminApi('list')).licenses; renderLicenses(); }
  catch (e) { toast(explain(e), true); }
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Code copié !'); }
  catch { prompt('Copie le code :', text); }
}
async function issue(ev) {
  ev.preventDefault();
  const msg = $('issueMsg'), btn = $('btnIssue');
  const student = $('issueName').value.trim(), ref = $('issueRef').value.trim(), days = Number($('issueDays').value);
  btn.disabled = true;
  msg.textContent = ''; msg.className = 'msg';
  $('newCode').hidden = true;
  try {
    const r = await adminApi('issue', { student, ref, days });
    const text = `Cahier Turbo Premium (${days} jours). Ton code : ${r.code}. Il fonctionne sur un seul téléphone.`;
    $('newCode').replaceChildren(
      h('span', {}, `Code pour ${student} :`), h('span', { class: 'mono' }, r.code),
      button('Copier', 'mini', () => copy(r.code)),
      h('a', { class: 'btn wa', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(text) }, 'Envoyer par WhatsApp'));
    $('newCode').hidden = false;
    $('issueName').value = ''; $('issueRef').value = '';
    await loadLicenses();
  } catch (e) { msg.textContent = explain(e); msg.className = 'msg bad'; }
  finally { btn.disabled = false; }
}
async function updateLicense(l, action, question) {
  if (!confirm(question)) return;
  try { await adminApi('update', { id: l.id, action }); await loadLicenses(); toast('Mis à jour.'); }
  catch (e) { toast(explain(e), true); }
}
function renderLicenses() {
  const box = $('codes'), q = $('codeSearch').value.trim().toLowerCase();
  box.replaceChildren();
  const shown = licenses.filter((l) => `${l.student} ${l.pay_ref} ${l.code}`.toLowerCase().includes(q));
  if (!shown.length) { box.append(h('p', { class: 'muted' }, licenses.length ? 'Aucun résultat.' : 'Aucun code créé.')); return; }
  for (const l of shown) {
    const until = l.expires_at ? new Date(l.expires_at).toLocaleDateString('fr-FR') : '';
    const status = l.revoked ? 'Désactivé' : l.expired ? `Expiré le ${until}` : !l.activated_at ? 'Pas encore activé' : l.bound ? `Actif jusqu'au ${until}` : `Libéré (jusqu'au ${until})`;
    box.append(h('div', { class: l.revoked || l.expired ? 'license off' : 'license' },
      h('div', { class: 'between' }, h('strong', {}, `${l.student} (${l.days} j)`), h('span', {}, status)),
      h('span', { class: 'muted' }, 'Transaction : ' + l.pay_ref),
      h('span', { class: 'mono' }, l.code),
      h('div', { class: 'row' },
        button('Copier', 'mini', () => copy(l.code)),
        l.revoked ? button('Réactiver', 'mini', () => updateLicense(l, 'restore', `Réactiver le code de ${l.student} ?`))
          : button('Désactiver', 'mini danger', () => updateLicense(l, 'revoke', `Désactiver le code de ${l.student} ?`)),
        l.bound ? button('Changer de téléphone', 'mini', () => updateLicense(l, 'reset', `Libérer le code de ${l.student} pour un autre téléphone ? La date de fin ne change pas.`)) : null)));
  }
}

/* ---------- démarrage ---------- */
function init() {
  ['ct_premium_session', 'ct_owner_codes', 'ct_revoked_codes'].forEach(store.del); // ancien système contournable
  loadCourses();
  state.currentId = store.get('ct_current', null);
  if (!current()) state.currentId = null;
  fillEditor();
  persist();

  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelectorAll('[data-sub]').forEach((b) => b.addEventListener('click', () => showSub(b.dataset.sub)));
  document.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', () => rate(b.dataset.rate)));
  const close = (id) => { $(id).hidden = true; if (id === 'ownerModal') closeOwner(); };
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => close(b.dataset.close)));
  $('premiumModal').addEventListener('click', (e) => { if (e.target.id === 'premiumModal') close('premiumModal'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ['premiumModal', 'ownerModal'].forEach((id) => { if (!$(id).hidden) close(id); }); });

  $('courseTitle').addEventListener('input', saveLater);
  $('courseText').addEventListener('input', () => { updateWords(); saveLater(); });
  $('btnNew').addEventListener('click', newCourse);
  $('btnSave').addEventListener('click', () => {
    const c = flush();
    if (!c) toast('Écris ou importe d\'abord ton cours.', true);
    else if (persist()) toast('Cahier enregistré sur ton téléphone !');
  });
  $('btnGenerate').addEventListener('click', generate);
  $('btnRegen').addEventListener('click', generate);
  $('fileInput').addEventListener('change', onFile);
  $('cameraInput').addEventListener('change', onPhotos);
  $('galleryInput').addEventListener('change', onPhotos);
  $('btnVoice').addEventListener('click', toggleVoice);
  $('card').addEventListener('click', () => { if (current()?.queue?.length) { state.flipped = !state.flipped; renderCards(); } });
  $('btnRestart').addEventListener('click', () => { const c = current(); if (!c) return; c.queue = (c.cards || []).map((_, i) => i); state.flipped = false; persist(); renderCards(); });
  $('btnUpsell').addEventListener('click', openPremium);
  $('badgePlan').addEventListener('click', openPremium);
  $('activateForm').addEventListener('submit', activate);
  $('chatForm').addEventListener('submit', askTutor);
  $('btnClearChat').addEventListener('click', () => { const c = current(); if (c?.chat?.length && !state.busy.has('chat:' + c.id) && confirm('Effacer la conversation ?')) { c.chat = []; persist(); renderChat(); } });
  $('toast').addEventListener('click', () => { $('toast').hidden = true; });
  $('btnOwner').hidden = !OWNER_SITE; // le bouton n'existe que sur la page privée du propriétaire
  $('btnOwnerOut').addEventListener('click', () => { ownerLogout(); $('ownerModal').hidden = true; toast('Déconnecté.'); });
  $('btnOwner').addEventListener('click', openOwnerSpace);
  $('ownerLogin').addEventListener('submit', loginOwner);
  $('btnTestAi').addEventListener('click', testAi);
  $('issueForm').addEventListener('submit', issue);
  $('codeSearch').addEventListener('input', renderLicenses);

  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); else { refreshPremium(); tick(); } });
  window.addEventListener('online', () => { autoTried.clear(); refreshPremium(); syncExams().then(tick); });
  window.addEventListener('storage', (e) => {
    if (e.key === 'ct_code' || e.key === 'ct_premium') paintPremium();
    if (e.key !== 'ct_courses') return;
    clearTimeout(saveTimer);
    loadCourses();
    if (!current()) state.currentId = null;
    fillEditor();
    $('libCount').textContent = state.courses.length;
    if (state.tab === 'reviser') renderReview();
    if (state.tab === 'biblio') renderLibrary();
  });

  let installEvent = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; $('btnInstall').hidden = false; });
  $('btnInstall').addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    $('btnInstall').hidden = true;
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

  paintPremium();
  refreshPremium();
  try { window.Plus?.init(); } catch (e) { console.error(e); } // un supplément en panne ne bloque pas l'appli
  if (OWNER_SITE && !adminPass) $('ownerModal').hidden = false; // première visite : connexion
  // On attend l'heure du serveur, mais un réseau lent ne doit pas bloquer le chronomètre.
  Promise.race([syncExams(), new Promise((resolve) => setTimeout(resolve, 8000))])
    .finally(() => { tick(); setInterval(tick, 1000); });
}
init();
