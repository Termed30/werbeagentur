(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const T = window.T, B = window.BASIS || '', H = window.HAUS, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const zahl = n => String(n).replace(/\B(?=(\d{3})+$)/g, T.tsd), eur = n => zahl(n) + ' €';

  /* Kopfzeile */
  const top = $('#top'), menu = $('#menu');
  const setMenu = o => { top.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); };
  menu.onclick = () => setMenu(!top.classList.contains('open'));
  $$('#nav a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  /* Panorama */
  H.zimmer.forEach(z => { [z.name, z.text] = T.zimmer[z.id]; });
  const GIPFEL = [ // Name, Richtung in Grad, Winkel über dem Horizont, Höhe, Luftlinie in km. Nur Gipfel, die vom Haus aus sichtbar sind
    ['Mittagskogel', 245.5, 10.77, 2145, 8.2], ['Kahlkogel', 176.2, 13.57, 1834, 5.2], ['Frauenkogel', 217.6, 10.45, 1891, 7.1],
    ['Ferlacher Horn', 105.7, 3.35, 1840, 21], ['Matschacher Gupf', 128.7, 7.34, 1691, 8.6], ['Rosenkogel', 207.8, 9.53, 1776, 7.1]];
  const TAG = { s: [5.9, 21.9], w: [8.1, 17.5] };
  const stage = $('#stage'), hero = $('#start'), slider = $('#slider'), peaks = $('#peaks');
  const chs = $$('.ch');
  const mon = new Date().getMonth();
  let season = (mon >= 10 || mon <= 2) ? 'w' : 's', winter = season === 'w' ? 1 : 0, pano = null, cur = 0, look = 0, queued = false, chNow = -1, chW = 0, chBox = [0, 0];

  const peakEls = GIPFEL.map(g => {
    const b = document.createElement('button'); b.className = 'peak'; b.type = 'button';
    b.innerHTML = `<em>${String(g[4]).replace('.', T.dez)} ${T.luftlinie}</em><b>${T.gipfel[g[0]] || g[0]}<small>${zahl(g[3])} m</small></b>`;
    b.onclick = () => { const o = b.classList.contains('open'); peakEls.forEach(p => p.classList.remove('open')); b.classList.toggle('open', !o); };
    peaks.append(b); return b;
  });

  const range = () => hero.offsetHeight - innerHeight;
  const progress = () => clamp((scrollY - hero.offsetTop) / range(), 0, 1);
  const himmel = a => T.richtung[Math.round(a / 45) % 8];

  function geom() {
    const w = stage.clientWidth, h = stage.clientHeight, mob = w < 700;
    const fov = clamp(w / 19, 40, 86), ppd = w / fov;
    return { w, h, ppd, fov, ve: mob ? 1.7 : 1.22, hor: mob ? .33 : .29 };
  }
  /* Sonne und Mond: vereinfachte Bahn quer durchs Bild, damit man sie zu jeder Uhrzeit sieht. x, y als Anteil des Bildes */
  function gestirne(t, g) {
    const mob = g.w < 700, [auf, ende] = TAG[season], unter = season === 's' ? 21 : 16.8, p = (t - auf) / (unter - auf), q = clamp((t - unter) / (ende - unter), 0, 1), weich = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    return { so: [g.h < 500 ? .05 + .9 * p : .13 + .74 * p, (mob ? .53 - .21 * weich(.16, .36, p) + .13 * weich(.78, 1, p) : .46 - .372 * (1 - Math.pow(Math.abs(2 * p - 1), 8))) + 1.6 * Math.max(0, p - .95)],
      mo: [(mob ? .17 : .13) + .06 * q, (mob ? .52 - .19 * weich(0, 1, q) : .44 - .27 * weich(0, 1, q))] };
  }
  function frame() {
    queued = false;
    const target = progress(), tw = season === 'w' ? 1 : 0;
    cur += (target - cur) * (calm ? 1 : .16); winter += (tw - winter) * (calm ? 1 : .09);
    if (Math.abs(target - cur) < .0004) cur = target; if (Math.abs(tw - winter) < .004) winter = tw;
    const g = geom(), tag = TAG[season], t = tag[0] + (tag[1] - tag[0]) * cur;
    const min = Pano.A0 + g.fov / 2, max = Pano.A1 - g.fov / 2;
    const base = min + (max - min) * clamp(.02 + cur * 1.02, 0, 1), yaw = clamp(base + look, min, max);
    look = yaw - base;
    const s = Pano.sun(t, season === 's');
    const { so, mo } = gestirne(t, g), ort = a => [base + (a[0] - .5) * g.fov, (1 - g.hor - a[1]) * g.h / g.ppd / g.ve];
    if (pano) $('.shade').hidden = true;
    if (pano && scrollY < hero.offsetHeight) pano.draw({ yaw, ppd: g.ppd, ve: g.ve, hor: g.hor, sAz: s.az, sAlt: s.alt, winter, clock: t, dunkel: g.h < 500 ? 2 : g.h < 620 ? 1.5 : 1, soAz: ort(so)[0], soEl: ort(so)[1], moAz: ort(mo)[0], moEl: ort(mo)[1] });
    const sm = g.w < 700, c = cur < .16 ? 0 : cur < .40 ? 1 : cur < .72 ? 2 : 3;
    if (c !== chNow || g.w !== chW) { chNow = c; chW = g.w; const o = chs[c]; chBox = [0, 0]; [...o.children].forEach(k => { chBox[0] = Math.max(chBox[0], k.offsetWidth / 2); chBox[1] = Math.max(chBox[1], k.offsetTop + k.offsetHeight); }); chBox[1] += $('#chapters').offsetTop; }
    peakEls.forEach((el, i) => {
      const x = g.w / 2 + (GIPFEL[i][1] - yaw) * g.ppd, y = g.h * (1 - g.hor) - GIPFEL[i][2] * g.ve * g.ppd;
      const frei = Math.abs(x - g.w / 2) - 70 > chBox[0] || y - 64 > chBox[1];
      const vis = pano && frei && y > 124 && ![so, mo].some(a => Math.hypot(a[0] * g.w - x, a[1] * g.h - y + 44) < 74) && x > 40 && x < g.w - 40 && !(sm && i > 4);
      el.style.visibility = vis ? 'visible' : 'hidden';
      el.style.transform = `translate(${x.toFixed(1)}px,${(y - 4).toFixed(1)}px) translate(-50%,-100%)`;
    });
    const m = Math.round(t * 60 / 5) * 5;
    $('#clock').textContent = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    $('#dir').textContent = T.blick + ' ' + himmel(yaw);
    if (document.activeElement !== slider || !dragging) slider.value = Math.round(cur * 1000);
    slider.setAttribute('aria-valuetext', $('#clock').textContent + T.uhr);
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

  const leiste = $('meta[name=theme-color]');
  addEventListener('scroll', () => { const hell = scrollY > hero.offsetHeight - 180; top.classList.toggle('solid', hell); stage.style.visibility = scrollY > hero.offsetHeight + 20 ? 'hidden' : ''; const f = hell ? '#FFFFFF' : '#14406F'; if (leiste.content !== f) leiste.content = f; kick(); }, { passive: true });
  /* iPhone zeigt leere Datumsfelder ohne Hinweis */
  $$('input[type=date]').forEach(i => { const f = () => i.classList.toggle('leer', !i.value); f(); i.addEventListener('input', f); i.addEventListener('change', f); });
  addEventListener('resize', kick);

  Pano.create($('#pano'), [B + 'img/garten-s.webp', B + 'img/garten-w.webp'], () => kick()).then(p => { pano = p; if (p) { cur = progress(); frame(); stage.classList.add('ready'); } }).catch(() => {});

  /* Zimmer */
  const list = $('#roomlist'), room = $('#room');
  const ab = z => `${T.ab} ${eur(z.pauschal || z.preis[0])}`;
  H.zimmer.forEach((z, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.id = 'tab-' + z.id;
    b.innerHTML = `<img src="${B}img/${z.fotos[0]}.jpg" alt=""><span>${z.name}</span><span>${ab(z)}</span>`;
    b.onclick = () => showRoom(i);
    b.onkeydown = e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); const n = (i + d + H.zimmer.length) % H.zimmer.length; showRoom(n); list.children[n].focus(); } };
    list.append(b);
  });
  let roomNow = 0;
  function showRoom(i) {
    roomNow = i; const z = H.zimmer[i];
    [...list.children].forEach((b, k) => { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; });
    room.setAttribute('aria-labelledby', 'tab-' + z.id);
    const jahr = season === 's' ? 'sommer' : 'winter';
    room.innerHTML = `<button class="shot" type="button" data-gross="${z.fotos[0]}" aria-label="${T.oeffnen}: ${z.name}"><img src="${B}img/${z.fotos[0]}.jpg" width="800" height="533" alt="${z.name}"></button>
      ${z.fotos.length > 1 ? `<div class="thumbs">${z.fotos.map((f, k) => `<button type="button" aria-pressed="${!k}" aria-label="${T.foto} ${k + 1}, ${z.name}"><img src="${B}img/${f}.jpg" alt=""></button>`).join('')}</div>` : ''}
      <div class="roomtext"><div><h3>${z.name}</h3><p>${z.text}</p></div>
      <div class="price">${z.pauschal ? `<b>${T.ab} ${eur(z.pauschal)}</b>${T.proHaus}` : `<b>${z.preis[0]} ${T.bis} ${eur(z.preis[1])}</b>${T.proPerson}, ${T.jeSaison}`}<br><a class="sign" href="#anfrage">${T.anfragen}</a></div></div>
      ${z.blick ? `<figure class="view"><img src="${B}img/blick-${z.blick}-${jahr}.jpg" width="1360" height="400" loading="lazy" alt=""><figcaption>${T.fenster[z.blick]}, ${T.berechnet[season]}</figcaption></figure>` : ''}`;
    const big = $('.shot img', room);
    $$('.thumbs button', room).forEach((b, k, all) => b.onclick = () => { big.src = `${B}img/${z.fotos[k]}.jpg`; big.parentNode.dataset.gross = z.fotos[k]; all.forEach(x => x.setAttribute('aria-pressed', x === b)); });
    $('.price a', room).onclick = () => { fz.value = z.id; sync(); };
  }

  /* Haus und Garten */
  const SPOTS = T.orte.map(o => [0, 0, o[0], '', o[1], o[2]]);
  const ORTFOTOS = [['blumen-2'], ['terrasse'], ['pool-1', 'pool-2'], ['garten', 'haus-weit']];
  const spots = $('#spots'), info = $('#spotinfo');
  SPOTS.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'spot'; b.textContent = s[2]; b.onclick = () => { showSpot(i); modell.zeige(i); }; spots.append(b); });
  function showSpot(i) {
    [...spots.children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); const s = SPOTS[i], f = ORTFOTOS[i];
    info.innerHTML = `<button class="ortbild" type="button" data-gross="${f[0]}" aria-label="${T.oeffnen}: ${s[4]}"><img src="${B}img/${f[0]}.jpg" width="800" height="533" loading="lazy" alt="${s[4]}"></button><div><h3>${s[4]}</h3><p>${s[5]}</p>${f.length > 1 ? `<div class="thumbs">${f.map((x, k) => `<button type="button" aria-pressed="${!k}" aria-label="${T.foto} ${k + 1}, ${s[4]}"><img src="${B}img/${x}.jpg" alt=""></button>`).join('')}</div>` : ''}</div>`;
    const gr = $('.ortbild', info); $$('.thumbs button', info).forEach((b, k, all) => b.onclick = () => { $('img', gr).src = `${B}img/${f[k]}.jpg`; gr.dataset.gross = f[k]; all.forEach(x => x.setAttribute('aria-pressed', x === b)); });
  }
  const skript = n => { const v = ($('script[src*="modell.js"]').getAttribute('src').match(/\?.*/) || [''])[0]; return `${B}js/${n}.js${v}`; };
  const modell = Modell({ el: $('#modell'), jahr: season, titel: T.modell, skripte: [skript('three'), skript('haus3d')], beiWahl: i => spots.children[i].click(),
    orte: [{ pos: [-7.3, 3.9, -2.4], az: 258, h: 15, z: .42 }, { pos: [-4.6, 2.9, 7.2], az: 205, h: 17, z: .42 }, { pos: [2.5, 1.2, 17.5], az: 214, h: 26, z: .5 }, { pos: [-14, 1.2, 12], az: 248, h: 22, z: .8, y: 3 }].map((p, i) => ({ ...p, name: SPOTS[i][2] })) });
  $$('[data-licht]').forEach(b => b.onclick = () => { $$('[data-licht]').forEach(x => x.setAttribute('aria-pressed', x === b)); modell.abend(+b.dataset.licht); });
  $('#ganz').onclick = modell.ganz;

  /* Bilder nie als Datei mitziehen */
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('img, canvas, #modell, #stage')) e.preventDefault(); });

  /* Galerie und Großansicht */
  const BILDER = Object.keys(T.bilder), reihe = $('#reihe'), gross = $('#gross'), gbild = $('#gbild');
  BILDER.forEach(f => { const b = document.createElement('button'); b.type = 'button'; b.dataset.gross = f; b.setAttribute('aria-label', `${T.oeffnen}: ${T.bilder[f]}`); b.innerHTML = `<img src="${B}img/${f}.jpg" height="533" loading="lazy" alt="" draggable="false"><span>${T.bilder[f]}</span>`; reihe.append(b); });
  $$('[data-g]').forEach(b => b.onclick = () => reihe.scrollBy({ left: b.dataset.g * Math.min(reihe.clientWidth * .8, 900), behavior: calm ? 'auto' : 'smooth' }));
  let zx = null, gezogen = false;
  reihe.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { zx = e.clientX; gezogen = false; } });
  addEventListener('pointermove', e => { if (zx === null) return; if (Math.abs(e.clientX - zx) > 6 || gezogen) { gezogen = true; reihe.classList.add('zieht'); reihe.scrollLeft -= e.clientX - zx; zx = e.clientX; } });
  addEventListener('pointerup', () => { zx = null; reihe.classList.remove('zieht'); });
  let gset = [], gi = 0;
  function zeigeGross(i) { gi = (i + gset.length) % gset.length; const f = gset[gi]; gbild.src = `${B}img/${f}.jpg`; const z = H.zimmer.find(x => x.fotos.includes(f)); gbild.alt = $('#gtext').textContent = T.bilder[f] || (z ? z.name : ''); $$('[data-b]').forEach(b => b.hidden = gset.length < 2); }
  document.addEventListener('click', e => { const b = e.target.closest('[data-gross]'); if (!b) return; if (gezogen) { gezogen = false; return; } const f = b.dataset.gross, z = b.closest('#room') && H.zimmer[roomNow]; gset = z ? z.fotos : BILDER; zeigeGross(Math.max(0, gset.indexOf(f))); gross.showModal(); });
  $$('[data-b]').forEach(b => b.onclick = () => zeigeGross(gi + +b.dataset.b)); $('#gzu').onclick = () => gross.close();
  gross.addEventListener('click', e => { if (e.target === gross) gross.close(); });
  gross.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') zeigeGross(gi - 1); if (e.key === 'ArrowRight') zeigeGross(gi + 1); });
  let wx = null; gbild.addEventListener('pointerdown', e => { wx = e.clientX; gbild.setPointerCapture(e.pointerId); gbild.style.transition = 'none'; });
  gbild.addEventListener('pointermove', e => { if (wx !== null) gbild.style.transform = `translateX(${e.clientX - wx}px)`; });
  const los = e => { if (wx === null) return; const d = e.clientX - wx; wx = null; gbild.style.transition = ''; gbild.style.transform = ''; if (Math.abs(d) > 50 && gset.length > 1) zeigeGross(gi + (d < 0 ? 1 : -1)); }; gbild.addEventListener('pointerup', los); gbild.addEventListener('pointercancel', los);

  /* Ausflüge: l = Bild nach Westen, r = Bild nach Osten */
  const ZIELE = T.ziele;
  const post = $('#post'), tinfo = $('#tripinfo');
  function showTrips() {
    post.innerHTML = '';
    ZIELE[season].forEach((z, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'arm ' + z[0]; b.innerHTML = `<span>${z[1]}</span><small>${z[2]}</small>`; b.onclick = () => showTrip(i); post.append(b); });
    showTrip(0);
  }
  function showTrip(i) { [...post.children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); const z = ZIELE[season][i]; tinfo.style.backgroundImage = `url(${B}img/ziel-${z[0]}-${season}.jpg)`; tinfo.innerHTML = `<h3>${z[1]}</h3><p class="far">${z[3]}${/min$/.test(z[2]) ? ', ' + z[2].replace('min', T.minuten) : ''}</p><p>${z[4]}</p>`; }

  /* Jahreszeit */
  function setSeason(s) {
    season = s; $$('[data-season]').forEach(b => b.setAttribute('aria-pressed', b.dataset.season === s));
    $$('[data-s]').forEach(e => e.textContent = e.dataset[s]);
    showTrips(); showRoom(roomNow); modell.jahr(s); kick();
  }
  $$('[data-season]').forEach(b => b.onclick = () => setSeason(b.dataset.season));

  /* Anfrage */
  const fz = $('#f-zimmer'), an = $('#f-an'), abr = $('#f-ab'), po = $('#f-p'), ff = $('#f-f'), sum = $('#sum');
  let pers = 2;
  H.zimmer.forEach(z => fz.add(new Option(z.name, z.id)));
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const day = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d); };
  const schoen = s => day(s).toLocaleDateString(T.loc, { day: 'numeric', month: 'long', year: 'numeric' });
  an.min = iso(new Date());
  function rechne() {
    const z = H.zimmer.find(x => x.id === fz.value), n = an.value && abr.value ? Math.round((day(abr.value) - day(an.value)) / 864e5) : 0;
    const r = { z, n, zeilen: [], von: 0, bis: 0 };
    if (n < 1) return r;
    if (z.pauschal) {
      r.zeilen.push([`${n} × ${eur(z.pauschal)}`, eur(n * z.pauschal)], [T.reinigung, T.ab + ' ' + eur(z.reinigung)]); r.von = n * z.pauschal + z.reinigung;
      if (ff.checked) { const f = n * pers * z.fruehstueck; r.zeilen.push([`${T.fruehstueck}, ${pers} × ${n} ${T.tage}`, eur(f)]); r.von += f; }
    } else {
      r.von = n * pers * z.preis[0]; r.bis = n * pers * z.preis[1];
      r.zeilen.push([`${T.personen}: ${pers}, ${T.naechte}: ${n}`, `${z.preis[0]} ${T.bis} ${eur(z.preis[1])}`], [T.fruehstueck, T.inklusive]);
    }
    return r;
  }
  function sync() {
    const z = H.zimmer.find(x => x.id === fz.value); pers = clamp(pers, 1, z.max); po.textContent = pers;
    $('[data-d="-1"]').disabled = pers <= 1; $('[data-d="1"]').disabled = pers >= z.max;
    $('#f-fbox').hidden = !z.pauschal;
    if (an.value) { const d = day(an.value); d.setDate(d.getDate() + 1); abr.min = iso(d); }
    const r = rechne();
    if (an.value && abr.value && r.n < 1) { sum.innerHTML = `<p class="note err">${T.datumFalsch}</p>`; return; }
    if (!r.n) { sum.innerHTML = `<p class="total">${ab(z)}</p><p class="note">${z.pauschal ? T.proHaus : T.proPerson + ', ' + T.mitFruehstueck}. ${T.waehlen}</p>`; return; }
    if (r.n < H.mindestNaechte) { sum.innerHTML = `<p class="total">${T.aufAnfrage}</p><p class="note">${T.kurz.replace('#', H.mindestNaechte)}</p>`; return; }
    sum.innerHTML = `<dl>${r.zeilen.map(l => `<div><dt>${l[0]}</dt><dd>${l[1]}</dd></div>`).join('')}</dl><p class="total">${r.bis ? `${zahl(r.von)} ${T.bis} ${eur(r.bis)}` : T.ab + ' ' + eur(r.von)}</p><p class="note">${r.bis ? T.jeSaisonSatz + ' ' : ''}${T.endpreis}</p>`;
  }
  $$('.stepper button').forEach(b => b.onclick = () => { pers += +b.dataset.d; sync(); });
  [fz, an, abr, ff].forEach(e => e.addEventListener('change', sync));
  function nachricht() {
    const r = rechne(), wann = r.n > 0 ? `${schoen(an.value)} ${T.bis} ${schoen(abr.value)}` : T.offen;
    const t = [T.anrede, '', T.anfrageSatz, '', `${T.unterkunft}: ${r.z.name}`, `${T.zeitraum}: ${wann}`, `${T.personen}: ${pers}`];
    if (r.z.pauschal) t.push(`${T.fruehstueck}: ${ff.checked ? T.ja : T.nein}`);
    if ($('#f-text').value.trim()) t.push('', $('#f-text').value.trim());
    t.push('', T.gruss, $('#f-name').value.trim());
    return { betreff: `${T.betreff} ${r.z.name}${r.n > 0 ? ', ' + wann : ''}`, text: t };
  }
  $('#form').addEventListener('submit', e => { e.preventDefault(); const m = nachricht(); location.href = `mailto:${H.mail}?subject=${encodeURIComponent(m.betreff)}&body=${encodeURIComponent(m.text.join('\r\n'))}`; });
  const wa = $('#wa'); wa.hidden = !H.whatsapp;
  wa.onclick = () => open(`https://wa.me/${H.whatsapp}?text=${encodeURIComponent(nachricht().text.join('\n').trim())}`, '_blank', 'noopener');

  setSeason(season); showSpot(2); sync(); kick();
})();
