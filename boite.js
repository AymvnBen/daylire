/* J'ai fait en sorte que Claude puisse m'envoyer des tâches : il les dépose chiffrées dans une boîte,
   et seul mon téléphone peut les lire. La clé privée est créée ici et ne quitte jamais l'appareil.
   Je l'ai mise dans sa propre base pour ne jamais toucher à celle des tâches. */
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

/* Le code que je donne à Claude, c'est la clé publique : avec, il peut m'écrire mais pas me lire. */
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

/* Ici je relève la boîte. J'enregistre chaque tâche avec `ranger(cle, tache)` avant de marquer le pli comme lu,
   pour ne rien perdre si l'appli se ferme au milieu. Un pli lu ne revient jamais, même si j'ai supprimé la tâche.
   Ça renvoie null si je n'ai pas relié le téléphone, sinon les tâches ajoutées. */
let enCours = null;
export const relever = ranger => enCours ??= releverUneFois(ranger).finally(() => { enCours = null; });
async function releverUneFois(ranger) {
  const cles = await prendre('cles'); if (!cles) return null;
  const { plis } = await telecharger(), lus = new Set(await prendre('lus') ?? []), ajoutees = [];
  for (const pli of Array.isArray(plis) ? plis : []) {
    if (typeof pli?.id !== 'string' || !/^[a-z0-9]{8,40}$/.test(pli.id) || lus.has(pli.id)) continue;
    let contenu; try { contenu = await ouvrir(pli, cles.privateKey); } catch { continue; } /* ce pli n'est pas pour mon téléphone, je le saute */
    const taches = (Array.isArray(contenu?.taches) ? contenu.taches : []).map(propre).filter(Boolean).slice(0,40);
    for (const [i,t] of taches.entries()) { await ranger(`t-${pli.id}${String(i).padStart(2,'0')}`, t); ajoutees.push(t); }
    lus.add(pli.id); await poser('lus', [...lus]);
  }
  return ajoutees;
}
