/* Transforme des notes en vrac en tâches, sur le téléphone, sans IA ni serveur.
   1. découpe le texte en morceaux ; 2. lit le jour, l'heure et la priorité ;
   3. suit le fil (« demain… puis… ») ; 4. réécrit la phrase en titre court.
   Utilisable dans le navigateur (window.lireBrouillon) et dans Node pour les tests. */
(() => {
  const JOURS = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  const MOIS = ['janvier','fevrier','mars','avril','mai','juin','juillet','aout','septembre','octobre','novembre','decembre'];
  const A = '(?<![\\p{L}\\d])', Z = '(?![\\p{L}\\d])';           // limites de mot qui comprennent les accents
  const re = (s,f = 'iu') => new RegExp(A+'(?:'+s+')'+Z, f);
  const debut = s => new RegExp('^(?:'+s+')'+Z, 'iu');
  const PREP = "(?:(?:pour|avant|d'ici|dès|le|ce|de|du|à|a|vers|jusqu'à|,)\\s+)*";
  const IMPORTANT = re("important\\w*|exam\\w*|partiels?|contrôle|ds|tp|td|rendu|rendre|dossier|cv|candidature|entretien|stage|alternance|facture|loyer|impôts?|payer|médecin|dentiste|ordonnance|inscription|convocation|assurance|banque|caf|crous");
  const URGENT = re("urgent\\w*|vite|asap|au plus vite|rapidement|dès que possible");
  const plat = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const p2 = n => String(n).padStart(2,'0');
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;

  /* Abréviations et fautes courantes, remises en français. */
  const MOTS = { ajd:"aujourd'hui", auj:"aujourd'hui", aujourdhui:"aujourd'hui", dmn:'demain', demin:'demain', aprem:'après-midi', aprèm:'après-midi', 'apres-midi':'après-midi', apres:'après', pr:'pour', qqch:'quelque chose', qqn:"quelqu'un", bcp:'beaucoup', tjrs:'toujours', rdv:'rendez-vous', rdvs:'rendez-vous', weekend:'week-end',
    societe:'société', medecin:'médecin', reunion:'réunion', reviser:'réviser', revision:'révision', revisions:'révisions', telephone:'téléphone', telephoner:'téléphoner', recuperer:'récupérer', preparer:'préparer', repondre:'répondre', reserver:'réserver', ecrire:'écrire', etudier:'étudier', diner:'dîner', dejeuner:'déjeuner', gouter:'goûter', cinema:'cinéma', bibliotheque:'bibliothèque', pharmacie:'pharmacie', ecole:'école', fete:'fête', soiree:'soirée', matinee:'matinée', journee:'journée', enchaine:'enchaîne', controle:'contrôle', reseau:'réseau', reseaux:'réseaux', securite:'sécurité', cybersecurite:'cybersécurité', numero:'numéro', declaration:'déclaration', impots:'impôts', velo:'vélo', methode:'méthode', memoire:'mémoire', presentation:'présentation', entrainement:'entraînement', fevrier:'février', aout:'août', decembre:'décembre', etre:'être', meme:'même', tres:'très', deja:'déjà' };
  const corrige = s => s.replace(/[\p{L}]+(?:-[\p{L}]+)*/gu, m => { const c = MOTS[m.toLowerCase()]; return !c || (m.length > 1 && m === m.toUpperCase() && m.length > 4) ? m : m[0] === m[0].toUpperCase() ? c[0].toUpperCase()+c.slice(1) : c; });

  /* « je prends » → « prendre » : formes irrégulières, puis règle générale en -e → -er. */
  const VERBES = {};
  for (const l of ['aller vais va aille','faire fais fait fasse','voir vois voit voie','prendre prends prend prenne','rendre rends rend rende','finir finis finit finisse','partir pars part parte','sortir sors sort sorte','venir viens vient vienne','revenir reviens revient revienne','lire lis lit lise','écrire écris écrit écrive','mettre mets met mette','recevoir reçois reçoit reçoive','courir cours court coure','choisir choisis choisit choisisse','répondre réponds répond réponde','descendre descends descend descende','attendre attends attend attende','dormir dors dort dorme','boire bois boit boive','suivre suis suive','appeler appelle','rappeler rappelle','acheter achète','envoyer envoie','payer paie paye','essayer essaie essaye','nettoyer nettoie','jeter jette','amener amène','emmener emmène','ramener ramène','lever lève','récupérer récupère','préparer prépare','réserver réserve','réviser révise','terminer termine','compléter complète','gérer gère','apprendre apprends apprend apprenne','remettre remets remet remette','conduire conduis conduit conduise','inscrire inscris inscrit inscrive'])
    { const [inf,...f] = l.split(' '); f.forEach(x => { if (x !== 'suis') VERBES[x] = inf; }); }
  const infinitif = v => VERBES[v.toLowerCase()] ?? (/^\p{L}{2,}e$/u.test(v) && !/^(?:une|le|que|comme|autre|même|être)$/iu.test(v) ? v.toLowerCase()+'r' : null);
  const PRON = "(?:me |m'|se |s'|y |lui |leur |la |le |les |l')?";
  const INF = PRON+"\\p{L}{2,}(?:er|ir|re|oir)";
  const SUJET = "(?:je |j'|on |nous )";
  const LIEN = "et puis|et|puis|ensuite|enfin|après(?=\\s*,|\\s+(?:ça|je|j'|on|il faut))(?:\\s+ça)?|du coup|donc|alors|sinon|aussi|bref|bon|ok|euh";

  function reecrit(t) {
    const net = s => s.replace(/\s+/g,' ').replace(/^[\s,.:;\-–•*!?]+|[\s,.:;\-–!?]+$/g,'');
    const sans = r => { let av; do { av = t; t = net(t.replace(r,' ')); } while (t !== av); };
    t = net(t); sans(debut(LIEN));
    t = net(t.replace(re("(?<!(?:le|du|ce|un|quel|de)\\s)genre|en gros|normalement|tranquille(?:ment)?|(?:je|j'me) pense que|je crois(?: que)?|si possible|peut-être|éventuellement|histoire de",'giu'),' '));
    sans(debut(LIEN));
    t = net(t.replace(debut("(?:je |j'|on )?enchaîne(?:r)?(?: (?:avec|sur|par))?(?: pour)?"),' '));
    t = net(t.replace(re("(?:il )?faut(?! que)|(?:je |on )?(?:dois|doit)(?: aussi)?|penser à|pense à|(?:ne )?pas oublier(?: de| d')?"),' '));
    t = t.replace(/^(?:il )?faut (?:absolument |vraiment |aussi )?que (?=je |j'|on )/iu,'');
    t = t.replace(new RegExp("^"+SUJET+"(?:vais|va|allons|veux|veut|voudrais|aimerais(?: bien)?|compte|peux|devrais|devrait|pense|prévois de|ai prévu de|dois)\\s+(?:aussi |bien |encore |juste )?(?="+INF+Z+")",'iu'),'');
    t = t.replace(/^j'ai\s+(?:(?:un|une|des|du)\s+)?(?=(?:mon |ma |mes |le |la |l'|rendez-vous|cours|exam|partiel|contrôle|DS|TP|TD|entretien|réunion|sport|entraînement|match|dîner|déjeuner|anniversaire|soirée|dossier|devoir|projet))/iu,'');
    t = t.replace(/^on se (?:voit|retrouve|rejoint)(?: avec)?\s+/iu,'Voir ');
    t = t.replace(new RegExp("^"+SUJET+"("+PRON+")(\\p{L}+)"+Z,'iu'), (m,p,v) => { const i = infinitif(v); return i ? (p ?? '')+i : m; });
    /* « aller chez X pour la soirée jeux » → « soirée jeux chez X » */
    t = t.replace(/^aller ((?:chez|à|au|aux|en|dans) .+?) pour (?:(?:la|le|les|un|une|son|sa|ses|mon|ma|mes)\s|l')(?!(?:voir|faire|prendre|récupérer|rendre|aider|chercher|donner)(?!\p{L}))(.+)$/iu,'$2 $1');
    t = net(t).replace(/\s+(?:pour|avant|à|le|vers|de|du|et|en|dans|c'est|entre)$/iu,'').trim();
    t = t.replace(re('cv|tp|td|ds|bts|sql|vpn|soc','giu'), m => m.toUpperCase());
    return t && t[0].toUpperCase()+t.slice(1);
  }

  function lireLigne(brut, maintenant) {
    let t = ' '+corrige(brut)+' ', date = null, heure = null, doute = null, moment = null, fin = null;
    const suite = debut(LIEN+"|(?:je |j'|on )?enchaîne\\w*").test(t.trim());
    const dans = n => { const d = new Date(maintenant); d.setHours(12,0,0,0); d.setDate(d.getDate()+n); return d; };
    const prend = (motif, action) => { const m = t.match(re(PREP+motif)); if (m && action(m) !== false) t = t.replace(m[0],' '); };
    const jourMois = (j,m,an) => {
      let y = an ? (+an < 100 ? 2000+ +an : +an) : maintenant.getFullYear(), d = new Date(y,m,j,12);
      if (d.getMonth() !== m || d.getDate() !== j) return false;
      if (!an && iso(d) < iso(maintenant)) d = new Date(y+1,m,j,12);
      date = iso(d);
    };
    const M = "(?:\\s+(matin|midi(?: et demie?)?|après-midi|soir))?", quand = x => { if (x) moment = x.toLowerCase(); };
    prend("(\\d{1,2})(?:er)?\\s+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?:\\s+(\\d{4}))?", m => jourMois(+m[1], MOIS.indexOf(plat(m[2])), m[3]));
    if (!date) prend("(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?", m => jourMois(+m[1], +m[2]-1, m[3]));
    if (!date) prend("après[- ]demain"+M, m => { date = iso(dans(2)); quand(m[1]); });
    if (!date) prend("demain"+M, m => { date = iso(dans(1)); quand(m[1]); });
    if (!date) prend("aujourd'?hui|(?:ce|cet) (soir|matin|midi|après-midi)", m => { date = iso(dans(0)); quand(m[1]); });
    if (!date) prend("dans (\\d{1,2}) jours?", m => { date = iso(dans(+m[1])); });
    if (!date) prend("("+JOURS.join('|')+")(\\s+prochain)?"+M, m => {
      let n = (JOURS.indexOf(m[1].toLowerCase())-maintenant.getDay()+7)%7;
      if (!n) { n = 7; doute = "Aujourd'hui, ou la semaine prochaine ?"; }
      date = iso(dans(n)); quand(m[3]);
    });
    if (!date && re("semaine prochaine|bientôt|ce week-?end|fin du mois|mois prochain").test(t)) doute = 'Quel jour exactement ?';
    prend("(?:dans|en|pendant) (?:la |l'|fin de |début de |fin d'|début d')*(soirée|matinée|après-midi|journée)", m => { if (!/^journée/i.test(m[1])) quand(/^soir/i.test(m[1]) ? 'soir' : /^mat/i.test(m[1]) ? 'matin' : 'après-midi'); });

    /* « 14h » est une heure, « réviser 2h » ou « pendant 1h30 » une durée, « 18-19h » une fourchette. */
    const pose = (h,mn) => { let v = +h; if (moment === 'soir' && v > 0 && v < 12 || moment === 'après-midi' && v > 0 && v < 8) v += 12; return p2(v)+':'+(mn ?? '00'); };
    const H = "([01]?\\d|2[0-3])", MN = "([0-5]\\d)?";
    prend("(?:du|de l'|le) ?(soir|matin|après-midi)(?= *$|\\s*[,.])|(?<=\\dh?\\s)(?:du |de l')(soir|matin|après-midi)", m => quand(m[1] ?? m[2]));
    const f = t.match(re(`(?:(entre|de|vers|genre)\\s+)?${H}\\s?h?${MN}\\s*(-|–|à|et|ou)\\s*${H}\\s?h\\s?${MN}`));
    if (f && (/[-–]/.test(f[4]) || f[4] === 'ou' || f[1] === 'entre' && f[4] === 'et' || f[1] === 'de' && f[4] === 'à')) {
      heure = pose(f[2],f[3]); const h2 = pose(f[5],f[6]);
      if (f[1] === 'de') fin = h2; else doute ??= `Entre ${heure} et ${h2} : j'ai mis ${heure}.`;
      t = t.replace(f[0],' ');
    }
    if (!heure) {
      const h = t.match(re(`((?:à|a|vers|avant|dès|pour|genre)\\s+)?${H}\\s?(?:h|:)\\s?${MN}(\\s+et demie?)?`)), duree = h && re("pendant\\s+"+h[0].trim()).test(t);
      if (h && !duree && (h[1] || +h[2] >= 7)) { heure = pose(h[2], h[4] ? '30' : h[3]); t = t.replace(h[0],' '); }
      else prend("(midi|minuit)(\\s+et demie?)?", m => { heure = (m[1].toLowerCase() === 'midi' ? '12:' : '00:')+(m[2] ? '30' : '00'); });
    }
    if (!heure && moment?.startsWith('midi')) heure = moment === 'midi' ? '12:00' : '12:30';
    if (!heure && moment) doute ??= { soir:'Le soir', matin:'Le matin', 'après-midi':"L'après-midi" }[moment]+' : à quelle heure ?';
    if (re("peut-être|éventuellement|si possible").test(t)) doute ??= 'À confirmer ?';

    const important = IMPORTANT.test(t), urgent = URGENT.test(t);
    t = t.replace(re("(?:c'est\\s+)?(?:très\\s+|super\\s+)?(?:urgent|important)e?(?:\\s+et\\s+(?:urgent|important)e?)?|asap|au plus vite"),' ');
    let titre = reecrit(t);
    if (titre && fin) titre += ` (jusqu'à ${fin.replace(/^0/,'')})`;
    const note = !!titre && !date && !heure && /^(?:je suis|j'en ai|c'était|c'est|trop)\s/iu.test(titre);
    return { titre, date, heure, important, urgent, doute:note ? 'On dirait une simple note.' : doute, note, suite, moment };
  }

  /* Ligne déjà propre, préparée par Claude : « 2027-01-04 14:00 | Titre | important ». Reprise telle quelle. */
  const PROPRE = /^\s*(?:[-*•]\s*)?(?:(\d{4})-(\d\d)-(\d\d)(?:\s+([01]\d|2[0-3]):([0-5]\d))?|sans date)\s*\|\s*([^|]+?)\s*(?:\|([^|]*))?$/i;
  function lirePropre(l) {
    const m = l.match(PROPRE); if (!m) return null;
    const d = m[1] && new Date(+m[1],+m[2]-1,+m[3],12); if (d && (d.getMonth() !== +m[2]-1 || d.getDate() !== +m[3])) return null;
    return { titre:m[6], date:d ? iso(d) : null, heure:m[4] ? m[4]+':'+m[5] : null, important:/important/i.test(m[7] ?? ''), urgent:/urgent/i.test(m[7] ?? ''), doute:null, note:false };
  }

  function lireBrouillon(texte, maintenant = new Date()) {
    const taches = []; let vrac = [];
    const vide = () => { if (vrac.length) taches.push(...lireVrac(vrac.join('\n'), maintenant)); vrac = []; };
    for (const l of texte.split('\n')) {
      if (/^\s*```/.test(l)) continue;
      const p = lirePropre(l); if (p) { vide(); taches.push(p); } else vrac.push(l);
    }
    vide(); return { taches };
  }

  function lireVrac(texte, maintenant) {
    const VERBE = "aussi|il faut|je|j'|on|penser|appeler|rappeler|payer|envoyer|acheter|réviser|rendre|faire|aller|passer|prendre|voir|préparer|finir";
    const morceaux = texte.replace(/[’`]/g,"'").replace(/[ \t\u00a0]+/g,' ')
      .split(new RegExp(`\\n|;|•|,\\s+(?!(?:pour|avec|chez|car|parce|sans|mais|qui|où|dont)${Z})|[.!?]\\s+|\\s+(?=(?:et |et puis )?(?:puis|ensuite|après(?=\\s+(?:ça|je|j'|on|il faut)))${Z})|\\s+(?=et\\s+(?:${VERBE})(?!\\p{L}))`,'iu'));
    /* « Demain je vais… puis… » : le jour reste valable pour la suite. « Demain : » seul vaut pour toute la liste. */
    let jour = null, entete = false; const taches = [];
    for (const l of morceaux) {
      if (!l.trim()) { entete = false; continue; }
      const x = lireLigne(l.trim(), maintenant), ici = iso(maintenant);
      if (!x.titre) { if (x.date) { jour = x.date; entete = true; } continue; }
      if (x.date) { jour = x.date; entete = false; }
      else if (jour && (entete || x.suite || x.heure || x.moment) && !x.note) {
        x.date = jour; if (!entete && jour !== ici && (!x.suite || !x.heure && /^\s*et\s+(?!puis|après|ensuite)/i.test(l))) x.doute ??= "Même jour que la ligne d'avant ?";
      } else if (x.heure || x.moment) x.date = ici;
      const { suite, moment, ...tache } = x; taches.push(tache);
    }
    return taches;
  }
  globalThis.lireBrouillon = lireBrouillon;
})();
