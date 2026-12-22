"""Erzeugt die Unterseiten und sitemap.xml aus index.html. Nach jeder Änderung an index.html ausführen: python3 build_pages.py

Jede Unterseite enthält nur den Text ihrer eigenen Abschnitte und genau eine h1. Die übrigen Abschnitte sind per CSS
ausgeblendet. Ihr Gerüst (Elemente und ids) bleibt stehen, weil das Skript darauf zugreift, der Text wird geleert,
damit Google die Seiten nicht als Duplikate sieht.
"""
import datetime, html, json, pathlib, re
root = pathlib.Path(__file__).parent
src = (root / "index.html").read_text()
base = "https://tobias-sereinig.at/"

HERO = '''  <header class="sub-hero" data-for="arbeiten"><p class="eyebrow">Arbeiten</p><h1>Was ich schon <em class="ser">gedreht</em> habe.</h1><p class="lead">Ein Kraftwerk in Villach, eine Naturheilpraxis, ein Barber in Ledenitzen und mehr. Hier siehst du die fertigen Videos.</p></header>
'''
# slug: (Titel, Beschreibung, sichtbare Abschnitte, [(alt, neu), ...])
PAGES = {
  "arbeiten": ("Videos und Reels aus Kärnten: Referenzen",
    "Reels und Videos für Betriebe in Kärnten: Capex Green in Villach, Naturheilpraxis Manuela Kaucic, Barber Dario Daimond, Lauftraining und Fußball.",
    ["zahlen", "arbeiten"], []),
  "ablauf": ("So läuft ein Reel-Abo ab: Dreh, Schnitt, Posten",
    "Themenplan, ein Drehtermin bei dir im Betrieb, fertiger Schnitt mit Untertiteln: So läuft ein Monat Reel-Abo mit Tobias Sereinig in Kärnten ab.",
    ["ablauf", "fragen"],
    [('<h2>So läuft ein <em class="ser">Monat.</em></h2>', '<h1 class="as-h2">So läuft ein Monat <em class="ser">Reel-Abo.</em></h1>')]),
  "leistungen": ("Videoproduktion, Reels und Websites in Kärnten",
    "Reels, Imagefilme, Werbevideos, Instagram-Posts, Websites und KI-Automatisierung für Unternehmen in Villach, Klagenfurt und ganz Kärnten.",
    ["leistungen", "fragen"],
    [('<h2>Was ich für <em class="ser">dich</em> mache</h2>', '<h1 class="as-h2">Videos, Reels und Websites <em class="ser">für dich</em></h1>'),
     ('Jedes Unternehmen braucht etwas anderes. Erzähl mir', 'Ich drehe Reels, Werbevideos und Imagefilme für Betriebe in Kärnten und baue Websites dazu. Erzähl mir')]),
  "ueber-mich": ("Videograf aus St. Jakob im Rosental",
    "Tobias Sereinig, Videograf und Jungunternehmer aus St. Jakob im Rosental. Ich drehe Reels und Videos für Unternehmen in ganz Kärnten.",
    ["ueber-mich"], [("me-hi", None)]),
}

# Welche Fragen auf welcher Unterseite stehen (Startseite zeigt alle)
FAQ = {
  "ablauf": ["Muss ich selbst", "Was, wenn ich", "Wer postet", "Wie viele Korrekturen", "Wie schnell"],
  "leistungen": ["In welchen Orten", "Machst du auch", "Darf ich die Musik", "Wie lang ist"],
}

def pick_faq(h, slug):
    n = 0
    def f(m):
        nonlocal n
        hit = [k for k, v in FAQ.items() if any(m.group(1).startswith(q) for q in v)]
        assert len(hit) == 1, f"Frage in FAQ zuordnen: {m.group(1)}"
        n += hit[0] == slug
        return m.group(0) if hit[0] == slug else ""
    h = re.sub(r" *<details><summary>([^<]*).*?</details>\n", f, h, flags=re.S)
    assert n == len(FAQ[slug])
    return h

def once(h, a, b):
    assert h.count(a) == 1, f"{h.count(a)}x gefunden: {a[:60]}"
    return h.replace(a, b)

def blank(chunk):
    """Text, Beschriftungen und Überschriften entfernen, Elemente und ids behalten."""
    chunk = re.sub(r"<script\b.*?</script>", "", chunk, flags=re.S)
    chunk = re.sub(r">[^<]+<", "><", chunk)
    chunk = re.sub(r'\s(alt|aria-label)="[^"]*"', r' \1=""', chunk)
    return re.sub(r"<(/?)h[1-6]\b", r"<\1div", chunk)

def strip_hidden(h, keep):
    a = h.index('<main class="wrap" id="top">') + len('<main class="wrap" id="top">')
    b = h.index("</main>", a)
    # direkte Kinder von <main> sind mit genau zwei Leerzeichen eingerückt
    parts = re.split(r"(?m)^(?=  <(?:section|div|header)\b)", h[a:b])
    out = []
    for p in parts:
        m = re.match(r'  <\w+[^>]*?\bid="([^"]+)"', p)
        visible = p.startswith('  <header class="sub-hero"') or (m and m.group(1) in keep + ["anfrage"])
        out.append(p if visible or not p.strip() else blank(p))
    return h[:a] + "".join(out) + h[b:]

def video_ld():
    refs = src[src.index("const REFS = {"):]
    refs = refs[:refs.index("};")]
    dates = json.loads((root / "video_daten.json").read_text())
    items = []
    for f, poster, title, client in re.findall(r'src:"([^"]+)", poster:"([^"]+)", title:"([^"]+)", client:"([^"]+)"', refs):
        date, sec = dates[f]
        items.append({"@type": "VideoObject", "name": f"{title} ({client})", "description": f"{title}: Video von Tobias Sereinig, {client}.",
          "thumbnailUrl": base + poster, "contentUrl": base + f, "uploadDate": date + "T12:00:00+01:00", "duration": f"PT{sec}S"})
    assert items
    return '<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", "@graph": items}, ensure_ascii=False) + "</script>\n"

for slug, (name, desc, keep, swaps) in PAGES.items():
    h, title, url = src, f"{name} · Tobias Sereinig", f"{base}{slug}.html"
    h = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", h, count=1)
    for attr, val in (('name="description"', desc), ('property="og:title"', title), ('property="og:description"', desc)):
        h, n = re.subn(rf'(<meta {attr} content=")[^"]*', lambda m: m.group(1) + html.escape(val), h, count=1)
        assert n == 1, attr
    h = once(h, f'<link rel="canonical" href="{base}">', f'<link rel="canonical" href="{url}">')
    h = once(h, f'<meta property="og:url" content="{base}">', f'<meta property="og:url" content="{url}">')
    h = once(h, "<body>", f'<body data-page="{slug}">')
    h, n = re.subn(r'<link rel="preload" as="image" href="media/showreel[^>]*>\n', "", h)
    assert n == 2
    for a, b in swaps:
        if b is None:
            h, n = re.subn(r'<h2 class="me-hi">(.*?)</h2>', r'<h1 class="me-hi">\1</h1>', h, flags=re.S)
            assert n == 1
        else:
            h = once(h, a, b)
    if slug == "arbeiten":
        h = once(h, '  <section class="band bleed" id="zahlen"', HERO + '  <section class="band bleed" id="zahlen"')
        h = h.replace("<style>", video_ld() + "<style>", 1)
    if slug in FAQ:
        h = pick_faq(h, slug)
    h = strip_hidden(h, keep)
    assert len(re.findall(r"<h1\b", h)) == 1, slug
    (root / f"{slug}.html").write_text(h)
    print("geschrieben:", f"{slug}.html", len(h) // 1024, "KB")

today = datetime.date.today().isoformat()
urls = [base] + [f"{base}{s}.html" for s in PAGES]
(root / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + "".join(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod></url>\n" for u in urls) + "</urlset>\n")
