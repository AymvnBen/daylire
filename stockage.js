/* Petite base IndexedDB : une fiche par tâche ou par note, gardée sur l'appareil. */
const attendre = r => new Promise((ok,non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });

export async function ouvrirStockage() {
  const demande = indexedDB.open('daylire', 1);
  demande.onupgradeneeded = () => demande.result.createObjectStore('fiches');
  const base = await attendre(demande);
  navigator.storage?.persist?.().catch(() => {});
  const ecrire = action => new Promise((ok,non) => {
    const t = base.transaction('fiches','readwrite'); action(t.objectStore('fiches'));
    t.oncomplete = ok; t.onerror = t.onabort = () => non(t.error);
  });
  return {
    async tout() {
      const s = base.transaction('fiches').objectStore('fiches');
      const [cles,valeurs] = await Promise.all([attendre(s.getAllKeys()), attendre(s.getAll())]);
      return new Map(cles.map((c,i) => [c,valeurs[i]]));
    },
    doc: cle => ({ set:v => ecrire(s => s.put(v,cle)), delete:() => ecrire(s => s.delete(cle)) })
  };
}
