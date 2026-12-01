/* Health In Reach: small helpers shared by every other file */
(function () {
  var H = window.HIR = { st: {} };

  H.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  H.byId = function (list, id) { for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i]; return null; };
  H.load = function (k, d) { try { var v = localStorage.getItem('hir-' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  H.save = function (k, v) { try { localStorage.setItem('hir-' + k, JSON.stringify(v)); } catch (e) {} };
  H.size = function (n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  H.date = function (d, lang) {
    try { return new Date(d).toLocaleDateString(lang || undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { return String(d).slice(0, 10); }
  };

  /* Simple text format for articles: "## " heading, "1. " numbered step, "- " bullet,
     **bold**, and [words](https://link). Everything else is shown as plain text, so
     nothing typed into an article can run as code. */
  H.md = function (src) {
    var lines = String(src || '').split(/\r?\n/), out = '', list = null, para = [];
    function inline(s) {
      return H.esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    }
    function fp() { if (para.length) { out += '<p>' + para.map(inline).join('<br>') + '</p>'; para = []; } }
    function fl() { if (list) { out += '</' + list + '>'; list = null; } }
    lines.forEach(function (raw) {
      var l = raw.trim(), m;
      if (!l) { fp(); fl(); }
      else if ((m = l.match(/^##\s+(.*)/))) { fp(); fl(); out += '<h2>' + inline(m[1]) + '</h2>'; }
      else if ((m = l.match(/^[-*]\s+(.*)/))) { fp(); if (list !== 'ul') { fl(); out += '<ul>'; list = 'ul'; } out += '<li>' + inline(m[1]) + '</li>'; }
      else if ((m = l.match(/^\d+[.)]\s+(.*)/))) { fp(); if (list !== 'ol') { fl(); out += '<ol>'; list = 'ol'; } out += '<li>' + inline(m[1]) + '</li>'; }
      else { fl(); para.push(l); }
    });
    fp(); fl(); return out;
  };

  H.LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0B4F22"/><g transform="translate(0 2.5)"><path d="M11.5 17V48M11.5 38A7.5 7.5 0 0 1 26.5 38V48M35 30.6V48M44 31V48" fill="none" stroke="#FFFFFF" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M44 40C44 32.5 49.2 28.6 57 28.4C57 35.8 52 40 44 40Z" fill="#FFFFFF"/><circle cx="35" cy="19.5" r="4.3" fill="#FFD31E"/><path d="M27.30 19.50A7.7 7.7 0 0 1 42.70 19.50M24.00 19.50A11 11 0 0 1 46.00 19.50" fill="none" stroke="#FF7F1E" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
})();
