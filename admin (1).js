/* Health In Reach: the private team dashboard.
   This file is only downloaded when someone opens the dashboard. Hiding it is NOT
   what keeps the dashboard private: the database rules are. Every change made here
   is checked again by Supabase against the signed-in person's role. */
(function (H) {
  var esc = H.esc, api = H.api, P = H.pub, st = H.st, byId = H.byId;
  var A = { tab: 'resources', filter: 'all', q: '', ed: null, preview: false, confirm: null, busy: false,
    fb: { status: 'idle', items: [], filter: 'new', kind: 'all', place: '' }, team: { status: 'idle', items: [] } };
  var KINDS = [['article', 'Web article'], ['pdf', 'PDF'], ['image', 'Image'], ['video', 'Video'], ['link', 'Link to another site'], ['guide', 'Guide (a set of resources in order)']];
  var CATS = [
    { t: 'topics', title: 'Topics', hint: 'Hazards and themes. Each has a color.', color: true, labels: true, sort: true },
    { t: 'audiences', title: 'Audiences', hint: 'Who a resource is for.', labels: true, sort: true },
    { t: 'regions', title: 'Regions', hint: 'Places or kinds of place. Be as local as you need.', labels: true, sort: true },
    { t: 'formats', title: 'Resource types', hint: 'Safety card, recipe, checklist and so on.', labels: true, sort: true },
    { t: 'tags', title: 'Tags', hint: 'Free-form labels for anything the other categories don’t cover.' }
  ];
  var FORMAT_HELP = 'Start a line with <strong>##</strong> for a heading, <strong>1.</strong> for a numbered step, <strong>-</strong> for a bullet. Wrap words in <strong>**two asterisks**</strong> for bold. Links: [words](https://address).';


  /* The starter project guide: seven draft steps for you to rewrite. Nothing is published until you publish it. */
  var STARTER = {
    title: 'Lead a community project', summary: 'Seven steps for organizations and students: from listening to your community to reporting back on what changed.',
    body: 'Work through the steps in order. Each one ends with something concrete you can show your partner or your advisor.',
    steps: [
      ['Listen first', 'Talk with the people affected before you choose a solution.',
        '## What to do\n- Pick one place and one group of people, for example farmworkers in one town or students at one school.\n- Talk with at least five people who live with the problem. Ask what happens, when, and what they already do about it.\n- Write down their words, not your conclusions.\n\n## You are done when\n- You can describe the problem the way the people affected describe it.'],
      ['Name one problem', 'Turn what you heard into one specific problem you can act on.',
        '## What to do\n- Write the problem in one sentence: who, where, when, and what harm.\n- Check it with two of the people you talked to. Change it until they agree.\n- Look in this toolkit for tools on that topic. If something is missing, use Request a tool.\n\n## You are done when\n- Your one-sentence problem has been checked by people who live with it.'],
      ['Find a community partner', 'Work with a group the community already trusts.',
        '## What to do\n- List groups already working with these people: clinics, schools, faith groups, worker centers, local agencies.\n- Ask one to partner. Bring your problem sentence and ask what they would change.\n- Agree in writing who decides what, who does what, and who speaks for the project.\n- Students: get an adult sponsor and your school’s permission before you go further.\n\n## You are done when\n- A partner has agreed, and you have a short written list of roles.'],
      ['Choose and adapt your tools', 'Pick tools from this toolkit and fit them to your place.',
        '## What to do\n- Add the tools that fit to your kit.\n- Go through each one with your partner: language, reading level, local phone numbers and places.\n- Share health information from the tools as written. Do not give medical advice of your own.\n\n## You are done when\n- Your partner has approved the tools you will use.'],
      ['Plan one small activity', 'Start with something you can finish in a few weeks.',
        '## What to do\n- Choose one activity: a workshop, a handout day, a classroom lesson, a visit to a worksite.\n- Write the plan on one page: date, place, who does what, what you need, what could go wrong.\n- Decide how you will know it helped: a count, a short question before and after, or what people tell you.\n\n## You are done when\n- Your one-page plan has a date, and your partner has agreed to it.'],
      ['Do it and keep notes', 'Run the activity and record what happens.',
        '## What to do\n- Run the activity as planned.\n- Record how many people came, what they asked, and what confused them.\n- Ask a few people what they will do differently.\n\n## You are done when\n- You have notes from the day and at least three comments from people who took part.'],
      ['Report back and improve', 'Close the loop with the community and with this toolkit.',
        '## What to do\n- Share what happened with your partner and with the people you first talked to.\n- On each tool you used, answer “Did you try this?” so the tool can be improved.\n- Use Tell us about your project to share what you did.\n- Decide together what happens next: repeat, change, or hand over.\n\n## You are done when\n- The community has heard the results, and your feedback has been sent.']
    ]
  };
  function addStarter() {
    var lang = (cat().languages[0] || { code: 'en' }).code;
    function p(kind, title, summary, body, guide, pos) {
      return { p: { kind: kind, status: 'draft', default_language: lang, guide_id: guide || '', guide_position: pos || 0, topics: [], audiences: [], regions: [], tags: [],
        translations: [{ language_code: lang, title: title, summary: summary, body: body }] }, change_note: '' };
    }
    A.busy = true; H.render();
    api.rpc('save_resource', p('guide', STARTER.title, STARTER.summary, STARTER.body)).then(function (gid) {
      return STARTER.steps.reduce(function (chain, s, i) {
        return chain.then(function () { return api.rpc('save_resource', p('article', s[0], s[1], s[2], gid, i + 1)); });
      }, Promise.resolve());
    }).then(function () { A.busy = false; A.filter = 'draft'; H.toast('Starter guide added as drafts'); return reload(); }).catch(fail);
  }

  function cat() { return P.cat(); }
  function isAdmin() { return api.role === 'admin'; }
  function title(r) { var m = r.tr || {}; return (m[r.default_language] || m[Object.keys(m)[0]] || { title: 'Untitled' }).title; }
  function fail(e) { A.busy = false; H.toast(e && e.message ? e.message : 'That didn’t work. Try again.'); H.render(); }
  function reload() { return H.loadCatalog().then(H.render); }
  function kindName(k) { var x = KINDS.filter(function (i) { return i[0] === k; })[0]; return x ? x[1].split(' (')[0] : k; }
  function statusTag(s) { return '<span class="tag ' + (s === 'draft' ? 'draft' : esc(s)) + '">' + (s === 'draft' ? 'Draft' : s === 'published' ? 'Published' : 'Archived') + '</span>'; }
  function sure(key, label, again) { return A.confirm === key ? again : label; }
  function box(body) { return '<section class="block"><div class="wrap narrow"><h1>Team dashboard</h1>' + body + '</div></section>'; }

  /* ================= resources list ================= */
  function resRows() {
    var q = A.q.trim().toLowerCase();
    var rs = cat().resources.filter(function (r) { return (A.filter === 'all' || r.status === A.filter) && (!q || title(r).toLowerCase().indexOf(q) >= 0); });
    if (!rs.length) return '<div class="empty"><p>' + (cat().resources.length ? 'Nothing matches.' : 'No resources yet. Create your first one, save it as a draft, preview it, and publish when it’s ready.') + '</p></div>';
    return rs.map(function (r) {
      var id = esc(r.id), quick = r.status === 'published' ? '<button class="btn small ghost" data-action="quick" data-id="' + id + '" data-s="archived">Archive</button>'
        : '<button class="btn small ghost" data-action="quick" data-id="' + id + '" data-s="published">Publish</button>' +
          (r.status === 'archived' ? ' <button class="btn small ghost" data-action="quick" data-id="' + id + '" data-s="draft">Move to drafts</button>' : '');
      return '<div class="mrow"><div class="grow"><strong>' + esc(title(r)) + '</strong> ' + statusTag(r.status) + ' <span class="tag">' + esc(kindName(r.kind)) + '</span>' +
        '<div class="hint">Version ' + r.version + ', updated ' + esc(H.date(r.updated_at)) + ', ' + Object.keys(r.tr).map(P.langName).map(esc).join(' and ') + '</div>' + statLine(r) + '</div>' +
        '<div><button class="btn small" data-action="ed-open" data-id="' + id + '">Edit</button> ' + quick + '</div></div>';
    }).join('');
  }
  /* Visit and download counts (daily totals kept in the database; team members are not counted) */
  function loadStats() { A.stats = { loading: true }; api.rpc('get_stats').then(function (s) { A.stats = s || {}; }).catch(function () { A.stats = { failed: true }; }).then(function () { if (H.route() === 'admin') H.render(); }); }
  function statLine(r) {
    var s = A.stats && A.stats.resources && A.stats.resources[r.id]; if (!s) return r.status === 'published' && A.stats && A.stats.resources ? '<div class="hint">No views yet</div>' : '';
    var file = ['pdf', 'link', 'video'].indexOf(r.kind) >= 0 ? ', ' + s.opens + (r.kind === 'pdf' ? ' file opens' : ' link opens') + ' (' + s.opens_30 + ' in the last 30 days)' : '';
    return '<div class="hint"><strong>' + s.views + ' views</strong> (' + s.views_30 + ' in the last 30 days)' + file + '</div>';
  }
  function statsHead() {
    if (!A.stats) { setTimeout(loadStats, 0); return ''; }
    if (A.stats.visits_all == null) return '';
    return '<p class="muted">Site visits: <strong>' + A.stats.visits_30 + '</strong> in the last 30 days, ' + A.stats.visits_all + ' in total. <button class="btn small ghost" data-action="stats-load">Refresh counts</button></p>';
  }
  function tabResources() {
    var noGuide = !cat().resources.some(function (r) { return r.kind === 'guide'; });
    return '<div class="row-head"><h2>Resources</h2><button class="btn" data-action="ed-new">New resource</button></div>' +
      (noGuide ? '<div class="notice"><span>Want a head start on the project guide? Add a seven-step starter guide as drafts, then rewrite each step in your own words.</span><button class="btn small" data-action="starter"' + (A.busy ? ' disabled' : '') + '>' + (A.busy ? 'Adding…' : 'Add the starter guide') + '</button></div>' : '') +
      statsHead() + '<div class="chips">' + [['all', 'All'], ['draft', 'Drafts'], ['published', 'Published'], ['archived', 'Archived']].map(function (f) {
        return '<button aria-pressed="' + (A.filter === f[0]) + '" data-action="res-filter" data-f="' + f[0] + '">' + f[1] + '</button>';
      }).join('') + '</div><div class="filters"><input type="search" data-aq placeholder="Search by title" aria-label="Search by title" value="' + esc(A.q) + '"></div>' +
      '<div id="res-rows">' + resRows() + '</div>';
  }

  /* ================= editor ================= */
  function blank() {
    return { id: null, kind: 'article', status: 'draft', format_id: '', default_language: (cat().languages[0] || { code: 'en' }).code, file_path: '', file_name: '', file_type: '', file_size: '',
      external_url: '', time_needed: '', guide_id: '', guide_position: 0, tr: {}, topics: [], audiences: [], regions: [], tags: [] };
  }
  function fromSnap(s) {
    var p = blank();
    Object.keys(p).forEach(function (k) { if (s[k] != null && k !== 'tr') p[k] = s[k]; });
    (s.translations || []).forEach(function (x) { p.tr[x.language_code] = { title: x.title || '', summary: x.summary || '', body: x.body || '', file_path: x.file_path || '', file_name: x.file_name || '', file_type: x.file_type || '', file_size: x.file_size || '' }; });
    return p;
  }
  function toPayload(status) {
    var p = JSON.parse(JSON.stringify(A.ed.p));
    p.translations = Object.keys(p.tr).map(function (code) { return Object.assign({ language_code: code }, p.tr[code]); }).filter(function (x) { return (x.title || '').trim(); });
    delete p.tr; p.status = status;
    if (['pdf', 'image', 'video'].indexOf(p.kind) < 0) { [p].concat(p.translations).forEach(function (o) { o.file_path = o.file_name = o.file_type = o.file_size = ''; }); }
    p.translations.forEach(function (x) { if (x.language_code === p.default_language) x.file_path = x.file_name = x.file_type = x.file_size = ''; });
    if (['video', 'link'].indexOf(p.kind) < 0) p.external_url = '';
    if (p.kind === 'guide') p.guide_id = '';
    p.guide_position = parseInt(p.guide_position, 10) || 0;
    return p;
  }
  function validate(status) {
    var p = A.ed.p, main = p.tr[p.default_language];
    if (!main || !(main.title || '').trim()) return 'Add a title in the main language (' + P.langName(p.default_language) + ').';
    if (p.external_url && !/^https?:\/\//i.test(p.external_url.trim())) return 'The link must start with https://';
    var lost = Object.keys(p.tr).filter(function (c) { return c !== p.default_language && p.tr[c].file_path && !(p.tr[c].title || '').trim(); })[0];
    if (lost) return 'Add a title in ' + P.langName(lost) + ' so its file can be saved.';
    if (status !== 'published') return '';
    if ((p.kind === 'pdf' || p.kind === 'image') && !p.file_path) return 'Upload the ' + P.langName(p.default_language) + ' file before publishing. It is the main language of this resource.';
    if (p.kind === 'video' && !p.file_path && !p.external_url) return 'Upload a video or add a video link before publishing.';
    if (p.kind === 'link' && !p.external_url) return 'Add the link before publishing.';
    return '';
  }
  /* Where the file for the language being edited is kept: on the resource for the main language, on the translation otherwise */
  function fileHolder() {
    var e = A.ed, p = e.p;
    if (e.lang === p.default_language) return p;
    return p.tr[e.lang] = p.tr[e.lang] || { title: '', summary: '', body: '' };
  }
  function loadExtras(id) {
    return Promise.all([
      api.select('resource_revisions?resource_id=eq.' + id + '&select=version,status,change_note,created_at,created_by,snapshot&order=version.desc&limit=50'),
      api.select('feedback?resource_id=eq.' + id + '&select=*&order=created_at.desc&limit=100')
    ]).then(function (r) { if (A.ed) { A.ed.versions = r[0]; A.ed.fb = r[1]; } return r; });
  }
  function openEditor(id) {
    A.preview = false; A.confirm = null;
    A.ed = { p: blank(), lang: st.lang, note: '', versions: [], fb: [], dirty: false, err: '', uploading: false, loading: !!id };
    if (!byId(cat().languages.map(function (l) { return { id: l.code }; }), A.ed.lang)) A.ed.lang = A.ed.p.default_language;
    if (!id) { H.render(); return; }
    H.render();
    loadExtras(id).then(function (r) {
      var listed = byId(cat().resources, id) || {};
      A.ed.p = fromSnap((r[0][0] || {}).snapshot || {}); A.ed.p.id = id; A.ed.p.status = listed.status || A.ed.p.status;
      A.ed.lang = A.ed.p.default_language; A.ed.loading = false; H.render();
    }).catch(function (e) { A.ed = null; fail(e); });
  }
  function saveEd(status) {
    var e = A.ed, err = validate(status);
    if (err) { e.err = err; H.render(); return; }
    e.err = ''; A.busy = true; H.render();
    api.rpc('save_resource', { p: toPayload(status), change_note: e.note }).then(function (id) {
      e.p.id = id; e.p.status = status; e.note = ''; e.dirty = false; st.full = {};
      return Promise.all([H.loadCatalog(), loadExtras(id)]);
    }).then(function () {
      A.busy = false; H.render(); H.toast(status === 'published' ? 'Published' : status === 'archived' ? 'Archived' : 'Draft saved');
    }).catch(function (x) { A.busy = false; e.err = x.message || 'Saving didn’t go through. Try again.'; H.render(); });
  }
  function inp(label, attr, value, o) {
    o = o || {};
    var el = o.area ? '<textarea ' + attr + ' style="min-height:' + (o.h || 8) + 'rem"' + (o.max ? ' maxlength="' + o.max + '"' : '') + '>' + esc(value) + '</textarea>'
      : '<input type="' + (o.type || 'text') + '" ' + attr + ' value="' + esc(value) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + '>';
    return '<div class="field-row"><label><span class="lab">' + label + '</span>' + (o.hint ? '<span class="hint" style="display:block">' + o.hint + '</span>' : '') + el + '</label></div>';
  }
  function pickOne(label, attr, items, cur, any, hint) {
    return '<div class="field-row"><label><span class="lab">' + label + '</span>' + (hint ? '<span class="hint" style="display:block">' + hint + '</span>' : '') + '<select class="field" ' + attr + '>' +
      (any ? '<option value="">' + any + '</option>' : '') + items.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(cur) === String(x[0]) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label></div>';
  }
  function checks(label, key, items, hint) {
    var cur = A.ed.p[key] || [];
    return '<fieldset><legend>' + label + '</legend>' + (hint ? '<p class="hint">' + hint + '</p>' : '') + '<div class="choices">' + items.map(function (x) {
      return '<label><input type="checkbox" data-edarr="' + key + '" value="' + esc(x.id) + '"' + (cur.indexOf(x.id) >= 0 ? ' checked' : '') + '>' + esc(x.name) + '</label>';
    }).join('') + (items.length ? '' : '<span class="hint">None yet.</span>') + '</div></fieldset>';
  }
  var ISSUE = { outdated: 'Out of date', incorrect: 'Incorrect', unclear: 'Hard to understand', broken: 'Broken link or file', translation: 'Translation problem', local: 'Doesn’t fit my area', other: 'Other' };
  function placeKey(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
  /* Requests grouped by where they came from, so you can see what is needed where */
  function placesPanel(items) {
    var groups = {}, order = [];
    items.forEach(function (x) {
      if (x.kind !== 'request' || x.status === 'spam') return;
      var k = placeKey(x.place) || '(no place given)';
      if (!groups[k]) { groups[k] = { name: k === '(no place given)' ? 'No place given' : k.replace(/(^|[\s-])([a-z])/g, function (m, sp, ch) { return sp + ch.toUpperCase(); }), n: 0, open: 0, topics: {} }; order.push(k); }
      var g = groups[k]; g.n++; if (x.status === 'new') g.open++;
      if (x.topic) g.topics[x.topic] = (g.topics[x.topic] || 0) + 1;
    });
    if (!order.length) return '';
    order.sort(function (a, b) { return groups[b].n - groups[a].n; });
    return '<div class="panel" style="margin:0 0 1.5rem"><h3>Where requests come from</h3>' + order.slice(0, 30).map(function (k) {
      var g = groups[k], tp = Object.keys(g.topics).sort(function (a, b) { return g.topics[b] - g.topics[a]; }).map(function (n) { return esc(n) + ' (' + g.topics[n] + ')'; }).join(', ');
      return '<div class="place"><button data-action="fb-place" data-p="' + esc(k) + '" aria-pressed="' + (A.fb.place === k) + '">' + esc(g.name) + '</button><span>' + g.n + (g.n === 1 ? ' request' : ' requests') + ', ' + g.open + ' new</span>' + (tp ? '<span class="hint">' + tp + '</span>' : '') + '</div>';
    }).join('') + (A.fb.place ? '<div class="actions" style="margin-bottom:0"><button class="btn small ghost" data-action="fb-place" data-p="">Show all places</button></div>' : '') + '</div>';
  }
  function fbRow(x, withTitle) {
    var L = { worked: 'It worked', partly: 'It partly worked', didnt: 'It didn’t work' }, id = esc(x.id);
    return '<div class="mrow" style="align-items:flex-start"><div class="grow">' +
      (withTitle ? '<strong>' + (x.kind === 'request' ? 'Request for a new tool' : x.kind === 'project' ? 'Project report' : esc(x.resource_title || 'Deleted resource')) + '</strong> ' : '') +
      (x.kind === 'fix' ? '<span class="tag draft">Fix: ' + esc(ISSUE[x.issue] || 'Other') + '</span> ' : '') +
      (x.verdict ? '<span class="verdict ' + esc(x.verdict) + '">' + L[x.verdict] + '</span>' : '') + (x.status !== 'new' ? ' <span class="tag">' + esc(x.status) + '</span>' : '') +
      (x.message ? '<p style="margin:.3rem 0">' + esc(x.message) + '</p>' : '') +
      '<span class="hint">' + esc(H.date(x.created_at)) + (x.topic ? ', ' + esc(x.topic.toLowerCase()) : '') + (x.wanted_format ? ', wants: ' + esc(x.wanted_format.toLowerCase()) : '') + (x.answering_as ? ', ' + esc(x.answering_as.toLowerCase()) : '') + (x.place ? ', ' + esc(x.place) : '') + (x.contact ? ', reply to: ' + esc(x.contact) : '') + '</span></div><div>' +
      (x.status === 'new' ? '<button class="btn small" data-action="fb-status" data-id="' + id + '" data-s="addressed">Mark as addressed</button>' : '<button class="btn small ghost" data-action="fb-status" data-id="' + id + '" data-s="new">Mark as new</button>') +
      (x.status !== 'spam' ? ' <button class="btn small ghost" data-action="fb-status" data-id="' + id + '" data-s="spam">Spam</button>' : '') +
      ' <button class="btn small danger" data-action="fb-del" data-id="' + id + '">' + sure('fb:' + x.id, 'Delete', 'Click again to delete') + '</button></div></div>';
  }
  function editorView() {
    var e = A.ed, p = e.p, c = cat();
    if (e.loading) return '<section class="block"><div class="wrap"><p class="muted">Loading the resource…</p></div></section>';
    var tr = p.tr[e.lang] || { title: '', summary: '', body: '' }, isFile = ['pdf', 'image', 'video'].indexOf(p.kind) >= 0;
    var accept = { pdf: 'application/pdf', image: 'image/png,image/jpeg,image/webp,image/gif', video: 'video/mp4,video/webm' }[p.kind];
    var guides = c.resources.filter(function (r) { return r.kind === 'guide' && r.id !== p.id; }).map(function (r) { return [r.id, title(r)]; });
    var F = fileHolder(), others = c.languages.filter(function (l) { return l.code !== e.lang && (l.code === p.default_language ? p.file_path : (p.tr[l.code] || {}).file_path); }).map(function (l) { return l.name; });
    var file = !isFile ? '' : '<div class="panel" style="margin:0 0 1.1rem"><span class="lab">File for ' + esc(P.langName(e.lang)) + '</span>' +
      (c.languages.length > 1 ? '<p class="hint">Each language can have its own file. Switch language above to add another.' + (others.length ? ' Already added: ' + esc(others.join(', ')) + '.' : '') + (e.lang !== p.default_language && !F.file_path ? ' Without one, ' + esc(P.langName(e.lang)) + ' readers get the ' + esc(P.langName(p.default_language)) + ' file.' : '') + '</p>' : '') +
      (F.file_path ? '<p>' + esc(F.file_name) + ' (' + H.size(F.file_size) + ') <a href="' + esc(api.fileUrl(F.file_path)) + '" target="_blank" rel="noopener">Open</a> <button class="btn small ghost" data-action="ed-file-rm">Remove</button></p>' : '') +
      (e.uploading ? '<p class="muted">Uploading… keep this page open.</p>' : '<input type="file" id="ed-file" accept="' + accept + '" aria-label="Choose a file">') +
      '<p class="hint">' + (p.kind === 'pdf' ? 'PDF' : p.kind === 'image' ? 'PNG, JPG, WebP or GIF' : 'MP4 or WebM') + ', up to 50 MB.' + (p.kind === 'video' ? ' For longer videos, use a link instead.' : '') + '</p></div>';
    var link = ['video', 'link'].indexOf(p.kind) < 0 ? '' : inp(p.kind === 'video' ? 'Or link to the video' : 'Link', 'data-ed="external_url"', p.external_url, { ph: 'https://', type: 'url', hint: p.kind === 'video' ? 'YouTube, Vimeo or any other address.' : '' });
    var saved = p.id ? statusTag(p.status) + ' <span class="hint">Version ' + ((e.versions[0] || {}).version || 1) + '</span>' : '<span class="hint">Not saved yet</span>';
    var hist = !p.id ? '' : '<div class="panel" style="margin-top:0"><h3>Version history</h3>' + e.versions.map(function (v, i) {
      return '<div class="mrow"><div class="grow"><strong>Version ' + v.version + '</strong> ' + statusTag(v.status) + '<div class="hint">' + esc(H.date(v.created_at)) + ', ' + esc(v.created_by || '') + '</div>' +
        (v.change_note ? '<div>' + esc(v.change_note) + '</div>' : '') + '</div>' + (i ? '<button class="btn small ghost" data-action="ed-restore" data-v="' + v.version + '">Restore</button>' : '<span class="hint">Current</span>') + '</div>';
    }).join('') + '</div>';
    var fb = !p.id ? '' : '<div class="panel"><h3>Community feedback</h3>' + (e.fb.length ? e.fb.map(function (x) { return fbRow(x, false); }).join('') : '<p class="muted">No feedback on this resource yet.</p>') + '</div>';
    return '<section class="block"><div class="wrap"><div class="row-head"><h1>' + (p.id ? 'Edit resource' : 'New resource') + '</h1><button class="btn ghost" data-action="ed-close">' +
      sure('close', 'Back to the dashboard', 'Leave without saving?') + '</button></div><p>' + saved + '</p><div class="editor"><div>' +
      pickOne('What kind of resource is this?', 'data-ed="kind" data-rerender', KINDS, p.kind) +
      '<span class="lab">Language you are writing in</span><div class="chips">' + c.languages.map(function (l) {
        return '<button aria-pressed="' + (e.lang === l.code) + '" data-action="ed-lang" data-code="' + esc(l.code) + '">' + esc(l.name) + (p.tr[l.code] && p.tr[l.code].title ? ' ✓' : '') + '</button>';
      }).join('') + '</div>' +
      inp('Title', 'data-tr="title"', tr.title, { max: 200 }) + inp('Short description', 'data-tr="summary"', tr.summary, { area: true, h: 4, max: 600, hint: 'One or two sentences shown in lists.' }) +
      inp(p.kind === 'article' ? 'Article' : p.kind === 'guide' ? 'Introduction to the guide' : 'Notes shown with the ' + kindName(p.kind).toLowerCase() + ' (optional)', 'data-tr="body"', tr.body, { area: true, h: p.kind === 'article' ? 20 : 8, hint: FORMAT_HELP }) +
      file + link +
      '<div class="cols"><div>' + pickOne('Resource type', 'data-ed="format_id"', c.formats.map(function (f) { return [f.id, f.name]; }), p.format_id, 'None') +
      inp('Time needed', 'data-ed="time_needed"', p.time_needed, { ph: 'For example: 10 minutes', max: 80 }) +
      pickOne('Main language', 'data-ed="default_language" data-rerender', c.languages.map(function (l) { return [l.code, l.name]; }), p.default_language, '', 'Shown to visitors when their language isn’t available.') +
      (p.kind === 'guide' ? '<p class="hint">To fill this guide, open each resource that belongs in it and choose this guide under “Part of a guide”.</p>' :
        pickOne('Part of a guide', 'data-ed="guide_id" data-rerender', guides, p.guide_id, 'No, it stands alone') +
        (p.guide_id ? inp('Position in the guide', 'data-ed="guide_position"', p.guide_position, { type: 'number', hint: '1 comes first.' }) : '')) + '</div><div>' +
      checks('Topics', 'topics', c.topics) + checks('Audiences', 'audiences', c.audiences, 'Leave all unticked if it’s for everyone.') +
      checks('Regions', 'regions', c.regions, 'Leave all unticked if it applies anywhere.') + checks('Tags', 'tags', c.tags) +
      '<div class="mrow" style="border:0;padding-top:0"><div class="grow"><input type="text" id="new-tag" aria-label="New tag" placeholder="New tag" maxlength="80"></div><button class="btn small ghost" data-action="tag-add">Add tag</button></div></div></div>' +
      inp('What changed and why', 'data-ednote', e.note, { max: 600, ph: 'For example: Shortened step 2 after farmworkers said it was unclear', hint: 'Optional. When filled in on a published version, it is shown publicly on the resource.' }) +
      (e.err ? '<p class="err" role="alert">' + esc(e.err) + '</p>' : '') +
      '<div class="actions"><button class="btn ghost" data-action="ed-save" data-s="draft"' + (A.busy ? ' disabled' : '') + '>' + (p.status === 'published' ? 'Unpublish and save as draft' : 'Save draft') + '</button>' +
      '<button class="btn ghost" data-action="ed-preview">Preview</button>' +
      '<button class="btn" data-action="ed-save" data-s="published"' + (A.busy ? ' disabled' : '') + '>' + (A.busy ? 'Saving…' : p.status === 'published' ? 'Publish changes' : 'Publish') + '</button>' +
      (p.id && p.status !== 'archived' ? '<button class="btn ghost" data-action="ed-save" data-s="archived">Archive</button>' : '') +
      (p.id && isAdmin() ? '<button class="btn danger" data-action="ed-delete">' + sure('del', 'Delete', 'Click again to delete for good') + '</button>' : '') +
      '</div></div><aside>' + hist + fb + '</aside></div></div></section>';
  }
  function previewView() {
    var p = A.ed.p, f = Object.assign({}, p, { translations: p.tr, id: p.id || 'preview' });
    var keep = st.lang; st.lang = A.ed.lang;                     // preview in the language being edited
    var html = '<div class="previewbar"><div class="wrap"><span>Preview in ' + esc(P.langName(A.ed.lang)) + '. Visitors only see what you publish.</span><button class="btn small" data-action="ed-preview-off">Back to editing</button></div></div>' +
      '<div class="wrap" style="padding-top:1.5rem">' + P.resourceHtml(f, { preview: true }) + '</div>';
    st.lang = keep; return html;
  }

  /* ================= feedback ================= */
  function loadFeedback() {
    A.fb.status = 'loading'; H.render();
    api.select('feedback?select=*&order=created_at.desc&limit=1000').then(function (r) { A.fb.items = r; A.fb.status = 'ready'; H.render(); })
      .catch(function () { A.fb.status = 'error'; H.render(); });
  }
  function tabFeedback() {
    var f = A.fb, h = '<div class="row-head"><h2>Feedback and requests</h2><button class="btn small ghost" data-action="fb-load">Refresh</button></div>';
    if (f.status === 'idle') { setTimeout(loadFeedback, 0); return h + '<p class="muted">Loading…</p>'; }
    if (f.status === 'loading') return h + '<p class="muted">Loading…</p>';
    if (f.status === 'error') return h + '<div class="empty"><p>Feedback didn’t load. Check your connection, then choose Refresh.</p></div>';
    var n = function (s) { return f.items.filter(function (x) { return x.status === s; }).length; };
    var inKind = f.items.filter(function (x) { return f.kind === 'all' || x.kind === f.kind; });
    n = function (s) { return inKind.filter(function (x) { return x.status === s; }).length; };
    var rows = inKind.filter(function (x) { return (f.filter === 'all' || x.status === f.filter) && (!f.place || f.kind !== 'request' || (placeKey(x.place) || '(no place given)') === f.place); });
    var nk = function (k) { return f.items.filter(function (x) { return x.kind === k && x.status === 'new'; }).length; };
    return h + '<div class="chips">' + [['all', 'Everything'], ['request', 'Requests for new tools (' + nk('request') + ')'], ['fix', 'Fixes (' + nk('fix') + ')'], ['resource', 'Feedback on tools (' + nk('resource') + ')'], ['project', 'Projects (' + nk('project') + ')']].map(function (c) {
      return '<button aria-pressed="' + (f.kind === c[0]) + '" data-action="fb-kind" data-k="' + c[0] + '">' + c[1] + '</button>';
    }).join('') + '</div>' + (f.kind === 'request' ? placesPanel(f.items) : '') + '<div class="chips">' + [['new', 'New (' + n('new') + ')'], ['addressed', 'Addressed (' + n('addressed') + ')'], ['spam', 'Spam (' + n('spam') + ')'], ['all', 'All']].map(function (c) {
      return '<button aria-pressed="' + (f.filter === c[0]) + '" data-action="fb-filter" data-f="' + c[0] + '">' + c[1] + '</button>';
    }).join('') + '</div>' + (rows.length ? rows.map(function (x) { return fbRow(x, true); }).join('') : '<div class="empty"><p>Nothing here.</p></div>');
  }

  /* ================= categories ================= */
  function otherLangs() { return cat().languages.slice(1); }
  function catBlock(c) {
    var rows = cat()[c.t] || [];
    return '<div><h3>' + c.title + '</h3><p class="hint">' + c.hint + '</p>' + rows.map(function (x, i) {
      var a = 'data-cat="' + c.t + '" data-id="' + esc(x.id) + '"';
      return '<div class="mrow">' + (c.color ? '<input type="color" ' + a + ' data-f="color" value="' + esc(x.color) + '" aria-label="Color">' : '') +
        '<div class="grow"><input type="text" ' + a + ' data-f="name" value="' + esc(x.name) + '" aria-label="Name" maxlength="120">' +
        (c.labels ? otherLangs().map(function (l) { return '<input type="text" style="margin-top:.3rem" ' + a + ' data-f="label:' + esc(l.code) + '" value="' + esc((x.labels || {})[l.code] || '') + '" placeholder="' + esc(l.name) + '" aria-label="Name in ' + esc(l.name) + '" maxlength="120">'; }).join('') : '') + '</div>' +
        (c.sort && i ? '<button class="btn small ghost" data-action="cat-up" data-cat="' + c.t + '" data-id="' + esc(x.id) + '">Move up</button>' : '') +
        '<button class="btn small danger" data-action="cat-rm" data-cat="' + c.t + '" data-id="' + esc(x.id) + '">' + sure('cat:' + x.id, 'Remove', 'Click again') + '</button></div>';
    }).join('') + '<div class="actions"><button class="btn small ghost" data-action="cat-add" data-cat="' + c.t + '">Add</button></div></div>';
  }
  function tabCategories() {
    return '<h2>Categories</h2><p class="muted narrow">These are the choices visitors filter by and the labels you put on each resource. Changes save as you make them and appear on the site straight away.</p><div class="cols">' +
      CATS.map(catBlock).join('') + '<div><h3>Languages</h3><p class="hint">The first language is the one category names are written in. The others get a translation box beside each name.</p>' +
      cat().languages.map(function (l) {
        return '<div class="mrow"><span class="tag">' + esc(l.code) + '</span><div class="grow"><input type="text" data-cat="languages" data-id="' + esc(l.code) + '" data-f="name" value="' + esc(l.name) + '" aria-label="Language name"></div>' +
          '<button class="btn small danger" data-action="cat-rm" data-cat="languages" data-id="' + esc(l.code) + '">' + sure('cat:' + l.code, 'Remove', 'Click again') + '</button></div>';
      }).join('') + '<div class="mrow"><input type="text" id="lang-code" placeholder="Code, e.g. vi" aria-label="Language code" style="width:8rem" maxlength="12"><div class="grow"><input type="text" id="lang-name" placeholder="Name, e.g. Tiếng Việt" aria-label="Language name"></div>' +
      '<button class="btn small ghost" data-action="lang-add">Add</button></div></div></div>';
  }
  function keyOf(table) { return table === 'languages' ? 'code' : 'id'; }

  /* ================= team and site (admins only) ================= */
  function loadTeam() {
    A.team.status = 'loading';
    api.select('admin_users?select=*&order=added_at').then(function (r) { A.team = { status: 'ready', items: r }; H.render(); }).catch(function () { A.team.status = 'error'; H.render(); });
  }
  function tabTeam() {
    if (A.team.status === 'idle') { setTimeout(loadTeam, 0); }
    if (A.team.status !== 'ready') return '<h2>Team</h2><p class="muted">' + (A.team.status === 'error' ? 'The team list didn’t load.' : 'Loading…') + '</p>';
    return '<h2>Team</h2><p class="muted narrow">People on this list can open the dashboard by signing in with the Google account for that email. Editors create, edit, publish and archive resources and handle feedback. Admins can also delete resources and change categories, the site text and this list.</p>' +
      A.team.items.map(function (u) {
        var me = u.email === (api.email || '').toLowerCase();
        return '<div class="mrow"><div class="grow"><strong>' + esc(u.email) + '</strong>' + (me ? ' <span class="hint">(you)</span>' : '') + '</div>' +
          '<select class="field" style="width:auto" data-team="' + esc(u.email) + '" aria-label="Role"' + (me ? ' disabled' : '') + '><option value="editor"' + (u.role === 'editor' ? ' selected' : '') + '>Editor</option><option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>Admin</option></select>' +
          (me ? '' : '<button class="btn small danger" data-action="team-rm" data-email="' + esc(u.email) + '">' + sure('team:' + u.email, 'Remove', 'Click again') + '</button>') + '</div>';
      }).join('') + '<div class="mrow"><div class="grow"><input type="text" id="team-email" placeholder="name@gmail.com" aria-label="Google account email"></div>' +
      '<select class="field" style="width:auto" id="team-role" aria-label="Role"><option value="editor">Editor</option><option value="admin">Admin</option></select><button class="btn small" data-action="team-add">Add person</button></div>';
  }
  function tabSite() {
    var s = cat().site || { name: '', tagline: {} };
    return '<h2>Site</h2><div class="narrow">' + inp('Site name', 'id="site-name"', s.name) + cat().languages.map(function (l) {
      return inp('Opening line on the home page (' + esc(l.name) + ')', 'data-site-lang="' + esc(l.code) + '"', (s.tagline || {})[l.code] || '', { area: true, h: 5 });
    }).join('') + '<button class="btn" data-action="site-save">Save site text</button></div>';
  }

  /* ================= main view ================= */
  H.admin = {};
  H.admin.view = function () {
    if (!api.configured) return box('<p>Connect the database first: add your Supabase details to config.js.</p>');
    if (H.authError) return box('<p class="err">' + esc(H.authError) + '</p>');
    if (!api.authReady) return box('<p class="muted">Checking your sign-in…</p>');
    if (api.email === null) return box('<p>This area is for the people who maintain the toolkit.</p><button class="btn" data-action="sign-in">Sign in with Google</button>');
    if (!api.role) return box('<p>You’re signed in as ' + esc(api.email) + ', but this account isn’t on the team list. Ask an admin to add it.</p><button class="btn ghost" data-action="sign-out">Sign out</button>');
    if (A.ed) return A.preview ? previewView() : editorView();
    var tabs = [['resources', 'Resources'], ['feedback', 'Feedback']].concat(isAdmin() ? [['categories', 'Categories'], ['team', 'Team'], ['site', 'Site']] : []);
    if (!tabs.some(function (x) { return x[0] === A.tab; })) A.tab = 'resources';
    var body = { resources: tabResources, feedback: tabFeedback, categories: tabCategories, team: tabTeam, site: tabSite }[A.tab]();
    return '<section class="block"><div class="wrap"><div class="row-head"><h1>Team dashboard</h1><span>' + esc(api.email) + ' (' + esc(api.role) + ') <button class="btn small ghost" data-action="sign-out">Sign out</button></span></div>' +
      '<div class="tabs" role="tablist">' + tabs.map(function (x) { return '<button role="tab" aria-selected="' + (A.tab === x[0]) + '" data-action="tab" data-tab="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + body + '</div></section>';
  };

  /* ================= events ================= */
  H.admin.onInput = function (ev) {
    var el = ev.target, e = A.ed;
    if (el.hasAttribute('data-aq')) { A.q = el.value; document.getElementById('res-rows').innerHTML = resRows(); return; }
    if (!e) return;
    if (el.dataset.ed === 'default_language' && el.value !== e.p.default_language) {
      // the main language's file lives on the resource, so move files along with the change
      var p = e.p, old = p.default_language, K = ['file_path', 'file_name', 'file_type', 'file_size'], was = {}, next = p.tr[el.value] || {};
      K.forEach(function (k) { was[k] = p[k] || ''; p[k] = next[k] || ''; next[k] = ''; });
      if (was.file_path) { p.tr[old] = p.tr[old] || { title: '', summary: '', body: '' }; K.forEach(function (k) { p.tr[old][k] = was[k]; }); }
    }
    if (el.dataset.ed) { e.p[el.dataset.ed] = el.value; e.dirty = true; }
    else if (el.dataset.tr) { (e.p.tr[e.lang] = e.p.tr[e.lang] || { title: '', summary: '', body: '' })[el.dataset.tr] = el.value; e.dirty = true; }
    else if (el.hasAttribute('data-ednote')) e.note = el.value;
  };
  H.admin.onChange = function (ev) {
    var el = ev.target, e = A.ed, d = el.dataset;
    if (e && el.hasAttribute('data-rerender')) { H.render(); return; }
    if (e && d.edarr) { var a = e.p[d.edarr], i = a.indexOf(el.value); if (el.checked && i < 0) a.push(el.value); if (!el.checked && i >= 0) a.splice(i, 1); e.dirty = true; return; }
    if (e && el.id === 'ed-file' && el.files[0]) {
      var file = el.files[0], bad = api.checkFile(file, e.p.kind);
      if (bad) { e.err = bad; H.render(); return; }
      e.err = ''; e.uploading = true; H.render();
      api.upload(file).then(function (info) { Object.assign(fileHolder(), info); e.dirty = true; e.uploading = false; H.render(); H.toast('File uploaded. Save to keep it.'); })
        .catch(function (x) { e.uploading = false; e.err = 'The upload didn’t go through: ' + (x.message || 'try again') + '.'; H.render(); });
      return;
    }
    if (d.cat) {
      var patch = {}, row = (cat()[d.cat] || []).filter(function (x) { return String(x[keyOf(d.cat)]) === d.id; })[0] || {};
      if (d.f.indexOf('label:') === 0) { patch.labels = Object.assign({}, row.labels || {}); patch.labels[d.f.slice(6)] = el.value.trim(); }
      else { if (!el.value.trim()) { H.render(); return; } patch[d.f] = el.value.trim(); }
      api.update(d.cat, keyOf(d.cat) + '=eq.' + encodeURIComponent(d.id), patch).then(function () { H.toast('Saved'); return reload(); }).catch(fail);
      return;
    }
    if (d.team) { api.update('admin_users', 'email=eq.' + encodeURIComponent(d.team), { role: el.value }).then(function () { H.toast('Saved'); loadTeam(); }).catch(fail); }
  };
  function confirmFirst(key) { if (A.confirm !== key) { A.confirm = key; H.render(); return false; } A.confirm = null; return true; }
  H.admin.onClick = function (ev, b) {
    var a = b.dataset.action, d = b.dataset, e = A.ed;
    if (a === 'sign-in') { try { sessionStorage.setItem('hir-signin', '1'); } catch (x) {} api.signIn(); return; }
    if (a === 'sign-out') { A.ed = null; api.signOut().then(function () { st.cat = null; return reload(); }); return; }
    if (a === 'tab') { A.tab = d.tab; A.confirm = null; }
    else if (a === 'res-filter') A.filter = d.f;
    else if (a === 'stats-load') { loadStats(); return; }
    else if (a === 'ed-new') { openEditor(null); return; }
    else if (a === 'ed-open') { openEditor(d.id); return; }
    else if (a === 'quick') { api.rpc('set_resource_status', { rid: d.id, new_status: d.s }).then(function () { st.full = {}; H.toast('Saved'); return reload(); }).catch(fail); return; }
    else if (a === 'ed-close') { if (e.dirty && !confirmFirst('close')) return; A.ed = null; A.confirm = null; }
    else if (a === 'ed-lang') e.lang = d.code;
    else if (a === 'ed-preview') A.preview = true;
    else if (a === 'ed-preview-off') A.preview = false;
    else if (a === 'ed-save') { saveEd(d.s); return; }
    else if (a === 'ed-file-rm') { var fh = fileHolder(); fh.file_path = fh.file_name = fh.file_type = fh.file_size = ''; e.dirty = true; }
    else if (a === 'ed-restore') {
      var v = e.versions.filter(function (x) { return String(x.version) === d.v; })[0]; if (!v) return;
      var id = e.p.id, status = e.p.status; e.p = fromSnap(v.snapshot); e.p.id = id; e.p.status = status; e.lang = e.p.default_language; e.dirty = true;
      H.toast('Version ' + v.version + ' loaded. Save or publish to keep it.');
    }
    else if (a === 'ed-delete') {
      if (!confirmFirst('del')) return;
      var paths = [e.p.file_path].concat(Object.keys(e.p.tr).map(function (c) { return e.p.tr[c].file_path; })).filter(Boolean);
      api.remove('resources', 'id=eq.' + e.p.id).then(function () { paths.forEach(api.removeFile); A.ed = null; st.full = {}; H.toast('Deleted'); return reload(); }).catch(fail); return;
    }
    else if (a === 'tag-add') {
      var name = document.getElementById('new-tag').value.trim(); if (!name) return;
      api.insert('tags', { name: name }).then(function (tg) { e.p.tags.push(tg.id); e.dirty = true; return reload(); }).catch(fail); return;
    }
    else if (a === 'fb-load') { loadFeedback(); return; }
    else if (a === 'fb-filter') A.fb.filter = d.f;
    else if (a === 'fb-kind') { A.fb.kind = d.k; A.fb.place = ''; }
    else if (a === 'fb-place') A.fb.place = A.fb.place === d.p ? '' : d.p;
    else if (a === 'starter') { addStarter(); return; }
    else if (a === 'fb-status' || a === 'fb-del') {
      if (a === 'fb-del' && !confirmFirst('fb:' + d.id)) return;
      var req = a === 'fb-del' ? api.remove('feedback', 'id=eq.' + d.id) : api.update('feedback', 'id=eq.' + d.id, { status: d.s });
      req.then(function () {
        [A.fb.items, e ? e.fb : []].forEach(function (list) { for (var i = list.length - 1; i >= 0; i--) if (list[i].id === d.id) { if (a === 'fb-del') list.splice(i, 1); else list[i].status = d.s; } });
        H.render();
      }).catch(fail); return;
    }
    else if (a === 'cat-add') {
      var rows = cat()[d.cat] || [], c = CATS.filter(function (x) { return x.t === d.cat; })[0], row = { name: 'New ' + c.title.toLowerCase().replace(/s$/, '') + ' ' + (rows.length + 1) };
      if (c.sort) row.sort = rows.reduce(function (m, x) { return Math.max(m, x.sort || 0); }, 0) + 1;
      api.insert(d.cat, row).then(reload).catch(fail); return;
    }
    else if (a === 'cat-rm') { if (!confirmFirst('cat:' + d.id)) return; api.remove(d.cat, keyOf(d.cat) + '=eq.' + encodeURIComponent(d.id)).then(reload).catch(function (x) { fail(d.cat === 'languages' ? { message: 'That language is the main language of at least one resource, so it can’t be removed.' } : x); }); return; }
    else if (a === 'cat-up') {
      var list = (cat()[d.cat] || []).slice(), i = list.findIndex(function (x) { return x.id === d.id; }); if (i < 1) return;
      var tmp = list[i - 1]; list[i - 1] = list[i]; list[i] = tmp;
      Promise.all(list.map(function (x, n) { return x.sort === n + 1 ? null : api.update(d.cat, 'id=eq.' + x.id, { sort: n + 1 }); })).then(reload).catch(fail); return;
    }
    else if (a === 'lang-add') {
      var code = document.getElementById('lang-code').value.trim().toLowerCase(), nm = document.getElementById('lang-name').value.trim();
      if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/.test(code) || !nm) { H.toast('Enter a short language code (like vi) and a name.'); return; }
      api.insert('languages', { code: code, name: nm, sort: cat().languages.length + 1 }).then(reload).catch(fail); return;
    }
    else if (a === 'team-add') {
      var em = document.getElementById('team-email').value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { H.toast('Enter the person’s Google account email.'); return; }
      api.insert('admin_users', { email: em, role: document.getElementById('team-role').value }).then(function () { H.toast('Added'); loadTeam(); }).catch(fail); return;
    }
    else if (a === 'team-rm') { if (!confirmFirst('team:' + d.email)) return; api.remove('admin_users', 'email=eq.' + encodeURIComponent(d.email)).then(loadTeam).catch(fail); return; }
    else if (a === 'site-save') {
      var tagline = {}; document.querySelectorAll('[data-site-lang]').forEach(function (x) { tagline[x.dataset.siteLang] = x.value.trim(); });
      api.update('site_settings', 'id=eq.1', { name: document.getElementById('site-name').value.trim() || 'Health In Reach', tagline: tagline }).then(function () { H.toast('Saved'); return reload(); }).catch(fail); return;
    }
    else return;
    H.render();
  };
  window.addEventListener('beforeunload', function (ev) { if (A.ed && A.ed.dirty) { ev.preventDefault(); ev.returnValue = ''; } });
})(window.HIR);
