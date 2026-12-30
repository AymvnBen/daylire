/* Boîte aux lettres : Claude y dépose des tâches chiffrées, seul ce téléphone peut les lire.
   La clé privée est créée ici, ne peut pas être exportée et ne quitte jamais l'appareil.
   Elle vit dans sa propre base pour ne jamais toucher à celle des tâches. */
const DEPOT = 'AymvnBen/daylire', BRANCHE = 'boite', FICHIER = 'boite.json';
const SOURCES = [
  [`https://api.github.com/repos/${DEPOT}/contents/${FICHIER}?ref=${BRANCHE}`, { Accept:'application/vnd.github.raw' }],
  [`https://raw.githubusercontent.com/${DEPOT}/${BRANCHE}/${FICHIER}`, {}]
];
const COURBE = { name:'ECDH', namedCurve:'P-256' };
const attendre = r => new Promise((ok,non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
const lire64 = s => Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
const en64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

let base = null;
async function magasin(mode) {
  if (!base) {
    const d = indexedDB.open('daylire-boite', 1);
    d.onupgradeneeded = () => d.result.createObjectStore('boite');
    base = await attendre(d);
  }
  return base.transaction('boite', mode).objectStore('boite');
}
const prendre = async cle => attendre((await magasin('readonly')).get(cle));
const poser = async (cle, v) => attendre((await magasin('readwrite')).put(v, cle));

/* Le code à donner à Claude : la clé publique. Il permet d'écrire à ce téléphone, pas de lire. */
export async function monCode() {
  let cles = await prendre('cles');
  if (!cles) { cles = await crypto.subtle.generateKey(COURBE, false, ['deriveBits']); await poser('cles', cles); }
  return 'DAYLIRE-' + en64(await crypto.subtle.exportKey('raw', cles.publicKey));
}

async function ouvrir(pli, privee) {
  const autre = await crypto.subtle.importKey('raw', lire64(pli.k), COURBE, false, []);
  const secret = await crypto.subtle.deriveBits({ name:'ECDH', public:autre }, privee, 256);
  const hkdf = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  const cle = await crypto.subtle.deriveKey({ name:'HKDF', hash:'SHA-256', salt:lire64(pli.k), info:new TextEncoder().encode('daylire-boite-1') }, hkdf, { name:'AES-GCM', length:256 }, false, ['decrypt']);
  const clair = await crypto.subtle.decrypt({ name:'AES-GCM', iv:lire64(pli.iv), additionalData:new TextEncoder().encode(pli.id) }, cle, lire64(pli.d));
  return JSON.parse(new TextDecoder().decode(clair));
}

const propre = t => typeof t?.title === 'string' && t.title.trim() ? {
  title:t.title.trim().slice(0,200),
  due:/^\d{4}-\d\d-\d\d$/.test(t.due) ? t.due : null,
  time:/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time) ? t.time : null,
  imp:!!t.imp, urg:t.urg ? true : null
} : null;

async function telecharger() {
  for (const [url, headers] of SOURCES) {
    try {
      const r = await fetch(url, { headers, cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer' });
      if (r.ok) return await r.json();
      if (r.status === 404) return { plis:[] };
    } catch {}
  }
  throw new Error('boîte injoignable');
}

/* Relève la boîte. `ranger(cle, tache)` doit enregistrer la tâche avant que le pli soit marqué comme lu.
   Un pli lu ne revient jamais, même si la tâche a été supprimée depuis.
   Renvoie null si le téléphone n'est pas relié, sinon les tâches ajoutées. */
let enCours = null;
export const relever = ranger => enCours ??= releverUneFois(ranger).finally(() => { enCours = null; });
async function releverUneFois(ranger) {
  const cles = await prendre('cles'); if (!cles) return null;
  const { plis } = await telecharger(), lus = new Set(await prendre('lus') ?? []), ajoutees = [];
  for (const pli of Array.isArray(plis) ? plis : []) {
    if (typeof pli?.id !== 'string' || !/^[a-z0-9]{8,40}$/.test(pli.id) || lus.has(pli.id)) continue;
    let contenu; try { contenu = await ouvrir(pli, cles.privateKey); } catch { continue; } /* écrit pour un autre code */
    const taches = (Array.isArray(contenu?.taches) ? contenu.taches : []).map(propre).filter(Boolean).slice(0,40);
    for (const [i,t] of taches.entries()) { await ranger(`t-${pli.id}${String(i).padStart(2,'0')}`, t); ajoutees.push(t); }
    lus.add(pli.id); await poser('lus', [...lus]);
  }
  return ajoutees;
}
