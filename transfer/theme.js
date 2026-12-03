/* Darstellung vor dem ersten Zeichnen setzen (gleicher Schlüssel wie termed.digital: "theme") */
(function () { try { var t = localStorage.getItem("theme"); if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; } catch (e) {} })();
