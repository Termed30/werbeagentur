/* Drehbares Hausmodell: lädt erst, wenn der Abschnitt in die Nähe kommt */
window.Modell = function (o) {
  const el = o.el, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const START = { az: 246, h: 19, z: 1.06, x: 1, y: 2.6, t: 5.2 }; if (el.clientWidth < el.clientHeight) Object.assign(START, { y: 4.4, z: .96 });
  let T, r, szene, cam, sonne, himmel, G = {}, jahr = o.jahr, abend = 0, abendZ = 0, ist = { ...START }, ziel = { ...START }, laeuft = false, sichtbar = false, bewegt = false, schwung = 0, pins = [], strahl, fertig = false;
  const lade = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });

  async function start() {
    if (T) return; T = 1;
    try { for (const s of o.skripte) await lade(s); T = window.THREE; r = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { el.classList.add('ohne'); return; }
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = .82;
    r.domElement.setAttribute('role', 'img'); r.domElement.setAttribute('aria-label', o.titel); el.prepend(r.domElement);
    szene = new T.Scene(); cam = new T.PerspectiveCamera(32, 1, 1, 300); strahl = new T.Raycaster();
    himmel = new T.HemisphereLight(0xDCE9F5, 0x8A8F70, 1.7); szene.add(himmel);
    sonne = new T.DirectionalLight(0xFFF6E8, 3); sonne.position.set(-26, 30, 24); sonne.castShadow = true; const m = innerWidth < 700 ? 2048 : 4096; sonne.shadow.mapSize.set(m, m);
    const c = sonne.shadow.camera; c.left = c.bottom = -36; c.right = c.top = 36; c.near = 1; c.far = 110; sonne.shadow.bias = -.0004; sonne.shadow.normalBias = .05; szene.add(sonne);
    o.orte.forEach((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pin'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); b.innerHTML = `<i></i><b>${p.name}</b>`; b.onclick = () => o.beiWahl(i); el.append(b); pins.push(b); });
    groesse(); setzeJahr(jahr); fertig = true; el.classList.add('da');
  }
  function setzeJahr(j) {
    jahr = j; if (!r) return; if (!G[j]) { const g = G[j] = Haus3D.baue(T, { winter: j === 'w' }); g.userData.fest = []; g.traverse(c => { const m = [].concat(c.material || []); if (c.isMesh && m.length && m.every(x => !x.vertexColors && !x.transparent && !x.alphaTest)) g.userData.fest.push(c); }); szene.add(g); }
    for (const k in G) G[k].visible = k === j; r.shadowMap.needsUpdate = true; neu = true; los();
  }
  let neu = true;
  function groesse() { if (!r) return; const w = el.clientWidth, h = el.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); neu = true; los(); }
  function bild() {
    laeuft = false; if (!sichtbar || !r) return;
    const k = calm ? 1 : .11; if (Math.abs(schwung) > .02) { ziel.az += schwung; schwung *= .93; }
    let diff = 0; for (const n in ist) { const d = ziel[n] - ist[n]; ist[n] += d * k; diff = Math.max(diff, Math.abs(d) / (n === 'z' ? .01 : 1)); }
    abend += (abendZ - abend) * (calm ? 1 : .08); const da = Math.abs(abendZ - abend);
    const a = ist.az * D, h = ist.h * D, dist = 60 * ist.z * clamp(1.62 / cam.aspect, 1, 1.42);
    cam.position.set(ist.x + Math.sin(a) * Math.cos(h) * dist, ist.y + Math.sin(h) * dist, ist.t - Math.cos(a) * Math.cos(h) * dist); cam.lookAt(ist.x, ist.y, ist.t); cam.updateMatrixWorld();
    himmel.intensity = 1.7 - .55 * abend; himmel.color.setRGB(.72 - .40 * abend, .81 - .36 * abend, .91 - .06 * abend); sonne.intensity = 3 - 2.1 * abend; sonne.color.setRGB(1 - .45 * abend, .92 - .3 * abend, .8 + .15 * abend);
    const M = G[jahr].userData.M; M.fenster.emissiveIntensity = 1.5 * abend; M.wasser.emissiveIntensity = .15 + .6 * abend;
    r.render(szene, cam);
    const w = el.clientWidth, hh = el.clientHeight, v = new T.Vector3();
    o.orte.forEach((p, i) => {
      v.set(...p.pos); const e = v.clone().project(cam); let zu = false;
      if (neu || diff > .4) { strahl.set(cam.position, v.clone().sub(cam.position).normalize()); strahl.far = cam.position.distanceTo(v) - 1.6; zu = strahl.intersectObjects(G[jahr].userData.fest, false).length > 0; pins[i].classList.toggle('zu', zu); }
      pins[i].style.transform = `translate(${((e.x + 1) / 2 * w).toFixed(1)}px,${((1 - e.y) / 2 * hh).toFixed(1)}px)`;
    });
    neu = false; if (diff > .01 || Math.abs(schwung) > .02 || da > .004) los(); else { abend = abendZ; neu = true; }
  }
  function los() { if (!laeuft) { laeuft = true; requestAnimationFrame(bild); } }

  let p0 = null, letzt = 0;
  el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; p0 = [e.clientX, e.clientY]; schwung = 0; bewegt = true; el.classList.add('zieht'); el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!p0) return; const dx = e.clientX - p0[0], dy = e.clientY - p0[1]; p0 = [e.clientX, e.clientY]; letzt = -dx * .32; ziel.az += letzt; ziel.h = clamp(ziel.h + dy * .16, 5, 62); neu = true; los(); });
  const ende = () => { if (!p0) return; p0 = null; schwung = calm ? 0 : letzt * .5; letzt = 0; el.classList.remove('zieht'); los(); };
  el.addEventListener('pointerup', ende); el.addEventListener('pointercancel', ende);
  el.tabIndex = 0; el.addEventListener('keydown', e => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key]; if (!d || e.target !== el) return; e.preventDefault(); bewegt = true; ziel.az += d[0]; ziel.h = clamp(ziel.h + d[1], 5, 62); neu = true; los(); });
  addEventListener('scroll', () => { if (bewegt || !fertig || !sichtbar || calm) return; const b = el.getBoundingClientRect(), q = clamp((innerHeight - b.top) / (innerHeight + b.height), 0, 1); ziel.az = START.az + 22 - 44 * q; neu = true; los(); }, { passive: true });
  addEventListener('resize', groesse);
  new IntersectionObserver(e => { sichtbar = e.at(-1).isIntersecting; if (sichtbar) { start(); neu = true; los(); } }, { rootMargin: '500px 0px' }).observe(el);
  return {
    jahr: setzeJahr, abend: a => { abendZ = a ? 1 : 0; el.classList.toggle('nacht', !!a); los(); },
    zeige: i => { bewegt = true; schwung = 0; const p = o.orte[i]; let az = p.az; while (az - ist.az > 180) az -= 360; while (az - ist.az < -180) az += 360; Object.assign(ziel, { az, h: p.h, z: p.z, x: p.pos[0], y: p.y || p.pos[1] - .5, t: p.pos[2] }); neu = true; los(); },
    ganz: () => { bewegt = true; let az = START.az; while (az - ist.az > 180) az -= 360; while (az - ist.az < -180) az += 360; Object.assign(ziel, START, { az }); neu = true; los(); }
  };
};
