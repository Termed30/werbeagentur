"use strict";
/* Empfängerseite: lädt die verschlüsselte Datei, entschlüsselt sie im Browser.
   Der Schlüssel steht nur hinter dem # im Link und geht nie an einen Server. */
const $ = (id) => document.getElementById(id);
const RAW = (() => {
  const p = new URLSearchParams(location.search).get("api");
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return local && p && /^http:\/\/127\.0\.0\.1:\d+$/.test(p) ? p + "/raw" : "https://raw.githubusercontent.com/Termed30/termed-transfer-share/main";
})();
const SAFE = /^(application\/pdf|image\/(png|jpeg|gif|webp|avif)|audio\/[\w.+-]+|video\/(mp4|webm|quicktime)|text\/plain)$/;
const fmtSize = (n) => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

function fail(title, text) {
  $("state").innerHTML = "";
  const h = document.createElement("h1"); h.textContent = title;
  const p = document.createElement("p"); p.className = "sub"; p.textContent = text;
  $("state").append(h, p); $("state").hidden = false; $("file").hidden = true;
}

async function fetchWithProgress(url) {
  const r = await fetch(url, {cache: "no-store", referrerPolicy: "no-referrer"});
  if (r.status === 404) throw Object.assign(new Error("404"), {code: 404});
  if (!r.ok) throw new Error("HTTP " + r.status);
  const total = +r.headers.get("content-length") || 0;
  if (!r.body || !total) return new Uint8Array(await r.arrayBuffer());
  const reader = r.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const {done, value} = await reader.read(); if (done) break;
    parts.push(value); got += value.length;
    $("progress").textContent = Math.min(100, Math.round(got / total * 100)) + " %";
  }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// Große Dateien vom Speicher-Server (Hostinger): direkter Download, kein Laden in den Browser
const FILES = (() => {
  const o = new URLSearchParams(location.search).get("files");
  return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && o && /^http:\/\/127\.0\.0\.1:\d+\//.test(o) ? o : "https://files.termed.digital/api.php";
})();
const fmtDate = (sec) => new Date(sec * 1000).toLocaleDateString("de-AT", {day: "numeric", month: "long"});
async function bigShare(sid) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(sid)) return fail("Link unvollständig", "Bitte den ganzen Link kopieren.");
  let info, t = "";
  const get = async () => {
    const r = await fetch(`${FILES}?s=${sid}&info=1${t ? "&t=" + t : ""}`, {cache: "no-store", referrerPolicy: "no-referrer"});
    if (r.status === 404) return null;
    if (!r.ok) throw new Error();
    return r.json();
  };
  try { info = await get(); } catch { return fail("Laden ging nicht", "Keine Verbindung. Bitte später nochmal versuchen."); }
  if (!info) return fail("Link abgelaufen", "Diese Dateien wurden gelöscht oder der Link ist nicht mehr gültig.");
  document.querySelector(".foot span").textContent = "Sicher übertragen";
  if (info.locked) {
    // Passwortgeschützt: erst entsperren, dann Liste zeigen
    $("state").innerHTML = `<h1>${info.ptitle ? esc(info.ptitle) : info.count > 1 ? info.count + " Dateien für dich" : "Datei für dich"}</h1><p class="sub">${info.from ? esc(info.from) + " hat den Link mit einem Passwort geschützt." : "Dieser Link ist mit einem Passwort geschützt."}</p><form id="pwf" class="pwf"><input id="pwi" type="password" placeholder="Passwort" autocomplete="off" required><button class="btn primary big" type="submit">Öffnen</button><p class="msg" id="pwm" hidden></p></form>`;
    $("pwi").focus();
    await new Promise((done) => $("pwf").addEventListener("submit", async (e) => {
      e.preventDefault(); $("pwm").hidden = true;
      const r = await fetch(`${FILES}?s=${sid}&unlock=1`, {method: "POST", body: JSON.stringify({pw: $("pwi").value})}).catch(() => null);
      if (!r || !r.ok) { $("pwm").textContent = r && r.status === 403 ? "Passwort stimmt nicht." : "Keine Verbindung."; $("pwm").hidden = false; $("pwi").select(); return; }
      t = (await r.json()).t; info = await get(); done();
    }));
    if (!info) return fail("Link abgelaufen", "Diese Dateien wurden gelöscht oder der Link ist nicht mehr gültig.");
  }
  const files = info.files || [{i: 0, name: info.name, size: info.size, mime: info.mime, title: info.title}];
  const link = (f, inline) => `${FILES}?s=${sid}&f=${f.i}${t ? "&t=" + t : ""}${inline ? "&inline=1" : ""}`;
  const typeOf = (f) => SAFE.test(f.mime) && !/\.svg$/i.test(f.name) ? f.mime : "";
  const total = files.reduce((a, f) => a + f.size, 0);
  $("info").textContent = [files.length > 1 ? files.length + " Dateien" : (files[0].title ? files[0].name : null), fmtSize(total), "verfügbar bis " + fmtDate(info.exp)].filter(Boolean).join(" · ");
  if (info.from) document.querySelector(".from").textContent = `${info.from} hat dir ${files.length > 1 ? "Dateien" : "eine Datei"} geschickt`;
  else if (files.length > 1) document.querySelector(".from").textContent = "Tobias hat dir Dateien geschickt";
  const pv = $("preview");
  if (info.msg) { const m = document.createElement("p"); m.className = "note"; m.textContent = info.msg; pv.before(m); }
  if (files.length === 1) {
    const f = files[0], type = typeOf(f), src = link(f, true);
    document.title = (info.ptitle || f.name) + " · Termed"; $("name").textContent = info.ptitle || f.title || f.name;
    $("dl").href = link(f); $("dl").removeAttribute("download");
    if (type.startsWith("image/") && f.size < 20 * 1048576) { const i = new Image(); i.src = src; i.alt = ""; i.className = "pv-img"; pv.append(i); }
    else if (type.startsWith("audio/")) { const a = document.createElement("audio"); a.controls = true; a.preload = "none"; a.src = src; a.className = "pv-audio"; pv.append(a); }
    else if (type.startsWith("video/")) { const v = document.createElement("video"); v.controls = true; v.playsInline = true; v.preload = "metadata"; v.src = src; v.className = "pv-img"; pv.append(v); }
  } else {
    document.title = (info.ptitle || files.length + " Dateien") + " · Termed"; $("name").textContent = info.ptitle || files.length + " Dateien";
    const ul = document.createElement("ul"); ul.className = "files";
    for (const f of files) {
      const li = document.createElement("li"), type = typeOf(f);
      const th = document.createElement("span"); th.className = "fth";
      if (type.startsWith("image/") && f.size < 15 * 1048576) { const i = new Image(); i.src = link(f, true); i.alt = ""; i.loading = "lazy"; i.onerror = () => (th.textContent = (f.name.split(".").pop() || "").toUpperCase().slice(0, 4)); th.append(i); }
      else th.textContent = (f.name.split(".").pop() || "").toUpperCase().slice(0, 4);
      const tx = document.createElement("span"); tx.className = "ftx";
      const n = document.createElement("b"); n.textContent = f.title || f.name;
      const z = document.createElement("small"); z.textContent = fmtSize(f.size);
      tx.append(n, z);
      const a = document.createElement("a"); a.className = "btn small"; a.href = link(f); a.textContent = "Laden";
      li.append(th, tx, a); ul.append(li);
    }
    pv.append(ul);
    $("dl").textContent = `Alle ${files.length} herunterladen`; $("dl").href = "#";
    $("dl").addEventListener("click", async (e) => {
      e.preventDefault();
      for (const f of files) { const a = document.createElement("a"); a.href = link(f); a.rel = "noopener"; document.body.append(a); a.click(); a.remove(); await new Promise((r) => setTimeout(r, 900)); }
    });
  }
  document.querySelector(".foot span").textContent = "Sicher übertragen";
  $("state").hidden = true; $("file").hidden = false;
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

(async () => {
  const h = new URLSearchParams(location.search).get("h");
  if (h) return bigShare(h);
  const m = location.hash.slice(1).match(/^([\w-]{8,})\.([\w-]{40,})$/);
  if (!m) return fail("Link unvollständig", "Bitte den ganzen Link kopieren, auch den Teil nach dem #.");
  let data;
  try { data = await fetchWithProgress(`${RAW}/s/${m[1]}.bin`); }
  catch (e) { return e.code === 404 ? fail("Link abgelaufen", "Diese Datei wurde gelöscht oder der Link ist nicht mehr gültig.") : fail("Laden ging nicht", "Keine Verbindung. Bitte später nochmal versuchen."); }
  let plain;
  try {
    const key = await crypto.subtle.importKey("raw", unb64u(m[2]), "AES-GCM", false, ["decrypt"]);
    plain = new Uint8Array(await crypto.subtle.decrypt({name: "AES-GCM", iv: data.slice(0, 12)}, key, data.slice(12)));
  } catch { return fail("Link unvollständig", "Der Schlüssel im Link passt nicht. Bitte den ganzen Link kopieren."); }
  const len = new DataView(plain.buffer).getUint32(0);
  const meta = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + len)));
  if (meta.e && new Date(meta.e) < new Date()) return fail("Link abgelaufen", "Dieser Link war bis " + new Date(meta.e).toLocaleDateString("de-AT", {day: "numeric", month: "long"}) + " gültig.");
  const type = SAFE.test(meta.t) && !/\.svg$/i.test(meta.n) ? meta.t : "application/octet-stream";
  const url = URL.createObjectURL(new Blob([plain.subarray(4 + len)], {type}));

  document.title = meta.n + " · Termed";
  $("name").textContent = meta.ti || meta.n;
  $("info").textContent = [meta.ti ? meta.n : null, fmtSize(meta.s), meta.e ? "verfügbar bis " + new Date(meta.e).toLocaleDateString("de-AT", {day: "numeric", month: "long"}) : null].filter(Boolean).join(" · ");
  $("dl").href = url; $("dl").download = meta.n;
  const pv = $("preview");
  if (type.startsWith("image/")) { const i = new Image(); i.src = url; i.alt = ""; i.className = "pv-img"; pv.append(i); }
  else if (type.startsWith("audio/")) { const a = document.createElement("audio"); a.controls = true; a.src = url; a.className = "pv-audio"; pv.append(a); }
  else if (type.startsWith("video/")) { const v = document.createElement("video"); v.controls = true; v.playsInline = true; v.src = url; v.className = "pv-img"; pv.append(v); }
  $("state").hidden = true; $("file").hidden = false;
})();

addEventListener("hashchange", () => location.reload());
