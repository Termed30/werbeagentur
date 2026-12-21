/* Haus Melicha als 3D-Modell, nach Fotos nachgebaut. x = Osten, z = Süden, 1 Einheit = 1 Meter */
(function () {
  function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  function kit(T, winter) {
    const tex = (w, h, f, rx, ry) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
    const R = rnd(7);
    const ziegel = tex(256, 256, (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const l = 44 + R() * 9; const X = x * 32, Y = y * 32, G = g.createLinearGradient(X, 0, X + 32, 0); G.addColorStop(0, `hsl(15,46%,${l - 17}%)`); G.addColorStop(.35, `hsl(16,47%,${l + 4}%)`); G.addColorStop(1, `hsl(14,46%,${l - 8}%)`); g.fillStyle = G; g.fillRect(X, Y, 32, 32); g.fillStyle = 'rgba(50,14,6,.5)'; g.fillRect(X, Y + 28, 32, 4); } });
    const holz = (hue, sat, l) => tex(128, 128, (g, w, h) => { for (let y = 0; y < 8; y++) { g.fillStyle = `hsl(${hue},${sat}%,${l + R() * 6 - 3}%)`; g.fillRect(0, y * 16, w, 16); g.fillStyle = 'rgba(40,16,4,.4)'; g.fillRect(0, y * 16, w, 1.6); } });
    const rasen = tex(512, 512, (g, w, h) => { g.fillStyle = winter ? '#DDE3EA' : '#6B8648'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const l = winter ? 86 + R() * 9 : 27 + R() * 18; g.fillStyle = winter ? `hsla(212,24%,${l}%,.35)` : `hsla(${88 + R() * 20},32%,${l}%,.5)`; g.fillRect(R() * w, R() * h, 1.6, 3.4); } }, 7, 7);
    const pflaster = tex(256, 256, (g, w, h) => { g.fillStyle = winter ? '#D6D7DA' : '#BFA08A'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `hsla(${15 + R() * 14},24%,${58 + R() * 16}%,.35)`; g.beginPath(); g.arc(R() * w, R() * h, 14 + R() * 26, 0, 7); g.fill(); } }, 2, 2);
    const std = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: .85 }, o));
    return {
      ziegel, wand: std({ color: 0xF3EEE4, roughness: .95 }), sockel: std({ color: 0xB9B2A8 }),
      dach: (rx, ry) => { const t = ziegel.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return std({ map: t, roughness: .8 }); },
      schnee: std({ color: 0xE6EBF1, roughness: 1 }), dunkelholz: std({ map: holz(18, 46, 22) }), lerche: std({ map: holz(29, 66, 45) }), balken: std({ color: 0x6B4630 }),
      weiss: std({ color: 0xF4F5F5, roughness: .5 }), metall: std({ color: 0xA9B0B4, roughness: .4, metalness: .1 }),
      solar: std({ color: 0x14233C, roughness: .3 }),
      glas: new T.MeshStandardMaterial({ color: 0xBFE0E2, transparent: true, opacity: .32, roughness: .06, metalness: .2, side: T.DoubleSide, depthWrite: false }),
      milch: new T.MeshStandardMaterial({ color: 0xD5EBE8, transparent: true, opacity: .6, roughness: .3, side: T.DoubleSide, depthWrite: false }),
      halle: new T.MeshStandardMaterial({ color: 0xA9C8D2, transparent: true, opacity: .34, roughness: .1, metalness: .3, side: T.DoubleSide, depthWrite: false }),
      fenster: new T.MeshStandardMaterial({ color: 0x4E6573, roughness: .15, emissive: 0xFFB860, emissiveIntensity: 0 }),
      wasser: new T.MeshStandardMaterial({ color: 0x23A9BC, roughness: .08, metalness: .1, emissive: 0x0C6F80, emissiveIntensity: .15 }),
      rasen: std({ map: rasen, roughness: 1 }), pflaster: std({ map: pflaster }), erde: std({ color: 0x7A6A58, roughness: 1 }), stein: std({ color: 0xD3CEC4, roughness: 1, flatShading: true }), stamm: std({ color: 0x5C4735, roughness: 1 }),
      laub: (() => {
        // Atlas: Laub, Nadelzweig, Blüte
        const a = tex(384, 128, g => { g.clearRect(0, 0, 384, 128); const O = (x, y, rx, ry, w, l) => { g.fillStyle = `hsl(0,0%,${l}%)`; g.beginPath(); g.ellipse(x, y, rx, ry, w, 0, 7); g.fill(); };
          for (let i = 0; i < 17; i++) { const w = R() * 6.28, d = R() * 42; O(64 + Math.cos(w) * d, 64 + Math.sin(w) * d, 17, 9, R() * 6, 74 + R() * 26); }
          g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const y = 8 + R() * 112, d = (R() < .5 ? -1 : 1) * (18 + R() * 34) * (.45 + .55 * y / 128); g.strokeStyle = `hsl(0,0%,${66 + R() * 34}%)`; g.lineWidth = 5; g.beginPath(); g.moveTo(192, y - 12); g.lineTo(192 + d, y + 6); g.stroke(); }
          for (let i = 0; i < 5; i++) { const w = i * 1.2566; O(320 + Math.cos(w) * 28, 64 + Math.sin(w) * 28, 29, 25, w, 88 + i * 3); } O(320, 64, 11, 11, 0, 62); });
        a.wrapS = a.wrapT = T.ClampToEdgeWrapping; const m = new T.MeshStandardMaterial({ vertexColors: true, map: a, alphaTest: .45, roughness: 1, side: T.DoubleSide });
        m.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; return m; })()
    };
  }

  /* Blätter, Nadeln und Blüten: kleine Flächen in einem einzigen Netz */
  function Laub(T, M, dichte) {
    const P = [], N = [], C = [], V = []; let zelle = 0; const c = new T.Color(), a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3();
    const R = rnd(41);
    function blatt(x, y, z, nx, ny, nz, s, h, sa, l) { const zl = zelle;
      a.set(R() - .5, R() - .5, R() - .5).normalize(); n.set(nx, ny, nz).normalize(); b.crossVectors(a, n).normalize(); q.crossVectors(b, a).addScaledVector(n, .35).normalize();
      const e = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; c.setHSL(h, sa, l);
      for (const [u, v] of e) { P.push(x + (b.x * u + q.x * v) * s, y + (b.y * u + q.y * v) * s, z + (b.z * u + q.z * v) * s); N.push(n.x, n.y, n.z); C.push(c.r, c.g, c.b); V.push((zl + .5 + u * .48) / 3, .5 - v * .48); }
    }
    return {
      R, blatt, art(z) { zelle = z; },
      kugel(x, y, z, rx, ry, rz, zahl, s, h, sa, l, schnee) { zelle = 0; zahl *= 1.5; s *= 1.25;
        for (let i = 0; i < zahl * dichte; i++) { const t = R() * 6.283, u = R() * 2 - 1, r = Math.sqrt(1 - u * u), k = .78 + R() * .28, X = Math.cos(t) * r, Z = Math.sin(t) * r; const w = schnee && u > -.1 && R() < .75; blatt(x + X * rx * k, y + u * ry * k, z + Z * rz * k, X, u + .25, Z, s / Math.sqrt(dichte) * (.7 + R() * .7), w ? .58 : h + (R() - .5) * .04, w ? .2 : sa, w ? .88 + R() * .06 : l * (.62 + .3 * (u + 1) / 2 + R() * .3)); }
      },
      fichte(x, z, hoehe, r, schnee, blau) { zelle = 1;
        const n = hoehe * 300 * dichte;
        for (let i = 0; i < n; i++) { const f = Math.pow(R(), .72), y = .5 + f * (hoehe - .5), t = R() * 6.283, stufe = .72 + .28 * (1 - ((y * 1.35) % 1)), rr = r * 1.35 * (1 - f) * stufe * (.55 + R() * .5) + .03; const w = schnee && R() < .5; blatt(x + Math.cos(t) * rr, y - rr * .22, z + Math.sin(t) * rr, Math.cos(t), .55, Math.sin(t), .27 * (1.15 - f * .75) / Math.sqrt(dichte) * (.7 + R() * .7), w ? .58 : (blau ? .42 : .32) + R() * .03, w ? .2 : blau ? .16 : .32, w ? .84 + R() * .1 : (.10 + .13 * rr / r + R() * .09)); }
      },
      blumen(x0, y, z0, x1, z1, farben, tief) {
        const L = Math.hypot(x1 - x0, z1 - z0), n = L * 330 * dichte, dx = (x1 - x0) / L, dz = (z1 - z0) / L;
        for (let i = 0; i < n; i++) { const t = R(), h = R(), o = (R() - .5) * .5, X = x0 + (x1 - x0) * t - dz * o, Z = z0 + (z1 - z0) * t + dx * o, Y = y + (h - .55) * (tief || .62) + Math.sin(t * L * 2.6) * .06; const g = R() < .27, f = farben[Math.floor(R() * farben.length)]; zelle = g ? 0 : 2; blatt(X, Y, Z, -dz * Math.sign(o || 1), .5, dx * Math.sign(o || 1), .062 / Math.sqrt(dichte) * (.8 + R() * .7), g ? .29 : f[0], g ? .36 : f[1], g ? .2 + R() * .14 : f[2] + R() * .12); }
      },
      mesh() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); const m = new T.Mesh(g, M.laub); m.castShadow = m.receiveShadow = true; return m; }
    };
  }
  const LILA = [[.86, .55, .5], [.84, .5, .62], [.89, .6, .42], [.82, .42, .74]], BUNT = [[.98, .72, .46], [.92, .5, .66], [.0, .0, .86], [.86, .5, .5]];

  function baue(T, o) {
    o = o || {}; const winter = !!o.winter, M = kit(T, winter), G = new T.Group(), L = Laub(T, M, o.dichte || 1);
    const add = (geo, mat, x, y, z, p) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = !mat.transparent; m.receiveShadow = true; (p || G).add(m); return m; };
    const box = (w, h, d, mat, x, y, z, p) => add(new T.BoxGeometry(w, h, d), mat, x, y, z, p);
    const flaeche = (pts, idx, mat, uv) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv.flat(), 2)); g.setIndex(idx); g.computeVertexNormals(); return add(g, mat); };

    /* Baukörper */
    const W = 4.6, X0 = -7, X1 = 7, TR = 5.55, FI = 9.75;            // halbe Breite, Giebel West/Ost, Traufe, First
    const giebel = new T.Shape([[-W, 0], [W, 0], [W, TR], [0, FI - .1], [-W, TR]].map(p => new T.Vector2(p[0], p[1])));
    // Loggia im ersten Stock (Nordhälfte des Westgiebels) als Öffnung
    const loch = new T.Path([[-4.1, 2.75], [-.75, 2.75], [-.75, 4.95], [-4.1, 4.95]].map(p => new T.Vector2(p[0], p[1]))); giebel.holes.push(loch);
    const westG = new T.ExtrudeGeometry(giebel, { depth: 1.5, bevelEnabled: false }); westG.rotateY(-Math.PI / 2); westG.translate(X0 + 1.5, 0, 0); add(westG, M.wand);
    const voll = new T.Shape([[-W, 0], [W, 0], [W, TR], [0, FI - .1], [-W, TR]].map(p => new T.Vector2(p[0], p[1])));
    const ost = new T.ExtrudeGeometry(voll, { depth: 12.5, bevelEnabled: false }); ost.rotateY(-Math.PI / 2); ost.translate(X1, 0, 0); add(ost, M.wand);
    box(14.08, .5, 9.28, M.sockel, 0, .25, 0);
    box(.06, 2.2, 3.35, M.dunkelholz, X0 + 1.53, 3.85, -2.42);

    /* Dach */
    const U = 1.15, k = (FI - TR) / W, dy = .16, tz = W + U, ty = TR - U * k, L0 = X0 - 1.35, L1 = X1 + .9;
    const GA = [-3.6, 5.6];                                              // Gaube von / bis
    const dachstueck = (xa, xb, z0, z1, s) => { const y = z => FI - Math.abs(z) * k + dy, p = [[xa, y(z0), s * z0], [xb, y(z0), s * z0], [xb, y(z1), s * z1], [xa, y(z1), s * z1]], m = M.dach(1, 1), ln = Math.hypot(z1 - z0, (z1 - z0) * k); const f = flaeche(p, s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3], m, [[xa / 2.2, ln / 2.2], [xb / 2.2, ln / 2.2], [xb / 2.2, 0], [xa / 2.2, 0]]); m.side = T.DoubleSide;
      if (winter) { const q = p.map(v => [v[0], v[1] + .12, v[2]]); const sm = M.schnee.clone(); sm.side = T.DoubleSide; flaeche(q, s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3], sm); } return f; };
    dachstueck(L0, L1, 0, tz, -1); dachstueck(L0, GA[0], 0, tz, 1); dachstueck(GA[1], L1, 0, tz, 1); dachstueck(GA[0], GA[1], 0, .5, 1); dachstueck(GA[0], GA[1], 3.75, tz, 1);
    const winkel = Math.atan(k), len = tz / Math.cos(winkel);
    for (const s of [1, -1]) { const br = box(.2, .34, len + .1, M.balken, L0, (FI + ty) / 2 + .02, s * tz / 2); br.rotation.x = s * winkel; const b2 = box(.2, .34, len + .1, M.balken, L1, (FI + ty) / 2 + .02, s * tz / 2); b2.rotation.x = s * winkel; const u = box(L1 - L0, .05, len, M.dunkelholz, (L0 + L1) / 2, (FI + ty) / 2 - .02, s * tz / 2); u.rotation.x = s * winkel; if (s > 0) { u.scale.x = .0001; for (const [a, b] of [[L0, GA[0]], [GA[1], L1]]) { const v = box(b - a, .05, len, M.dunkelholz, (a + b) / 2, (FI + ty) / 2 - .02, tz / 2); v.rotation.x = winkel; } } box(L1 - L0, .13, .15, M.metall, (L0 + L1) / 2, ty + .08, s * (tz + .06)); }
    box(L1 - L0, .16, .3, winter ? M.schnee : M.dach(8, .3), (L0 + L1) / 2, FI + .19, 0);

    /* Gaube auf der Südseite */
    const gz = 3.75, gyu = FI - gz * k + dy, gyo = FI - .55, gb = GA[1] - GA[0], gm = (GA[0] + GA[1]) / 2;
    const gaube = new T.Shape([[-gb / 2, 0], [gb / 2, 0], [gb / 2 - 1.15, gyo - gyu], [-gb / 2 + 1.15, gyo - gyu]].map(p => new T.Vector2(p[0], p[1])));
    const gg = new T.ExtrudeGeometry(gaube, { depth: .12, bevelEnabled: false }); add(gg, M.lerche, gm, gyu, gz - .1);
    for (const s of [-1, 1]) flaeche([[gm + s * gb / 2, gyu, gz + .3], [gm + s * (gb / 2 - 1.15), gyo + .06, gz + .3], [gm + s * (gb / 2 - .1), FI + .12, .1], [gm + s * gb / 2, FI - .5 * k + dy, .5]], s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], (() => { const m = winter ? M.schnee.clone() : M.dach(1, 1); m.side = T.DoubleSide; return m; })(), [[0, 0], [1.5, 0], [1.5, 2], [0, 2]]);
    const gd = box(gb - 1.6, .16, gz + .6, winter ? M.schnee : M.dach(3.2, 2), gm, (gyo + FI) / 2 + .16, (gz + .5) / 2); gd.rotation.x = Math.atan((FI - gyo) / gz);
    const fenster = (w, h, x, y, z, ry, teil) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; G.add(g); box(w + .16, h + .16, .1, teil === 'h' ? M.balken : M.weiss, 0, 0, 0, g); const n = w > 1.1 ? 2 : 1; for (let i = 0; i < n; i++) box(w / n - .07, h - .06, .05, M.fenster, (i - (n - 1) / 2) * w / n, 0, .045, g); return g; };
    for (const x of [-1.7, 1, 3.7]) fenster(1.55, .92, x, gyu + 1.05, gz + .06, 0, 'h');
    for (let i = 0; i < 8; i++) { const p = box(.98, .06, 1.7, M.solar, gm - 3.95 + i * 1.03, FI + .42, .75); p.rotation.x = .5; }
    for (let i = 0; i < 6; i++) { const p = box(1.3, .06, .85, M.solar, gm - 3.4 + i * 1.36, FI - 4.9 * k + dy + .12, 4.9); p.rotation.x = winkel; }
    box(.7, 1.7, .7, M.wand, 4.6, FI + .1, -1.5); box(.9, .1, .9, M.balken, 4.6, FI + 1, -1.5);

    /* Fenster und Türen */
    for (const x of [-1.2, 2.1, 4.9]) fenster(1.35, 1.2, x, 4.1, W + .02); fenster(2.0, 2.1, -4.2, 3.75, W + .02);
    for (const x of [1.8, 4.6]) fenster(1.35, 1.15, x, 1.55, W + .02);
    for (const x of [-4.6, -1.4, 1.8, 4.8]) { fenster(1.2, 1.15, x, 4.1, -W - .02, Math.PI); fenster(1.2, 1, x, 1.5, -W - .02, Math.PI); }
    for (const z of [-2, 2]) { fenster(1.25, 1.2, X1 + .02, 4.1, z, Math.PI / 2); fenster(1.25, 1.1, X1 + .02, 1.5, z, Math.PI / 2); } fenster(1.3, 1.25, X1 + .02, 7, 0, Math.PI / 2);
    fenster(.8, 1.95, X0 - .02, 6.7, -1.2, -Math.PI / 2); fenster(1.25, 1.95, X0 - .02, 6.7, .7, -Math.PI / 2); fenster(.5, .85, X0 - .02, 4.2, .35, -Math.PI / 2);
    fenster(1.5, 1.85, X0 + 1.56, 3.75, -2.4, -Math.PI / 2); fenster(1.1, 2.05, X0 - .02, 1.6, 1.1, -Math.PI / 2); fenster(1.5, 1.2, X0 - .02, 1.8, 3.1, -Math.PI / 2);

    /* Oberer Balkon aus Holz (privat), unterer Balkon mit Glas */
    box(1.4, .16, 7.1, M.dunkelholz, X0 - .7, 5.42, -.55); for (let z = -4; z < 3; z += .165) box(.05, .95, .12, M.dunkelholz, X0 - 1.38, 5.95, z); box(.1, .1, 7.1, M.balken, X0 - 1.38, 6.45, -.55);
    for (const z of [-4, -.5, 2.9]) { const s = box(1.7, .16, .16, M.balken, X0 - .6, 5.2, z); s.rotation.z = -.05; } for (const z of [-4.05, 2.95]) for (let i = 0; i < 8; i++) box(.12, .95, .05, M.dunkelholz, X0 - .12 - i * .17, 5.95, z);
    for (const z of [-3.1, 2]) box(.12, 1.7, .12, M.balken, X0 - 1.3, 7.2, z); const mk = box(1.7, .05, 5.6, M.milch, X0 - .75, 8.1, -.55); mk.rotation.z = .12;
    box(.06, .95, 3.3, M.milch, X0 - .02, 3.2, -2.42); box(.1, .07, 3.4, M.metall, X0 - .02, 3.7, -2.42);
    if (!winter) { L.blumen(X0 - 1.55, 6.38, -4.05, X0 - 1.55, 2.95, LILA, .85); L.blumen(X0 - .2, 3.68, -4.05, X0 - .2, -.8, LILA, .7); } else { L.blumen(X0 - 1.55, 6.38, -4.05, X0 - 1.55, 2.95, [[.33, .3, .2], [.58, .2, .88], [.35, .3, .16]], .5); }

    /* Terrasse West mit Glasdach, Wintergarten Südwest */
    box(2.6, .55, 5.2, M.sockel, X0 - 1.3, .28, 1.9); box(2.6, .06, 5.2, M.pflaster, X0 - 1.3, .58, 1.9);
    const gl = box(2.9, .06, 5.4, M.milch, X0 - 1.4, 2.95, 1.9); gl.rotation.z = .1; for (let i = 0; i < 6; i++) { const s = box(2.9, .09, .07, M.weiss, X0 - 1.4, 3.02, -.75 + i * 1.06); s.rotation.z = .1; }
    for (const z of [-.75, 1.05, 2.8]) box(.1, 2.3, .1, M.weiss, X0 - 2.6, 1.7, z); box(.05, .85, 3.6, M.milch, X0 - 2.6, 1.05, 1.05);
    const wg = { x: -4.6, z: W + 1.75, w: 5.6, d: 3.5 }; box(wg.w, .55, wg.d, M.sockel, wg.x, .28, wg.z); box(wg.w - .1, .05, wg.d - .1, M.pflaster, wg.x, .58, wg.z);
    for (let i = 0; i <= 5; i++) { const x = wg.x - wg.w / 2 + i * wg.w / 5; box(.1, 2.2, .1, M.weiss, x, 1.65, wg.z + wg.d / 2); const s = box(.09, .11, wg.d + .3, M.weiss, x, 3.0, wg.z); s.rotation.x = .16; }
    for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) box(.1, 2.3, .1, M.weiss, wg.x + s * wg.w / 2, 1.7, wg.z - wg.d / 2 + i * wg.d / 3);
    box(wg.w, 2.15, .03, M.glas, wg.x, 1.68, wg.z + wg.d / 2); for (const s of [-1, 1]) box(.03, 2.3, wg.d, M.glas, wg.x + s * wg.w / 2, 1.7, wg.z); box(wg.w, .1, .12, M.weiss, wg.x, 2.75, wg.z + wg.d / 2); box(wg.w, .5, .06, M.weiss, wg.x, .82, wg.z + wg.d / 2);
    const wd = box(wg.w + .2, .04, wg.d + .3, winter ? M.schnee : M.glas, wg.x, 3.07, wg.z); wd.rotation.x = .16;
    box(3.4, .08, 1.1, M.lerche, wg.x, 1.32, wg.z); for (const s of [-1.3, 1.3]) box(.1, .72, .8, M.weiss, wg.x + s, .94, wg.z);
    box(3.6, .1, 1.2, M.weiss, -4.2, 2.78, W + .6); box(3.6, .9, .05, M.milch, -4.2, 3.55, W + 1.2); box(3.7, .07, .09, M.metall, -4.2, 4.03, W + 1.2); for (const s of [-1.8, 1.8]) box(.05, .9, 1.2, M.milch, -4.2 + s, 3.55, W + .6);
    if (!winter) { L.blumen(-6.1, 4.0, W + 1.32, -2.3, W + 1.32, BUNT, .5); L.blumen(-7.3, .75, W + 3.95, -1.9, W + 3.95, BUNT, .6); }
    for (let i = 0; i < 5; i++) box(1.5, .16, .34, M.lerche, X0 - .75, .1 + i * .13, -1.05 - (4 - i) * .34);

    /* Garten */
    if (!o.ohneBoden) { const r = 27, s = add(new T.CylinderGeometry(r, r - .7, 1.1, 96), [M.erde, M.rasen, M.erde], 0, -.56, 6); s.castShadow = false; }
    const px = 2.5, pz = 17.5; box(12.2, .1, 7.2, M.pflaster, px, .05, pz); box(8.6, .12, 4.1, M.weiss, px, .09, pz); add(new T.PlaneGeometry(8.1, 3.6), winter ? M.schnee : M.wasser, px, .17, pz).rotation.x = -Math.PI / 2;
    for (let i = 0; i < 4; i++) { const r = 2.55 - i * .1, g = new T.CylinderGeometry(r, r, 1.75, 28, 1, true, -Math.PI / 2, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(0); const m = add(g, M.halle, px - 3.6 + i * 1.75 + (winter ? 0 : -(i * 1.05)), .1, pz); m.scale.y = .62; m.rotation.x = 0; for (const e of [-.87, .87]) { const b = add(new T.TorusGeometry(r, .05, 6, 28, Math.PI), M.metall, m.position.x + e, .1, pz); b.rotation.y = Math.PI / 2; b.scale.y = .62; } }
    const hut = (x, z) => { box(5, 2.3, 4, M.lerche, x, 1.15, z); const hz = 2.75, hh = 1.5; for (const s of [1, -1]) { const m = winter ? M.schnee : M.dach(2.8, 1.5), d = box(6, .14, Math.hypot(hz, hh) + .1, m, x, 2.2 + hh / 2, z + s * hz / 2); d.rotation.x = s * Math.atan(hh / hz); } const sh = new T.Shape([new T.Vector2(-2, 0), new T.Vector2(2, 0), new T.Vector2(0, 1.15)]); for (const e of [-2.5, 2.42]) { const g = new T.ExtrudeGeometry(sh, { depth: .08, bevelEnabled: false }); g.rotateY(-Math.PI / 2); add(g, M.lerche, x + e + .08, 2.3, z); } box(.08, 1.9, 1.1, M.balken, x + 2.52, .95, z); }; hut(-9.5, 20.5);
    const R = L.R; for (let i = 0; i < 26; i++) { const t = i / 25, x = -2.5 + t * 15, z = 22.2 - Math.pow(t, 2.2) * 5, s = add(new T.IcosahedronGeometry(.42 + R() * .28, 0), M.stein, x, .3, z); s.rotation.set(R() * 3, R() * 3, R() * 3); }
    const busch = (x, z, r, h) => { L.kugel(x, r * .75, z, r, r * .85, r, 260 * r, .12, h || .28, .34, .28, winter); };
    for (let i = 0; i < 17; i++) busch(-3 + i * 1.02, 23.8 - Math.pow(i / 16, 2) * 5.2 + R(), .6 + R() * .5, [.27, .31, .23, .95][i % 4]);
    for (const x of [-.8, .6, 2.1, 3.7, 5.4]) busch(x, 8.4 + R() * .5, .75 + R() * .25, x === 2.1 ? .97 : .3);
    const baum = (x, z, h, r) => { const s = add(new T.CylinderGeometry(.13, .22, h, 7), M.stamm, x, h / 2, z); s.rotation.z = (R() - .5) * .12; if (winter) { for (let i = 0; i < 26; i++) { const a = add(new T.CylinderGeometry(.018, .05, r * 1.25, 4), M.stamm, x + (R() - .5) * r * .7, h + r * (.1 + R() * .5), z + (R() - .5) * r * .7); a.rotation.set((R() - .5) * 2, 0, (R() - .5) * 2); } L.kugel(x, h + r * .55, z, r * .9, r * .7, r * .9, 60 * r, .1, .08, .15, .5, true); } else for (let i = 0; i < 5; i++) L.kugel(x + (R() - .5) * r, h + r * .5 + (R() - .5) * r * .7, z + (R() - .5) * r, r * .68, r * .6, r * .68, 330 * r * .7, .15, .26, .36, .3); };
    const fichte = (x, z, h, r, b) => { add(new T.CylinderGeometry(.12, .2, h * .5, 6), M.stamm, x, h * .25, z); L.fichte(x, z, h, r, winter, b); };
    fichte(2.2, 11.6, 9, 1.7, true); fichte(-.5, 12.6, 7, 1.4); fichte(17, 10, 10, 2, true); fichte(19.5, 4, 8, 1.7);
    baum(-14, -5, 2.6, 2.6); baum(-17, 1.5, 1.9, 1.9); baum(-13.5, 6, 1.6, 1.6); baum(-18.5, 9, 1.8, 1.8); baum(13, -8, 3, 2.8); baum(4, -12.5, 2.8, 2.6); baum(14, 15, 1.8, 1.8); baum(-6, -13, 2.4, 2.4);
    box(4.5, 2.4, 5, M.wand, 1.5, 1.2, -8.3); G.add(L.mesh());

    G.userData.M = M; return G;
  }

  /* Feste Ansicht vom Südbalkon für den Einstieg (wird einmal vorberechnet) */
  function balkonblick(T, winter) {
    const M = kit(T, winter), G = new T.Group(), L = Laub(T, M, 5), R = L.R, D = Math.PI / 180, add = (g, m, x, y, z) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = !m.transparent; o.receiveShadow = true; G.add(o); return o; };
    const AUGE = 2.9, at = (az, d) => [Math.sin(az * D) * d, -Math.cos(az * D) * d];          // z = Süden
    M.rasen.map.repeat.set(16, 16); const ring = new T.RingGeometry(1, 34, 128, 6); { const p = ring.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x), f = r > 30 ? 1 + .045 * Math.sin(a * 7) + .03 * Math.sin(a * 17) : 1; p.setXY(i, x * f, y * f); } } ring.rotateX(-Math.PI / 2); add(ring, M.rasen, 0, 0, 0);
    const [px, pz] = at(161, 23), ry = -9 * D; const pool = new T.Group(); pool.position.set(px, 0, pz); pool.rotation.y = ry; G.add(pool); const pb = (w, h, d, m, x, y, z) => { const o = add(new T.BoxGeometry(w, h, d), m, x, y, z); pool.add(o); return o; };
    pb(15, .1, 8, M.pflaster, 0, .05, 0); pb(10.4, .14, 5.2, M.weiss, 0, .1, 0); pb(9.8, .16, 4.6, winter ? M.schnee : M.wasser, 0, .11, 0);
    for (let i = 0; i < 3; i++) { const g = new T.CylinderGeometry(2.9 - i * .12, 2.9 - i * .12, 1.8, 30, 1, true, -Math.PI / 2, Math.PI); g.rotateZ(Math.PI / 2); const m = add(g, M.halle, -4.6 + i * .7, .1, 0); m.scale.y = .6; pool.add(m); for (const e of [-.9, .9]) { const b = add(new T.TorusGeometry(2.9 - i * .12, .05, 6, 40, Math.PI), M.metall, -4.6 + i * .7 + e, .1, 0); b.rotation.y = Math.PI / 2; b.scale.y = .6; pool.add(b); } }
    for (let i = 0; i < 150; i++) { const a = 132 + i * .42 + R() * .2, [x, z] = at(a, 28.4 + R() * .7), s = add(new T.IcosahedronGeometry(.3 + R() * .32, 0), M.stein, x, .28, z); s.rotation.set(R() * 3, R() * 3, R() * 3); s.scale.set(.8 + R() * .7, .7 + R() * .6, 1); }
    const busch = (a, d, r, h, l) => { const [x, z] = at(a, d); L.kugel(x, r * .7, z, r, r * .85, r, 420 * r, .1, h, .34, l || .27, winter); };
    for (let a = 80; a < 272; a += 1.55) busch(a + R(), 30.5 + R() * 2.4, .65 + R() * .75, [.27, .31, .24, .29, .18][Math.floor(R() * 5)], .2 + R() * .12);
    if (!winter) for (let i = 0; i < 60; i++) { const [x, z] = at(130 + R() * 66, 29.6 + R() * .8); L.kugel(x, .55 + R() * .5, z, .42, .3, .42, 130, .055, [.9, .8, .13, .98][i % 4], .6, .55); }
    const fichte = (a, d, h, r, b) => { const [x, z] = at(a, d); add(new T.CylinderGeometry(.12, .2, h * .5, 6), M.stamm, x, h * .25, z); L.fichte(x, z, h, r, winter, b); };
    const baum = (a, d, h, r) => { const [x, z] = at(a, d); add(new T.CylinderGeometry(.12, .22, h, 7), M.stamm, x, h / 2, z); if (winter) { for (let i = 0; i < 110; i++) { const s = add(new T.CylinderGeometry(.008, .026, r * 1.2, 4), M.stamm, x + (R() - .5) * r, h + r * (R() * .8), z + (R() - .5) * r); s.rotation.set((R() - .5) * 2.2, 0, (R() - .5) * 2.2); } L.kugel(x, h + r * .5, z, r, r * .75, r, 45 * r, .06, .08, .15, .5, true); } else for (let i = 0; i < 7; i++) L.kugel(x + (R() - .5) * r * 1.2, h + r * .5 + (R() - .5) * r * .8, z + (R() - .5) * r * 1.2, r * .62, r * .55, r * .62, 330 * r * .6, .13, .25, .36, .27); };
    fichte(88.5, 21, 7.4, 1.6, true); fichte(94, 25, 5.8, 1.35); baum(114, 27, 1.5, 1.5); baum(137, 31, 1.4, 1.3); fichte(148.5, 30, 5.4, 1.2, true); baum(190, 30, 1.5, 1.6); fichte(203, 28, 5, 1.15); baum(227, 27, 1.5, 1.6); baum(250, 24, 1.8, 2); fichte(263, 20, 7.2, 1.6, true);
    // Balkonkasten: rund ums Auge, damit er im Panorama gerade bleibt
    const rk = 2.3, el = -8.1, yk = AUGE + Math.tan(el * D) * rk; for (const [y, r, m] of [[yk - .055, .011, M.metall], [yk - .5, .02, M.metall]]) { const t = add(new T.TorusGeometry(rk, r, 10, 400), m, 0, y, 0); t.rotation.x = Math.PI / 2; } const gg = new T.CylinderGeometry(rk, rk, .5, 200, 1, true); add(gg, M.milch, 0, yk - .27, 0);
    for (let a = 78; a < 274; a += .0085 * (winter ? 1.5 : 1)) { const f = Math.sin(a * .35) + Math.sin(a * .83 + 2) * .6, h = R(), r = rk - .10 + (R() - .5) * .16, [x, z] = at(a, r), y = yk - .10 + (h - .5) * (.17 + .02 * f) + .012 * f, g = R() < .33 || winter, c = LILA.concat([[.0, .0, .9]])[Math.floor((Math.sin(a * .55) * .5 + .5) * 3.2 + R() * 1.7) % 5]; const w = winter && h > .55; L.art(winter ? 1 : g ? 0 : 2); L.blatt(x, y, z, -x / rk + (R() - .5) * .8, .7, -z / rk + (R() - .5) * .8, (winter ? .017 : g ? .0125 : .0098) * (.8 + R() * .6), w ? .58 : g ? .29 : c[0], w ? .2 : g ? .34 : c[1], w ? .88 : g ? .17 + R() * .15 : c[2] + R() * .1); }
    G.add(L.mesh()); G.userData.auge = AUGE; return G;
  }
  window.Haus3D = { baue, balkonblick };
})();
