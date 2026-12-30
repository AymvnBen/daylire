/* Daylire : les tâches et les notes restent sur le téléphone (stockage.js). Aucun compte, aucun serveur.
   J'ai fait en sorte que Claude puisse m'en ajouter : une fois relié, boite.js va chercher celles qu'il m'a déposées, chiffrées. */
import { ouvrirStockage } from './stockage.js';
import { monCode, relever } from './boite.js';
const CONFIG = { days:7 };
const BANDS = [['Matin libre',0,'09:00'],['Après-midi libre',12,'14:00'],['Soirée libre',18,'18:30'],['Rien cette nuit',21,'21:00']];

/* ---------- Outils ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pad = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const plus = n => { const d = new Date(); d.setDate(d.getDate()+n); return ymd(d); };
const local = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y,m-1,d); };
const hm = d => pad(d.getHours())+':'+pad(d.getMinutes());
const show = t => t.replace(/^0/,'');
const cap = s => s.replace(/^./, c => c.toUpperCase());
const fmt = (s,o) => local(s).toLocaleDateString('fr-FR',o).replace(/(^| )1 (?=\p{L})/u,(m,a) => a+'1er ');
const many = (n,w) => `${n} ${w}${n > 1 ? 's' : ''}`;

/* ---------- État ---------- */
const S = { day:plus(0), tasks:new Map(), edit:null, note:'', loaded:false, prop:null, pad:'', soir:null };
let col = null, undo = null, timer = 0;

const tasks = () => [...S.tasks].filter(([,t]) => t.kind === 'task').map(([key,t]) => ({ key, ...t }));
const doneToday = t => t.doneAt && ymd(new Date(t.doneAt)) === plus(0);
const label = t => t.imp && t.urg ? 'Urgent et important' : t.imp ? 'Important' : t.urg ? 'Urgent' : '';

/* ---------- Affichage ---------- */
const TICK = '<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></i>';
const WAVE = '<svg class="wave" viewBox="0 0 390 24" preserveAspectRatio="none" aria-hidden="true"><path fill="var(--wave)" d="M0 24V12C60 0 100 26 160 14C230 0 300 24 390 6V24Z"/></svg>';
function taskCard(t, sub) {
  const k = esc(t.key);
  return `<div class="card ${t.done ? 'done' : t.imp && t.urg ? 'top' : ''}"><button class="edit" data-edit="${k}"><strong>${esc(t.title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</button><button class="tick" data-tick="${k}" aria-pressed="${!!t.done}" aria-label="Fait : ${esc(t.title)}">${TICK}</button></div>`;
}
function render() {
  const today = plus(0), now = new Date(), isToday = S.day === today, all = tasks();
  const f = document.activeElement?.dataset ?? {}, fk = ['tick','edit','day'].find(k => f[k]), fv = fk && f[fk];
  const timed = all.filter(t => t.due === S.day && t.time);
  const line = timed.map(t => ({ at:t.time, html:taskCard(t,label(t)) })).sort((a,b) => a.at.localeCompare(b.at));

  $('day').textContent = cap(fmt(S.day,{ weekday:'long' }));
  const left = timed.filter(t => !t.done).length;
  const late = isToday ? all.filter(t => t.due && t.due < today && !t.done).length : 0;
  $('sum').textContent = fmt(S.day,{ day:'numeric', month:'long' }) + ', ' + (left ? many(left,'chose')+' prévue'+(left > 1 ? 's' : '') : timed.length ? 'tout est fait' : 'rien de prévu') + (late ? `, ${late} en retard` : '');
  const h = now.getHours()+now.getMinutes()/60, sun = h >= 7 && h < 20;
  $('astre').className = isToday && !sun ? 'lune' : '';
  $('astre').style.left = isToday && sun ? 66 + (h-7)/13*22 + '%' : '80%';
  $('days').innerHTML = Array.from({ length:CONFIG.days }, (_,i) => { const d = plus(i), has = all.some(t => t.due === d && !t.done);
    return `<button data-day="${d}" class="${has ? 'has' : ''}" aria-pressed="${d === S.day}" aria-label="${fmt(d,{ weekday:'long', day:'numeric', month:'long' })}">${fmt(d,{ weekday:'short' }).replace('.','')}<b>${local(d).getDate()}</b><i></i></button>`; }).join('');

  const nowAt = hm(now), nowHTML = `<div class="now"><span>${show(nowAt)}</span><i></i><u></u></div>`;
  $('bands').innerHTML = BANDS.map(([empty,from,preset],n) => {
    const to = BANDS[n+1]?.[1] ?? 24, inBand = x => { const v = +x.slice(0,2); return v >= from && v < to; };
    const here = line.filter(x => inBand(x.at)), nowHere = isToday && inBand(nowAt), past = isToday && +nowAt.slice(0,2) >= to;
    let out = '', placed = !nowHere;
    for (const x of here) { if (!placed && x.at > nowAt) { out += nowHTML; placed = true; } out += `<div class="item"><time>${show(x.at)}</time>${x.html}</div>`; }
    if (!placed) out += nowHTML;
    if (!here.length && !past && n < 3) out += `<button class="free" data-free="${nowHere && preset < nowAt ? pad(Math.min(23,now.getHours()+1))+':00' : preset}">${empty}</button>`;
    return `<section class="band b${n}">${WAVE}<div class="in">${out}</div></section>`;
  }).join('');

  /* Sous la nuit : tout ce qui n'a pas d'heure ce jour-là. */
  const open = t => !t.done || doneToday(t), when = t => fmt(t.due,{ weekday:'short', day:'numeric', month:'short' });
  const groups = [['En retard', isToday ? all.filter(t => t.due && t.due < today && open(t)) : [], t => 'Prévu '+when(t)],
    [isToday ? "À caser aujourd'hui" : 'À caser ce jour-là', all.filter(t => t.due === S.day && !t.time), label],
    ['Sans date', all.filter(t => !t.due && open(t)), label],
    ['Plus tard', isToday ? all.filter(t => t.due >= plus(CONFIG.days) && open(t)).sort((a,b) => a.due.localeCompare(b.due)) : [], t => [when(t), t.time && show(t.time)].filter(Boolean).join(' à ')]];
  $('list').innerHTML = groups.filter(g => g[1].length).map(([name,l,sub]) => `<h2>${name}</h2>${l.sort((a,b) => !!a.done - !!b.done || (!!b.imp - !!a.imp)).map(t => `<div class="item">${taskCard(t,sub(t))}</div>`).join('')}`).join('')
    + `<p id="note">${esc(S.note)}</p>`;
  $('jot').lastElementChild.hidden = !S.tasks.get('n-draft')?.text?.trim();
  const v = veille(), fini = S.tasks.has(cleBilan(v));
  $('soir-go').hidden = !S.loaded || !isToday || fini || (now.getHours() >= 4 && now.getHours() < 18);
  if (fv) [...document.querySelectorAll(`[data-${fk}]`)].find(e => e.dataset[fk] === fv)?.focus({ preventScroll:true });
}

/* ---------- Sauvegarde privée : une fiche par tâche ---------- */
const queue = new Map();
function save(key, data) {
  const old = S.tasks.get(key);
  data ? S.tasks.set(key,data) : S.tasks.delete(key);
  render(); if (!col) return;
  queue.set(key, (queue.get(key) ?? Promise.resolve()).then(() => data ? col.doc(key).set(data) : col.doc(key).delete())
    .then(() => { if (S.note) { S.note = ''; render(); } }, () => { old ? S.tasks.set(key,old) : S.tasks.delete(key); S.note = "L'enregistrement a échoué. Réessaie."; render(); }));
}
function toast(text, back) {
  $('toast').firstElementChild.textContent = text; $('toast').hidden = false; undo = back; $('toast').lastElementChild.hidden = !back;
  clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, 6000);
}

/* ---------- Fiche d'une tâche ---------- */
const FIELDS = ['f-title','f-date','f-time','f-imp','f-urg'], val = e => e.type === 'checkbox' ? e.checked : e.value;
function openSheet(key, v) {
  S.edit = key;
  FIELDS.forEach((id,i) => { const e = $(id); e.type === 'checkbox' ? e.checked = !!v[i] : e.value = v[i] ?? ''; });
  $('s-title').textContent = key ? 'Modifier la tâche' : 'Nouvelle tâche'; $('save').textContent = key ? 'Enregistrer' : 'Ajouter'; $('del').hidden = !key;
  if (!$('sheet').open) $('sheet').showModal();
  if (!key) $('f-title').focus();
}
const add = time => openSheet(null, ['', S.day, time, false, false]);
$('form').addEventListener('submit', e => {
  e.preventDefault(); const [title,date,time,imp,urg] = FIELDS.map(id => val($(id))); if (!title.trim()) return;
  const key = S.edit ?? 't-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), due = date || (time ? S.day : null);
  $('sheet').close();
  if (due && due >= plus(0) && due < plus(CONFIG.days)) S.day = due;
  save(key, { ...(S.tasks.get(key) ?? { kind:'task', done:false, at:Date.now() }), title:title.trim(), due, time:time || null, imp, urg:urg || null });
});
$('del').addEventListener('click', () => { const k = S.edit, old = S.tasks.get(k); $('sheet').close(); save(k,null); toast('Tâche supprimée', () => save(k,old)); });
$('close').addEventListener('click', () => $('sheet').close());
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').close(); });
$('new').addEventListener('click', () => add(''));
$('toast').lastElementChild.addEventListener('click', () => { $('toast').hidden = true; undo?.(); });
document.addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.day) { S.day = d.day; render(); }
  else if (d.free) add(d.free);
  else if (d.edit) { const t = S.tasks.get(d.edit); if (t) openSheet(d.edit, [t.title,t.due,t.time,t.imp,t.urg]); }
  else if (d.tick) { const t = S.tasks.get(d.tick); if (t) save(d.tick, { ...t, done:!t.done, doneAt:t.done ? null : Date.now() }); }
});

/* ---------- Brouillon : notes en vrac, puis tâches proposées par brouillon.js ---------- */
const DRAFT = 'n-draft', taskSub = t => [t.due && cap(t.due === plus(0) ? "aujourd'hui" : t.due === plus(1) ? 'demain' : fmt(t.due,{ weekday:'long', day:'numeric', month:'long' })), t.time && show(t.time), label(t)].filter(Boolean).join(' · ') || 'Sans date';
let draftTimer = 0;
function drawPad() {
  const p = S.prop, n = p?.filter(t => t.keep).length, wait = !S.loaded;
  $('p-text').hidden = !!p; $('p-text').disabled = wait; $('prop').hidden = $('p-back').hidden = !p;
  $('p-text').placeholder = wait ? 'Chargement…' : 'Écris comme ça vient : tp wireshark pour vendredi, rappeler le garage demain 14h, penser au CV…';
  $('p-paste').hidden = !!p; $('p-paste').disabled = wait;
  $('p-title').textContent = p ? 'Au propre' : 'Brouillon';
  $('prop').innerHTML = (p ?? []).map((t,i) => `<li><label><input type="checkbox" id="k-${i}" data-keep="${i}" ${t.keep ? 'checked' : ''}><span><strong>${esc(t.title)}</strong>${esc(taskSub(t))}${t.doubt ? `<em>${esc(t.doubt)}</em>` : ''}</span></label></li>`).join('');
  $('p-info').textContent = S.pad; $('p-info').hidden = !S.pad;
  $('p-go').textContent = p ? (n ? `Ajouter ${many(n,'tâche')}` : 'Garder comme simple note') : 'Mettre au propre';
  $('p-go').disabled = (!p && (wait || !$('p-text').value.trim()));
  const old = [...S.tasks].filter(([k,v]) => v.kind === 'note' && k !== DRAFT).sort((a,b) => b[1].at-a[1].at).slice(0,10);
  $('old').hidden = !!p || !old.length;
  $('old').lastElementChild.innerHTML = old.map(([,v]) => `<p><small>${esc(cap(new Date(v.at).toLocaleDateString('fr-FR',{ weekday:'long', day:'numeric', month:'long' })))}</small>${esc(v.text)}</p>`).join('');
}
function saveDraft() {
  clearTimeout(draftTimer); draftTimer = 0; const text = $('p-text').value;
  if (S.loaded && text !== (S.tasks.get(DRAFT)?.text ?? '')) save(DRAFT, text ? { kind:'note', text, at:Date.now() } : null);
}
function openPad() {
  if (!draftTimer && !S.prop) $('p-text').value = S.tasks.get(DRAFT)?.text ?? '';
  drawPad(); if (!$('pad').open) $('pad').showModal(); if (!S.prop) $('p-text').focus();
}
function tidy() {
  saveDraft(); const text = $('p-text').value.trim(); if (!text) return;
  S.pad = '';
  const cle = t => [t.title.toLowerCase(), t.due ?? '', t.time ?? ''].join('|');
  const known = new Set(tasks().filter(t => !t.done).map(cle)), out = lireBrouillon(text);
  const list = out.taches.map(t => ({ title:t.titre.slice(0,200), due:t.date, time:t.heure, imp:t.important, urg:t.urgent || null, doubt:t.doute, keep:!t.note }))
    .filter(t => !known.has(cle(t))).slice(0,40);
  S.prop = list.length ? list : null;
  if (!list.length) S.pad = 'Aucune nouvelle tâche dans ces notes.';
  drawPad();
}
function accept() {
  const text = $('p-text').value, now = Date.now(), made = S.prop.filter(t => t.keep), id = i => 't-'+now.toString(36)+pad(i)+Math.random().toString(36).slice(2,5);
  made.forEach(({ keep, doubt, ...t },i) => save(id(i), { kind:'task', done:false, at:now, ...t }));
  if (text.trim()) save('n-'+now.toString(36), { kind:'note', text, at:now });
  save(DRAFT, null); $('p-text').value = ''; S.prop = null; S.pad = ''; $('pad').close();
  const jours = made.map(t => t.due).filter(d => d && d >= plus(0) && d < plus(CONFIG.days)).sort(); if (jours.length) { S.day = jours[0]; render(); }
  toast(made.length ? `${many(made.length,'tâche')} ajoutée${made.length > 1 ? 's' : ''}` : 'Note gardée', null);
}
$('jot').addEventListener('click', openPad);
$('p-text').addEventListener('input', () => { S.pad = ''; clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft,700); drawPad(); });
$('p-go').addEventListener('click', () => S.prop ? accept() : tidy());
$('p-paste').addEventListener('click', async () => {
  let texte = ''; try { texte = (await navigator.clipboard.readText()).trim(); } catch {}
  if (!texte) { S.pad = "Rien n'a pu être collé. Copie d'abord ton texte, ou garde le doigt appuyé dans le carnet puis touche Coller."; drawPad(); return; }
  const deja = $('p-text').value.trim(); $('p-text').value = ((deja ? deja+'\n' : '')+texte).slice(0,6000); tidy();
});
$('p-back').addEventListener('click', () => { S.prop = null; S.pad = ''; drawPad(); });
$('prop').addEventListener('change', e => { S.prop[e.target.dataset.keep].keep = e.target.checked; const i = e.target.id; drawPad(); $(i).focus(); });
$('p-close').addEventListener('click', () => $('pad').close());
$('pad').addEventListener('click', e => { if (e.target === $('pad')) $('pad').close(); });
$('pad').addEventListener('close', saveDraft);

/* ---------- Bilan du soir : ce qui est fait, ce qui reste, demain ---------- */
/* Jusqu'à 4 h du matin, le bilan porte encore sur la veille. */
const veille = () => plus(new Date().getHours() < 4 ? -1 : 0);
const lendemain = s => { const d = local(s); d.setDate(d.getDate()+1); return ymd(d); };
const cleBilan = s => 'b-'+s.replaceAll('-','');
const CHOIX = [['fait',"C'est fait"],['demain','Demain'],['sans','Sans date']];
function soirListes() {
  const { jour, choix, ajouts } = S.soir, dem = lendemain(jour), all = tasks();
  const reste = all.filter(t => !t.done && t.due && t.due <= jour).sort((a,b) => (a.due+(a.time ?? '~')).localeCompare(b.due+(b.time ?? '~')));
  const quoi = t => choix[t.key] ?? 'demain';
  return { dem, reste, quoi,
    fait:[...all.filter(t => t.done && (t.doneAt ? ymd(new Date(t.doneAt)) === jour : t.due === jour)), ...reste.filter(t => quoi(t) === 'fait')],
    demain:[...all.filter(t => !t.done && t.due === dem), ...reste.filter(t => quoi(t) === 'demain'), ...ajouts].sort((a,b) => (a.time ?? '~').localeCompare(b.time ?? '~')) };
}
function drawSoir() {
  const { jour, cle } = S.soir, { dem, reste, quoi, fait, demain } = soirListes(), id = document.activeElement?.id;
  $('v-fait-t').textContent = fait.length ? `${many(fait.length,'chose')} faite${fait.length > 1 ? 's' : ''} aujourd'hui` : "Rien de coché aujourd'hui";
  $('v-fait').innerHTML = fait.map(t => `<li>${TICK}<span>${esc(t.title)}</span></li>`).join('') || "<li>Ça arrive. L'important, c'est demain.</li>";
  $('v-reste-s').hidden = !reste.length;
  $('v-reste').innerHTML = reste.map((t,i) => `<fieldset><legend>${esc(t.title)}${t.due < jour ? `<small>Prévu ${esc(fmt(t.due,{ weekday:'long', day:'numeric', month:'long' }))}</small>` : ''}</legend><div>${CHOIX.map(([v,nom]) => `<label class="sw"><input type="radio" name="r-${i}" id="r-${i}-${v}" data-reste="${esc(t.key)}" value="${v}" ${quoi(t) === v ? 'checked' : ''}><span>${nom}</span></label>`).join('')}</div></fieldset>`).join('');
  $('v-demain-t').textContent = 'Demain, '+fmt(dem,{ weekday:'long', day:'numeric', month:'long' });
  $('v-aide').textContent = demain.length ? 'Touche la chose à ne surtout pas rater : elle passera en jaune.' : "Rien de prévu pour l'instant. Ajoute une ou deux choses, ou profite.";
  $('v-demain').innerHTML = demain.map((t,i) => `<button type="button" id="d-${i}" data-cle="${esc(t.key)}" aria-pressed="${t.key === cle}"><strong>${esc(t.title)}</strong>${t.time ? `<span>${show(t.time)}</span>` : ''}</button>`).join('');
  const old = [...S.tasks].filter(([,v]) => v.kind === 'bilan').sort((a,b) => b[1].jour.localeCompare(a[1].jour)).slice(0,14);
  $('v-old').hidden = !old.length;
  $('v-old').lastElementChild.innerHTML = old.map(([,v]) => `<p><small>${esc(cap(fmt(v.jour,{ weekday:'long', day:'numeric', month:'long' })))} · ${many(v.fait,'chose')} faite${v.fait > 1 ? 's' : ''}</small>${esc(v.mot)}</p>`).join('');
  if (id) $(id)?.focus({ preventScroll:true });
}
function openSoir() {
  if (!S.loaded) return;
  const jour = veille();
  if (S.soir?.jour !== jour) { S.soir = { jour, choix:{}, ajouts:[], cle:null }; $('v-mot').value = S.tasks.get(cleBilan(jour))?.mot ?? ''; $('v-plus').value = ''; }
  drawSoir(); $('soir').showModal(); $('soir').scrollTop = 0;
}
function ajouterDemain() {
  const texte = $('v-plus').value.trim(); if (!texte) return;
  const { jour, ajouts } = S.soir, dem = lendemain(jour), now = Date.now();
  for (const t of lireBrouillon(texte, local(jour)).taches)
    ajouts.push({ key:'t-'+now.toString(36)+Math.random().toString(36).slice(2,7), title:t.titre.slice(0,200), due:!t.date || t.date <= jour ? dem : t.date, time:t.heure, imp:t.important, urg:t.urgent || null });
  $('v-plus').value = ''; drawSoir();
}
function finirSoir() {
  ajouterDemain();
  const { jour, cle, ajouts } = S.soir, { dem, reste, quoi, fait } = soirListes(), avant = new Map(), kb = cleBilan(jour);
  const pose = (k,v) => { if (!avant.has(k)) avant.set(k, S.tasks.get(k) ?? null); save(k,v); };
  for (const t of reste) {
    const q = quoi(t), fiche = S.tasks.get(t.key);
    pose(t.key, q === 'fait' ? { ...fiche, done:true, doneAt:+local(jour)+432e5 } : q === 'demain' ? { ...fiche, due:dem } : { ...fiche, due:null, time:null });
  }
  for (const { key, ...t } of ajouts) pose(key, { kind:'task', done:false, at:Date.now(), ...t });
  const top = cle && S.tasks.get(cle); if (top && !top.done && top.due === dem) pose(cle, { ...top, imp:true, urg:true });
  pose(kb, { kind:'bilan', jour, fait:fait.length, mot:$('v-mot').value.trim(), at:Date.now() });
  S.soir = null; $('soir').close(); S.day = dem; render(); scrollTo({ top:0 });
  toast('Demain est prêt. Bonne soirée !', () => { avant.forEach((v,k) => save(k,v)); S.day = plus(0); render(); });
}
$('soir-go').addEventListener('click', openSoir);
$('soir-lien').addEventListener('click', openSoir);
$('v-close').addEventListener('click', () => $('soir').close());
$('soir').addEventListener('click', e => { if (e.target === $('soir')) $('soir').close(); });
$('v-reste').addEventListener('change', e => { S.soir.choix[e.target.dataset.reste] = e.target.value; drawSoir(); });
$('v-demain').addEventListener('click', e => { const k = e.target.closest('button')?.dataset.cle; if (k) { S.soir.cle = S.soir.cle === k ? null : k; drawSoir(); } });
$('v-form').addEventListener('submit', e => { e.preventDefault(); ajouterDemain(); });
$('v-fin').addEventListener('click', finirSoir);

/* ---------- Démarrage ---------- */
$('stars').innerHTML = Array.from({ length:26 }, (_,i) => `<circle cx="${(i*37+11)%100}%" cy="${(i*53+7)%100}%" r="${1+i%3*.3}"/>`).join('');
render();
try {
  col = await ouvrirStockage();
  S.tasks = await col.tout();
} catch { col = null; S.note = "Le stockage du téléphone n'est pas disponible : tes tâches ne seront pas gardées. Vérifie que tu n'es pas en navigation privée."; }
S.loaded = true; render(); if ($('pad').open) drawPad();

let today = plus(0);
const wake = () => { if (today !== plus(0)) { if (S.day < plus(0) || S.day === today) S.day = plus(0); today = plus(0); } render(); };
setInterval(wake, 3e4);
document.addEventListener('visibilitychange', () => document.hidden ? $('pad').open && saveDraft() : wake());

/* ---------- Sauvegarde et restauration ---------- */
$('more').addEventListener('click', () => { $('b-info').textContent = ''; $('backup').showModal(); });
$('b-close').addEventListener('click', () => $('backup').close());
$('b-out').addEventListener('click', async () => {
  const file = new File([JSON.stringify({ app:'daylire', v:1, fiches:[...S.tasks] })], `daylire-${plus(0)}.json`, { type:'application/json' });
  try {
    if (navigator.canShare?.({ files:[file] })) await navigator.share({ files:[file] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
  } catch (e) { if (e.name !== 'AbortError') $('b-info').textContent = "La sauvegarde n'a pas pu être créée."; }
});
$('b-in').addEventListener('change', async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text()); if (d.app !== 'daylire' || !Array.isArray(d.fiches)) throw 0;
    const ok = d.fiches.filter(([k,v]) => /^[tnb]-[\w]+$/.test(k) && (v?.kind === 'task' && typeof v.title === 'string' || v?.kind === 'note' && typeof v.text === 'string' || v?.kind === 'bilan' && /^\d{4}-\d\d-\d\d$/.test(v.jour) && Number.isFinite(v.fait) && typeof v.mot === 'string'));
    ok.forEach(([k,v]) => save(k,v)); $('b-info').textContent = many(ok.length,'fiche')+' récupérée'+(ok.length > 1 ? 's.' : '.');
  } catch { $('b-info').textContent = "Ce fichier n'est pas une sauvegarde de Daylire."; }
  e.target.value = '';
});
/* ---------- Tâches envoyées par Claude ---------- */
async function releve() {
  if (!col) throw new Error('stockage indisponible');
  const recues = await relever(async (cle,t) => {
    if (S.tasks.has(cle)) return;
    const fiche = { kind:'task', done:false, at:Date.now(), ...t };
    await col.doc(cle).set(fiche); S.tasks.set(cle,fiche);
  });
  if (recues?.length) { render(); toast(`${many(recues.length,'tâche')} ajoutée${recues.length > 1 ? 's' : ''} par Claude`, null); }
  return recues;
}
const releveDouce = () => { if (!document.hidden) releve().catch(() => {}); };
$('relier').addEventListener('click', async () => {
  $('l-info').textContent = ''; $('lien').showModal();
  try { $('l-code').value = await monCode(); $('l-copier').disabled = false; }
  catch { $('l-info').textContent = "Le code n'a pas pu être créé. Ferme Daylire et réessaie."; }
});
$('l-close').addEventListener('click', () => $('lien').close());
$('lien').addEventListener('click', e => { if (e.target === $('lien')) $('lien').close(); });
$('l-copier').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('l-code').value); $('l-info').textContent = 'Code copié. Colle-le dans ta conversation avec Claude.'; }
  catch { $('l-code').focus(); $('l-code').select(); $('l-info').textContent = 'Garde le doigt appuyé sur le code, puis touche Copier.'; }
});
$('l-voir').addEventListener('click', async () => {
  $('l-info').textContent = 'Je regarde…';
  try { const n = (await releve())?.length ?? 0; $('l-info').textContent = n ? `${many(n,'tâche')} ajoutée${n > 1 ? 's' : ''}.` : 'Rien de nouveau.'; }
  catch { $('l-info').textContent = 'Pas de connexion. Réessaie plus tard.'; }
});
releveDouce();
setInterval(releveDouce, 3e5);
document.addEventListener('visibilitychange', releveDouce);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
