#!/usr/bin/env node
/* J'ai fait ce script pour que Claude puisse m'envoyer des tâches dans Daylire, chiffrées, sur la branche « boite ».
   Usage : node outils/envoyer.mjs DAYLIRE-<code> < taches.txt
   Une tâche par ligne, au format du README. Avec --essai, il affiche boite.json sans rien envoyer.
   Il faut Node 20+ et un git qui a le droit de pousser. Je n'écris jamais mon code ni mes tâches en clair dans le dépôt. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const DEPOT = 'AymvnBen/daylire', BRANCHE = 'boite', FICHIER = 'boite.json', GARDE = 60*864e5;
const args = process.argv.slice(2), essai = args.includes('--essai'), code = args.find(a => a.startsWith('DAYLIRE-'));
const fin = m => { console.error(m); process.exit(1); };
if (!code) fin('Il manque le code du téléphone (DAYLIRE-…).');
const b64 = b => Buffer.from(b).toString('base64url'), txt = s => new TextEncoder().encode(s);

const taches = readFileSync(0,'utf8').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
  const [quand, titre, prio = ''] = l.split('|').map(x => x.trim());
  const m = /^(?:sans date|(\d{4}-\d\d-\d\d)(?: (([01]\d|2[0-3]):[0-5]\d))?)$/.exec(quand);
  if (!m || !titre || !/^(|important|urgent|important, urgent)$/.test(prio)) fin('Ligne illisible : '+l);
  if (m[1]) { const d = new Date(m[1]+'T00:00:00Z'); if (isNaN(d) || d.toISOString().slice(0,10) !== m[1]) fin('Date impossible : '+l); }
  return { title:titre, due:m[1] ?? null, time:m[2] ?? null, imp:prio.includes('important'), urg:prio.includes('urgent') || null };
});
if (!taches.length || taches.length > 40) fin('Il faut entre 1 et 40 tâches.');

async function sceller() {
  const id = Date.now().toString(36)+b64(crypto.getRandomValues(new Uint8Array(8))).toLowerCase().replace(/[^a-z0-9]/g,'0');
  const courbe = { name:'ECDH', namedCurve:'P-256' }, s = crypto.subtle;
  const tel = await s.importKey('raw', Buffer.from(code.slice(8),'base64url'), courbe, false, []).catch(() => fin('Code du téléphone invalide.'));
  const moi = await s.generateKey(courbe, false, ['deriveBits']), k = await s.exportKey('raw', moi.publicKey);
  const hkdf = await s.importKey('raw', await s.deriveBits({ name:'ECDH', public:tel }, moi.privateKey, 256), 'HKDF', false, ['deriveKey']);
  const cle = await s.deriveKey({ name:'HKDF', hash:'SHA-256', salt:k, info:txt('daylire-boite-1') }, hkdf, { name:'AES-GCM', length:256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12)), json = txt(JSON.stringify({ taches }));
  const clair = new Uint8Array(Math.ceil(json.length/1024)*1024).fill(32); clair.set(json); /* j'arrondis la taille pour qu'on ne devine pas combien de tâches il y a */
  return { id, le:Date.now(), k:b64(k), iv:b64(iv), d:b64(await s.encrypt({ name:'AES-GCM', iv, additionalData:txt(id) }, cle, clair)) };
}
const pli = await sceller();
if (essai) { console.log(JSON.stringify({ v:1, plis:[pli] })); process.exit(0); }
/* Je passe par un clone temporaire pour ne pas toucher au dossier de travail. La branche ne contient que la boîte. */
const dossier = mkdtempSync(join(tmpdir(),'boite-'));
const git = (...a) => execFileSync('git', a, { cwd:dossier, encoding:'utf8', stdio:['ignore','pipe','pipe'] });
try {
  git('init','-q'); git('remote','add','origin',`https://github.com/${DEPOT}.git`);
  for (let essais = 3; ; essais--) {
    let plis = [];
    if (git('ls-remote','--heads','origin',BRANCHE).trim()) {
      git('fetch','-q','--depth=1','origin',BRANCHE); git('checkout','-q','-B',BRANCHE,'FETCH_HEAD');
      plis = JSON.parse(readFileSync(join(dossier,FICHIER),'utf8')).plis;
    } else git('symbolic-ref','HEAD',`refs/heads/${BRANCHE}`);
    writeFileSync(join(dossier,FICHIER), JSON.stringify({ v:1, plis:[...plis.filter(p => p.le > Date.now()-GARDE), pli] }));
    git('add',FICHIER); git('commit','-q','-m','Boîte : nouveau pli');
    try { git('push','-q','origin',`HEAD:refs/heads/${BRANCHE}`); break; }
    catch (e) { if (essais <= 1) throw e; } /* quelqu'un a poussé entre-temps : je repars de la dernière version */
  }
} finally { rmSync(dossier, { recursive:true, force:true }); }
console.log(`${taches.length} tâche(s) envoyée(s).`);
