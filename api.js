/* Health In Reach: every conversation with Supabase goes through this file.
   Visitors only ever use plain web requests. The Supabase sign-in library is
   downloaded only when someone opens the team dashboard, to keep pages light. */
(function (H) {
  var cfg = window.HIR_CONFIG || {};
  var BASE = String(cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  var KEY = String(cfg.SUPABASE_PUBLISHABLE_KEY || '');
  var BUCKET = 'resources';
  var LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  var api = H.api = { configured: /^https?:\/\//.test(BASE) && !!KEY && !/PASTE_/.test(KEY), client: null, email: null, role: null, authReady: false };

  /* File rules, checked here and enforced again by Supabase Storage itself */
  api.MAX_BYTES = 50 * 1024 * 1024;
  api.TYPES = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };

  async function token() {
    if (!api.client) return null;
    var r = await api.client.auth.getSession();
    return r.data && r.data.session ? r.data.session.access_token : null;
  }
  async function req(path, o) {
    o = o || {};
    var h = Object.assign({ apikey: KEY }, o.headers || {}), t = await token();
    if (t) h.Authorization = 'Bearer ' + t;
    if (!o.raw) h['Content-Type'] = 'application/json';
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, o.timeout || 20000), res, txt, j = null;
    try {
      res = await fetch(BASE + path, { method: o.method || 'GET', headers: h, body: o.raw ? o.body : (o.body !== undefined ? JSON.stringify(o.body) : undefined), signal: ctl.signal });
      txt = await res.text();
    } catch (e) { throw { message: 'Could not reach the server. Check your connection.', network: true }; }
    finally { clearTimeout(timer); }
    try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    if (!res.ok) throw { message: (j && (j.message || j.error)) || 'The request was refused.', status: res.status };
    return j;
  }
  var REP = { Prefer: 'return=representation' };
  api.rpc = function (fn, args) { return req('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} }); };
  api.select = function (query) { return req('/rest/v1/' + query); };
  api.insert = function (table, row) { return req('/rest/v1/' + table, { method: 'POST', body: row, headers: REP }).then(function (r) { return r[0]; }); };
  function changed(rows) { if (!rows || !rows.length) throw { message: 'Your account isn’t allowed to change that.' }; return rows; }
  api.update = function (table, filter, patch) { return req('/rest/v1/' + table + '?' + filter, { method: 'PATCH', body: patch, headers: REP }).then(changed); };
  api.remove = function (table, filter) { return req('/rest/v1/' + table + '?' + filter, { method: 'DELETE', headers: REP }).then(changed); };

  /* Files */
  api.fileUrl = function (path) { return BASE + '/storage/v1/object/public/' + BUCKET + '/' + path; };
  api.checkFile = function (file, kind) {
    var ext = api.TYPES[file.type];
    if (!ext) return 'That file type isn’t allowed. Use a PDF, a PNG, JPG, WebP or GIF image, or an MP4 or WebM video.';
    var family = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[0];
    if (kind && family !== kind) return 'That file doesn’t match the kind of resource you chose.';
    if (file.size > api.MAX_BYTES) return 'That file is larger than 50 MB. For long videos, host the video elsewhere and add it as a link.';
    if (!file.size) return 'That file is empty.';
    return '';
  };
  api.upload = async function (file) {
    var id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
    var path = id + '.' + api.TYPES[file.type];
    await req('/storage/v1/object/' + BUCKET + '/' + path, { method: 'POST', raw: true, body: file, headers: { 'Content-Type': file.type, 'x-upsert': 'false', 'cache-control': 'max-age=31536000' }, timeout: 600000 });
    return { file_path: path, file_name: file.name.slice(0, 200), file_type: file.type, file_size: file.size };
  };
  api.removeFile = function (path) { return req('/storage/v1/object/' + BUCKET + '/' + path, { method: 'DELETE' }).catch(function () {}); };

  /* Sign-in (team only) */
  api.hasStoredSession = function () {
    try { for (var i = 0; i < localStorage.length; i++) if (/^sb-.*-auth-token$/.test(localStorage.key(i))) return true; } catch (e) {}
    return /[?&]code=/.test(location.search);
  };
  var authP = null;
  api.loadAuth = function () {
    if (!api.configured) { api.authReady = true; return Promise.resolve(); }
    if (authP) return authP;
    authP = new Promise(function (resolve, reject) {
      if (window.supabase) return resolve();
      var s = document.createElement('script'); s.src = LIB; s.onload = resolve;
      s.onerror = function () { authP = null; reject({ message: 'The sign-in library didn’t load. Check your connection and reload.' }); };
      document.head.appendChild(s);
    }).then(function () {
      api.client = window.supabase.createClient(BASE, KEY, { auth: { flowType: 'pkce' } });
      api.client.auth.onAuthStateChange(function (ev, session) {
        var email = session && session.user ? (session.user.email || '') : null;
        if (email === api.email && api.authReady) return;          // token refreshes and tab switches
        setTimeout(function () { refresh(email); }, 0);
      });
      return api.client.auth.getSession();
    }).then(function (r) { return refresh(r.data && r.data.session && r.data.session.user ? (r.data.session.user.email || '') : null); });
    return authP;
  };
  function refresh(email) {
    api.email = email;
    var p = email === null ? Promise.resolve(null) : api.rpc('my_role').catch(function () { return null; });
    return p.then(function (role) { api.role = role || null; api.authReady = true; if (H.onAuth) H.onAuth(); });
  }
  api.signIn = function () { return api.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }); };
  api.signOut = function () { return api.client.auth.signOut(); };
})(window.HIR);
