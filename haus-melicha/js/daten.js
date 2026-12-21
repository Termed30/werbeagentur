/* HIER ÄNDERN: Preise und Kontakt. Gilt für die ganze Seite.
   Preise pro Person und Nacht: [Vorsaison, Hauptsaison]. Stand: alte Homepage melicha.at */
window.HAUS = {
  mail: 'office@melicha.at',
  mindestNaechte: 4,
  zimmer: [
    { id: 'balkon', name: 'Balkonzimmer', preis: [30, 31], max: 2, blick: 'sued',
      text: 'Eigener Balkon nach Süden, kleine Sitzecke, Bad mit Dusche und WC. Ein Zusatzbett ist möglich.',
      fotos: ['balkon-1', 'balkon-2', 'balkon-3'] },
    { id: 'ruperti', name: 'Rupertibergzimmer', preis: [28, 29], max: 2, blick: 'ost',
      text: 'Das Zimmer für Frühaufsteher: Es schaut nach Osten, dort geht die Sonne auf. Mit großem Badezimmer. Ein Zusatzbett ist möglich.',
      fotos: ['ruperti-1', 'ruperti-2', 'ruperti-3'] },
    { id: 'kahlkogel', name: 'Kahlkogelzimmer', preis: [28, 29], max: 2, blick: 'sued',
      text: 'Benannt nach dem Berg, der genau im Süden vor dem Fenster steht. Bad mit Dusche und WC. Ein Zusatzbett ist möglich.',
      fotos: ['kahlkogel-1', 'kahlkogel-2'] },
    { id: 'bauernstil', name: 'Bauernstilzimmer', preis: [26, 27], max: 2, blick: 'sued',
      text: 'Mit bemaltem Bauernkasten. Die Dusche ist im Zimmer, das WC gegenüber am Gang. Es gehört nur zu diesem Zimmer.',
      fotos: ['bauernstil-1'] },
    { id: 'huabn', name: 'Ferienhaus Alte Huabn', pauschal: 65, reinigung: 30, fruehstueck: 7, max: 6, blick: null,
      text: '60 m² für bis zu vier Erwachsene und zwei Kinder: zwei Schlafräume, Wohnküche mit Geschirrspüler, Bad und eine überdachte Terrasse. Frühstück gibt es auf Wunsch.',
      fotos: ['huabn-1', 'huabn-2'] }
  ]
};
