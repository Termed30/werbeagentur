(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const H = window.HAUS, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const zahl = n => String(n).replace(/\B(?=(\d{3})+$)/g, '.'), eur = n => zahl(n) + ' €';

  /* Kopfzeile */
  const top = $('#top'), menu = $('#menu');
  const setMenu = o => { top.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); };
  menu.onclick = () => setMenu(!top.classList.contains('open'));
  $$('#nav a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  /* Panorama */
  const GIPFEL = [ // Name, Richtung in Grad, Winkel über dem Horizont, Höhe, Luftlinie in km. Nur Gipfel, die vom Haus aus sichtbar sind
    ['Mittagskogel', 245.5, 10.77, 2145, 8.2], ['Kahlkogel', 176.2, 13.57, 1834, 5.2], ['Frauenkogel', 217.6, 10.45, 1891, 7.1],
    ['Ferlacher Horn', 105.7, 3.35, 1840, 21], ['Matschacher Gupf', 128.7, 7.34, 1691, 8.6], ['Rosenkogel', 207.8, 9.53, 1776, 7.1]];
  const TAG = { s: [5.9, 21.9], w: [7.9, 17.5] };
  const stage = $('#stage'), hero = $('#start'), slider = $('#slider'), peaks = $('#peaks');
  const chs = $$('.ch');
  const mon = new Date().getMonth();
  let season = (mon >= 10 || mon <= 2) ? 'w' : 's', winter = season === 'w' ? 1 : 0, pano = null, cur = 0, look = 0, queued = false, chNow = -1, chW = 0, chBox = [0, 0];

  const peakEls = GIPFEL.map(g => {
    const b = document.createElement('button'); b.className = 'peak'; b.type = 'button';
    b.innerHTML = `<em>${String(g[4]).replace('.', ',')} km Luftlinie vom Haus</em><b>${g[0]}<small>${zahl(g[3])} m</small></b>`;
    b.onclick = () => { const o = b.classList.contains('open'); peakEls.forEach(p => p.classList.remove('open')); b.classList.toggle('open', !o); };
    peaks.append(b); return b;
  });

  const range = () => hero.offsetHeight - innerHeight;
  const progress = () => clamp((scrollY - hero.offsetTop) / range(), 0, 1);
  const himmel = a => ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][Math.round(a / 45) % 8];

  function geom() {
    const w = stage.clientWidth, h = stage.clientHeight, mob = w < 700;
    const fov = clamp(w / 19, 40, 86), ppd = w / fov;
    return { w, h, ppd, fov, ve: mob ? 1.7 : 1.3, hor: mob ? .29 : .235 };
  }
  function frame() {
    queued = false;
    const target = progress(), tw = season === 'w' ? 1 : 0;
    cur += (target - cur) * (calm ? 1 : .16); winter += (tw - winter) * (calm ? 1 : .09);
    if (Math.abs(target - cur) < .0004) cur = target; if (Math.abs(tw - winter) < .004) winter = tw;
    const g = geom(), T = TAG[season], t = T[0] + (T[1] - T[0]) * cur;
    const min = Pano.A0 + g.fov / 2, max = Pano.A1 - g.fov / 2;
    const base = min + (max - min) * clamp(.02 + cur * 1.02, 0, 1), yaw = clamp(base + look, min, max);
    look = yaw - base;
    const s = Pano.sun(t, season === 's');
    if (pano && scrollY < hero.offsetHeight) pano.draw({ yaw, ppd: g.ppd, ve: g.ve, hor: g.hor, sAz: s.az, sAlt: s.alt, winter, clock: t });
    const sm = g.w < 700, c = cur < .16 ? 0 : cur < .40 ? 1 : cur < .72 ? 2 : 3;
    if (c !== chNow || g.w !== chW) { chNow = c; chW = g.w; const o = chs[c]; chBox = [0, 0]; [...o.children].forEach(k => { const e = k.offsetLeft + k.offsetWidth; chBox[0] = Math.max(chBox[0], e); chBox[1] = Math.max(chBox[1], k.offsetTop + k.offsetHeight); }); chBox[0] += $('#chapters').offsetLeft; chBox[1] += $('#chapters').offsetTop; }
    peakEls.forEach((el, i) => {
      const x = g.w / 2 + (GIPFEL[i][1] - yaw) * g.ppd, y = g.h * (1 - g.hor) - GIPFEL[i][2] * g.ve * g.ppd;
      const frei = x - 80 > chBox[0] || y - 60 > chBox[1];
      const vis = pano && frei && x > 40 && x < g.w - 40 && !(sm && i > 4);
      el.style.visibility = vis ? 'visible' : 'hidden';
      el.style.transform = `translate(${x.toFixed(1)}px,${(y - 4).toFixed(1)}px) translate(-50%,-100%)`;
    });
    const m = Math.round(t * 60 / 5) * 5;
    $('#clock').textContent = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    $('#dir').textContent = 'Blick nach ' + himmel(yaw);
    if (document.activeElement !== slider || !dragging) slider.value = Math.round(cur * 1000);
    slider.setAttribute('aria-valuetext', $('#clock').textContent + ' Uhr');
    chs.forEach((e, i) => e.classList.toggle('on', i === c));
    if (cur !== target || winter !== tw) kick();
  }
  const kick = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };

  let dragging = false;
  slider.addEventListener('pointerdown', () => dragging = true); addEventListener('pointerup', () => dragging = false);
  slider.addEventListener('input', () => { scrollTo({ top: hero.offsetTop + range() * slider.value / 1000, behavior: 'instant' }); kick(); });

  let px = null;
  stage.addEventListener('pointerdown', e => { if (e.target.closest('.dock,a,button')) return; px = e.clientX; stage.classList.add('drag'); stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => { if (px === null) return; look -= (e.clientX - px) / geom().ppd; px = e.clientX; kick(); });
  const end = () => { px = null; stage.classList.remove('drag'); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);

  addEventListener('scroll', () => { top.classList.toggle('solid', scrollY > hero.offsetHeight - 180); kick(); }, { passive: true });
  addEventListener('resize', kick);

  Pano.create($('#pano')).then(p => { pano = p; if (p) { cur = progress(); frame(); stage.classList.add('ready'); } }).catch(() => {});

  /* Zimmer */
  const list = $('#roomlist'), room = $('#room');
  const ab = z => z.pauschal ? `ab ${eur(z.pauschal)}` : `ab ${eur(z.preis[0])}`;
  H.zimmer.forEach((z, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.id = 'tab-' + z.id;
    b.innerHTML = `<span>${z.name}</span><span>${ab(z)}</span>`;
    b.onclick = () => showRoom(i);
    b.onkeydown = e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const n = (i + d + H.zimmer.length) % H.zimmer.length; showRoom(n); list.children[n].focus(); } };
    list.append(b);
  });
  let roomNow = 0;
  function showRoom(i) {
    roomNow = i; const z = H.zimmer[i];
    [...list.children].forEach((b, k) => { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; });
    room.setAttribute('aria-labelledby', 'tab-' + z.id);
    const jahr = season === 's' ? 'sommer' : 'winter';
    room.innerHTML = `<div class="shot"><img src="img/${z.fotos[0]}.jpg" width="800" height="533" alt="${z.name}"></div>
      ${z.fotos.length > 1 ? `<div class="thumbs">${z.fotos.map((f, k) => `<button type="button" aria-pressed="${!k}" aria-label="Foto ${k + 1} von ${z.name}"><img src="img/${f}.jpg" alt=""></button>`).join('')}</div>` : ''}
      <div class="roomtext"><div><h3>${z.name}</h3><p>${z.text}</p></div>
      <div class="price">${z.pauschal ? `<b>ab ${eur(z.pauschal)}</b>pro Nacht fürs ganze Haus` : `<b>${z.preis[0]} bis ${eur(z.preis[1])}</b>pro Person und Nacht, je nach Saison`}<br><a href="#anfrage">Anfragen</a></div></div>
      ${z.blick ? `<figure class="view"><img src="img/blick-${z.blick}-${jahr}.jpg" width="1360" height="400" loading="lazy" alt=""><figcaption>${z.blick === 'ost' ? 'Morgens im Osten' : 'Richtung Süden: die Karawanken mit dem Kahlkogel'}, berechnet für ${season === 's' ? 'Juni' : 'Dezember'}</figcaption></figure>` : ''}`;
    const big = $('.shot img', room);
    $$('.thumbs button', room).forEach((b, k, all) => b.onclick = () => { big.src = `img/${z.fotos[k]}.jpg`; all.forEach(x => x.setAttribute('aria-pressed', x === b)); });
    $('.price a', room).onclick = () => { fz.value = z.id; sync(); };
  }

  /* Haus und Garten */
  const SPOTS = [
    [36, 32, 'Balkon', 'blumen-2', 'Blumen und Balkon', 'Hans pflegt die Blumen am ganzen Haus. Vom Balkon aus sieht man abends die Sonne untergehen.'],
    [48.5, 55, 'Wintergarten', 'terrasse', 'Verglaste Terrasse', 'Ein langer Tisch, viel Licht und der Garten gleich hinter der Glastür.'],
    [63, 67, 'Pool', 'pool-2', 'Pool', 'Zum Abkühlen nach der Wanderung. Nach Absprache können Sie ihn gegen eine freiwillige Spende benützen.'],
    [41.5, 78, 'Spielplatz', 'spielplatz', 'Spielplatz', 'Rutsche, Schaukel und Kletterturm stehen direkt vor dem Haus.'],
    [19, 72, 'Garten', 'garten', 'Garten und Liegewiese', 'Platz zum Liegen, Lesen und Nichtstun.']];
  const spots = $('#spots'), info = $('#spotinfo');
  SPOTS.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'spot'; b.style.left = s[0] + '%'; b.style.top = s[1] + '%'; b.innerHTML = `<b>${s[2]}</b>`; b.onclick = () => showSpot(i); spots.append(b); });
  function showSpot(i) {
    [...spots.children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); const s = SPOTS[i];
    info.innerHTML = `<img src="img/${s[3]}.jpg" width="800" height="533" loading="lazy" alt="${s[4]}"><div><h3>${s[4]}</h3><p>${s[5]}</p></div>`;
  }

  /* Ausflüge: l = Schild zeigt nach links (Westen), r = nach rechts (Osten) */
  const ZIELE = {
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
  };
  const post = $('#post'), tinfo = $('#tripinfo');
  function showTrips() {
    post.innerHTML = '';
    ZIELE[season].forEach((z, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'arm ' + z[0]; b.style.setProperty('--from', z[0] === 'l' ? '24px' : '-24px'); b.style.animationDelay = i * 40 + 'ms'; b.innerHTML = `<span>${z[1]}</span><small>${z[2]}</small>`; b.onclick = () => showTrip(i); post.append(b); });
    showTrip(0);
  }
  function showTrip(i) { [...post.children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); const z = ZIELE[season][i]; tinfo.innerHTML = `<h3>${z[1]}</h3><p class="far">${z[3]}${/min$/.test(z[2]) ? ', ' + z[2].replace('min', 'Minuten') : ''}</p><p>${z[4]}</p>`; }

  /* Jahreszeit */
  function setSeason(s) {
    season = s; $$('[data-season]').forEach(b => b.setAttribute('aria-pressed', b.dataset.season === s));
    $$('[data-s]').forEach(e => e.textContent = e.dataset[s]);
    showTrips(); showRoom(roomNow); kick();
  }
  $$('[data-season]').forEach(b => b.onclick = () => setSeason(b.dataset.season));

  /* Anfrage */
  const fz = $('#f-zimmer'), an = $('#f-an'), abr = $('#f-ab'), po = $('#f-p'), ff = $('#f-f'), sum = $('#sum');
  let pers = 2;
  H.zimmer.forEach(z => fz.add(new Option(z.name, z.id)));
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const day = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d); };
  const schoen = s => day(s).toLocaleDateString('de-AT', { day: 'numeric', month: 'long', year: 'numeric' });
  an.min = iso(new Date());
  function rechne() {
    const z = H.zimmer.find(x => x.id === fz.value), n = an.value && abr.value ? Math.round((day(abr.value) - day(an.value)) / 864e5) : 0;
    const r = { z, n, zeilen: [], von: 0, bis: 0 };
    if (n < 1) return r;
    if (z.pauschal) {
      r.zeilen.push([`${n} Nächte zu ${eur(z.pauschal)}`, eur(n * z.pauschal)], ['Endreinigung', 'ab ' + eur(z.reinigung)]); r.von = n * z.pauschal + z.reinigung;
      if (ff.checked) { const f = n * pers * z.fruehstueck; r.zeilen.push([`Frühstück, ${pers} × ${n} Tage`, eur(f)]); r.von += f; }
    } else {
      r.von = n * pers * z.preis[0]; r.bis = n * pers * z.preis[1];
      r.zeilen.push([`${pers} ${pers > 1 ? 'Personen' : 'Person'}, ${n} Nächte`, `${z.preis[0]} bis ${eur(z.preis[1])}`], ['Frühstück', 'inklusive']);
    }
    return r;
  }
  function sync() {
    const z = H.zimmer.find(x => x.id === fz.value); pers = clamp(pers, 1, z.max); po.textContent = pers;
    $('[data-d="-1"]').disabled = pers <= 1; $('[data-d="1"]').disabled = pers >= z.max;
    $('#f-fbox').hidden = !z.pauschal;
    if (an.value) { const d = day(an.value); d.setDate(d.getDate() + 1); abr.min = iso(d); }
    const r = rechne();
    if (an.value && abr.value && r.n < 1) { sum.innerHTML = '<p class="note err">Die Abreise muss nach der Anreise liegen.</p>'; return; }
    if (!r.n) { sum.innerHTML = `<p class="total">${ab(z)}</p><p class="note">${z.pauschal ? 'pro Nacht fürs ganze Haus' : 'pro Person und Nacht, mit Frühstück'}. Wählen Sie An- und Abreise, dann rechnen wir den Aufenthalt aus.</p>`; return; }
    if (r.n < H.mindestNaechte) { sum.innerHTML = `<p class="total">Auf Anfrage</p><p class="note">Unsere Preise gelten ab ${H.mindestNaechte} Nächten. Für kürzere Aufenthalte schreiben wir Ihnen ein eigenes Angebot.</p>`; return; }
    sum.innerHTML = `<dl>${r.zeilen.map(l => `<div><dt>${l[0]}</dt><dd>${l[1]}</dd></div>`).join('')}</dl><p class="total">${r.bis ? `${zahl(r.von)} bis ${eur(r.bis)}` : 'ab ' + eur(r.von)}</p><p class="note">${r.bis ? 'Je nach Vor- oder Hauptsaison. ' : ''}Den endgültigen Preis bestätigen wir Ihnen per E-Mail.</p>`;
  }
  $$('.stepper button').forEach(b => b.onclick = () => { pers += +b.dataset.d; sync(); });
  [fz, an, abr, ff].forEach(e => e.addEventListener('change', sync));
  $('#form').addEventListener('submit', e => {
    e.preventDefault(); const r = rechne(), wann = r.n > 0 ? `${schoen(an.value)} bis ${schoen(abr.value)}` : 'noch offen';
    const text = ['Liebe Familie Melicha,', '', 'ich möchte unverbindlich anfragen:', '', `Unterkunft: ${r.z.name}`, `Zeitraum: ${wann}`, `Personen: ${pers}`];
    if (r.z.pauschal) text.push(`Frühstück: ${ff.checked ? 'ja' : 'nein'}`);
    if ($('#f-text').value.trim()) text.push('', $('#f-text').value.trim());
    text.push('', 'Liebe Grüße', $('#f-name').value.trim());
    location.href = `mailto:${H.mail}?subject=${encodeURIComponent('Anfrage ' + r.z.name + (r.n > 0 ? ', ' + wann : ''))}&body=${encodeURIComponent(text.join('\r\n'))}`;
  });

  if (innerWidth < 700) $('#aerial').scrollLeft = 330;
  setSeason(season); showSpot(2); sync(); kick();
})();
