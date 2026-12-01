/* Health In Reach: starts the site, decides which page to show, and handles clicks */
(function (H) {
  var esc = H.esc, t = H.t, st = H.st, P = H.pub, api = H.api, app = document.getElementById('app');
  Object.assign(st, { cat: H.load('catalog', null), ready: false, loadErr: false, lang: H.load('lang', ''), pick: H.load('pick', { a: '', p: '', t: '' }),
    kit: H.load('kit', []), browse: { q: '', topic: '', format: '' }, full: {}, sent: {}, formErr: '', reqSent: false, formT0: Date.now(),
    progress: H.load('progress', {}), shownIds: [], fixOpen: false, fixSent: {}, fixErr: '', projSent: false });

  function route() { var h = (location.hash || '#home').slice(1); return /^[a-z0-9-]+$/i.test(h) ? h : 'home'; }
  H.route = route;

  function pickLanguage() {
    var codes = P.cat().languages.map(function (l) { return l.code; });
    if (!codes.length) { st.lang = st.lang || 'en'; return; }
    if (codes.indexOf(st.lang) < 0) {
      var nav = (navigator.language || 'en').toLowerCase(), short = nav.split('-')[0];
      st.lang = codes.indexOf(nav) >= 0 ? nav : codes.indexOf(short) >= 0 ? short : codes[0];
    }
    document.documentElement.lang = st.lang;
  }

  function header(r) {
    var c = P.cat(), name = (c.site && c.site.name) || 'Health In Reach';
    function link(h, label, extra) { return '<a href="#' + h + '"' + (r === h ? ' aria-current="page"' : '') + '>' + label + (extra || '') + '</a>'; }
    return '<header class="top"><div class="wrap"><a class="brand" href="#home">' + H.LOGO + '<span>' + esc(name) + '</span></a><nav class="nav" aria-label="Main">' +
      link('home', t('nav_find')) + link('resources', t('nav_all')) + link('guides', t('nav_guides')) + link('request', t('nav_request')) +
      link('my-kit', t('nav_kit'), st.kit.length ? '<span class="count">' + st.kit.length + '</span>' : '') +
      (api.role ? link('admin', 'Dashboard') : '') + '</nav>' +
      (c.languages.length > 1 ? '<select class="lang" data-lang aria-label="' + t('lang_label') + '">' + c.languages.map(function (l) {
        return '<option value="' + esc(l.code) + '"' + (l.code === st.lang ? ' selected' : '') + '>' + esc(l.name) + '</option>';
      }).join('') + '</select>' : '') + '</div></header>';
  }
  function notice(text) { return '<div class="wrap"><div class="notice" style="margin-top:1rem"><span>' + text + '</span></div></div>'; }

  H.render = function () {
    var r = route(), v, c = P.cat(), name = (c.site && c.site.name) || 'Health In Reach';
    if (r === 'admin') { if (H.admin) v = H.admin.view(); else { loadAdmin(); v = '<div class="wrap"><p class="muted" style="padding:3rem 0">Loading the dashboard…</p></div>'; } }
    else if (!st.ready && !st.cat) v = '<div class="wrap"><p class="muted" style="padding:3rem 0">' + t('loading') + '</p></div>';
    else if (r === 'resources') v = P.resources();
    else if (r === 'guides') v = P.guides();
    else if (r === 'my-kit') v = P.kit();
    else if (r === 'request') v = P.request();
    else if (r === 'share-project') v = P.project();
    else if (r.indexOf('r-') === 0) v = P.resource(r.slice(2));
    else { r = 'home'; v = P.home(); }
    var top = api.demo ? notice('This is a demo. Everything you add is saved only in this browser, and you are signed in as an admin so you can try the dashboard.') : !api.configured ? notice(t('not_connected')) : st.loadErr && r !== 'admin' ? notice(t('load_err')) : '';
    app.innerHTML = '<a class="skip" href="#home" data-action="skip">' + t('skip') + '</a>' + header(r) + top + '<main id="main" tabindex="-1">' + v + '</main>' +
      '<footer><div class="wrap"><span>' + esc(name) + '</span><a href="#admin">' + t('team') + '</a></div></footer><div id="toast" aria-live="polite"></div>';
    document.title = name;
  };
  var toastT;
  H.toast = function (m) {
    var el = document.getElementById('toast'); if (!el) return;
    el.innerHTML = '<div class="toast">' + esc(m) + '</div>'; clearTimeout(toastT); toastT = setTimeout(function () { el.innerHTML = ''; }, 4000);
  };

  /* The catalog is the list of everything published. The last copy is kept on the
     device so a returning visitor on a slow connection sees tools straight away. */
  H.loadCatalog = function () {
    if (!api.configured) { st.ready = true; return Promise.resolve(); }
    return api.rpc('get_catalog').then(function (c) {
      st.cat = c; st.loadErr = false;
      var pub = JSON.parse(JSON.stringify(c)); pub.resources = pub.resources.filter(function (r) { return r.status === 'published'; });
      H.save('catalog', pub);
    }).catch(function () { st.loadErr = true; }).then(function () { st.ready = true; pickLanguage(); });
  };

  function loadAdmin() {
    if (document.getElementById('admin-js')) return;
    var s = document.createElement('script'); s.id = 'admin-js'; s.src = 'js/admin.js'; s.onload = function () { H.render(); };
    document.body.appendChild(s);
    api.loadAuth().catch(function (e) { H.authError = e.message; H.render(); });
  }
  H.onAuth = function () {
    var back = false; try { back = sessionStorage.getItem('hir-signin') === '1'; sessionStorage.removeItem('hir-signin'); } catch (e) {}
    if (back && route() !== 'admin') location.hash = 'admin';
    (api.role ? H.loadCatalog() : Promise.resolve()).then(H.render);   // staff also receive drafts
  };

  /* ---- events ---- */
  app.addEventListener('change', function (e) {
    var el = e.target;
    if (el.dataset.pick) { st.pick[el.dataset.pick] = el.value; H.save('pick', st.pick); document.getElementById('home-results').innerHTML = P.homeResults(); return; }
    if (el.hasAttribute('data-lang')) { st.lang = el.value; H.save('lang', st.lang); document.documentElement.lang = st.lang; H.render(); return; }
    if (el.dataset.step) { P.toggleStep(el.dataset.guide, el.dataset.step); H.render(); return; }
    if (H.admin && route() === 'admin') H.admin.onChange(e);
  });
  app.addEventListener('input', function (e) {
    var el = e.target;
    if (el.dataset.browse) { st.browse[el.dataset.browse] = el.value; document.getElementById('browse-results').innerHTML = P.browseResults(); return; }
    if (H.admin && route() === 'admin') H.admin.onInput(e);
  });
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-action]'); if (!b) return; var a = b.dataset.action, d = b.dataset;
    if (a === 'skip') { e.preventDefault(); document.getElementById('main').focus(); }
    else if (a === 'kit') { var k = st.kit.indexOf(d.id); if (k >= 0) st.kit.splice(k, 1); else st.kit.push(d.id); H.save('kit', st.kit); H.render(); }
    else if (a === 'lang') { st.lang = d.code; H.save('lang', st.lang); document.documentElement.lang = st.lang; H.render(); }
    else if (a === 'send-feedback') P.sendFeedback(d.id);
    else if (a === 'send-request') P.sendRequest();
    else if (a === 'kit-all') { st.shownIds.forEach(function (id) { if (st.kit.indexOf(id) < 0) st.kit.push(id); }); H.save('kit', st.kit); H.render(); }
    else if (a === 'kit-clear') { st.kit = []; H.save('kit', st.kit); H.render(); }
    else if (a === 'fix-open') { st.fixOpen = true; P.keep(); }
    else if (a === 'send-fix') P.sendFix(d.id);
    else if (a === 'step-done') { P.toggleStep(d.guide, d.id); H.render(); }
    else if (a === 'send-project') P.sendProject();
    else if (H.admin && route() === 'admin') H.admin.onClick(e, b);
  });
  window.addEventListener('hashchange', function () {
    st.formErr = ''; st.formT0 = Date.now(); if (route() !== 'request') st.reqSent = false;
    st.projSent = false; st.fixOpen = false; st.fixErr = '';
    H.render(); window.scrollTo(0, 0);
  });

  /* ---- start ---- */
  pickLanguage();
  H.render();
  H.loadCatalog().then(H.render);
  if (api.configured && (route() === 'admin' || api.hasStoredSession())) api.loadAuth().catch(function () {});
})(window.HIR);
