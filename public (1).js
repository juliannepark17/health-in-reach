/* Health In Reach: the pages every visitor sees */
(function (H) {
  var esc = H.esc, t = H.t, byId = H.byId, st = H.st, P = H.pub = {};

  /* ---- private counts: visits, tool views, file opens. Daily totals only, nothing about the person. ---- */
  function count(kind, id) {
    if (!H.api.configured || !/^[0-9a-f-]{36}$/i.test(id || '00000000-0000-0000-0000-000000000000')) return;
    H.api.rpc('track', id ? { p_kind: kind, p_resource: id } : { p_kind: kind }).catch(function () {});
  }
  try { if (!sessionStorage.getItem('hir-visit')) { sessionStorage.setItem('hir-visit', '1'); count('visit'); } } catch (e) {}
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-open]');
    if (a && H.route && H.route().indexOf('r-') === 0) count('open', a.getAttribute('data-open'));
  });

  /* ---- reading the catalog ---- */
  function cat() { return st.cat || { topics: [], audiences: [], regions: [], formats: [], languages: [], tags: [], resources: [], site: null }; }
  P.cat = cat;
  P.published = function () { return cat().resources.filter(function (r) { return r.status === 'published'; }); };
  P.label = function (x) { return x ? ((x.labels && x.labels[st.lang]) || x.name) : ''; };
  P.tr = function (r) {
    var m = r.tr || r.translations || {};
    return m[st.lang] || m[r.default_language] || m[Object.keys(m)[0]] || { title: 'Untitled', summary: '', body: '' };
  };
  P.langName = function (code) { var l = cat().languages.filter(function (x) { return x.code === code; })[0]; return l ? l.name : code; };
  function color(r) {
    var first = cat().topics.filter(function (tp) { return (r.topics || []).indexOf(tp.id) >= 0; })[0];
    return first ? first.color : 'var(--spruce)';
  }
  function fits(r, key, val) { return !val || !(r[key] && r[key].length) || r[key].indexOf(val) >= 0; }
  function inKit(id) { return st.kit.indexOf(id) >= 0; }
  function kitBtn(id, small) {
    return '<button class="btn ' + (small ? 'small ' : '') + (inKit(id) ? '' : 'ghost') + '" data-action="kit" data-id="' + esc(id) + '">' + t(inKit(id) ? 'kit_rm' : 'kit_add') + '</button>';
  }
  function tags(r) {
    var c = cat(), f = byId(c.formats, r.format_id), out = '';
    if (f) out += '<span class="tag fmt">' + esc(P.label(f)) + '</span>';
    if (r.status && r.status !== 'published') out += '<span class="tag draft">' + esc(r.status) + '</span>';
    if (r.time_needed) out += '<span class="tag">' + esc(r.time_needed) + '</span>';
    c.topics.forEach(function (tp) { if ((r.topics || []).indexOf(tp.id) >= 0) out += '<span class="tag topic" style="--c:' + esc(tp.color) + '">' + esc(P.label(tp)) + '</span>'; });
    c.tags.forEach(function (tg) { if ((r.tags || []).indexOf(tg.id) >= 0) out += '<span class="tag">' + esc(tg.name) + '</span>'; });
    return out;
  }
  P.row = function (r) {
    var x = P.tr(r);
    return '<li class="tool" style="--c:' + esc(color(r)) + '"><div><h3><a href="#r-' + esc(r.slug) + '">' + esc(x.title) + '</a></h3><p>' + esc(x.summary) +
      '</p><div class="meta">' + tags(r) + '</div></div>' + kitBtn(r.id, true) + '</li>';
  };
  function list(rs) { return '<ul class="tools">' + rs.map(P.row).join('') + '</ul>'; }
  function opts(items, cur, any) {
    return '<option value="">' + esc(any) + '</option>' + items.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (cur === x.id ? ' selected' : '') + '>' + esc(P.label(x)) + '</option>';
    }).join('');
  }

  /* ---- home: the sentence picker ---- */
  function sel(key, items, any, name) {
    return '<select data-pick="' + key + '" aria-label="' + esc(name) + '"><option value="">' + esc(any) + '</option>' + items.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (st.pick[key] === x.id ? ' selected' : '') + '>' + esc(P.label(x).toLowerCase()) + '</option>';
    }).join('') + '</select>';
  }
  P.homeResults = function () {
    var all = P.published(), rs = all.filter(function (r) { return fits(r, 'audiences', st.pick.a) && fits(r, 'regions', st.pick.p) && fits(r, 'topics', st.pick.t); });
    if (!all.length) return '<div class="empty"><p>' + t('none_pub') + '</p><a class="btn ghost" href="#request">' + t('tell_us') + '</a></div>';
    if (!rs.length) return '<div class="empty"><p>' + t('none_fit') + '</p><a class="btn ghost" href="#resources">' + t('see_all_btn') + '</a> <a class="btn ghost" href="#request">' + t('tell_us') + '</a></div>';
    st.shownIds = rs.map(function (r) { return r.id; });
    var missing = rs.filter(function (r) { return !inKit(r.id); }).length;
    return '<div class="row-head"><h2>' + (rs.length === 1 ? t('fit_one') : t('fit_n', { n: rs.length })) + '</h2><a href="#resources">' + t('see_all', { n: all.length }) + '</a></div>' +
      (missing > 1 ? '<div class="actions" style="margin:0 0 1rem"><button class="btn" data-action="kit-all">' + t('add_all', { n: rs.length }) + '</button></div>' : '') + list(rs);
  };
  P.home = function () {
    var c = cat(), tag = (c.site && c.site.tagline) || {};
    var sentence = esc(t('sentence')).replace('{a}', sel('a', c.audiences, t('any_a'), t('who'))).replace('{p}', sel('p', c.regions, t('any_p'), t('place'))).replace('{t}', sel('t', c.topics, t('any_t'), t('topic')));
    return '<section class="band"><div class="wrap"><p>' + esc(tag[st.lang] || tag.en || '') + '</p><h1 class="sentence">' + sentence + '</h1></div></section>' +
      '<section class="block"><div class="wrap" id="home-results">' + P.homeResults() + '</div></section>';
  };

  /* ---- all tools ---- */
  P.browseResults = function () {
    var b = st.browse, q = b.q.trim().toLowerCase(), c = cat();
    var rs = P.published().filter(function (r) {
      var text = Object.keys(r.tr).map(function (k) { return r.tr[k].title + ' ' + r.tr[k].summary; }).join(' ').toLowerCase();
      return fits(r, 'topics', b.topic) && (!b.format || r.format_id === b.format) && (!q || text.indexOf(q) >= 0);
    });
    if (!rs.length) return '<div class="empty"><p>' + t(P.published().length ? 'none_match' : 'none_pub') + '</p><a class="btn ghost" href="#request">' + t('tell_us') + '</a></div>';
    var out = '';
    c.topics.forEach(function (tp) {
      var g = rs.filter(function (r) { return (r.topics || []).indexOf(tp.id) >= 0; });
      if (g.length) out += '<h2 class="group-head" style="--c:' + esc(tp.color) + '">' + esc(P.label(tp)) + '</h2>' + list(g);
    });
    var rest = rs.filter(function (r) { return !(r.topics || []).some(function (id) { return byId(c.topics, id); }); });
    if (rest.length) out += '<h2 class="group-head" style="--c:var(--muted)">' + t('other') + '</h2>' + list(rest);
    return out;
  };
  P.resources = function () {
    var b = st.browse, c = cat();
    return '<section class="block"><div class="wrap"><h1>' + t('all_title') + '</h1><div class="filters">' +
      '<input type="search" data-browse="q" placeholder="' + t('search') + '" aria-label="' + t('search') + '" value="' + esc(b.q) + '">' +
      '<select class="field" data-browse="topic" aria-label="' + t('topic') + '">' + opts(c.topics, b.topic, t('all_topics')) + '</select>' +
      '<select class="field" data-browse="format" aria-label="' + t('all_formats') + '">' + opts(c.formats, b.format, t('all_formats')) + '</select>' +
      '</div><div id="browse-results">' + P.browseResults() + '</div></div></section>';
  };

  /* ---- guides, kit ---- */
  P.guides = function () {
    var gs = P.published().filter(function (r) { return r.kind === 'guide'; });
    return '<section class="block"><div class="wrap"><h1>' + t('guides_title') + '</h1><p class="muted narrow">' + t('guides_intro') + '</p>' +
      (gs.length ? list(gs) : '<div class="empty"><p>' + t('guides_empty') + '</p></div>') +
      '<div class="notice" style="margin-top:2rem"><span>' + t('pj_cta') + '</span><a class="btn small" href="#share-project">' + t('pj_title') + '</a></div></div></section>';
  };
  P.kit = function () {
    var rs = st.kit.map(function (id) { return byId(P.published(), id); }).filter(Boolean);
    return '<section class="block"><div class="wrap"><h1>' + t('kit_title') + '</h1><p class="muted narrow">' + t('kit_intro') + '</p>' +
      (rs.length ? list(rs) + '<div class="actions"><button class="btn ghost" data-action="kit-clear">' + t('kit_clear') + '</button> <a class="btn ghost" href="#request">' + t('tell_us') + '</a></div>' : '<div class="empty"><p>' + t('kit_empty') + '</p><a class="btn" href="#home">' + t('nav_find') + '</a></div>') + '</div></section>';
  };

  /* ---- one resource. Also used by the dashboard's Preview, so both always match ---- */
  P.resourceHtml = function (f, o) {
    o = o || {};
    var c = cat(), m = f.translations || {}, x = P.tr(f), api = H.api;
    var who = c.audiences.filter(function (a) { return (f.audiences || []).indexOf(a.id) >= 0; }).map(P.label);
    var where = c.regions.filter(function (a) { return (f.regions || []).indexOf(a.id) >= 0; }).map(P.label);
    var notice = '';
    if (!m[st.lang] && Object.keys(m).length) {
      var shown = m[f.default_language] ? f.default_language : Object.keys(m)[0];
      notice = '<p class="note-line">' + esc(t('not_in_lang', { lang: P.langName(st.lang), other: P.langName(shown) })) + '</p>';
    }
    var others = Object.keys(m).filter(function (k) { return k !== st.lang; });
    var also = others.length && m[st.lang] ? '<p class="muted">' + t('also_in') + ' ' + others.map(function (k) {
      return '<button class="btn small ghost" data-action="lang" data-code="' + esc(k) + '">' + esc(P.langName(k)) + '</button>';
    }).join(' ') + '</p>' : '';
    var media = '', actions = '';
    var fl = (m[st.lang] && m[st.lang].file_path && st.lang !== f.default_language) ? m[st.lang] : f;   // this language's own file, or the main one
    if (fl.file_path) {
      var u = esc(api.fileUrl(fl.file_path)), ty = fl.file_type || '';
      if (/^image\//.test(ty)) media = '<img class="media" loading="lazy" src="' + u + '" alt="' + esc(x.title) + '">';
      else if (/^video\//.test(ty)) media = '<video class="media" controls preload="none" src="' + u + '"></video>';
      else actions += '<a class="btn" data-open="' + esc(f.id) + '" href="' + u + '" target="_blank" rel="noopener">' + t('open_file') + ' (PDF, ' + H.size(fl.file_size) + ')</a>';
    }
    if (f.external_url && /^https?:\/\//i.test(f.external_url)) actions += '<a class="btn" data-open="' + esc(f.id) + '" href="' + esc(f.external_url) + '" target="_blank" rel="noopener">' + t(f.kind === 'video' ? 'watch' : 'open_link') + '</a>';
    if (!o.preview) actions += kitBtn(f.id);
    var guide = f.guide_id ? byId(P.published(), f.guide_id) : null;
    var parts = f.kind === 'guide' ? P.steps(f.id) : [];
    var sibs = guide ? P.steps(guide.id) : [], at = sibs.map(function (r) { return r.id; }).indexOf(f.id);
    var done = (st.progress[f.kind === 'guide' ? f.id : f.guide_id] || []);
    var stepNav = (!guide || at < 0 || o.preview) ? '' : '<div class="actions">' +
      (at > 0 ? '<a class="btn ghost" href="#r-' + esc(sibs[at - 1].slug) + '">' + t('prev_step') + '</a>' : '') +
      '<button class="btn ' + (done.indexOf(f.id) >= 0 ? 'ghost' : '') + '" data-action="step-done" data-guide="' + esc(guide.id) + '" data-id="' + esc(f.id) + '">' + t(done.indexOf(f.id) >= 0 ? 'step_undo' : 'step_done') + '</button>' +
      (at < sibs.length - 1 ? '<a class="btn" href="#r-' + esc(sibs[at + 1].slug) + '">' + t('next_step') + '</a>' : '<a class="btn" href="#share-project">' + t('pj_title') + '</a>') + '</div>';
    return '<article class="toolpage" style="--c:' + esc(color(f)) + '">' +
      (guide ? '<p class="muted">' + t('part_of') + ' <a href="#r-' + esc(guide.slug) + '">' + esc(P.tr(guide).title) + '</a>' + (at >= 0 ? '. ' + t('step_of', { n: at + 1, total: sibs.length }) : '') + '</p>' : '') +
      '<h1>' + esc(x.title) + '</h1>' + notice + '<p class="narrow" style="font-size:1.2rem">' + esc(x.summary) + '</p><div class="meta">' + tags(f) + '</div>' +
      '<p class="muted" style="margin-top:.8rem">' + esc(t('for_who', { who: who.length ? who.join(', ').toLowerCase() : t('everyone') })) + (where.length ? esc(t('in_where', { where: where.join(', ').toLowerCase() })) : '') +
      (f.updated_at ? '. ' + esc(t('updated', { date: H.date(f.updated_at, st.lang) })) : '') + '</p>' + also +
      (actions ? '<div class="actions">' + actions + '</div>' : '') + media + '<div class="prose">' + H.md(x.body) + '</div>' + stepNav +
      (parts.length ? '<h2 style="margin-top:2rem">' + t('guide_parts') + '</h2><p class="muted">' + t('progress', { n: parts.filter(function (r) { return done.indexOf(r.id) >= 0; }).length, total: parts.length }) + '</p><ol class="steps">' + parts.map(function (r) {
        return '<li><div><ul class="tools">' + P.row(r) + '</ul><label class="stepdone"><input type="checkbox" data-step="' + esc(r.id) + '" data-guide="' + esc(f.id) + '"' + (done.indexOf(r.id) >= 0 ? ' checked' : '') + '> ' + t('done_label') + '</label></div></li>';
      }).join('') + '</ol><div class="notice"><span>' + t('pj_cta') + '</span><a class="btn small" href="#share-project">' + t('pj_title') + '</a></div>' : '') +
      '</article>';
  };
  P.steps = function (guideId) {
    return P.published().filter(function (r) { return r.guide_id === guideId; }).sort(function (a, b) { return a.guide_position - b.guide_position; });
  };
  P.toggleStep = function (guideId, id) {
    var a = st.progress[guideId] = st.progress[guideId] || [], i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else a.push(id);
    H.save('progress', st.progress);
  };
  /* Re-draw the page without losing what the visitor has typed into a form */
  function keep() {
    var vals = {};
    document.querySelectorAll('main textarea[id], main input[id], main select[id]').forEach(function (el) { vals[el.id] = el.type === 'radio' ? null : el.value; });
    var radio = document.querySelector('input[name="fb-verdict"]:checked'), rv = radio ? radio.value : null;
    H.render();
    Object.keys(vals).forEach(function (id) { var el = document.getElementById(id); if (el && vals[id] !== null) el.value = vals[id]; });
    if (rv) { var r = document.querySelector('input[name="fb-verdict"][value="' + rv + '"]'); if (r) r.checked = true; }
  }
  var ISSUES = ['outdated', 'incorrect', 'unclear', 'broken', 'translation', 'local', 'other'];
  function fixPanel(f) {
    if (st.fixSent[f.id]) return '<div class="panel"><p style="margin:0">' + t('fix_sent') + '</p></div>';
    if (!st.fixOpen) return '<div class="panel"><div class="row-head" style="margin:0"><h2 style="margin:0">' + t('fix_title') + '</h2><button class="btn ghost" data-action="fix-open">' + t('fix_open') + '</button></div></div>';
    return '<div class="panel"><h2>' + t('fix_title') + '</h2><p class="muted">' + t('fix_intro') + '</p>' +
      '<div class="field-row"><label class="lab" for="fx-issue">' + t('fix_what') + '</label><select class="field" id="fx-issue"><option value=""></option>' + ISSUES.map(function (k) { return '<option value="' + k + '">' + t('fix_' + k) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field-row"><label class="lab" for="fx-note">' + t('fix_detail') + '</label><textarea id="fx-note" maxlength="4000"></textarea></div>' +
      '<div class="field-row"><label class="lab" for="fx-place">' + t('rq_where') + '</label><input type="text" id="fx-place" maxlength="200" placeholder="' + t('rq_place_ph') + '"></div>' +
      (st.fixErr ? '<p class="err" role="alert">' + esc(st.fixErr) + '</p>' : '') +
      '<button class="btn" data-action="send-fix" data-id="' + esc(f.id) + '">' + t('fix_send') + '</button></div>';
  }
  P.keep = keep;
  function feedbackPanel(f) {
    if (st.sent[f.id]) return '<div class="panel"><h2>' + t('fb_sent_t') + '</h2><p>' + t('fb_sent_b') + '</p></div>';
    var c = cat();
    return '<div class="panel"><h2>' + t('fb_title') + '</h2><p class="muted">' + t('fb_intro') + '</p>' +
      '<fieldset><legend>' + t('fb_how') + '</legend><div class="choices">' + [['worked', 'fb_worked'], ['partly', 'fb_partly'], ['didnt', 'fb_didnt']].map(function (v) {
        return '<label><input type="radio" name="fb-verdict" value="' + v[0] + '">' + t(v[1]) + '</label>';
      }).join('') + '</div></fieldset>' +
      '<div class="field-row"><label class="lab" for="fb-note">' + t('fb_what') + '</label><p class="hint">' + t('fb_what_hint') + '</p><textarea id="fb-note" maxlength="4000"></textarea></div>' +
      '<div class="cols"><div class="field-row"><label class="lab" for="fb-as">' + t('fb_as') + '</label><select class="field" id="fb-as">' + opts(c.audiences, '', t('no_answer')) + '</select></div>' +
      '<div class="field-row"><label class="lab" for="fb-place">' + t('fb_where') + '</label><input type="text" id="fb-place" maxlength="200" placeholder="' + t('where_ph') + '"></div></div>' +
      '<div class="hp" aria-hidden="true"><label>' + t('hp') + '<input type="text" id="fb-website" tabindex="-1" autocomplete="off"></label></div>' +
      (st.formErr ? '<p class="err" role="alert">' + esc(st.formErr) + '</p>' : '') +
      '<button class="btn" data-action="send-feedback" data-id="' + esc(f.id) + '">' + t('fb_send') + '</button></div>';
  }
  P.resource = function (slug) {
    var f = st.full[slug];
    if (f === undefined) { P.loadResource(slug); return '<div class="wrap"><p class="muted" style="padding:3rem 0">' + t('loading') + '</p></div>'; }
    if (!f) return '<section class="block"><div class="wrap"><h1>' + t('gone_title') + '</h1><p>' + t('gone_body') + '</p><a class="btn" href="#resources">' + t('see_all_btn') + '</a></div></section>';
    var log = f.changelog || [];
    return '<div class="wrap"><a class="crumb" href="#resources">' + t('back') + '</a>' + P.resourceHtml(f) +
      '<div class="panel"><h2>' + t('ch_title') + '</h2>' + (log.length ? '<ul class="log">' + log.map(function (r) {
        return '<li><time>' + esc(H.date(r.date, st.lang)) + '</time>' + esc(r.note) + '</li>';
      }).join('') + '</ul>' : '<p class="muted">' + t('ch_none') + '</p>') + '</div>' + feedbackPanel(f) + fixPanel(f) + '</div>';
  };
  P.loadResource = function (slug) {
    if (st.loadingSlug === slug) return; st.loadingSlug = slug;
    H.api.rpc('get_resource', { p_slug: slug }).then(function (f) {
      if (f) { var listed = P.cat().resources.filter(function (r) { return r.id === f.id; })[0] || {}; ['topics', 'audiences', 'regions', 'tags'].forEach(function (k) { f[k] = listed[k] || []; }); }
      st.full[slug] = f && f.status === 'published' ? f : null;
      if (st.full[slug]) count('view', f.id);
    }).catch(function () { st.full[slug] = null; }).then(function () { st.loadingSlug = null; H.render(); });
  };

  /* ---- request a tool ---- */
  P.request = function () {
    if (st.reqSent) return '<section class="block"><div class="wrap narrow"><h1>' + t('rq_sent_t') + '</h1><p>' + t('rq_sent_b') + '</p><a class="btn" href="#home">' + t('rq_back') + '</a></div></section>';
    var c = cat();
    return '<section class="block"><div class="wrap narrow"><h1>' + t('rq_title') + '</h1><p>' + t('rq_intro') + '</p>' +
      '<div class="field-row"><label class="lab" for="rq-need">' + t('rq_need') + '</label><p class="hint">' + t('rq_private') + '</p><textarea id="rq-need" maxlength="4000"></textarea></div>' +
      '<div class="field-row"><label class="lab" for="rq-topic">' + t('rq_topic') + '</label><select class="field" id="rq-topic">' + opts(c.topics, st.pick.t, t('not_sure')) + '</select></div>' +
      '<div class="field-row"><label class="lab" for="rq-as">' + t('rq_as') + '</label><select class="field" id="rq-as">' + opts(c.audiences, '', t('no_answer')) + '</select></div>' +
      '<div class="field-row"><label class="lab" for="rq-kind">' + t('rq_kind') + '</label><select class="field" id="rq-kind">' + opts(c.formats, '', t('any_kind')) + '</select></div>' +
      '<div class="field-row"><label class="lab" for="rq-place">' + t('rq_where') + '</label><p class="hint">' + t('rq_where_hint') + '</p><input type="text" id="rq-place" maxlength="200" placeholder="' + t('rq_place_ph') + '"></div>' +
      '<div class="field-row"><label class="lab" for="rq-contact">' + t('rq_contact') + '</label><p class="hint">' + t('rq_contact_hint') + '</p><input type="text" id="rq-contact" maxlength="300" placeholder="' + t('rq_contact_ph') + '"></div>' +
      '<div class="hp" aria-hidden="true"><label>' + t('hp') + '<input type="text" id="fb-website" tabindex="-1" autocomplete="off"></label></div>' +
      (st.formErr ? '<p class="err" role="alert">' + esc(st.formErr) + '</p>' : '') +
      '<button class="btn" data-action="send-request">' + t('rq_send') + '</button></div></section>';
  };

  /* ---- sending feedback and requests ---- */
  function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function nameOf(items, id) { var x = byId(items, id); return x ? x.name : ''; }
  function send(payload, done) {
    payload.website = val('fb-website'); payload.elapsed_ms = Date.now() - st.formT0; payload.language = st.lang;
    st.formErr = '';
    H.api.rpc('submit_feedback', { p: payload }).then(function (r) {
      if (r === 'slow_down') st.formErr = t('slow'); else done();
    }).catch(function () { st.formErr = t('send_fail'); }).then(keep);
  }
  P.sendFeedback = function (id) {
    var v = document.querySelector('input[name="fb-verdict"]:checked');
    if (!v) { st.formErr = t('fb_choose'); keep(); return; }
    send({ kind: 'resource', resource_id: id, verdict: v.value, message: val('fb-note'), answering_as: nameOf(cat().audiences, val('fb-as')), place: val('fb-place') },
      function () { st.sent[id] = true; });
  };
  P.sendRequest = function () {
    var need = val('rq-need');
    if (!need) { st.formErr = t('rq_empty'); keep(); return; }
    if (!val('rq-place')) { st.formErr = t('rq_place_empty'); keep(); return; }
    send({ kind: 'request', message: need, topic: nameOf(cat().topics, val('rq-topic')), wanted_format: nameOf(cat().formats, val('rq-kind')),
      answering_as: nameOf(cat().audiences, val('rq-as')), place: val('rq-place'), contact: val('rq-contact') },
      function () { st.reqSent = true; });
  };
  P.sendFix = function (id) {
    var issue = val('fx-issue');
    if (!issue) { st.fixErr = t('fix_choose'); keep(); return; }
    var payload = { kind: 'fix', resource_id: id, issue: issue, message: val('fx-note'), place: val('fx-place'), website: '', elapsed_ms: Date.now() - st.formT0, language: st.lang };
    st.fixErr = '';
    H.api.rpc('submit_feedback', { p: payload }).then(function (r) {
      if (r === 'slow_down') st.fixErr = t('slow'); else { st.fixSent[id] = true; st.fixOpen = false; }
    }).catch(function () { st.fixErr = t('send_fail'); }).then(keep);
  };
  P.project = function () {
    if (st.projSent) return '<section class="block"><div class="wrap narrow"><h1>' + t('pj_sent_t') + '</h1><p>' + t('pj_sent_b') + '</p><a class="btn" href="#guides">' + t('nav_guides') + '</a></div></section>';
    var c = cat();
    return '<section class="block"><div class="wrap narrow"><h1>' + t('pj_title') + '</h1><p>' + t('pj_intro') + '</p>' +
      '<div class="field-row"><label class="lab" for="pj-what">' + t('pj_what') + '</label><textarea id="pj-what" maxlength="4000"></textarea></div>' +
      '<div class="field-row"><label class="lab" for="pj-topic">' + t('rq_topic') + '</label><select class="field" id="pj-topic">' + opts(c.topics, '', t('not_sure')) + '</select></div>' +
      '<div class="field-row"><label class="lab" for="pj-as">' + t('pj_as') + '</label><select class="field" id="pj-as">' + opts(c.audiences, '', t('no_answer')) + '</select></div>' +
      '<div class="field-row"><label class="lab" for="pj-place">' + t('pj_where') + '</label><input type="text" id="pj-place" maxlength="200" placeholder="' + t('rq_place_ph') + '"></div>' +
      '<div class="field-row"><label class="lab" for="pj-contact">' + t('rq_contact') + '</label><p class="hint">' + t('rq_contact_hint') + '</p><input type="text" id="pj-contact" maxlength="300" placeholder="' + t('rq_contact_ph') + '"></div>' +
      '<div class="hp" aria-hidden="true"><label>' + t('hp') + '<input type="text" id="fb-website" tabindex="-1" autocomplete="off"></label></div>' +
      (st.formErr ? '<p class="err" role="alert">' + esc(st.formErr) + '</p>' : '') +
      '<button class="btn" data-action="send-project">' + t('pj_send') + '</button></div></section>';
  };
  P.sendProject = function () {
    var what = val('pj-what');
    if (!what) { st.formErr = t('pj_empty'); keep(); return; }
    send({ kind: 'project', message: what, topic: nameOf(cat().topics, val('pj-topic')), answering_as: nameOf(cat().audiences, val('pj-as')), place: val('pj-place'), contact: val('pj-contact') },
      function () { st.projSent = true; });
  };
})(window.HIR);
