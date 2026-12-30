/* Transforme des notes en vrac en tâches, sur le téléphone, sans IA ni serveur.
   Utilisable dans le navigateur (window.lireBrouillon) et dans Node pour les tests. */
(() => {
  const JOURS = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  const MOIS = ['janvier','fevrier','mars','avril','mai','juin','juillet','aout','septembre','octobre','novembre','decembre'];
  const A = '(?<![\\p{L}\\d])', Z = '(?![\\p{L}\\d])';           // limites de mot qui comprennent les accents
  const re = s => new RegExp(A+'(?:'+s+')'+Z, 'iu');
  const PREP = "(?:(?:pour|avant|d'ici|dès|le|ce|de|du|à|a|vers|jusqu'à|,)\\s+)*";
  const IMPORTANT = re("important\\w*|exam\\w*|partiels?|contrôle|ds|tp|td|rendu|rendre|dossier|cv|candidature|entretien|stage|alternance|facture|loyer|impôts?|payer|médecin|dentiste|ordonnance|inscription|convocation|assurance|banque|caf|crous");
  const URGENT = re("urgent\\w*|vite|asap|au plus vite|rapidement|dès que possible");
  const plat = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const p2 = n => String(n).padStart(2,'0');
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;

  function lireLigne(brut, maintenant) {
    let t = ' '+brut.replace(/[’`]/g,"'").replace(/\s+/g,' ')+' ', date = null, heure = null, doute = null;
    const dans = n => { const d = new Date(maintenant); d.setHours(12,0,0,0); d.setDate(d.getDate()+n); return d; };
    const prend = (motif, action) => { const m = t.match(re(PREP+motif)); if (m && action(m) !== false) t = t.replace(m[0],' '); };
    const jourMois = (j,m,an) => {
      let y = an ? (+an < 100 ? 2000+ +an : +an) : maintenant.getFullYear(), d = new Date(y,m,j,12);
      if (d.getMonth() !== m || d.getDate() !== j) return false;
      if (!an && iso(d) < iso(maintenant)) d = new Date(y+1,m,j,12);
      date = iso(d);
    };
    prend("(\\d{1,2})(?:er)?\\s+(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)(?:\\s+(\\d{4}))?", m => jourMois(+m[1], MOIS.indexOf(plat(m[2])), m[3]));
    if (!date) prend("(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?", m => jourMois(+m[1], +m[2]-1, m[3]));
    if (!date) prend("après[- ]demain|apres[- ]demain", () => { date = iso(dans(2)); });
    if (!date) prend("demain", () => { date = iso(dans(1)); });
    if (!date) prend("aujourd'?hui|ce soir|ce matin|cet après-midi|cet aprem", () => { date = iso(dans(0)); });
    if (!date) prend("dans (\\d{1,2}) jours?", m => { date = iso(dans(+m[1])); });
    if (!date) prend("("+JOURS.join('|')+")(\\s+prochain)?", m => {
      let n = (JOURS.indexOf(m[1].toLowerCase())-maintenant.getDay()+7)%7;
      if (!n) { n = 7; doute = "Aujourd'hui, ou la semaine prochaine ?"; }
      date = iso(dans(n));
    });
    if (!date && re("semaine prochaine|bientôt|ce week-?end|fin du mois|mois prochain").test(t)) doute = 'Quel jour exactement ?';

    /* « 14h » est une heure, « réviser 2h » ou « pendant 1h30 » une durée. */
    const h = t.match(re("((?:à|a|vers|avant|dès|pour)\\s+)?([01]?\\d|2[0-3])\\s?(?:h|:)\\s?([0-5]\\d)?")), duree = h && re("pendant\\s+"+h[0].trim()).test(t);
    if (h && !duree && (h[1] || +h[2] >= 7)) { heure = p2(h[2])+':'+(h[3] ?? '00'); t = t.replace(h[0],' '); }
    else prend("(midi|minuit)", m => { heure = m[1].toLowerCase() === 'midi' ? '12:00' : '00:00'; });

    const important = IMPORTANT.test(t), urgent = URGENT.test(t);
    t = t.replace(re("(?:c'est\\s+)?(?:très\\s+|super\\s+)?(?:urgent|important)e?(?:\\s+et\\s+(?:urgent|important)e?)?|asap|au plus vite"),' ')
      .replace(re("(?:il )?faut(?! que)|je dois|penser à|pense à|(?:ne )?pas oublier(?: de)?"),' ')
      .replace(/[!]+/g,' ').replace(/\s+/g,' ').replace(/^[\s,.:;\-–•*]+|[\s,.:;\-–]+$/g,'')
      .replace(/\s+(?:pour|avant|à|le|vers|de|du|et|c'est)$/i,'').trim();
    if (!t) return null;
    if (heure && !date) date = iso(dans(0));
    t = t.replace(re('cv|tp|td|ds|bts|sql|vpn|soc'), m => m.toUpperCase());
    return { titre:t[0].toUpperCase()+t.slice(1), date, heure, important, urgent, doute };
  }

  function lireBrouillon(texte, maintenant = new Date()) {
    const lignes = texte.split(/\n|;|•|,\s+|\.\s+|\s+puis\s+|\s+et\s+(?=(?:aussi|il faut|je dois|penser|appeler|rappeler|payer|envoyer|acheter|réviser|rendre|faire)(?!\p{L}))/iu);
    return { taches:lignes.map(l => l.trim() && lireLigne(l.trim(), maintenant)).filter(Boolean), infos:[] };
  }
  globalThis.lireBrouillon = lireBrouillon;
})();
