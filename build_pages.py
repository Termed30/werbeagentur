"""Erzeugt die Unterseiten aus index.html. Nach jeder Änderung an index.html ausführen: python3 build_pages.py"""
import re, pathlib
root = pathlib.Path(__file__).parent
src = (root / "index.html").read_text()
PAGES = {
  "arbeiten":   ("Arbeiten", "Referenzen: fertige Videos für Capex Green, die Naturheilpraxis Manuela Kaucic und Barber Dario Daimond."),
  "ablauf":     ("Ablauf", "So läuft ein Monat Reel-Abo: Themenplan, Dreh bei dir, Schnitt und Posten."),
  "leistungen": ("Leistungen", "Reels jeden Monat, Videos und Posts sowie Websites für dein Unternehmen."),
  "ueber-mich": ("Über mich", "Tobias Sereinig, Jungunternehmer aus St. Jakob im Rosental."),
}
base = "https://termed.digital/"
for slug, (name, desc) in PAGES.items():
    h = src
    h = re.sub(r"<title>.*?</title>", f"<title>{name} · Tobias Sereinig · Werbeagentur</title>", h, count=1)
    h = re.sub(r'(<meta name="description" content=")[^"]*', r"\g<1>" + desc, h, count=1)
    h = h.replace(f'<link rel="canonical" href="{base}">', f'<link rel="canonical" href="{base}{slug}.html">', 1)
    h = h.replace(f'<meta property="og:url" content="{base}">', f'<meta property="og:url" content="{base}{slug}.html">', 1)
    h = h.replace("<body>", f'<body data-page="{slug}">', 1)
    (root / f"{slug}.html").write_text(h)
    print("geschrieben:", f"{slug}.html")
