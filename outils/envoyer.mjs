#!/usr/bin/env node
/* Dépose des tâches chiffrées dans la boîte de Daylire (branche « boite »).
   Usage : node outils/envoyer.mjs DAYLIRE-<code> < taches.txt
   Une tâche par ligne, au format du README. Option --essai : affiche boite.json sans rien envoyer.
   Demande Node 20+ et la commande gh connectée. Ne jamais écrire le code ni les tâches dans le dépôt. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
  const clair = new Uint8Array(Math.ceil(json.length/1024)*1024).fill(32); clair.set(json); /* taille arrondie : ne révèle pas le nombre de tâches */
  return { id, le:Date.now(), k:b64(k), iv:b64(iv), d:b64(await s.encrypt({ name:'AES-GCM', iv, additionalData:txt(id) }, cle, clair)) };
}
const gh = (chemin, corps, methode = 'GET') => JSON.parse(execFileSync('gh', ['api','-X',methode,`repos/${DEPOT}/${chemin}`,...(corps ? ['--input','-'] : [])], { input:corps ? JSON.stringify(corps) : '', encoding:'utf8', stdio:['pipe','pipe','pipe'] }));
const absent = e => /HTTP 404/.test(e.stderr);

const pli = await sceller();
if (essai) { console.log(JSON.stringify({ v:1, plis:[pli] })); process.exit(0); }
try { gh(`git/ref/heads/${BRANCHE}`); }
catch (e) { if (!absent(e)) throw e; gh('git/refs', { ref:`refs/heads/${BRANCHE}`, sha:gh('git/ref/heads/main').object.sha }, 'POST'); }
for (let essais = 3; ; essais--) {
  let sha, plis = [];
  try { const f = gh(`contents/${FICHIER}?ref=${BRANCHE}`); sha = f.sha; plis = JSON.parse(Buffer.from(f.content,'base64')).plis; } catch (e) { if (!absent(e)) throw e; }
  const boite = { v:1, plis:[...plis.filter(p => p.le > Date.now()-GARDE), pli] };
  try { gh(`contents/${FICHIER}`, { branch:BRANCHE, message:'Boîte : nouveau pli', content:Buffer.from(JSON.stringify(boite)).toString('base64'), ...(sha && { sha }) }, 'PUT'); break; }
  catch (e) { if (essais > 1 && /HTTP 409/.test(e.stderr)) continue; throw e; }
}
console.log(`${taches.length} tâche(s) envoyée(s).`);
