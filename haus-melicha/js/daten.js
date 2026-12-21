/* HIER ÄNDERN: Preise und Kontakt. Gilt für die ganze Seite.
   Preise pro Person und Nacht: [Vorsaison, Hauptsaison]. Stand: alte Homepage melicha.at */
window.HAUS = {
  mail: 'office@melicha.at',
  whatsapp: '436764368194',   // leer lassen ('') = kein WhatsApp-Knopf
  mindestNaechte: 4,
  zimmer: [
    { id: 'balkon', preis: [30, 31], max: 2, blick: 'sued',
      fotos: ['balkon-1', 'balkon-2', 'balkon-3'] },
    { id: 'ruperti', preis: [28, 29], max: 2, blick: 'ost',
      fotos: ['ruperti-1', 'ruperti-2', 'ruperti-3'] },
    { id: 'kahlkogel', preis: [28, 29], max: 2, blick: 'sued',
      fotos: ['kahlkogel-1', 'kahlkogel-2'] },
    { id: 'bauernstil', preis: [26, 27], max: 2, blick: 'sued',
      fotos: ['bauernstil-1'] },
    { id: 'huabn', pauschal: 65, reinigung: 30, fruehstueck: 7, max: 6, blick: null,
      fotos: ['huabn-1', 'huabn-2'] }
  ]
};
