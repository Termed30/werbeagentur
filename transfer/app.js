"use strict";
/* Termed Transfer: Links, Texte, Sprachnachrichten und Dateien zwischen Geräten.
   Speicher: privates GitHub-Repo, Zugriff über einen Fine-grained-Token,
   der nur verschlüsselt (Passwort, PBKDF2 + AES-GCM) in vault.json liegt. */

const OWNER = "Termed30", REPO = "termed-transfer-data", SHARE_REPO = "termed-transfer-share", BIG_REPO = "termed-transfer-big";
const GITHUB_BIG_MAX = 2048; // MB: Obergrenze für den GitHub-Ausweichweg (schützt das Konto)
const MAX_MB = 25, INLINE_TEXT = 4000, POLL_MS = 20000, IDLE_LOCK_MS = 30 * 60 * 1000;
const K = {vault: "tt-vault", token: "tt-token"};
const $ = (id) => document.getElementById(id);

const RAW_SHARE = (() => {
  const p = new URLSearchParams(location.search).get("api");
  return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && p && /^http:\/\/127\.0\.0\.1:\d+$/.test(p) ? p + "/raw" : "https://raw.githubusercontent.com/Termed30/termed-transfer-share/main";
})();
const API = (() => {
  const p = new URLSearchParams(location.search).get("api");
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return local && p && /^http:\/\/127\.0\.0\.1:\d+$/.test(p) ? p : "https://api.github.com";
})();

const store = {
  get(k, s = localStorage) { try { return s.getItem(k); } catch { return null; } },
  set(k, v, s = localStorage) { try { s.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch {} },
};

let FILES = null; // {url, key}: Speicher-Server auf Hostinger für große Dateien
let TOKEN = null, REMEMBER = false, ROLE = "owner", GUEST = null, ENTRIES = [];
let items = [], indexSha = null, filter = "all", query = "";
let seen = new Set(), fresh = new Set();
const blobs = new Map();
let view = (() => { try { return localStorage.getItem("tt-view") || "list"; } catch { return "list"; } })();
let curId = null, shownItems = [];

/* ---------- Hilfen ---------- */
const enc = (s) => new TextEncoder().encode(s);
const b64 = (buf) => { let s = "", a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmtSize = (n) => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
const time = (d) => d.toLocaleTimeString("de-AT", {hour: "2-digit", minute: "2-digit"});
const tcode = (d) => d.toLocaleTimeString("de-AT", {hour: "2-digit", minute: "2-digit", second: "2-digit"});
const fmtDur = (s) => !isFinite(s) || s < 0 ? "" : s < 60 ? Math.ceil(s) + " s" : s < 3600 ? Math.floor(s / 60) + " min " + String(Math.ceil(s % 60)).padStart(2, "0") + " s" : Math.floor(s / 3600) + " h " + Math.round((s % 3600) / 60) + " min";
function device() {
  const u = navigator.userAgent;
  if (/iPhone/.test(u)) return "iPhone";
  if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(u)) return "Android";
  if (/Windows/.test(u)) return "Windows-PC";
  if (/Macintosh/.test(u)) return "Mac";
  return "Gerät";
}
function toast(t, action, onAction, ms = 2400) {
  const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t);
  if (action) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = action;
    b.onclick = () => { el.hidden = true; onAction(); }; el.append(b);
  }
  toast.t = setTimeout(() => (el.hidden = true), ms);
}
function syncText(t) { $("sync").textContent = t || ""; }

/* ---------- Verschlüsselung ---------- */
async function keyFrom(pw, salt, iter) {
  const base = await crypto.subtle.importKey("raw", enc(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name: "PBKDF2", salt, iterations: iter, hash: "SHA-256"}, base, {name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]);
}
async function seal(token, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 600000;
  const ct = await crypto.subtle.encrypt({name: "AES-GCM", iv}, await keyFrom(pw, salt, iter), enc(token));
  return {iter, salt: b64(salt), iv: b64(iv), ct: b64(ct)};
}
async function open_(vault, pw) {
  const key = await keyFrom(pw, unb64(vault.salt), vault.iter);
  const pt = await crypto.subtle.decrypt({name: "AES-GCM", iv: unb64(vault.iv)}, key, unb64(vault.ct));
  return new TextDecoder().decode(pt);
}
const entriesOf = (v) => !v ? [] : v.v === 2 ? v.entries : [{role: "owner", name: "Tobias", ...v}];
async function loadVault() {
  // 1. Online im öffentlichen Teilen-Repo (ohne Anmeldung lesbar), 2. Datei neben der Seite, 3. dieses Gerät
  try {
    const r = await fetch(`${API}/repos/${OWNER}/${SHARE_REPO}/contents/vault.json`, {cache: "no-store", headers: {Accept: "application/vnd.github.raw+json"}});
    if (r.ok) return entriesOf(await r.json());
  } catch {}
  try { const r = await fetch(RAW_SHARE + "/vault.json", {cache: "no-store"}); if (r.ok) return entriesOf(await r.json()); } catch {}
  try { const r = await fetch("vault.json", {cache: "no-store"}); if (r.ok) return entriesOf(await r.json()); } catch {}
  const l = store.get(K.vault); return l ? entriesOf(JSON.parse(l)) : [];
}
async function saveVault(entries) {
  const body = {v: 2, entries};
  store.set(K.vault, JSON.stringify(body));
  let sha; try { sha = (await gh(cpath("vault.json"), {repo: SHARE_REPO})).sha; } catch (e) { if (e.status !== 404) throw e; }
  await gh(cpath("vault.json"), {method: "PUT", repo: SHARE_REPO, body: {message: "Zugänge aktualisiert", content: b64(enc(JSON.stringify(body))), ...(sha ? {sha} : {})}});
  ENTRIES = entries;
}
async function unlockWith(pw) {
  const list = await loadVault(); if (!list.length) return null;
  for (const e of list) { try { return {token: await open_(e, pw), role: e.role, name: e.name, list}; } catch {} }
  throw Object.assign(new Error("Passwort"), {name: "OperationError"});
}

/* ---------- GitHub ---------- */
class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function gh(path, {method = "GET", body, raw, token = TOKEN, repo = REPO} = {}) {
  const r = await fetch(`${API}/repos/${OWNER}/${repo}${path}`, {
    method, cache: "no-store",
    headers: {Authorization: `Bearer ${token}`, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", ...(body ? {"Content-Type": "application/json"} : {})},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) { if (TOKEN && token === TOKEN) onAuthFail(); throw new ApiError(401, "Schlüssel ungültig"); }
  if (!r.ok) throw new ApiError(r.status, `GitHub ${r.status}`);
  return raw ? r.blob() : r.status === 204 ? null : r.json();
}
const cpath = (p) => "/contents/" + p.split("/").map(encodeURIComponent).join("/");

async function readIndex() {
  const j = await gh(cpath("items.json"));
  const txt = j.content ? new TextDecoder().decode(unb64(j.content)) : await (await gh(cpath("items.json"), {raw: true})).text();
  const data = JSON.parse(txt);
  return {list: data.items || [], sha: j.sha};
}
async function mutateIndex(fn, msg) {
  for (let i = 0; i < 5; i++) {
    const {list, sha} = await readIndex();
    const next = fn(list.slice());
    try {
      const r = await gh(cpath("items.json"), {method: "PUT", body: {message: msg, sha, content: b64(enc(JSON.stringify({items: next}, null, 1)))}});
      items = next; indexSha = r.content.sha; render(); return;
    } catch (e) { if (e.status !== 409 && e.status !== 422) throw e; await new Promise((r) => setTimeout(r, 300 + i * 400)); }
  }
  throw new Error("Verzeichnis konnte nicht gespeichert werden");
}

async function putFile(path, base64, onProgress, repo = REPO) {
  for (let i = 0; ; i++) {
    try { return await putOnce(path, base64, onProgress, repo); }
    catch (e) { if (i >= 3 || ![409, 422, 502, 503].includes(e.status)) throw e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
  }
}
function putOnce(path, base64, onProgress, repo) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `${API}/repos/${OWNER}/${repo}${cpath(path)}`);
    x.setRequestHeader("Authorization", `Bearer ${TOKEN}`);
    x.setRequestHeader("Accept", "application/vnd.github+json");
    x.setRequestHeader("Content-Type", "application/json");
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      if (x.status === 401) { onAuthFail(); return reject(new ApiError(401, "Schlüssel ungültig")); }
      x.status < 300 ? resolve(JSON.parse(x.responseText)) : reject(new ApiError(x.status, `GitHub ${x.status}`));
    };
    x.onerror = () => reject(new Error("Keine Verbindung"));
    x.send(JSON.stringify({message: "Datei: " + path.split("/").pop(), content: base64}));
  });
}

/* ---------- Große Dateien über GitHub, in Stücken (Ausweichweg) ---------- */
const GCH = 16 * 1048576; // 16 MB pro Stück (als base64 ~21 MB pro Anfrage)
const gpart = (n) => String(n).padStart(4, "0");
const sliceB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(blob); });
async function githubBig(f, row) {
  // Prüfen, ob der Schlüssel das Groß-Repo beschreiben darf (sonst klare Meldung)
  try { await gh(cpath("README.md"), {repo: BIG_REPO}); }
  catch (e) { if (e.status === 404 || e.status === 403) throw new Error("Für große Dateien am Firmen-Laptop muss das Repo termed-transfer-big noch zum GitHub-Schlüssel hinzugefügt werden (einmalig)."); throw e; }
  const gid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), total = Math.ceil(f.size / GCH) || 1;
  for (let n = 0; n < total; n++) {
    let tries = 0;
    for (;;) {
      try { await putFile(`b/${gid}/${gpart(n)}`, await sliceB64(f.slice(n * GCH, (n + 1) * GCH)), (p) => row.progress((n + p) / total * 0.98), BIG_REPO); break; }
      catch (e) { if (++tries > 4) throw e; await new Promise((r) => setTimeout(r, 1000 * tries)); }
    }
  }
  return {gid, chunks: total};
}
async function githubBigBlob(it) {
  const parts = [];
  for (let n = 0; n < it.chunks; n++) parts.push(await gh(cpath(`b/${it.gid}/${gpart(n)}`), {raw: true, repo: BIG_REPO}));
  return new Blob(parts, {type: safeType(it)});
}
async function githubBigDelete(it) {
  for (let n = 0; n < it.chunks; n++) {
    try { const j = await gh(cpath(`b/${it.gid}/${gpart(n)}`), {repo: BIG_REPO}); await gh(cpath(`b/${it.gid}/${gpart(n)}`), {method: "DELETE", repo: BIG_REPO, body: {message: "Stück gelöscht", sha: j.sha}}); }
    catch (e) { if (e.status !== 404) throw e; }
  }
}

/* ---------- Dateitypen ---------- */
const EXT = {
  audio: "opus ogg oga m4a mp3 wav aac amr flac weba", image: "jpg jpeg png gif webp heic heif svg avif",
  video: "mp4 mov m4v webm avi mkv", pdf: "pdf", doc: "doc docx odt rtf pages txt md", sheet: "xls xlsx csv numbers ods", slides: "ppt pptx key odp", zip: "zip rar 7z",
};
const MIME = {opus: "audio/ogg", ogg: "audio/ogg", oga: "audio/ogg", m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", aac: "audio/aac", pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", heic: "image/heic", txt: "text/plain", md: "text/plain", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm"};
const ext = (n) => (n.match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
function kindOf(name, mime = "") {
  const e = ext(name);
  for (const [k, list] of Object.entries(EXT)) if (list.split(" ").includes(e)) return k;
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "other";
}
function waTitle(name) {
  let m = name.match(/^PTT-(\d{4})(\d{2})(\d{2})-WA/i);
  if (m) return {title: "WhatsApp-Sprachnachricht", note: `${+m[3]}.${+m[2]}.${m[1]}`};
  m = name.match(/WhatsApp (?:Audio|Ptt) (\d{4})-(\d{2})-(\d{2}) (?:at|um) (\d{1,2})\.(\d{2})/i);
  if (m) return {title: "WhatsApp-Sprachnachricht", note: `${+m[3]}.${+m[2]}.${m[1]}, ${m[4]}:${m[5]}`};
  return null;
}
const filterOf = (it) => it.type === "folder" ? "folder" : it.type === "pkg" ? "pkg" : it.type === "link" ? "link" : it.type === "text" ? "text" : it.kind === "audio" ? "audio" : it.kind === "image" ? "image" : "file";

/* ---------- Speicher-Server (Hostinger) ---------- */
async function loadFiles() {
  FILES = null;
  try {
    const c = JSON.parse(await (await gh(cpath("config.json"), {raw: true})).text());
    if (c.files?.url && c.files?.key) FILES = c.files;
    const o = new URLSearchParams(location.search).get("files");
    if (FILES && o && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^http:\/\/127\.0\.0\.1:\d+\//.test(o)) FILES.url = o;
  } catch {}
  // Ist die Hauptadresse gesperrt (z. B. Firmen-Firewall), auf die Zweitadresse ausweichen
  if (FILES && /files\.termed\.digital/.test(FILES.url)) {
    const reach = (u) => Promise.race([fetch(u + "?a=space", {cache: "no-store", headers: {"X-Key": FILES.key}}).then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), 6000))]);
    if (!(await reach(FILES.url))) {
      const alt = FILES.url.replace("files.termed.digital", "studio.termed.digital");
      if (await reach(alt)) FILES.url = alt;
    }
  }
}
async function fs(params, {method = "GET", body} = {}) {
  const r = await fetch(`${FILES.url}?${new URLSearchParams(params)}`, {method, cache: "no-store", headers: {"X-Key": FILES.key, ...(body ? {"Content-Type": "application/json"} : {})}, body: body ? JSON.stringify(body) : undefined});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, j.error === "speicher voll" ? "Speicher bei Hostinger ist voll" : "Server " + r.status + (j.error ? ` (${j.error})` : ""));
  return j;
}
async function ticketUrl(it, inline) {
  const {t} = await fs({a: "ticket", id: it.hid});
  return `${FILES.url}?${new URLSearchParams({a: "dl", id: it.hid, t, ...(inline ? {inline: 1} : {}), ...(inline && it.pv ? {pv: 1} : {})})}`;
}
function putChunk(id, off, blob, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `${FILES.url}?${new URLSearchParams({a: "chunk", id, off})}`);
    x.setRequestHeader("X-Key", FILES.key);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded);
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} x.status < 300 ? resolve(j) : reject(Object.assign(new Error("Server " + x.status), {status: x.status, have: j.have})); };
    x.onerror = () => reject(new Error("Keine Verbindung"));
    x.send(blob);
  });
}
async function bigUpload(f, row, extra) {
  const {id, chunk} = await fs({a: "init"}, {method: "POST", body: {name: f.name.normalize("NFC"), size: f.size, mime: f.type || MIME[ext(f.name)] || "", title: extra.title || ""}});
  let off = 0, tries = 0;
  while (off < f.size) {
    try {
      const r = await putChunk(id, off, f.slice(off, off + chunk), (n) => row.progress((off + n) / f.size * 0.97));
      // Nur weitermachen, wenn der Server den Stand wirklich bestätigt (leere Antworten nicht als „fertig“ werten)
      if (typeof r.have !== "number") throw Object.assign(new Error("Server-Antwort unvollständig"), {status: 502});
      off = r.have; tries = 0;
    } catch (e) {
      if (e.status === 409 && typeof e.have === "number") { off = e.have; continue; }
      if (++tries > 5) throw e;
      row.note(`Verbindung weg, neuer Versuch ${tries} …`);
      await new Promise((r) => setTimeout(r, 1500 * tries));
      try { off = (await fs({a: "status", id})).have; } catch {}
    }
  }
  // Schlussprüfung: erst ins Verzeichnis, wenn der Server die ganze Datei hat
  const st = await fs({a: "status", id});
  if (!st.done || st.have !== f.size) throw new Error(`Upload unvollständig (${fmtSize(st.have)} von ${fmtSize(f.size)}), bitte nochmal hochladen`);
  return id;
}

/* ---------- Hochladen ---------- */
const isNetErr = (e) => e instanceof TypeError || /failed to fetch|networkerror|load failed|keine verbindung/i.test(String(e?.message || e));
const NET_HINT = "Keine Verbindung zum Speicher-Server. Am Firmen-Laptop blockiert das oft die Firmen-Firewall (Prüfseite: tobias-sereinig.at/transfer/check.html)";
// Wem gehört ein neuer Eintrag: Gäste legen in ihren Bereich, Tobias wahlweise für einen Gast
function owner() {
  if (ROLE === "guest") return {from: GUEST + " · " + device(), by: GUEST, guest: GUEST};
  const g = $("for")?.value, pr = $("proj")?.value;
  return {from: device(), by: "owner", ...(g ? {guest: g} : {}), ...(pr && !pr.startsWith("__") ? {project: pr} : {})};
}
async function uploadFiles(files, folder = null) {
  const inF = folder ? {folder} : {};
  for (const f of files) {
    const row = queueRow(f.name, f.size);
    const max = FILES ? 20480 : GITHUB_BIG_MAX;
    if (f.size > max * 1048576) { row.fail(`zu groß (${fmtSize(f.size)}, max. ${max >= 1024 ? max / 1024 + " GB" : max + " MB"})`); continue; }
    if (FILES) {
      try {
        const kind = kindOf(f.name, f.type), wa = kind === "audio" ? waTitle(f.name) : null, now = new Date(), id = uid();
        const hid = await bigUpload(f, row, {title: wa?.title});
        const it = {id, type: "file", store: "h", hid, kind, name: f.name.normalize("NFC"), title: wa?.title, note: wa?.note, size: f.size, mime: f.type || MIME[ext(f.name)] || "", at: now.toISOString(), ...owner(), ...inF};
        await mutateIndex((l) => [it, ...l], "Neu: " + f.name);
        seen.add(id); row.done(); clearTimeout(spaceT); spaceT = setTimeout(() => loadSpace(true), 4000);
        continue;
      } catch (e) {
        if (!isNetErr(e)) { row.fail(e.message); continue; }
        // Speicher-Server gesperrt (Firmen-Firewall): über GitHub ausweichen
        if (f.size > GITHUB_BIG_MAX * 1048576) { row.fail(`zu groß für den GitHub-Weg (${fmtSize(f.size)}, max. ${GITHUB_BIG_MAX / 1024} GB). Großes am Handy hochladen.`); continue; }
        if (f.size > MAX_MB * 1048576) {
          row.note("Speicher-Server gesperrt, lade in Stücken über GitHub …");
          try {
            const kind = kindOf(f.name, f.type), wa = kind === "audio" ? waTitle(f.name) : null, now = new Date(), id = uid();
            const {gid, chunks} = await githubBig(f, row);
            const it = {id, type: "file", store: "g", gid, chunks, kind, name: f.name.normalize("NFC"), title: wa?.title, note: wa?.note, size: f.size, mime: f.type || MIME[ext(f.name)] || "", at: now.toISOString(), ...owner(), ...inF};
            await mutateIndex((l) => [it, ...l], "Neu (GitHub): " + f.name);
            seen.add(id); row.done();
          } catch (e2) { row.fail(e2.message); }
          continue;
        }
        row.note("Speicher-Server gesperrt, lade über GitHub …");
      }
    }
    try {
      const base = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(f); });
      const now = new Date(), id = uid();
      const safe = f.name.normalize("NFC").replace(/[^\w.\- äöüÄÖÜß()]+/g, "_").slice(-90) || "datei";
      const path = `files/${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}/${id}-${safe}`;
      const r = await putFile(path, base, (p) => row.progress(p * 0.9));
      const kind = kindOf(f.name, f.type);
      const wa = kind === "audio" ? waTitle(f.name) : null;
      const it = {id, type: "file", kind, name: f.name.normalize("NFC"), title: wa?.title, note: wa?.note, path, sha: r.content.sha, size: f.size, mime: f.type || MIME[ext(f.name)] || "", at: now.toISOString(), ...owner(), ...inF};
      await mutateIndex((l) => [it, ...l], "Neu: " + f.name);
      seen.add(id); row.done();
    } catch (e) { row.fail(isNetErr(e) ? "Keine Verbindung zu GitHub. Am Firmen-Laptop blockiert das oft die Firmen-Firewall (Prüfseite: tobias-sereinig.at/transfer/check.html)" : e.message); }
  }
}
async function addEntry(raw) {
  const v = raw.trim(); if (!v) return;
  const isUrl = /^(https?:\/\/|www\.)\S+$/i.test(v);
  const now = new Date(), id = uid();
  if (!isUrl && v.length > INLINE_TEXT) return uploadFiles([new File([v], `Text ${now.toLocaleDateString("de-AT")}.txt`, {type: "text/plain"})]);
  const inF = openFolder ? {folder: openFolder} : {};
  const it = isUrl ? {id, type: "link", url: /^www\./i.test(v) ? "https://" + v : v, at: now.toISOString(), ...owner(), ...inF}
                   : {id, type: "text", text: v, at: now.toISOString(), ...owner(), ...inF};
  seen.add(id);
  await mutateIndex((l) => [it, ...l], isUrl ? "Link" : "Text");
}
let lastDrop = null; // Wo die Dateien losgelassen wurden: dort startet die Einflug-Animation
function queueRow(name, size = 0) {
  const li = document.createElement("li");
  li.innerHTML = `<svg class="ring" viewBox="0 0 28 28"><circle class="bg" cx="14" cy="14" r="11"/><circle class="fg" cx="14" cy="14" r="11"/></svg><span class="q-name"><span class="rec">REC</span><span>${esc(name)}</span></span><span class="st">0 %</span>`;
  $("queue").prepend(li);
  const st = li.querySelector(".st"), fg = li.querySelector(".fg");
  if (lastDrop && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const from = lastDrop, to = li.getBoundingClientRect(), chip = document.createElement("div");
    chip.className = "fly"; chip.textContent = name; document.body.append(chip);
    chip.animate([{transform: `translate(${from.x - 20}px,${from.y - 14}px) scale(1.06)`, opacity: 1}, {transform: `translate(${to.left + 40}px,${to.top}px) scale(.9)`, opacity: 0}], {duration: 520, easing: "cubic-bezier(.22,1,.36,1)"}).finished.then(() => chip.remove(), () => chip.remove());
    li.animate([{opacity: 0, transform: "translateY(-6px)"}, {opacity: 1, transform: "none"}], {duration: 420, delay: 180, easing: "ease-out", fill: "backwards"});
  }
  const t0 = performance.now(); let speed = 0, lastT = t0, lastB = 0;
  return {
    progress(p) {
      fg.style.strokeDashoffset = 69.1 * (1 - Math.min(1, p));
      const now = performance.now(), b = p * size;
      if (size && now - lastT > 400) { const v = (b - lastB) / ((now - lastT) / 1000); speed = speed ? speed * 0.7 + v * 0.3 : v; lastT = now; lastB = b; }
      st.textContent = Math.round(p * 100) + " %" + (size && speed > 0 ? ` · ${fmtSize(speed)}/s · noch ${fmtDur((size - b) / speed)}` : "");
    },
    done() { fg.style.strokeDashoffset = 0; li.classList.add("done"); st.textContent = "fertig · " + fmtDur((performance.now() - t0) / 1000); setTimeout(() => li.animate([{opacity: 1}, {opacity: 0}], {duration: 300}).finished.then(() => li.remove()), 2200); },
    note(m) { st.textContent = m; },
    fail(m) { li.classList.add("err"); st.textContent = m; setTimeout(() => li.remove(), 9000); },
  };
}

/* ---------- Dateien öffnen ---------- */
const SAFE = /^(application\/pdf|image\/(png|jpeg|gif|webp|avif)|audio\/[\w.+-]+|video\/(mp4|webm|quicktime)|text\/plain)$/;
const safeType = (it) => { const t = it.mime || MIME[ext(it.name)] || ""; return SAFE.test(t) && ext(it.name) !== "svg" ? t : "application/octet-stream"; };
async function getBlob(it) {
  if (blobs.has(it.id)) return blobs.get(it.id);
  const b = it.store === "h" ? await (await fetch(await ticketUrl(it))).blob() : it.store === "g" ? await githubBigBlob(it) : await gh(cpath(it.path), {raw: true});
  const url = URL.createObjectURL(b instanceof Blob ? b : new Blob([b], {type: safeType(it)}));
  blobs.set(it.id, url); return url;
}
async function openFile(it) {
  const viewable = safeType(it) !== "application/octet-stream";
  if (!viewable) return download(it);
  const w = window.open("", "_blank");
  try { const u = it.store === "h" ? await ticketUrl(it, true) : await getBlob(it); if (w) w.location = u; else location.assign(u); } catch (e) { w?.close(); toast("Öffnen ging nicht: " + e.message); }
}
async function download(it) {
  try {
    const a = document.createElement("a");
    if (it.store === "h") a.href = await ticketUrl(it); else { a.href = await getBlob(it); a.download = it.name; }
    document.body.append(a); a.click(); a.remove();
  }
  catch (e) { toast("Download ging nicht: " + e.message); }
}
// Ein Klick löscht: Eintrag verschwindet sofort, 5 Sekunden lang lässt er sich zurückholen
const pendingDel = new Map();
function remove(list) {
  list = [].concat(list); const key = uid();
  list.forEach((it) => pendingDel.set(it.id, key));
  const timer = setTimeout(() => reallyRemove(list.filter((it) => pendingDel.get(it.id) === key)), 5000);
  render();
  toast(list.length > 1 ? `${list.length} gelöscht` : "Gelöscht", "Rückgängig", () => { clearTimeout(timer); list.forEach((it) => pendingDel.delete(it.id)); render(); }, 5000);
}
async function reallyRemove(list) {
  if (!list.length) return;
  try {
    for (const it of list) {
      if (it.type === "pkg") { if (FILES) await fs({a: "unshare", sid: it.sid}).catch(() => {}); continue; }
      if (it.type === "folder") continue;
      if (it.store === "g") { try { await githubBigDelete(it); } catch (e) { if (e.status !== 404) throw e; } continue; }
      if (it.share && !it.share.h) {
        try { await gh(cpath(`s/${it.share.id}.bin`), {method: "DELETE", repo: SHARE_REPO, body: {message: "Link gelöscht", sha: it.share.sha}}); } catch (e) { if (e.status !== 404) throw e; }
      }
      if (it.store === "h") { if (FILES) await fs({a: "del", id: it.hid}); }
      else if (it.type === "file") {
        try { await gh(cpath(it.path), {method: "DELETE", body: {message: "Gelöscht: " + it.name, sha: it.sha}}); }
        catch (e) { if (e.status !== 404) throw e; }
      }
    }
    const ids = new Set(list.map((it) => it.id));
    await mutateIndex((l) => l.filter((x) => !ids.has(x.id)), list.length > 1 ? `${list.length} Einträge gelöscht` : "Eintrag gelöscht");
    clearTimeout(spaceT); spaceT = setTimeout(() => loadSpace(true), 2000);
  } catch (e) { toast("Löschen ging nicht: " + e.message); }
  list.forEach((it) => pendingDel.delete(it.id)); render();
}

/* ---------- Teilen (wie WeTransfer, Ende-zu-Ende verschlüsselt) ---------- */
const b64u = (buf) => b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function shareUrl(sid, keyRaw) {
  const u = new URL("d/", location.href);
  if (API !== "https://api.github.com") u.search = "?api=" + encodeURIComponent(API);
  u.hash = sid + "." + b64u(keyRaw);
  return u.href;
}
async function createShare(it, days, onProgress) {
  if (it.store === "h") {
    const {sid, exp} = await fs({a: "share", id: it.hid, days});
    const u = new URL("d/", location.href); u.search = "?h=" + sid;
    const o = new URLSearchParams(location.search).get("files"); if (o && API !== "https://api.github.com") u.search += "&files=" + encodeURIComponent(o);
    const share = {h: sid, expires: new Date(exp * 1000).toISOString(), url: u.href};
    await mutateIndex((l) => l.map((x) => (x.id === it.id ? {...x, share} : x)), "Geteilt: " + it.name);
    return share;
  }
  const raw = new Uint8Array(await (await fetch(await getBlob(it))).arrayBuffer());
  const expires = new Date(Date.now() + days * 864e5).toISOString();
  const meta = enc(JSON.stringify({n: it.name, t: it.mime || MIME[ext(it.name)] || "", s: it.size, e: expires, k: it.kind, ti: it.title || ""}));
  const plain = new Uint8Array(4 + meta.length + raw.length);
  new DataView(plain.buffer).setUint32(0, meta.length); plain.set(meta, 4); plain.set(raw, 4 + meta.length);
  const keyRaw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", keyRaw, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: "AES-GCM", iv}, key, plain));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  const sid = b64u(crypto.getRandomValues(new Uint8Array(12)));
  const r = await putFile(`s/${sid}.bin`, b64(out), onProgress, SHARE_REPO);
  const share = {id: sid, sha: r.content.sha, expires, url: shareUrl(sid, keyRaw)};
  await mutateIndex((l) => l.map((x) => (x.id === it.id ? {...x, share} : x)), "Geteilt: " + it.name);
  return share;
}
async function removeShare(it, quiet) {
  if (!it.share) return;
  if (it.share.h) {
    try { if (FILES) await fs({a: "unshare", sid: it.share.h}); } catch (e) { if (!quiet) throw e; return; }
    await mutateIndex((l) => l.map((x) => { if (x.id !== it.id) return x; const {share, ...rest} = x; return rest; }), "Link gelöscht: " + it.name);
    return;
  }
  try { await gh(cpath(`s/${it.share.id}.bin`), {method: "DELETE", repo: SHARE_REPO, body: {message: "Link gelöscht", sha: it.share.sha}}); }
  catch (e) { if (e.status !== 404) { if (!quiet) throw e; return; } }
  await mutateIndex((l) => l.map((x) => { if (x.id !== it.id) return x; const {share, ...rest} = x; return rest; }), "Link gelöscht: " + it.name);
}
let cleaned = false;
async function cleanExpired() {
  if (cleaned) return; cleaned = true;
  for (const it of items.filter((x) => x.share && new Date(x.share.expires) < new Date())) { try { await removeShare(it, true); } catch {} }
}
const fmtDate = (d) => new Date(d).toLocaleDateString("de-AT", {day: "numeric", month: "long"});

function openShare(it) {
  const dlg = $("share-dlg"), box = $("share-body");
  const name = esc(it.title || it.name);
  if (!it.share) {
    box.innerHTML = `<h2>${name} teilen</h2>
      <p class="sub">Die Datei wird verschlüsselt. Öffnen kann sie nur, wer den Link hat.</p>
      <label class="field">Gültig <select id="share-days"><option value="1">1 Tag</option><option value="7" selected>7 Tage</option><option value="30">30 Tage</option></select></label>
      <p class="msg" id="share-msg" hidden></p>
      <div class="row"><button class="btn" value="close" type="submit">Abbrechen</button><button class="btn primary" id="share-make" type="button">Link erstellen</button></div>`;
    $("share-make").onclick = async () => {
      const b = $("share-make"); b.disabled = true; b.textContent = "Verschlüssle …";
      try {
        await createShare(it, +$("share-days").value, (p) => (b.textContent = `Lädt hoch … ${Math.round(p * 100)} %`));
        openShare(items.find((x) => x.id === it.id) || it);
      } catch (e) {
        const m = $("share-msg"); m.hidden = false;
        m.textContent = e.status === 404 || e.status === 403 ? "Der GitHub-Schlüssel darf das Teilen-Repo (termed-transfer-share) noch nicht beschreiben." : "Teilen ging nicht: " + e.message;
        b.disabled = false; b.textContent = "Link erstellen";
      }
    };
  } else {
    const url = it.share.url, text = `${it.title || it.name}: ${url}`;
    box.innerHTML = `<h2>${name}</h2>
      <p class="sub">Link gültig bis ${esc(fmtDate(it.share.expires))}</p>
      <div class="linkbox"><input id="share-url" readonly value="${esc(url)}"><button class="btn primary" id="share-copy" type="button">Kopieren</button></div>
      <div class="share-to">
        <a class="btn" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">WhatsApp</a>
        <a class="btn" href="mailto:?subject=${encodeURIComponent("Datei: " + (it.title || it.name))}&body=${encodeURIComponent("Hallo,\n\nhier zum Herunterladen:\n" + url + "\n\nDer Link gilt bis " + fmtDate(it.share.expires) + ".\n\nLG Tobias")}">E-Mail</a>
        ${navigator.share ? '<button class="btn" id="share-native" type="button">Mehr …</button>' : ""}
      </div>
      <div class="row spread"><button class="link-btn danger" id="share-del" type="button">Link löschen</button><button class="btn" value="close" type="submit">Fertig</button></div>`;
    $("share-copy").onclick = () => copy(url);
    $("share-url").onfocus = (e) => e.target.select();
    if ($("share-native")) $("share-native").onclick = () => navigator.share({title: it.title || it.name, text: it.title || it.name, url}).catch(() => {});
    $("share-del").onclick = async () => {
      if (!confirm("Link löschen? Wer ihn schon hat, kann die Datei dann nicht mehr laden.")) return;
      try { await removeShare(it); dlg.close(); toast("Link gelöscht"); } catch (e) { toast("Löschen ging nicht: " + e.message); }
    };
  }
  if (!dlg.open) dlg.showModal();
}

async function copy(t) { try { await navigator.clipboard.writeText(t); toast("Kopiert"); } catch { toast("Kopieren nicht erlaubt"); } }

/* ---------- Kopieren: Text, Links, Bilder, Dateien ---------- */
// Die Zwischenablage nimmt nur Text und Bilder (PNG). Bilder werden bei Bedarf umgewandelt,
// andere Dateien gehen als Teilen-Link (Tobias) bzw. als Download (Gäste).
async function toPng(blobUrl) {
  const img = new Image(); img.src = blobUrl; await img.decode();
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext("2d").drawImage(img, 0, 0);
  return new Promise((res) => c.toBlob(res, "image/png"));
}
async function shareLinkFor(it) {
  if (it.share && new Date(it.share.expires) > new Date()) return it.share.url;
  return (await createShare(it, 7, () => {})).url;
}
function writeClip(type, promise) {
  // ClipboardItem mit Promise: funktioniert auch in Safari, wenn der Inhalt erst geladen werden muss
  if (window.ClipboardItem && navigator.clipboard?.write) return navigator.clipboard.write([new ClipboardItem({[type]: promise})]);
  return promise.then((b) => (type === "text/plain" ? b.text() : Promise.reject(new Error("nicht unterstützt")))).then((t) => navigator.clipboard.writeText(t));
}
const textBlob = (t) => new Blob([t], {type: "text/plain"});
async function copyItem(it) {
  try {
    if (it.type !== "file") { await writeClip("text/plain", Promise.resolve(textBlob(it.url || it.text))); return toast("Kopiert"); }
    if (it.kind === "image" && safeType(it) !== "application/octet-stream") {
      await writeClip("image/png", getBlob(it).then(toPng)); return toast("Bild kopiert");
    }
    if (/^text\/plain$/.test(safeType(it))) { await writeClip("text/plain", getBlob(it).then((u) => fetch(u)).then((r) => r.blob()).then((b) => textBlob0(b))); return toast("Text kopiert"); }
    if (ROLE === "owner") { await writeClip("text/plain", shareLinkFor(it).then(textBlob)); return toast("Link zur Datei kopiert, 7 Tage gültig"); }
    toast("Dateien lassen sich nicht kopieren, sie wird heruntergeladen"); download(it);
  } catch (e) { toast("Kopieren ging nicht: " + e.message); }
}
const textBlob0 = (b) => new Blob([b], {type: "text/plain"});

/* ---------- Mehrere auswählen ---------- */
const picked = new Set();
let selecting = false;
function setSelecting(on) {
  selecting = on; if (!on) picked.clear();
  document.body.classList.toggle("selecting", on);
  $("sel-btn").textContent = on ? "Fertig" : "Auswählen";
  updateSel(); render();
}
function updateSel() {
  const n = picked.size;
  $("selbar").hidden = !selecting;
  $("sel-count").textContent = n === 1 ? "1 ausgewählt" : `${n} ausgewählt`;
  ["sel-dl", "sel-copy", "sel-del", "sel-pkg", "sel-proj"].forEach((id) => ($(id).disabled = !n));
}
const pickedItems = () => mine().filter((it) => picked.has(it.id));

// Kleiner ZIP-Packer (ohne Kompression), damit mehrere Dateien als ein Download kommen
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (d) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const parts = [], central = []; let off = 0;
  const now = new Date(), dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)), dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate());
  for (const f of files) {
    const name = enc(f.name), crc = crc32(f.data), n = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, n, 4], [22, n, 4], [26, name.length, 2], [28, 0, 2]].forEach(([o, v, l]) => (l === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
    parts.push(h.buffer, name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, n, 4], [24, n, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, l]) => (l === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true)));
    central.push(c.buffer, name);
    off += 30 + name.length + n;
  }
  const size = central.reduce((a, b) => a + b.byteLength, 0);
  const e = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, off, 4]].forEach(([o, v, l]) => (l === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true)));
  return new Blob([...parts, ...central, e.buffer], {type: "application/zip"});
}
function notesText(list) {
  return list.filter((it) => it.type !== "file").map((it) => `${new Date(it.at).toLocaleString("de-AT")}\n${it.url || it.text}`).join("\n\n");
}
async function downloadMany(list) {
  const files = list.filter((it) => it.type === "file"), notes = notesText(list);
  if (files.length === 1 && !notes) return download(files[0]);
  if (files.reduce((a, it) => a + (it.size || 0), 0) > 300 * 1048576) {
    // Zu groß für ein ZIP im Browser: einzeln laden
    for (const it of files) { await download(it); await new Promise((r) => setTimeout(r, 800)); }
    if (notes) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([notes], {type: "text/plain"})); a.download = "Texte und Links.txt"; a.click(); }
    toast("Große Dateien kommen einzeln"); return;
  }
  const b = $("sel-dl"); b.disabled = true; b.textContent = "Packe …";
  try {
    const used = new Set(), out = [];
    for (const it of files) {
      let n = it.name, i = 2; while (used.has(n)) n = it.name.replace(/(\.[^.]*)?$/, ` (${i++})$1`); used.add(n);
      out.push({name: n, data: new Uint8Array(await (await fetch(await getBlob(it))).arrayBuffer())});
    }
    if (notes) out.push({name: "Texte und Links.txt", data: enc(notes)});
    const a = document.createElement("a"); a.href = URL.createObjectURL(zip(out));
    a.download = `Transfer ${new Date().toLocaleDateString("de-AT")}.zip`; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e) { toast("Download ging nicht: " + e.message); }
  b.disabled = false; b.textContent = "Herunterladen";
}
async function copyMany(list) {
  if (list.length === 1) return copyItem(list[0]);
  const files = list.filter((it) => it.type === "file");
  if (files.length && ROLE !== "owner") {
    const t = notesText(list); if (t) await writeClip("text/plain", Promise.resolve(textBlob(t))).catch(() => {});
    toast("Texte kopiert. Dateien bitte mit „Herunterladen“ holen"); return;
  }
  const build = (async () => {
    const lines = [];
    for (const it of list) lines.push(it.type === "file" ? `${it.title || it.name}: ${await shareLinkFor(it)}` : (it.url || it.text));
    return textBlob(lines.join("\n\n"));
  })();
  try { await writeClip("text/plain", build); toast(files.length ? "Kopiert, Dateien als Links (7 Tage gültig)" : "Kopiert"); }
  catch (e) { toast("Kopieren ging nicht: " + e.message); }
}

/* ---------- Anzeige ---------- */
const I = {
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>',
  text: '<svg viewBox="0 0 24 24"><path d="M5 6h14M5 11h14M5 16h9"/></svg>',
  audio: '<svg viewBox="0 0 24 24"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/></svg>',
  video: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="13" height="14" rx="3"/><path d="m16 10 5-3v10l-5-3"/></svg>',
  file: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  open: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4l2 2.5h7A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/></svg>',
  pkg: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/></svg>',
  asr: '<svg viewBox="0 0 24 24"><path d="M4 6h10M4 10h7M4 14h5"/><path d="M16 10v6a3 3 0 0 0 6 0v-6"/><path d="M19 7v3"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
};
const BADGE = {pdf: "PDF", doc: "DOC", sheet: "XLS", slides: "PPT", zip: "ZIP"};
function dayLabel(d) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const diff = Math.round((t - x) / 864e5);
  if (diff === 0) return "Heute";
  if (diff === 1) return "Gestern";
  return x.toLocaleDateString("de-AT", {weekday: "long", day: "numeric", month: "long", ...(x.getFullYear() !== t.getFullYear() ? {year: "numeric"} : {})});
}
function btn(cls, icon, title) { return `<button class="icon-btn ${cls}" type="button" title="${title}" aria-label="${title}">${icon}</button>`; }
function itemHtml(it) {
  const d = new Date(it.at), meta = [tcode(d), it.from].filter(Boolean);
  const ptag = it.project ? `<span class="ptag ph${hashH(it.project)}">${esc(it.project)}</span>` : "";
  const tag = ptag + (ROLE === "owner" && it.guest ? `<span class="tag">${it.by === it.guest ? "von " : "für "}${esc(it.guest)}</span>` : ROLE === "guest" && it.by !== GUEST ? `<span class="tag">von Tobias</span>` : "");
  let ico, body, acts;
  if (it.type === "folder") {
    const kids = kidsOf(it.id), size = kids.reduce((a, i) => a + (i.size || 0), 0);
    ico = `<div class="ico folder vf">${I.folder}<span class="cnt">${kids.length}</span></div>`;
    body = `<div class="title">${esc(it.name)}</div><div class="meta">${tag}${esc([`${kids.length} ${kids.length === 1 ? "Datei" : "Dateien"}`, fmtSize(size), ...meta].join(" · "))}</div>${it.note ? `<div class="ts fnote">${esc(it.note)}</div>` : ""}`;
    acts = btn("fopen", I.open, "Ordner öffnen") + (ROLE === "owner" ? btn("fshare", I.share, "Als Paket teilen") : "") + btn("fdl", I.dl, "Alle herunterladen");
  } else if (it.type === "pkg") {
    const st = dlStats[it.sid], gone = new Date(it.expires) < new Date();
    ico = `<div class="ico pkg vf">${I.pkg}</div>`;
    body = `<div class="title">Paket · ${it.title ? esc(it.title) + " · " : ""}${it.count} ${it.count === 1 ? "Datei" : "Dateien"}${it.pw ? " · mit Passwort" : ""}</div><div class="meta">${tag}${esc([fmtSize(it.size || 0), ...meta].join(" · "))} · <span class="${gone ? "" : "shared"}">${gone ? "abgelaufen" : st && st.count ? `${st.count}× geladen, zuletzt ${esc(fmtWhen(st.last))}` : "noch nicht geladen"}</span></div>`;
    acts = btn("copy", I.copy, "Link kopieren") + btn("pkgshow", I.share, "Link anzeigen");
  } else if (it.type === "link") {
    let host = it.url; try { const u = new URL(it.url); host = u.hostname.replace(/^www\./, "") + (u.pathname.length > 1 ? u.pathname : ""); } catch {}
    ico = `<div class="ico link vf">${I.link}</div>`;
    body = `<div class="title"><a href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" title="${esc(it.url)}">${esc(host)}</a></div><div class="meta">${tag}${esc(meta.join(" · "))}</div>`;
    acts = btn("copy", I.copy, "Link kopieren") + `<a class="icon-btn" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" title="Öffnen" aria-label="Öffnen">${I.open}</a>`;
  } else if (it.type === "text") {
    ico = `<div class="ico">${I.text}</div>`;
    body = `<div class="text">${esc(it.text)}</div><div class="meta">${tag}${esc(meta.join(" · "))}</div>`;
    acts = btn("copy", I.copy, "Text kopieren");
  } else {
    const k = it.kind;
    ico = k === "image" ? `<div class="ico thumb vf">${I.image}</div>` : k === "audio" ? `<div class="ico audio vf">${I.audio}</div>` : k === "video" ? `<div class="ico thumb vid vf">${I.video}</div>`
        : BADGE[k] ? `<div class="ico ${k} vf">${BADGE[k]}</div>` : `<div class="ico vf">${I.file}</div>`;
    const title = it.title || it.name;
    body = `<div class="title" title="${esc(it.name)}">${esc(title)}</div><div class="meta">${tag}${esc([it.note, fmtSize(it.size), ...meta].filter(Boolean).join(" · "))}${it.share ? ` · <span class="shared">geteilt bis ${esc(fmtDate(it.share.expires))}</span>` : ""}</div>`;
    acts = (k === "audio" ? btn("play", I.play, "Abspielen") : btn("open", I.open, "Öffnen")) + btn("copy", I.copy, k === "image" ? "Bild kopieren" : "Kopieren") + btn("dl", I.dl, "Herunterladen") + (ROLE === "owner" ? btn("share" + (it.share ? " on" : ""), I.share, it.share ? "Geteilt, Link anzeigen" : "Teilen (Link erstellen)") : "");
  }
  if (it.type === "file" && it.kind === "audio") {
    body += tsHtml(it);
    if (!it.transcript && !asrJobs.has(it.id)) acts = btn("asr", I.asr, "Abtippen") + acts;
  }
  if (it.type === "file" && it.share?.h && dlStats[it.share.h]?.count) body = body.replace(/<\/div>$/, ` · ${dlStats[it.share.h].count}× geladen</div>`);
  acts += btn("del", I.del, "Löschen");
  return `<article class="item${it.type === "text" ? " text-item" : ""}${fresh.has(it.id) ? " fresh" : ""}${picked.has(it.id) ? " picked" : ""}${it.id === curId ? " cur" : ""}" data-id="${esc(it.id)}" tabindex="-1">${ico}<div class="body">${body}</div><div class="acts">${acts}</div></article>`;
}
const mine = () => (ROLE === "guest" ? items.filter((it) => it.guest === GUEST) : items).filter((it) => !pendingDel.has(it.id));
function render() {
  const all = mine();
  if (openFolder && !all.some((i) => i.id === openFolder && i.type === "folder")) openFolder = null;
  const counts = {all: 0, link: 0, text: 0, audio: 0, image: 0, file: 0, guest: 0, pkg: 0, folder: 0};
  all.forEach((it) => { if (it.type !== "folder") counts.all++; counts[filterOf(it)]++; if (it.guest && it.type !== "folder") counts.guest++; });
  renderFolderHead(all);
  $("f-guest").hidden = ROLE !== "owner" || !counts.guest;
  $("f-pkg").hidden = !counts.pkg;
  fillProjects(all);
  document.querySelectorAll("#filters button").forEach((b) => { b.querySelector("i").textContent = counts[b.dataset.f] || ""; b.classList.toggle("on", b.dataset.f === filter); });
  const q = query.toLowerCase();
  const flat = !!query || filter !== "all" || !!projFilter;
  const base = openFolder ? all.filter((i) => i.folder === openFolder) : flat ? all : all.filter((i) => !i.folder);
  const shown = base.filter((it) => (filter === "all" || (filter === "guest" ? !!it.guest : filterOf(it) === filter)) && (!projFilter || it.project === projFilter) && (!q || [it.name, it.title, it.text, it.url, it.from, it.note, it.guest, it.project, it.transcript, it.msg, ...(it.names || [])].join(" ").toLowerCase().includes(q)));
  let html = "", last = "";
  for (const it of shown) {
    const day = dayLabel(it.at);
    if (day !== last) { html += (last ? "</div>" : "") + `<h2 class="day">${esc(day)}<span class="mono">${esc(new Date(it.at).toLocaleDateString("de-AT", {day: "2-digit", month: "2-digit", year: "numeric"}))}</span></h2><div class="items">`; last = day; }
    html += itemHtml(it);
  }
  $("list").innerHTML = html + (last ? "</div>" : "");
  $("list").classList.toggle("grid", view === "grid");
  shownItems = shown;
  $("empty").hidden = shown.length > 0;
  $("empty").textContent = all.length ? "Nichts gefunden." : ROLE === "guest" ? "Noch nichts hier. Zieh eine Datei rein, Tobias sieht sie sofort." : "Noch nichts hier. Zieh eine Datei rein oder füg einen Link ein.";
  document.querySelectorAll(".ico.thumb").forEach((el) => thumbObs.observe(el));
}
const mediaUrl = async (it) => it.store === "h" ? await ticketUrl(it, true) : await getBlob(it);
const thumbObs = new IntersectionObserver((es) => es.forEach(async (e) => {
  if (!e.isIntersecting) return; thumbObs.unobserve(e.target);
  const it = items.find((x) => x.id === e.target.closest(".item")?.dataset.id);
  if (!it || safeType(it) === "application/octet-stream") return;
  const limit = it.store === "h" ? 40 : 8; // Server-Dateien werden gestreamt, GitHub-Dateien ganz geladen
  try {
    if (it.kind === "video") {
      if (it.store !== "h" && it.size > 25 * 1048576) return;
      const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "metadata";
      v.src = (await mediaUrl(it)) + "#t=0.5";
      v.addEventListener("loadedmetadata", () => { if (isFinite(v.duration)) { const t = document.createElement("span"); t.className = "dur"; t.textContent = fmtClock(v.duration); e.target.append(t); } }, {once: true});
      e.target.replaceChildren(v);
    } else {
      if (it.size > limit * 1048576) return;
      const img = new Image(); img.alt = ""; img.decoding = "async"; img.src = await mediaUrl(it); e.target.replaceChildren(img);
    }
  } catch {}
}), {rootMargin: "300px"});
const fmtClock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

$("list").addEventListener("click", async (ev) => {
  const art = ev.target.closest(".item"); if (!art) return;
  const it = mine().find((x) => x.id === art.dataset.id); if (!it) return;
  if (selecting) {
    ev.preventDefault();
    picked.has(it.id) ? picked.delete(it.id) : picked.add(it.id);
    art.classList.toggle("picked", picked.has(it.id)); updateSel(); return;
  }
  setCur(it.id, false);
  const b = ev.target.closest("button");
  if (!b) { if (ev.target.closest("a")) return; it.type === "folder" ? openFolderView(it.id) : openViewer(it); return; }
  if (b.classList.contains("fopen")) return openFolderView(it.id);
  if (b.classList.contains("fshare")) return shareFolder(it);
  if (b.classList.contains("fdl")) return downloadMany(kidsOf(it.id));
  if (b.classList.contains("copy")) copyItem(it);
  else if (b.classList.contains("open")) openFile(it);
  else if (b.classList.contains("dl")) download(it);
  else if (b.classList.contains("share")) openShare(it);
  else if (b.classList.contains("pkgshow")) showLink(it);
  else if (b.classList.contains("asr")) transcribe(it, true);
  else if (b.classList.contains("del")) remove(it.type === "folder" ? [it, ...kidsOf(it.id)] : [it]);
  else if (b.classList.contains("play")) {
    const old = art.querySelector("audio"); if (old) return old.paused ? old.play() : old.pause();
    b.classList.add("spin");
    try { const a = document.createElement("audio"); a.className = "player"; a.controls = true; a.src = it.store === "h" ? await ticketUrl(it, true) : await getBlob(it); art.append(a); a.play().catch(() => {}); }
    catch (e) { toast("Abspielen ging nicht: " + e.message); }
    b.classList.remove("spin");
  }
});

/* ---------- Laden / Abgleich ---------- */
async function refresh(manual) {
  if (!TOKEN) return;
  manual && $("refresh").classList.add("spin");
  try {
    const {list, sha} = await readIndex();
    if (sha !== indexSha) {
      if (indexSha) list.forEach((it) => { if (!seen.has(it.id)) fresh.add(it.id); });
      list.forEach((it) => seen.add(it.id));
      items = list; indexSha = sha; render();
    }
    syncText("live"); $("sync").classList.add("live"); if (ROLE === "owner") cleanExpired();
    if (FILES) { loadStats(); if (ROLE === "owner") pullInbox(); }
    autoTranscribe();
  } catch (e) { if (e.status !== 401) { syncText("offline"); $("sync").classList.remove("live"); } }
  $("refresh").classList.remove("spin");
}
setInterval(() => { if (TOKEN && !document.hidden) refresh(); }, POLL_MS);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });

/* ---------- Sperren / Entsperren ---------- */
function show(which) { ["lock", "setup", "app"].forEach((id) => ($(id).hidden = id !== which)); }
function lock() {
  selecting && setSelecting(false);
  if (!$("viewer").hidden) closeViewer();
  TOKEN = null; ROLE = "owner"; GUEST = null; document.body.classList.remove("is-guest"); $("guests-dlg").open && $("guests-dlg").close(); cleaned = false; $("share-dlg").open && $("share-dlg").close(); store.del(K.token); items = []; indexSha = null; seen.clear(); fresh.clear();
  blobs.forEach((u) => URL.revokeObjectURL(u)); blobs.clear(); $("list").innerHTML = "";
  show("lock"); $("pw").value = ""; setTimeout(() => $("pw").focus(), 50);
}
function onAuthFail() {
  lock(); unlockMsg("Der GitHub-Schlüssel gilt nicht mehr (abgelaufen oder gelöscht). Bitte „Neu einrichten“.");
}
function unlockMsg(t, ok) { const m = $("unlock-msg"); m.textContent = t || ""; m.hidden = !t; m.classList.toggle("ok", !!ok); }
async function enter(token, remember, role = "owner", name = null, list = null) {
  TOKEN = token; REMEMBER = remember; ROLE = role; GUEST = role === "guest" ? name : null;
  const saved = JSON.stringify({t: token, r: role, n: name});
  remember ? store.set(K.token, saved) : store.set(K.token, saved, sessionStorage);
  document.body.classList.toggle("is-guest", role === "guest");
  $("who").textContent = role === "guest" ? name : "";
  $("input").placeholder = role === "guest" ? "Link oder Text für Tobias, oder Dateien hier reinziehen" : "Link oder Text einfügen, oder Dateien hier reinziehen";
  ENTRIES = list || (role === "owner" ? await loadVault() : []);
  await loadFiles();
  $("file-hint").textContent = FILES ? "Bis 20 GB pro Datei" : "Bis 25 MB pro Datei";
  loadSpace();
  if (role === "owner" && ENTRIES.length) {
    // Zugang liegt nur auf diesem Gerät (alte Einrichtung)? Dann einmal online ablegen.
    try { await gh(cpath("vault.json"), {repo: SHARE_REPO}); } catch (e) { if (e.status === 404) saveVault(ENTRIES).then(() => toast("Zugang gespeichert, jetzt auf allen Geräten nur mit Passwort")).catch(() => {}); }
  }
  fillGuests();
  show("app"); syncText("lädt …"); await refresh(); $("input").focus();
  pullShared();
}
function fillGuests() {
  const names = ENTRIES.filter((e) => e.role === "guest").map((e) => e.name);
  $("for-wrap").hidden = ROLE !== "owner" || !names.length;
  const cur = $("for").value;
  $("for").innerHTML = `<option value="">Nur ich</option>` + names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
  if (names.includes(cur)) $("for").value = cur;
}
$("unlock-form").addEventListener("submit", async (ev) => {
  ev.preventDefault(); unlockMsg(""); const b = $("unlock-btn"); b.disabled = true; b.textContent = "Prüfe …";
  try {
    const u = await unlockWith($("pw").value); if (!u) { show("setup"); return; }
    await enter(u.token, $("remember").checked, u.role, u.name, u.list);
  } catch (e) { unlockMsg(e?.name === "OperationError" ? "Passwort stimmt nicht." : "Keine Verbindung zu GitHub. Internet prüfen und nochmal versuchen."); $("pw").select(); }
  finally { b.disabled = false; b.textContent = "Entsperren"; }
});
$("lock-btn").addEventListener("click", lock);
$("to-setup").addEventListener("click", () => { show("setup"); $("to-lock").hidden = false; });
$("to-lock").addEventListener("click", () => show("lock"));

function setupMsg(t) { const m = $("setup-msg"); m.textContent = t || ""; m.hidden = !t; }
$("setup-form").addEventListener("submit", async (ev) => {
  ev.preventDefault(); setupMsg("");
  const tok = $("token").value.trim().replace(/\s/g, ""), p1 = $("pw1").value, p2 = $("pw2").value;
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(tok)) return setupMsg("Das sieht nicht wie ein GitHub-Schlüssel aus (beginnt mit „github_pat_“).");
  if (p1.length < 10) return setupMsg("Passwort bitte mindestens 10 Zeichen.");
  if (p1 !== p2) return setupMsg("Die Passwörter sind nicht gleich.");
  const b = $("setup-btn"); b.disabled = true; b.textContent = "Prüfe …";
  try {
    await gh(cpath("items.json"), {token: tok});
    const prev = (await loadVault()).filter((e) => e.role === "guest");
    const list = [{role: "owner", name: "Tobias", ...(await seal(tok, p1))}];
    TOKEN = tok;
    try {
      await saveVault(list); // Gäste-Zugänge hängen am alten Schlüssel und werden neu angelegt
      $("setup-form").reset(); await enter(tok, false, "owner", null, list);
      if (prev.length) toast("Gäste bitte unter „Gäste“ neu anlegen");
    } catch (e) {
      store.set(K.vault, JSON.stringify({v: 2, entries: list}));
      $("vault-text").value = JSON.stringify({v: 2, entries: list});
      $("setup-form").hidden = true; $("vault-out").hidden = false; $("to-lock").hidden = true; document.querySelector(".steps").hidden = true;
      setupMsg(e.status === 404 || e.status === 403 ? "Online speichern ging nicht: Der Schlüssel darf termed-transfer-share nicht beschreiben." : "");
    }
  } catch (e) {
    setupMsg(e.status === 404 || e.status === 403 ? "Der Schlüssel darf das Repo nicht sehen. Bei GitHub „Only select repositories → termed-transfer-data“ und „Contents: Read and write“ einstellen."
           : e.status === 401 ? "GitHub kennt diesen Schlüssel nicht." : "Prüfen ging nicht: " + e.message);
  } finally { b.disabled = false; b.textContent = "Prüfen und speichern"; }
});
$("vault-copy").addEventListener("click", () => copy($("vault-text").value));
$("vault-done").addEventListener("click", () => { $("setup-form").hidden = false; $("vault-out").hidden = true; $("setup-form").reset(); enter(TOKEN, false, "owner"); });

/* ---------- Gäste verwalten ---------- */
function renderGuests(msg) {
  const g = ENTRIES.filter((e) => e.role === "guest");
  $("guest-list").innerHTML = g.length ? g.map((e) => `<li><span>${esc(e.name)}</span><button class="link-btn danger" type="button" data-name="${esc(e.name)}">Entfernen</button></li>`).join("") : `<li class="none">Noch kein Gast</li>`;
  const m = $("guest-msg"); m.textContent = msg || ""; m.hidden = !msg;
}
$("g-close").addEventListener("click", () => $("guests-dlg").close());
$("guests-btn").addEventListener("click", () => { renderGuests(); $("guests-dlg").showModal(); $("g-name").focus(); });
$("guest-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const name = $("g-name").value.trim().replace(/\s+/g, " "), pw = $("g-pw").value;
  if (!/^[\p{L}\p{N} .'-]{2,30}$/u.test(name)) return renderGuests("Name bitte 2 bis 30 Buchstaben.");
  if (pw.length < 10) return renderGuests("Passwort bitte mindestens 10 Zeichen.");
  const b = $("g-add"); b.disabled = true; b.textContent = "Speichere …";
  try {
    const list = (await loadVault()).filter((e) => !(e.role === "guest" && e.name.toLowerCase() === name.toLowerCase()));
    for (const e of list) { try { await open_(e, pw); throw new Error("Dieses Passwort ist schon vergeben."); } catch (x) { if (x.name !== "OperationError") throw x; } }
    list.push({role: "guest", name, ...(await seal(TOKEN, pw))});
    await saveVault(list); fillGuests(); $("guest-form").reset();
    renderGuests(`${name} kann sich jetzt mit dem Passwort anmelden (auf neuen Geräten nach bis zu 1 Minute).`);
    $("guest-msg").classList.add("ok");
  } catch (e) { renderGuests("Speichern ging nicht: " + e.message); }
  finally { b.disabled = false; b.textContent = "Gast anlegen"; }
});
$("guest-list").addEventListener("click", async (ev) => {
  const n = ev.target.dataset?.name; if (!n || !confirm(`Zugang für ${n} entfernen? Die Sachen im Bereich bleiben erhalten.`)) return;
  try { await saveVault((await loadVault()).filter((e) => !(e.role === "guest" && e.name === n))); fillGuests(); renderGuests(`${n} ist entfernt.`); }
  catch (e) { renderGuests("Entfernen ging nicht: " + e.message); }
});

let idle = Date.now();
["pointerdown", "keydown", "scroll"].forEach((e) => addEventListener(e, () => (idle = Date.now()), {passive: true}));
setInterval(() => { if (TOKEN && !REMEMBER && Date.now() - idle > IDLE_LOCK_MS) { lock(); unlockMsg("Nach 30 Minuten ohne Nutzung automatisch gesperrt.", true); } }, 30000);

/* ---------- Eingabe, Ziehen, Einfügen ---------- */
$("composer").addEventListener("submit", async (ev) => {
  ev.preventDefault(); const v = $("input").value; if (!v.trim()) return;
  const b = $("send"); b.disabled = true;
  try { await addEntry(v); $("input").value = ""; toast("Gespeichert"); } catch (e) { toast("Speichern ging nicht: " + e.message); }
  b.disabled = false;
});
$("input").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $("composer").requestSubmit(); } });
$("file").addEventListener("change", (e) => {
  const r = document.querySelector('label[for="file"]').getBoundingClientRect(); lastDrop = {x: r.left + r.width / 2, y: r.top};
  startUpload([...e.target.files]).finally(() => (lastDrop = null)); e.target.value = "";
});
document.querySelectorAll("#filters button").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.f; render(); }));
$("search").addEventListener("input", (e) => { query = e.target.value; render(); });
$("refresh").addEventListener("click", () => refresh(true));

let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
addEventListener("dragenter", (e) => {
  if (!TOKEN || !hasFiles(e)) return; e.preventDefault(); dragDepth++;
  if ($("drop").hidden) { const n = [...(e.dataTransfer?.items || [])].filter((i) => i.kind === "file").length; $("drop-sub").textContent = (n > 1 ? `${n} Dateien · ` : "") + "Upload startet sofort"; }
  $("drop").hidden = false; $("composer").classList.add("over");
});
addEventListener("dragover", (e) => { if (TOKEN && hasFiles(e)) e.preventDefault(); });
addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("drop").hidden = true; $("composer").classList.remove("over"); } });
addEventListener("drop", (e) => {
  if (!TOKEN) return; e.preventDefault(); dragDepth = 0; $("drop").hidden = true; $("composer").classList.remove("over");
  const files = [...(e.dataTransfer?.files || [])];
  if (files.length) { lastDrop = {x: e.clientX, y: e.clientY}; startUpload(files).finally(() => (lastDrop = null)); return; }
  const t = e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text/plain");
  if (t) { $("input").value = t; $("input").focus(); }
});
addEventListener("paste", (e) => {
  if (!TOKEN) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); startUpload(files); return; }
  if (document.activeElement?.matches("input,textarea")) return;
  const t = e.clipboardData?.getData("text"); if (t) { e.preventDefault(); $("input").value = t; $("input").focus(); }
});

$("sel-btn").addEventListener("click", () => setSelecting(!selecting));
$("sel-all").addEventListener("click", () => {
  const vis = [...document.querySelectorAll("#list .item")].map((a) => a.dataset.id);
  const all = vis.every((id) => picked.has(id));
  vis.forEach((id) => (all ? picked.delete(id) : picked.add(id))); render(); updateSel();
});
$("sel-dl").addEventListener("click", () => downloadMany(pickedItems()));
$("sel-copy").addEventListener("click", () => copyMany(pickedItems()));
$("sel-del").addEventListener("click", () => { const l = pickedItems(); picked.clear(); setSelecting(false); remove(l); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && selecting && !document.querySelector("dialog[open]")) setSelecting(false); });

/* ---------- Ansicht, Auswahl-Cursor, Uhr ---------- */
function setView(v) {
  view = v; try { localStorage.setItem("tt-view", v); } catch {}
  document.querySelectorAll(".views button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
  render();
}
document.querySelectorAll(".views button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
document.querySelectorAll(".views button").forEach((b) => b.classList.toggle("on", b.dataset.view === view));
function setCur(id, scroll = true) {
  curId = id;
  document.querySelectorAll("#list .item.cur").forEach((el) => el.classList.remove("cur"));
  const el = id && document.querySelector(`#list .item[data-id="${CSS.escape(id)}"]`);
  if (el) { el.classList.add("cur"); if (scroll) el.scrollIntoView({block: "nearest", behavior: "smooth"}); }
}
function moveCur(d) {
  if (!shownItems.length) return;
  const i = shownItems.findIndex((x) => x.id === curId);
  const step = view === "grid" ? d * Math.max(1, Math.round($("list").clientWidth / 204)) : d;
  setCur(shownItems[i < 0 ? 0 : Math.max(0, Math.min(shownItems.length - 1, i + step))].id);
}
const curItem = () => shownItems.find((x) => x.id === curId);
setInterval(() => { if (!document.hidden && !$("app").hidden) $("tc").textContent = tcode(new Date()); }, 1000);

/* ---------- Vollbild-Vorschau ---------- */
let vList = [], vIdx = 0, vTok = 0;
function openViewer(it) {
  vList = shownItems.length ? shownItems.slice() : [it];
  vIdx = Math.max(0, vList.findIndex((x) => x.id === it.id));
  $("viewer").hidden = false; document.body.style.overflow = "hidden";
  showV(0);
}
function closeViewer() {
  $("viewer").hidden = true; document.body.style.overflow = "";
  $("v-frame").replaceChildren();
  const it = vList[vIdx]; if (it) setCur(it.id);
}
function stepV(d) { const n = vIdx + d; if (n < 0 || n >= vList.length) return; vIdx = n; showV(d); }
function card(html) { const c = document.createElement("div"); c.className = "v-card"; c.innerHTML = html; return c; }
async function showV(dir) {
  const it = vList[vIdx]; if (!it) return closeViewer();
  const tok = ++vTok, fr = $("v-frame"), d = new Date(it.at);
  setCur(it.id, false);
  $("v-count").textContent = `${String(vIdx + 1).padStart(2, "0")} / ${String(vList.length).padStart(2, "0")}`;
  $("v-name").textContent = it.type === "file" ? (it.title || it.name) : it.type === "link" ? it.url : it.type === "pkg" ? "Paket" : it.type === "folder" ? it.name : "Text";
  $("v-prev").disabled = vIdx === 0; $("v-next").disabled = vIdx === vList.length - 1;
  $("v-dl").hidden = it.type !== "file"; $("v-share").hidden = ROLE !== "owner" || it.type !== "file";
  $("v-meta").innerHTML = `<span>${esc(d.toLocaleDateString("de-AT"))} · ${esc(tcode(d))}${it.from ? " · " + esc(it.from) : ""}${it.size ? " · " + fmtSize(it.size) : ""}</span><span><kbd>←</kbd><kbd>→</kbd>blättern</span><span><kbd>C</kbd>kopieren</span>${it.type === "file" ? "<span><kbd>D</kbd>laden</span>" : ""}<span><kbd>Esc</kbd>schließen</span>`;
  fr.style.transition = "none"; fr.style.opacity = "0"; fr.style.transform = `translateX(${dir * 28}px)`;
  let node;
  try {
    const t = it.type === "file" ? safeType(it) : "";
    if (it.type === "folder") {
      const kids = kidsOf(it.id);
      node = card(`<div class="big">${I.folder.replace("<svg", '<svg style="width:44px;height:44px"')}</div><div>${esc(it.name)} · ${kids.length} ${kids.length === 1 ? "Datei" : "Dateien"}</div>${it.note ? `<pre>${esc(it.note)}</pre>` : ""}<div class="mono">${kids.slice(0, 12).map((k) => esc(k.title || k.name)).join("<br>")}${kids.length > 12 ? "<br>…" : ""}</div><div class="row"><button class="btn primary" type="button" data-v="fopen">Ordner öffnen</button></div>`);
    } else if (it.type === "pkg") {
      node = card(`<div class="big">${I.pkg.replace("<svg", '<svg style="width:44px;height:44px"')}</div><div>Paket · ${it.count} ${it.count === 1 ? "Datei" : "Dateien"}${it.pw ? " · mit Passwort" : ""}</div><div class="mono">${(it.names || []).map(esc).join("<br>")}</div>${it.msg ? `<pre>${esc(it.msg)}</pre>` : ""}<div class="url">${esc(it.url)}</div><div class="row"><button class="btn" type="button" data-v="copy">Link kopieren</button><button class="btn primary" type="button" data-v="pkgshow">Teilen …</button></div>`);
    } else if (it.type === "text") {
      node = card(`<pre>${esc(it.text)}</pre><div class="row"><button class="btn" type="button" data-v="copy">Text kopieren</button></div>`);
    } else if (it.type === "link") {
      node = card(`<div class="big">${I.link.replace("<svg", '<svg style="width:40px;height:40px"')}</div><div class="url">${esc(it.url)}</div><div class="row"><button class="btn" type="button" data-v="copy">Kopieren</button><a class="btn primary" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">Öffnen</a></div>`);
    } else if (t.startsWith("image/")) {
      node = new Image(); node.alt = it.name; node.src = await mediaUrl(it);
    } else if (t.startsWith("video/")) {
      node = document.createElement("video"); node.controls = true; node.autoplay = true; node.playsInline = true; node.src = await mediaUrl(it);
    } else if (t.startsWith("audio/")) {
      node = card(`<div class="big">${I.audio.replace("<svg", '<svg style="width:48px;height:48px"')}</div><div>${esc(it.title || it.name)}</div><div class="mono">${esc(it.note || "")}</div>`);
      const a = document.createElement("audio"); a.controls = true; a.autoplay = true; a.src = await mediaUrl(it); node.append(a);
      const tx = document.createElement("div"); tx.className = "v-ts";
      tx.innerHTML = it.transcript ? `<pre>${esc(it.transcript)}</pre><div class="row"><button class="btn small" type="button" data-v="copyts">Text kopieren</button></div>` : asrJobs.has(it.id) ? `<p class="mono">${esc(asrJobs.get(it.id))}</p>` : '<div class="row"><button class="btn small" type="button" data-v="asr">Abtippen</button></div>';
      node.append(tx);
    } else {
      const badge = BADGE[it.kind] || ext(it.name).toUpperCase().slice(0, 4) || "DATEI";
      node = card(`<div class="big">${esc(badge)}</div><div>${esc(it.name)}</div><div class="mono">${fmtSize(it.size)}</div><div class="row">${t !== "application/octet-stream" ? '<button class="btn" type="button" data-v="open">Im Browser öffnen</button>' : ""}<button class="btn primary" type="button" data-v="dl">Herunterladen</button></div>`);
    }
  } catch (e) { node = card(`<div>Vorschau ging nicht: ${esc(e.message)}</div>`); }
  if (tok !== vTok) return;
  fr.replaceChildren(node);
  requestAnimationFrame(() => { fr.style.transition = ""; fr.style.opacity = "1"; fr.style.transform = "none"; });
}
$("v-frame").addEventListener("click", (e) => {
  const a = e.target.closest("[data-v]")?.dataset.v, it = vList[vIdx]; if (!a || !it) return;
  if (a === "copy") copyItem(it); else if (a === "dl") download(it); else if (a === "open") openFile(it);
  else if (a === "pkgshow") showLink(it);
  else if (a === "fopen") { closeViewer(); openFolderView(it.id); } else if (a === "asr") { transcribe(it, true); showV(0); }
  else if (a === "copyts") copy(it.transcript);
});
$("v-close").addEventListener("click", closeViewer);
$("v-prev").addEventListener("click", () => stepV(-1));
$("v-next").addEventListener("click", () => stepV(1));
$("v-copy").addEventListener("click", () => copyItem(vList[vIdx]));
$("v-dl").addEventListener("click", () => download(vList[vIdx]));
$("v-share").addEventListener("click", () => openShare(vList[vIdx]));
$("v-del").addEventListener("click", () => delInViewer());
$("v-stage").addEventListener("click", (e) => { if (e.target === $("v-stage")) closeViewer(); });
function delInViewer() {
  const it = vList[vIdx]; if (!it) return;
  remove([it]); vList.splice(vIdx, 1);
  if (!vList.length) return closeViewer();
  vIdx = Math.min(vIdx, vList.length - 1); showV(1);
}
// Wischen am Handy
let swipeX = null;
$("v-stage").addEventListener("pointerdown", (e) => { if (!e.target.closest("video,audio,pre,button,a")) swipeX = e.clientX; });
$("v-stage").addEventListener("pointerup", (e) => { if (swipeX === null) return; const dx = e.clientX - swipeX; swipeX = null; if (Math.abs(dx) > 60) stepV(dx < 0 ? 1 : -1); });

/* ---------- Tastenkürzel ---------- */
$("keys-close").addEventListener("click", () => $("keys-dlg").close());
addEventListener("keydown", (e) => {
  if (!TOKEN || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (!$("viewer").hidden) {
    const it = vList[vIdx], map = {
      Escape: closeViewer, ArrowLeft: () => stepV(-1), ArrowRight: () => stepV(1),
      c: () => it && copyItem(it), d: () => it && it.type === "file" && download(it),
      s: () => it && ROLE === "owner" && it.type === "file" && openShare(it), Delete: delInViewer, Backspace: delInViewer,
    };
    if (e.target.closest?.("video,audio") && (k === "ArrowLeft" || k === "ArrowRight")) return;
    if (map[k] && !document.querySelector("dialog[open]")) { e.preventDefault(); map[k](); }
    return;
  }
  if (document.querySelector("dialog[open]")) return;
  if (e.target.matches?.("input,textarea,select")) { if (k === "Escape") e.target.blur(); return; }
  const cur = curItem(), map = {
    "/": () => $("search").focus(), u: () => $("file").click(), n: () => $("input").focus(),
    g: () => setView(view === "grid" ? "list" : "grid"), a: () => setSelecting(!selecting), "?": () => $("keys-dlg").showModal(),
    ArrowDown: () => moveCur(1), j: () => moveCur(1), ArrowUp: () => moveCur(-1), k: () => moveCur(-1),
    ArrowRight: () => view === "grid" && (curId ? (() => { const i = shownItems.findIndex((x) => x.id === curId); setCur(shownItems[Math.min(shownItems.length - 1, i + 1)].id); })() : moveCur(1)),
    ArrowLeft: () => view === "grid" && curId && (() => { const i = shownItems.findIndex((x) => x.id === curId); setCur(shownItems[Math.max(0, i - 1)].id); })(),
    " ": () => cur && (selecting ? document.querySelector(`#list .item[data-id="${CSS.escape(cur.id)}"]`)?.click() : cur.type === "folder" ? openFolderView(cur.id) : openViewer(cur)),
    Enter: () => cur && (cur.type === "folder" ? openFolderView(cur.id) : openViewer(cur)),
    c: () => cur && copyItem(cur), d: () => cur && cur.type === "file" && download(cur),
    Delete: () => cur && (moveCur(1), remove(cur.type === "folder" ? [cur, ...kidsOf(cur.id)] : [cur])), Backspace: () => cur && (moveCur(1), remove(cur.type === "folder" ? [cur, ...kidsOf(cur.id)] : [cur])),
    Escape: () => (selecting ? setSelecting(false) : openFolder ? closeFolderView() : setCur(null)),
  };
  if (map[k]) { e.preventDefault(); map[k](); }
});

/* ---------- Darstellung: Wie mein Gerät / Hell / Dunkel (wie termed.digital) ---------- */
(() => {
  const root = document.documentElement, btn = $("themeBtn"), menu = $("themeMenu");
  const mode = () => root.dataset.theme || "system";
  const show = () => {
    btn.dataset.mode = mode();
    menu.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === mode())));
    const dark = mode() === "dark" || (mode() === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0a0a0b" : "#f5f5f7"));
  };
  const setMode = (m) => {
    if (m === "system") { delete root.dataset.theme; try { localStorage.removeItem("theme"); } catch {} }
    else { root.dataset.theme = m; try { localStorage.setItem("theme", m); } catch {} }
    show();
  };
  const open = (on) => { menu.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if (on) menu.querySelector('[aria-checked="true"]')?.focus(); };
  btn.addEventListener("click", (e) => { e.stopPropagation(); open(menu.hidden); });
  menu.addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) { setMode(b.dataset.mode); open(false); btn.focus(); } });
  menu.addEventListener("keydown", (e) => {
    const list = [...menu.querySelectorAll("[data-mode]")], i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); list[(i + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length].focus(); }
    if (e.key === "Escape") { e.stopPropagation(); open(false); btn.focus(); }
  });
  document.addEventListener("click", (e) => { if (!menu.hidden && !e.target.closest(".theme-wrap")) open(false); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", show);
  addEventListener("storage", (e) => { if (e.key === "theme") { e.newValue ? (root.dataset.theme = e.newValue) : delete root.dataset.theme; show(); } });
  show();
})();

/* ---------- Projekte / Ordner ---------- */
let projFilter = "";
const hashH = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 6; };
const projects = () => [...new Set(items.map((i) => i.project).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));
function fillProjects(all) {
  const ps = projects(), sel = $("proj"), cur = sel.value;
  sel.innerHTML = `<option value="">Kein Projekt</option>${ps.map((p) => `<option>${esc(p)}</option>`).join("")}<option value="__new">+ Neues Projekt …</option>`;
  if (ps.includes(cur) || pendingProj === cur) { if (!ps.includes(cur)) sel.insertBefore(new Option(cur, cur), sel.lastElementChild); sel.value = cur; }
  $("proj-wrap").hidden = ROLE !== "owner";
  $("sel-proj").innerHTML = `<option value="">Projekt …</option>${ps.map((p) => `<option>${esc(p)}</option>`).join("")}<option value="__new">+ Neues Projekt …</option><option value="__none">Ohne Projekt</option>`;
  const box = $("projects");
  if (!ps.length || ROLE !== "owner") { box.hidden = true; projFilter = ""; return; }
  if (projFilter && !ps.includes(projFilter)) projFilter = "";
  box.hidden = false;
  box.innerHTML = `<button type="button" data-p="" class="${projFilter ? "" : "on"}">Alle Projekte</button>` + ps.map((p) => `<button type="button" data-p="${esc(p)}" class="${projFilter === p ? "on" : ""}"><span class="pdot ph${hashH(p)}"></span>${esc(p)}<i>${all.filter((i) => i.project === p).length}</i></button>`).join("");
}
let pendingProj = "";
const askProject = () => (prompt("Name des Projekts, z. B. Candi oder Barber Salzburg:") || "").trim().slice(0, 40);
$("projects").addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) { projFilter = b.dataset.p; render(); } });
$("proj").addEventListener("change", () => {
  if ($("proj").value !== "__new") return;
  const n = askProject();
  if (!n) { $("proj").value = ""; return; }
  pendingProj = n; $("proj").insertBefore(new Option(n, n), $("proj").lastElementChild); $("proj").value = n;
});
$("sel-proj").addEventListener("change", async () => {
  let v = $("sel-proj").value; if (!v) return;
  if (v === "__new") { v = askProject(); if (!v) { $("sel-proj").value = ""; return; } }
  const ids = new Set(picked), p = v === "__none" ? null : v;
  try {
    await mutateIndex((l) => l.map((x) => { if (!ids.has(x.id)) return x; const {project, ...r} = x; return p ? {...r, project: p} : r; }), "Projekt: " + (p || "keins"));
    toast(p ? `${ids.size} in „${p}“` : "Projekt entfernt");
  } catch (e) { toast("Ging nicht: " + e.message); }
  $("sel-proj").value = ""; setSelecting(false);
});

/* ---------- Pakete wie WeTransfer ---------- */
let dlStats = {};
const fmtWhen = (sec) => new Date(sec * 1000).toLocaleString("de-AT", {day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit"});
async function loadStats() {
  const sids = items.map((i) => i.type === "pkg" ? i.sid : i.share?.h).filter(Boolean);
  if (!sids.length) return;
  try {
    const r = await fs({a: "shareinfo", sids: sids.join(",")});
    const next = {}; for (const [k, v] of Object.entries(r)) if (v) next[k] = v;
    if (JSON.stringify(next) !== JSON.stringify(dlStats)) { dlStats = next; render(); }
  } catch {}
}
function pkgUrl(sid) {
  const u = new URL("d/", location.href); u.search = "?h=" + sid;
  const o = new URLSearchParams(location.search).get("files"); if (o && API !== "https://api.github.com") u.search += "&files=" + encodeURIComponent(o);
  return u.href;
}
let pkgList = [];
let pkgTitle = "";
function openPkg(list, opts = {}) {
  const files = list.filter((i) => i.type === "file");
  if (!files.length) return toast("Bitte mindestens eine Datei auswählen");
  if (!FILES) return toast("Pakete brauchen den Speicher-Server");
  pkgList = list;
  const size = files.reduce((a, i) => a + (i.size || 0), 0), notes = list.filter((i) => i.type === "text" || i.type === "link").length;
  $("pkg-sub").textContent = `${files.length} ${files.length === 1 ? "Datei" : "Dateien"} · ${fmtSize(size)}${notes ? ` · ${notes} Text/Link kommt in die Nachricht` : ""}`;
  $("pkg-form").reset(); $("pkg-msg").hidden = true;
  pkgTitle = opts.title || ""; $("pkg-title").textContent = pkgTitle ? `„${pkgTitle}“ teilen` : "Als Paket teilen";
  if (opts.note) $("pkg-text").value = opts.note;
  $("pkg-dlg").showModal(); $("pkg-text").focus();
}
$("sel-pkg").addEventListener("click", () => openPkg(pickedItems().flatMap((i) => i.type === "folder" ? kidsOf(i.id) : [i])));
$("pkg-cancel").addEventListener("click", () => $("pkg-dlg").close());
$("pkg-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const list = pkgList, files = list.filter((i) => i.type === "file"), b = $("pkg-make");
  const pw = $("pkg-pw").value.trim(), days = +$("pkg-days").value;
  if (pw && pw.length < 4) { $("pkg-msg").textContent = "Passwort bitte mindestens 4 Zeichen."; $("pkg-msg").hidden = false; return; }
  b.disabled = true;
  try {
    const ids = [];
    for (const [n, f] of files.entries()) {
      b.textContent = `Bereite vor … ${n + 1}/${files.length}`;
      if (f.store === "h") { ids.push(f.hid); continue; }
      // Ältere Dateien liegen auf GitHub: einmal auf den Speicher-Server kopieren
      const blob = await (await fetch(await getBlob(f))).blob();
      ids.push(await bigUpload(new File([blob], f.name, {type: f.mime || blob.type}), {progress() {}, note() {}}, {title: f.title}));
    }
    const msg = [$("pkg-text").value.trim(), ...list.filter((i) => i.type === "text" || i.type === "link").map((i) => i.url || i.text)].filter(Boolean).join("\n\n");
    b.textContent = "Erstelle Link …";
    const {sid, exp} = await fs({a: "share"}, {method: "POST", body: {ids, days, msg, pw, title: pkgTitle, from: ROLE === "guest" ? GUEST : "Tobias"}});
    const now = new Date();
    const it = {id: uid(), type: "pkg", sid, url: pkgUrl(sid), title: pkgTitle || undefined, count: ids.length, size: files.reduce((a, i) => a + (i.size || 0), 0), names: files.map((f) => f.title || f.name), msg, pw: !!pw, expires: new Date(exp * 1000).toISOString(), at: now.toISOString(), ...owner()};
    await mutateIndex((l) => [it, ...l], "Paket geteilt");
    $("pkg-dlg").close(); setSelecting(false);
    showLink(it, pw);
  } catch (e) { $("pkg-msg").textContent = "Ging nicht: " + e.message; $("pkg-msg").hidden = false; }
  b.disabled = false; b.textContent = "Link erstellen";
});
// Link-Fenster für Pakete (WhatsApp, E-Mail, Kopieren)
function showLink(it, pw) {
  const dlg = $("share-dlg"), box = $("share-body"), url = it.url;
  const what = `${it.count} ${it.count === 1 ? "Datei" : "Dateien"}`;
  const text = `Hier ${it.count === 1 ? "ist die Datei" : `sind ${what}`}: ${url}${pw ? `\nPasswort: ${pw}` : ""}`;
  const st = dlStats[it.sid];
  box.innerHTML = `<h2>${it.title ? esc(it.title) + " · " : "Paket · "}${esc(what)}</h2>
    <p class="sub">Gültig bis ${esc(fmtDate(it.expires))}${it.pw ? " · mit Passwort" : ""} · ${st && st.count ? `${st.count}× geladen` : "noch nicht geladen"}</p>
    <div class="linkbox"><input id="share-url" readonly value="${esc(url)}"><button class="btn primary" id="share-copy" type="button">Kopieren</button></div>
    ${pw ? `<p class="sub">Passwort: <b class="mono">${esc(pw)}</b> (getrennt schicken ist sicherer)</p>` : ""}
    <div class="share-to">
      <a class="btn" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="btn" href="mailto:?subject=${encodeURIComponent((it.title ? it.title + ": " : "Dateien von Termed: ") + what)}&body=${encodeURIComponent("Hallo,\n\n" + (it.msg ? it.msg + "\n\n" : "") + "hier zum Herunterladen:\n" + url + (pw ? "\nPasswort: " + pw : "") + "\n\nDer Link gilt bis " + fmtDate(it.expires) + ".\n\nLG Tobias")}">E-Mail</a>
      ${navigator.share ? '<button class="btn" id="share-native" type="button">Mehr …</button>' : ""}
    </div>
    <div class="row spread"><span></span><button class="btn" value="close" type="submit">Fertig</button></div>`;
  $("share-copy").onclick = () => copy(url);
  $("share-url").onfocus = (e) => e.target.select();
  if ($("share-native")) $("share-native").onclick = () => navigator.share({title: "Termed Transfer", text, url}).catch(() => {});
  if (!dlg.open) dlg.showModal();
}

/* ---------- Eingang: vom iPhone geteilt (Kurzbefehl) oder per App-Teilen ---------- */
let pulling = false;
async function pullInbox() {
  if (pulling) return; pulling = true;
  try {
    const {items: inb} = await fs({a: "inbox"});
    if (!inb.length) return;
    const add = [];
    for (const f of inb) {
      const when = new Date(f.created * 1000).toISOString(), from = (f.from || "iPhone") + " · geteilt";
      if ((f.mime || "").startsWith("text/plain") && f.size < 8000) {
        const v = (await (await fetch(await ticketUrl({hid: f.id}))).text()).trim();
        if (v) add.push(/^(https?:\/\/|www\.)\S+$/i.test(v) ? {id: uid(), type: "link", url: /^www\./i.test(v) ? "https://" + v : v, at: when, from, by: "owner"} : {id: uid(), type: "text", text: v, at: when, from, by: "owner"});
        await fs({a: "del", id: f.id}).catch(() => {});
        continue;
      }
      const kind = kindOf(f.name, f.mime), wa = kind === "audio" ? waTitle(f.name) : null;
      add.push({id: uid(), type: "file", store: "h", hid: f.id, kind, name: f.name, title: wa?.title, note: wa?.note, size: f.size, mime: f.mime || MIME[ext(f.name)] || "", at: when, from, by: "owner"});
    }
    if (add.length) { await mutateIndex((l) => [...add, ...l], `Eingang: ${add.length}`); toast(add.length === 1 ? "1 Eintrag vom Handy angekommen" : `${add.length} Einträge vom Handy angekommen`); }
    for (const f of inb) await fs({a: "ack", id: f.id}).catch(() => {});
  } catch {} finally { pulling = false; }
}
// Kurzbefehl-Daten anzeigen
$("sc-btn").addEventListener("click", () => {
  if (!FILES) return toast("Der Speicher-Server ist nicht verbunden");
  $("sc-url").value = `${FILES.url}?a=put&from=iPhone`;
  $("sc-key").value = FILES.key;
  $("guests-dlg").close(); $("sc-dlg").showModal();
});
$("sc-close").addEventListener("click", () => $("sc-dlg").close());
$("sc-dlg").addEventListener("click", (e) => { const t = e.target.closest("[data-copy]"); if (t) copy($(t.dataset.copy).value); });
// Über die installierte App geteilt (Android / Chrome): Service Worker legt die Dateien ab
async function pullShared() {
  if (!("caches" in window)) return;
  try {
    const c = await caches.open("tt-shared"), keys = await c.keys();
    if (!keys.length) return;
    const files = [];
    for (const k of keys) {
      const r = await c.match(k);
      if (r.headers.get("x-text")) await addEntry(await r.text());
      else files.push(new File([await r.blob()], decodeURIComponent(r.headers.get("x-name") || "Datei"), {type: r.headers.get("content-type") || ""}));
      await c.delete(k);
    }
    if (files.length) await uploadFiles(files);
  } catch {}
  if (location.search.includes("shared=1")) history.replaceState(null, "", location.pathname);
}

/* ---------- Sprachnachrichten abtippen (Whisper im Browser, nichts verlässt das Gerät) ---------- */
const asrJobs = new Map(); // id -> Statustext
let asrWorker = null, asrChain = Promise.resolve();
const asrWaits = new Map();
const asrOn = () => { try { return localStorage.getItem("tt-asr") === "1"; } catch { return false; } };
function tsHtml(it) {
  if (it.transcript) return `<div class="ts">${esc(it.transcript)}</div>`;
  if (asrJobs.has(it.id)) return `<div class="ts busy">${esc(asrJobs.get(it.id))}</div>`;
  return "";
}
function worker() {
  if (asrWorker) return asrWorker;
  asrWorker = new Worker("asr-worker.js?v=202612070854", {type: "module"});
  asrWorker.onmessage = ({data}) => {
    if (data.type === "progress") {
      const pct = data.status === "progress" && data.total ? Math.round((data.loaded / data.total) * 100) : null;
      for (const id of asrWaits.keys()) asrJobs.set(id, pct !== null ? `Lade Sprachmodell … ${pct} % (nur beim ersten Mal)` : data.status === "ready" ? "Tippe ab …" : asrJobs.get(id));
      renderSoon();
    } else {
      const w = asrWaits.get(data.id); if (!w) return; asrWaits.delete(data.id);
      data.type === "done" ? w.res(data.text) : w.rej(new Error(data.error));
    }
  };
  asrWorker.onerror = (e) => { for (const w of asrWaits.values()) w.rej(new Error(e.message || "Worker-Fehler")); asrWaits.clear(); asrWorker = null; };
  return asrWorker;
}
let rsT = 0; function renderSoon() { clearTimeout(rsT); rsT = setTimeout(() => { render(); if (!$("viewer").hidden && vList[vIdx]?.kind === "audio") { const el = $("v-frame").querySelector(".v-ts .mono"); if (el) el.textContent = asrJobs.get(vList[vIdx].id) || ""; } }, 250); }
async function decode16k(it) {
  const buf = await (await fetch(await mediaUrl(it))).arrayBuffer();
  const Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx({sampleRate: 16000});
  try {
    const ab = await ctx.decodeAudioData(buf);
    const a = ab.getChannelData(0), out = new Float32Array(a.length);
    if (ab.numberOfChannels > 1) { const b = ab.getChannelData(1); for (let i = 0; i < a.length; i++) out[i] = (a[i] + b[i]) / 2; } else out.set(a);
    return out;
  } finally { ctx.close(); }
}
function transcribe(it, manual) {
  if (!it || it.transcript || asrJobs.has(it.id)) return;
  if (manual) try { localStorage.setItem("tt-asr", "1"); } catch {}
  asrJobs.set(it.id, "Wartet …"); render();
  asrChain = asrChain.then(async () => {
    try {
      asrJobs.set(it.id, "Bereite Audio vor …"); renderSoon();
      const audio = await decode16k(it);
      asrJobs.set(it.id, "Tippe ab …"); renderSoon();
      const text = await new Promise((res, rej) => { asrWaits.set(it.id, {res, rej}); worker().postMessage({id: it.id, audio}, [audio.buffer]); });
      const clean = text.replace(/\s+/g, " ").trim() || "(nichts verstanden)";
      await mutateIndex((l) => l.map((x) => (x.id === it.id ? {...x, transcript: clean} : x)), "Abgetippt: " + (it.title || it.name));
      if (manual) toast("Abgetippt");
    } catch (e) { if (manual) toast("Abtippen ging nicht: " + e.message); it._asrFail = true; }
    finally { asrJobs.delete(it.id); render(); if (!$("viewer").hidden && vList[vIdx]?.id === it.id) { vList[vIdx] = items.find((x) => x.id === it.id) || vList[vIdx]; showV(0); } }
  });
}
// Nach dem ersten Mal tippt die Seite neue Sprachnachrichten am Computer selbst ab
function autoTranscribe() {
  if (!asrOn() || matchMedia("(max-width: 700px)").matches) return;
  for (const it of mine()) if (it.type === "file" && it.kind === "audio" && !it.transcript && !it._asrFail && !asrJobs.has(it.id)) transcribe(it, false);
}

/* ---------- Als App: Service Worker ---------- */
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js?v=202612070854").catch(() => {});

/* ---------- Ordner: mehrere Dateien auf einmal, mit Notiz für den Empfänger ---------- */
let openFolder = null;
const kidsOf = (fid) => mine().filter((i) => i.folder === fid);
function suggestName(files) {
  // Gemeinsamer Anfang der Dateinamen (z. B. „Barber Dreh“), sonst Datum und Uhrzeit
  const names = files.map((f) => f.name.replace(/\.[^.]+$/, ""));
  let pre = names[0] || "";
  for (const n of names) while (pre && !n.startsWith(pre)) pre = pre.slice(0, -1);
  pre = pre.replace(/[\s_\-.(]*\d*$/, "").replace(/[\s_\-.(]+$/, "").trim();
  return pre.length >= 3 ? pre : "Upload " + new Date().toLocaleString("de-AT", {day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit"});
}
let foldFiles = [], foldDone = null;
function startUpload(files) {
  if (openFolder) return uploadFiles(files, openFolder);
  if (files.length < 2) return uploadFiles(files);
  return new Promise((done) => {
    foldFiles = files; foldDone = done;
    const size = files.reduce((a, f) => a + f.size, 0);
    $("fold-sub").textContent = `${files.length} Dateien · ${fmtSize(size)}`;
    $("fold-form").reset(); $("fold-name").value = suggestName(files);
    $("fold-dlg").showModal(); $("fold-name").select();
  });
}
$("fold-single").addEventListener("click", () => { $("fold-dlg").close(); uploadFiles(foldFiles).finally(foldDone); });
$("fold-dlg").addEventListener("cancel", (e) => { e.preventDefault(); $("fold-dlg").close(); foldDone?.(); });
$("fold-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const name = $("fold-name").value.trim().slice(0, 80) || suggestName(foldFiles), note = $("fold-note").value.trim().slice(0, 2000);
  $("fold-dlg").close();
  const f = {id: uid(), type: "folder", name, ...(note ? {note} : {}), at: new Date().toISOString(), ...owner()};
  try { await mutateIndex((l) => [f, ...l], "Ordner: " + name); seen.add(f.id); }
  catch (e) { toast("Ordner ging nicht: " + e.message); foldDone?.(); return; }
  await uploadFiles(foldFiles, f.id);
  toast(`„${name}“ ist fertig`); foldDone?.();
});
function openFolderView(id) { openFolder = id; setCur(null); render(); scrollTo({top: 0, behavior: "smooth"}); }
function closeFolderView() { const id = openFolder; openFolder = null; render(); if (id) setCur(id); }
function shareFolder(f) { openPkg(kidsOf(f.id), {title: f.name, note: f.note}); }
function renderFolderHead(all) {
  const box = $("folder-head"), f = openFolder && all.find((i) => i.id === openFolder);
  box.hidden = !f; document.body.classList.toggle("in-folder", !!f);
  if (!f) return;
  const kids = all.filter((i) => i.folder === f.id), size = kids.reduce((a, i) => a + (i.size || 0), 0);
  $("fh-name").textContent = f.name;
  $("fh-meta").textContent = `${kids.length} ${kids.length === 1 ? "Datei" : "Dateien"} · ${fmtSize(size)} · ${new Date(f.at).toLocaleDateString("de-AT")}${f.from ? " · " + f.from : ""}`;
  if (document.activeElement !== $("fh-note")) { $("fh-note").value = f.note || ""; $("fh-save").hidden = true; }
}
$("f-back").addEventListener("click", closeFolderView);
$("fh-share").addEventListener("click", () => { const f = items.find((i) => i.id === openFolder); if (f) shareFolder(f); });
$("fh-dl").addEventListener("click", () => downloadMany(kidsOf(openFolder)));
$("fh-rename").addEventListener("click", async () => {
  const f = items.find((i) => i.id === openFolder); if (!f) return;
  const n = (prompt("Neuer Name für den Ordner:", f.name) || "").trim().slice(0, 80); if (!n || n === f.name) return;
  try { await mutateIndex((l) => l.map((x) => (x.id === f.id ? {...x, name: n} : x)), "Ordner umbenannt"); } catch (e) { toast("Ging nicht: " + e.message); }
});
$("fh-note").addEventListener("input", () => ($("fh-save").hidden = false));
$("fh-save").addEventListener("click", async () => {
  const f = items.find((i) => i.id === openFolder); if (!f) return;
  const note = $("fh-note").value.trim().slice(0, 2000);
  try {
    await mutateIndex((l) => l.map((x) => { if (x.id !== f.id) return x; const {note: _, ...r} = x; return note ? {...r, note} : r; }), "Notiz geändert");
    $("fh-save").hidden = true; $("fh-note").blur(); toast("Notiz gespeichert");
  } catch (e) { toast("Ging nicht: " + e.message); }
});

/* ---------- Speicheranzeige (Hostinger-Tarif) ---------- */
let spaceT = 0;
async function loadSpace(fresh) {
  if (!FILES || ROLE !== "owner") { $("store").hidden = true; return; }
  try {
    const r = await fs({a: "space", ...(fresh ? {fresh: 1} : {})});
    const pct = Math.min(100, (r.used / r.quota) * 100), gb = (b) => (b / 1073741824).toLocaleString("de-AT", {maximumFractionDigits: b < 10 * 1073741824 ? 1 : 0});
    $("store-fill").style.width = Math.max(1.5, pct) + "%";
    $("store").classList.toggle("warn", pct > 85);
    $("store-t").textContent = `${gb(r.free)} GB frei · ${gb(r.used)} von ${gb(r.quota)} GB belegt`;
    $("store").hidden = false;
  } catch {}
  clearTimeout(spaceT); spaceT = setTimeout(() => loadSpace(), 5 * 60 * 1000);
}

/* ---------- Start ---------- */
(async () => {
  const t = store.get(K.token) || store.get(K.token, sessionStorage);
  if (t) {
    REMEMBER = !!store.get(K.token);
    let s; try { s = JSON.parse(t); } catch { s = {t, r: "owner"}; }
    return enter(s.t, REMEMBER, s.r || "owner", s.n || null);
  }
  const v = await loadVault();
  if (v.length) { show("lock"); $("pw").focus(); } else show("setup");
})();
