'use strict';
const $ = (id) => document.getElementById(id);
const calme = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- la photo : les mots clés quittent la page et se rangent dans la fiche ---------- */
const scene = $('scene');
let prise = null; // annule la prise précédente si on appuie encore
async function photographier() {
  prise?.abort();
  const { signal } = prise = new AbortController();
  const mots = [...scene.querySelectorAll('.page [data-mot]')], places = [...scene.querySelectorAll('.fiche [data-mot]')];
  scene.querySelectorAll('.vol,.eclair').forEach((x) => x.remove());
  [...mots, ...places, scene.querySelector('.viseur')].forEach((x) => x.getAnimations().forEach((a) => a.cancel()));
  if (calme.matches || !scene.animate) return;
  scene.classList.add('prise');
  setTimeout(() => scene.classList.remove('prise'), 160);
  const eclair = document.createElement('div');
  eclair.className = 'eclair';
  scene.append(eclair);
  eclair.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' }).onfinish = () => eclair.remove();
  scene.querySelector('.viseur').animate([{ scale: 1.07 }, { scale: 0.97, offset: 0.4 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
  const cadre = scene.getBoundingClientRect();
  const milieu = (el) => { const r = el.getClientRects()[0]; return [r.left + r.width / 2 - cadre.left, r.top + r.height / 2 - cadre.top]; };
  mots.forEach((mot, i) => {
    const debut = 420 + i * 170, place = places[i];
    mot.animate([{ backgroundSize: '0% 62%' }, { backgroundSize: '100% 62%' }], { duration: 260, delay: debut, fill: 'backwards', easing: 'ease-out' });
    place.animate([{ opacity: 0 }, { opacity: 0, offset: 0.99 }, { opacity: 1 }], { duration: debut + 900 });
    const vol = document.createElement('span');
    vol.className = 'vol';
    vol.textContent = mot.textContent;
    vol.setAttribute('aria-hidden', 'true');
    scene.append(vol);
    const [x1, y1] = milieu(mot), [x2, y2] = milieu(place);
    const en = (x, y, s, r) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s}) rotate(${r}deg)`;
    vol.animate([
      { transform: en(x1, y1, 1, -4), opacity: 0 },
      { transform: en(x1, y1 - 14, 1.25, -4), opacity: 1, offset: 0.25 },
      { transform: en(x2, y2, 1.1, 2), opacity: 1, offset: 0.92 },
      { transform: en(x2, y2, 1, 2), opacity: 0 },
    ], { duration: 720, delay: debut + 220, fill: 'both', easing: 'cubic-bezier(.5,0,.2,1)' }).onfinish = () => vol.remove();
  });
  signal.onabort = () => scene.querySelectorAll('.vol').forEach((x) => x.remove());
}
$('declic').addEventListener('click', photographier);
document.fonts.ready.then(() => {
  const vue = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { vue.disconnect(); setTimeout(photographier, 700); } }, { threshold: 0.45 });
  vue.observe(scene);
});

/* ---------- les cartes ---------- */
const cartes = [
  ['Histoire', 'Qui proclame l\'indépendance d\'Haïti, le 1er janvier 1804 ?', 'Jean-Jacques Dessalines, aux Gonaïves.'],
  ['Physique', 'Quelle est l\'unité de la force ?', 'Le newton.'],
  ['Géographie', 'Quel est le plus haut sommet d\'Haïti ?', 'Le pic la Selle.'],
  ['SVT', 'Quel pigment vert capte la lumière ?', 'La chlorophylle.'],
  ['Mathématiques', 'Comment calculer l\'aire d\'un disque ?', 'π × r × r, avec r le rayon.'],
];
let file = [...cartes], sues = 0, occupe = false;
const carte = $('carte'), choix = $('choix');
function montrer() {
  const [m, q, r] = file[0];
  $('matiere').textContent = m; $('question').textContent = q; $('reponse').textContent = r;
  const [face, dos] = carte.querySelectorAll('.face');
  const tournee = carte.classList.contains('tournee');
  face.setAttribute('aria-hidden', tournee); dos.setAttribute('aria-hidden', !tournee);
  choix.classList.toggle('la', tournee);
}
function compter(texte) { $('compte').textContent = texte || `${sues} sur ${cartes.length} maîtrisées`; }
carte.addEventListener('click', () => { if (occupe) return; carte.classList.toggle('tournee'); montrer(); });
choix.addEventListener('click', async (e) => {
  const n = e.target.dataset.n;
  if (n === undefined || occupe) return;
  occupe = true;
  const c = file.shift();
  if (n === '1') sues++; else file.push(c);
  if (!calme.matches) await $('carte').animate([{ transform: 'rotateY(180deg)' }, { transform: `translateX(${n === '1' ? 130 : -130}%) rotateY(180deg) rotate(${n === '1' ? -18 : 18}deg)` }], { duration: 320, easing: 'ease-in' }).finished;
  const fini = !file.length;
  compter(fini ? 'Tu les sais toutes. Fais les tiennes avec ton cours.' : '');
  if (fini) { file = [...cartes]; sues = 0; }
  carte.style.transition = 'none';
  carte.classList.remove('tournee');
  montrer();
  if (!calme.matches) carte.animate([{ scale: 0.9 }, { scale: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
  carte.offsetWidth; carte.style.transition = '';
  carte.focus({ preventScroll: true });
  occupe = false;
});
montrer();
compter();
