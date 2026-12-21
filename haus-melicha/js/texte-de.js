/* Deutsche Texte, die das Skript in die Seite schreibt */
window.T = {
  loc: 'de-AT', dez: ',', tsd: '.',
  luftlinie: 'km Luftlinie vom Haus', gipfel: {},
  richtung: ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'],
  blick: 'Blick nach', uhr: ' Uhr', ab: 'ab', bis: 'bis', foto: 'Foto', anfragen: 'Anfragen', minuten: 'Minuten',
  proHaus: 'pro Nacht fürs ganze Haus', proPerson: 'pro Person und Nacht', jeSaison: 'je nach Saison', mitFruehstueck: 'mit Frühstück',
  fenster: { ost: 'Morgens im Osten', sued: 'Richtung Süden: die Karawanken mit dem Kahlkogel' },
  berechnet: { s: 'berechnet für Juni', w: 'berechnet für Dezember' },
  reinigung: 'Endreinigung', fruehstueck: 'Frühstück', tage: 'Tage', personen: 'Personen', naechte: 'Nächte', inklusive: 'inklusive',
  datumFalsch: 'Die Abreise muss nach der Anreise liegen.',
  waehlen: 'Wählen Sie An- und Abreise, dann rechnen wir den Aufenthalt aus.',
  aufAnfrage: 'Auf Anfrage',
  kurz: 'Unsere Preise gelten ab # Nächten. Für kürzere Aufenthalte schreiben wir Ihnen ein eigenes Angebot.',
  jeSaisonSatz: 'Je nach Vor- oder Hauptsaison.', endpreis: 'Den endgültigen Preis bestätigen wir Ihnen persönlich.',
  offen: 'noch offen', anrede: 'Liebe Familie Melicha,', anfrageSatz: 'wir möchten gerne bei Ihnen Urlaub machen und fragen an:',
  unterkunft: 'Unterkunft', zeitraum: 'Zeitraum', ja: 'ja', nein: 'nein', gruss: 'Liebe Grüße', betreff: 'Anfrage',
  zimmer: {
    balkon: ['Balkonzimmer', 'Eigener Balkon nach Süden, kleine Sitzecke, Bad mit Dusche und WC. Ein Zusatzbett ist möglich.'],
    ruperti: ['Rupertibergzimmer', 'Das Zimmer für Frühaufsteher: Es schaut nach Osten, dort geht die Sonne auf. Mit großem Badezimmer. Ein Zusatzbett ist möglich.'],
    kahlkogel: ['Kahlkogelzimmer', 'Benannt nach dem Berg, der genau im Süden vor dem Fenster steht. Bad mit Dusche und WC. Ein Zusatzbett ist möglich.'],
    bauernstil: ['Bauernstilzimmer', 'Mit bemaltem Bauernkasten. Die Dusche ist im Zimmer, das WC gegenüber am Gang. Es gehört nur zu diesem Zimmer.']
  },
  bilder: {'pool-1': 'Abkühlen nach der Tour', 'terrasse': 'Frühstück im Wintergarten', 'garten': 'Haus und Garten', 'blumen-2': 'Blumen rund ums Haus', 'pool-2': 'Liegewiese und Pool', 'haus-weit': 'Das Haus von oben', 'gastgeber': 'Gertrud und Hans', 'balkon-1': 'Balkonzimmer', 'bauernstil-1': 'Bauernstilzimmer'},
  modell: 'Haus Melicha als drehbares 3D-Modell', oeffnen: 'Bild vergrößern',
  orte: [
    ['Balkon', 'Blumen und Balkon', 'Hans pflegt die Blumen am ganzen Haus. Vom Balkon aus sieht man abends die Sonne untergehen.'],
    ['Wintergarten', 'Verglaste Terrasse', 'Ein langer Tisch, viel Licht und der Garten gleich hinter der Glastür.'],
    ['Pool', 'Pool', 'Zum Abkühlen nach der Wanderung. Nach Absprache können Sie ihn gegen eine freiwillige Spende benützen.'],
    ['Garten', 'Garten und Liegewiese', 'Platz zum Liegen, Lesen und Nichtstun.']],
  ziele: {
    s: [
      ['l', 'Faaker See', '15 min', 'Mit dem Auto', 'Türkises Wasser, im Hochsommer bis zu 25 Grad warm. Jedes Jahr findet hier auch die European Bike Week statt. Ihr Motorrad steht bei uns in einer versperrbaren Garage.'],
      ['r', 'Wörthersee', '15 min', 'Mit dem Auto', 'Baden, Schifffahren oder ein Eis an der Promenade.'],
      ['l', 'Mittagskogel', '2.145 m', 'Zu Fuß auf den Gipfel', 'Der bekannteste Berg der Gegend und bei unseren Gästen besonders beliebt. Hans hilft bei der Planung und sagt Ihnen, ob das Wetter passt.'],
      ['r', 'Radwege', '400 km', 'Gepflegtes Radwegnetz', 'Der Drauradweg ist nicht weit, dazu kommen Forst- und Almwege fürs Mountainbike. Wenn Sie die Kondition verlässt, holen wir Sie ab.'],
      ['l', 'Golf Faaker See', '15 min', 'Mit dem Auto', 'Der Platz Villach-Faaker See liegt 15 Autominuten entfernt, Velden-Köstenberg 20. Nach Bled in Slowenien ist es ein Tagesausflug.']],
    w: [
      ['r', 'Langlaufzentrum', 'St. Jakob', 'Ein paar Autominuten', 'Gespurte Loipen in allen Schwierigkeitsgraden, gleich nebenan in St. Jakob im Rosental.'],
      ['l', 'Gerlitzen', 'Ski', 'Das nächste große Skigebiet', 'Viel Platz und Abfahrten für jedes Können. Wer noch nie auf Skiern stand, fängt besser auf der Baumgartnerhöhe an.'],
      ['l', 'Nassfeld', '110 km', 'Pisten in allen Schwierigkeitsgraden', 'Weiter weg, dafür eines der schneesichersten Skigebiete.'],
      ['r', 'Rodelbahn', 'ums Eck', 'Naturrodelbahn', 'Ein Bauer aus der Nachbarschaft bringt Sie hinauf. Wenn Sie keine Rodel haben, besorgen wir eine.'],
      ['l', 'Schneeschuhe', 'Karawanken', 'Ab in den Wald', 'Durch den verschneiten Wald und über sanfte Gipfel. Auf Wunsch organisieren wir eine geführte Tour.']]
  }
};
