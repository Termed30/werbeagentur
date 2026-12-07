"use strict";
/* Verbindungstest: findet heraus, ob eine Firmen-Firewall Teile von Transfer blockiert. */
const F = "https://files.termed.digital/api.php", F2 = "https://studio.termed.digital/api.php";
const tests = [
  ["Transfer-Seite", () => fetch("./manifest.webmanifest", {cache: "no-store"}).then((r) => r.ok)],
  ["GitHub (Verzeichnis, Dateien bis 25 MB)", () => fetch("https://api.github.com/rate_limit", {cache: "no-store"}).then((r) => r.ok)],
  ["Speicher-Server erreichbar", () => fetch(F + "?a=space", {cache: "no-store"}).then((r) => r.status === 401)],
  ["Speicher-Server: Anmeldung (CORS)", () => fetch(F + "?a=space", {cache: "no-store", headers: {"X-Key": "test"}}).then((r) => r.status === 401)],
  ["Speicher-Server: Hochladen allgemein", () => fetch(F + "?a=chunk&id=000000000000000000000000&off=0", {method: "PUT", headers: {"X-Key": "test"}, body: new Uint8Array(64 * 1024)}).then((r) => r.status === 401)],
  ["Speicher-Server: Hochladen PDF", () => fetch(F + "?a=init", {method: "POST", headers: {"X-Key": "test", "Content-Type": "application/json"}, body: JSON.stringify({name: "Test.pdf", size: 9, mime: "application/pdf"})})
    .then(() => fetch(F + "?a=chunk&id=000000000000000000000000&off=0", {method: "PUT", headers: {"X-Key": "test", "Content-Type": "application/pdf"}, body: new Blob(["%PDF-1.4\n%âãÏÓ\n1 0 obj<<>>endobj\n".repeat(400)], {type: "application/pdf"})})).then((r) => r.status === 401)],
  ["Zweitadresse erreichbar (studio)", () => fetch(F2 + "?a=space", {cache: "no-store", headers: {"X-Key": "test"}}).then((r) => r.status === 401)],
  ["Zweitadresse: Hochladen", () => fetch(F2 + "?a=chunk&id=000000000000000000000000&off=0", {method: "PUT", headers: {"X-Key": "test"}, body: new Uint8Array(64 * 1024)}).then((r) => r.status === 401)],
];
async function run() {
  const ul = document.getElementById("checks"); ul.innerHTML = ""; document.getElementById("sum").textContent = "";
  const res = [];
  for (const [name, fn] of tests) {
    const li = document.createElement("li"); li.innerHTML = `<span class="dot"></span><span></span><small>prüfe …</small>`; li.children[1].textContent = name; ul.append(li);
    let ok = false, why = "";
    try { ok = await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error("Zeitüberschreitung")), 12000))]); if (!ok) why = "unerwartete Antwort"; }
    catch (e) { why = e.message === "Zeitüberschreitung" ? "Zeitüberschreitung" : "blockiert"; }
    li.classList.add(ok ? "ok" : "bad"); li.querySelector("small").textContent = ok ? "geht" : why; res.push([name, ok]);
  }
  const bad = res.filter((r) => !r[1]).map((r) => r[0]);
  const altOk = !bad.some((b) => b.startsWith("Zweitadresse"));
  if (bad.length && altOk && !bad.some((b) => b.startsWith("GitHub"))) { document.getElementById("sum").textContent = "Die Hauptadresse ist gesperrt, aber die Zweitadresse geht. Transfer nimmt sie automatisch: Auch große Dateien gehen auf diesem Gerät."; return; }
  document.getElementById("sum").textContent = !bad.length ? "Alles erreichbar. Wenn trotzdem etwas nicht geht, bitte Screenshot an Tobias." :
    bad.some((b) => b.startsWith("Speicher")) && !bad.some((b) => b.startsWith("GitHub")) ? "Der Speicher-Server wird blockiert, vermutlich von der Firmen-Firewall. Dateien bis 25 MB gehen trotzdem (über GitHub). Für große Dateien: IT bitten, files.termed.digital freizugeben, oder Handy/privaten Laptop nehmen." :
    "Mehrere Teile werden blockiert, vermutlich von der Firmen-Firewall. Bitte Screenshot an Tobias schicken.";
}
document.getElementById("again").addEventListener("click", run);
run();
