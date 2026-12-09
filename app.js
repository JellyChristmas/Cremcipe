/* Cremcipe - plain JavaScript, no build step. */
(function () {
  'use strict';

  const CATS = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Dessert', 'Drinks'];
  // Assumed to be in every kitchen, so they never block a "What's in the fridge?" match.
  const PANTRY = new Set(['salt', 'sea salt', 'kosher salt', 'pepper', 'black pepper', 'oil', 'olive oil', 'vegetable oil']);

  // ---------------------------------------------------------------- helpers
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').trim().toLowerCase();
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const clone = o => JSON.parse(JSON.stringify(o));
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  // ------------------------------------------------------- matching logic
  function reqNames(sections) {
    const out = new Set();
    (sections || []).forEach(sec => (sec.ingredients || []).forEach(i => {
      const n = norm(i.name);
      if (i.required && n && !PANTRY.has(n)) out.add(n);
    }));
    return out;
  }
  function allMet(req, have) {
    if (!req.size) return false;
    for (const n of req) if (!have.has(n)) return false;
    return true;
  }
  function comboQualifies(c) {
    const up = Number(c.up) || 0, heart = Number(c.heart) || 0;
    return up >= 3 || heart >= 2 || (up >= 1 && heart >= 1);
  }
  function resolveParts(c, recipes) {
    const out = [];
    for (const p of c.parts || []) {
      const r = recipes.find(x => x.id === p.recipe_id);
      const s = r && (r.sections || []).find(x => x.id === p.section_id);
      if (!r || !s) return null;
      out.push({ recipe: r, section: s });
    }
    return out;
  }
  function comboReq(c, recipes) {
    const parts = resolveParts(c, recipes);
    if (!parts) return new Set();
    return reqNames(parts.map(p => p.section));
  }
  function guessName(text) {
    let s = norm(text).replace(/\(.*?\)/g, ' ').split(',')[0].replace(/[^a-z0-9À-ɏ\s\/.\-']/g, ' ');
    const units = /^(cups?|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lbs?|pounds?|cans?|jars?|bags?|boxes?|packages?|cloves?|bulbs?|sprigs?|pinch(es)?|dollop|large|medium|small|regular|good|of|a|an|or|to|fresh|chopped|diced|minced)\b\s*/;
    let prev;
    do { prev = s; s = s.replace(/^[\s\d\/.\-]+/, '').replace(units, ''); } while (s !== prev);
    return s.trim();
  }

  // Lets the matching rules be tested outside a browser.
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { reqNames, allMet, comboQualifies, guessName, PANTRY };
    return;
  }

  // ----------------------------------------------------------------- state
  const S = {
    token: lsGet('rb_token'), user: null, recipes: [], combos: [], checks: new Set(), offline: false,
    auth: { mode: 'login', username: '', msg: null },
    q: '', cat: 'All', sub: '', fridge: new Set(), fq: '',
    draft: null, editor: null, editorKey: null, admin: null, adminLoading: false, lastRoute: null
  };

  // ------------------------------------------------------------------- API
  async function rpc(fn, args) {
    let res;
    try {
      res = await fetch(CONFIG.SUPABASE_URL + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { apikey: CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {})
      });
    } catch (e) {
      const err = new Error('No connection. Check your internet and try again.');
      err.network = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok) {
      const err = new Error((data && (data.message || data.hint)) || 'Something went wrong (' + res.status + ').');
      err.auth = /log in again/i.test(err.message);
      throw err;
    }
    return data;
  }
  const T = () => ({ p_token: S.token });

  async function loadAll() {
    try {
      const [recipes, combos, checks] = await Promise.all([
        rpc('rb_get_recipes', T()), rpc('rb_get_combos', T()), rpc('rb_get_checks', T())
      ]);
      S.recipes = recipes || []; S.combos = combos || []; S.checks = new Set(checks || []);
      S.offline = false;
      lsSet('rb_recipes', JSON.stringify(S.recipes));
    } catch (e) {
      if (!e.network) throw e;
      const cached = lsGet('rb_recipes');
      if (cached) { S.recipes = JSON.parse(cached); S.offline = true; } else throw e;
    }
  }
  async function reloadRecipes() { S.recipes = await rpc('rb_get_recipes', T()); lsSet('rb_recipes', JSON.stringify(S.recipes)); }
  async function reloadCombos() { S.combos = await rpc('rb_get_combos', T()); }

  // ----------------------------------------------------------------- toast
  function toast(msg) {
    const old = document.querySelector('.toast'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
    document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
  }
  async function guard(fn) {
    try { await fn(); } catch (e) {
      if (e.auth) { await signOut(true); return; }
      toast(e.message || 'Something went wrong.');
    }
  }

  // ------------------------------------------------------------------ auth
  async function startSession(res) {
    S.token = res.token; S.user = res.user;
    lsSet('rb_token', S.token); lsSet('rb_user', JSON.stringify(S.user));
    await loadAll();
    S.fridge = new Set(); S.admin = null;
    location.hash = '#/recipes';
    render();
  }
  async function signOut(expired) {
    if (S.token && !expired) { try { await rpc('rb_logout', T()); } catch (e) { /* ignore */ } }
    S.token = null; S.user = null; lsSet('rb_token', null); lsSet('rb_user', null);
    S.auth = { mode: 'login', username: '', msg: expired ? { t: 'err', m: 'Please log in again.' } : null };
    location.hash = '';
    render();
  }
  const pinOk = p => /^\d{4,8}$/.test(p || '');

  function authHtml() {
    const a = S.auth, m = a.msg ? `<div class="msg ${a.msg.t}">${esc(a.msg.m)}</div>` : '';
    const hero = '<img class="hero" src="assets/login.png" alt="" onerror="this.remove()">';
    const pinField = (id, label, auto) => `<label class="field">${label}<input id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="${auto}" required></label>`;
    let body = '';
    if (a.mode === 'login') {
      body = `<h1 class="center app-name">Cremcipe</h1>${m}
        <form id="f-login" class="card">
          <label class="field">Username<input id="u" type="text" autocapitalize="none" autocomplete="username" value="${esc(a.username)}" required></label>
          ${pinField('p', 'PIN', 'current-password')}
          <button class="btn" style="width:100%">Log in</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="signup">Create an account</button></p>
        <p class="center"><button class="ghost tiny" data-act="auth" data-mode="forgot">Forgot my PIN</button></p>`;
    } else if (a.mode === 'signup') {
      body = `<h1 class="center">Create account</h1>${m}
        <form id="f-signup" class="card">
          <label class="field">Username (3-20 letters or numbers)<input id="u" type="text" autocapitalize="none" autocomplete="username" value="${esc(a.username)}" required></label>
          ${pinField('p', 'PIN (4-8 numbers)', 'new-password')}
          ${pinField('p2', 'Enter PIN again', 'new-password')}
          <label class="check" style="margin-bottom:12px"><input type="checkbox" id="wantadmin"><span>I'd like admin access (an admin will review it)</span></label>
          <button class="btn" style="width:100%">Sign up</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="login">Back to log in</button></p>`;
    } else if (a.mode === 'forgot') {
      body = `<h1 class="center">Reset my PIN</h1>${m}
        <form id="f-forgot" class="card">
          <p class="small">Enter your username. An admin will approve the reset, and then you'll choose a new PIN the next time you log in.</p>
          <label class="field">Username<input id="u" type="text" autocapitalize="none" value="${esc(a.username)}" required></label>
          <button class="btn" style="width:100%">Send reset request</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="login">Back to log in</button></p>`;
    } else if (a.mode === 'newpin') {
      body = `<h1 class="center">Choose a new PIN</h1>${m}
        <form id="f-newpin" class="card">
          <p class="small">Your reset was approved, <b>${esc(a.username)}</b>. Pick a new PIN (4-8 numbers).</p>
          ${pinField('p', 'New PIN', 'new-password')}
          ${pinField('p2', 'Enter new PIN again', 'new-password')}
          <button class="btn" style="width:100%">Save new PIN</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="login">Cancel</button></p>`;
    }
    return `<div class="auth">${hero}${body}</div>`;
  }
  function renderAuth() { $app.innerHTML = authHtml(); }

  async function onAuthSubmit(id) {
    const v = x => (document.getElementById(x) || {}).value || '';
    const username = v('u').trim();
    S.auth.username = username;
    if (id === 'f-login') {
      const res = await rpc('rb_login', { p_username: username, p_pin: v('p') });
      if (res.needs_reset) { S.auth = { mode: 'newpin', username, msg: null }; return renderAuth(); }
      return startSession(res);
    }
    if (id === 'f-signup') {
      if (!pinOk(v('p'))) throw new Error('PIN must be 4 to 8 numbers.');
      if (v('p') !== v('p2')) throw new Error("The two PINs don't match.");
      const res = await rpc('rb_signup', { p_username: username, p_pin: v('p'), p_want_admin: document.getElementById('wantadmin').checked });
      return startSession(res);
    }
    if (id === 'f-forgot') {
      await rpc('rb_request_reset', { p_username: username });
      S.auth = { mode: 'login', username, msg: { t: 'ok', m: 'Request sent. Once an admin approves it, log in and you will be asked for a new PIN.' } };
      return renderAuth();
    }
    if (id === 'f-newpin') {
      if (!pinOk(v('p'))) throw new Error('PIN must be 4 to 8 numbers.');
      if (v('p') !== v('p2')) throw new Error("The two PINs don't match.");
      const res = await rpc('rb_set_new_pin', { p_username: S.auth.username, p_pin: v('p') });
      return startSession(res);
    }
  }

  // -------------------------------------------------------------- chrome
  const $app = document.getElementById('app');
  const isAdmin = () => S.user && S.user.role === 'admin';

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    return { name: parts[0] || 'recipes', arg: parts[1] };
  }
  function header() {
    return `<header class="topbar"><img class="logo" src="assets/logo.png" alt="" onerror="this.remove()">
      <span class="title">${esc(CONFIG.APP_NAME || 'Cremcipe')}</span><span class="who">${esc(S.user.username)}${isAdmin() ? ' ★' : ''}</span></header>
      ${S.offline ? '<div class="offline">Offline - showing your saved recipes</div>' : ''}`;
  }
  function nav(name) {
    const active = { recipe: 'recipes', edit: 'recipes', 'combo-new': 'combos' }[name] || name;
    const tabs = [['recipes', '📖', 'Recipes'], ['fridge', '🧊', 'Fridge'], ['combos', '🥣', 'Combos'], ['profile', '🙂', 'Profile']];
    if (isAdmin()) tabs.push(['admin', '⭐', 'Admin']);
    return `<nav class="nav">${tabs.map(t => `<button class="${active === t[0] ? 'on' : ''}" data-go="${t[0]}"><span class="ico">${t[1]}</span>${t[2]}</button>`).join('')}</nav>`;
  }

  // ----------------------------------------------------------------- views
  const views = {};

  // ---- recipes list
  function distinctSubs() {
    const set = new Set();
    S.recipes.forEach(r => { if (S.cat === 'All' || (r.categories || []).includes(S.cat)) (r.subcategories || []).forEach(s => set.add(s)); });
    return [...set].sort((a, b) => a.localeCompare(b));
  }
  function filteredRecipes() {
    const q = norm(S.q);
    return S.recipes.filter(r => {
      if (S.cat !== 'All' && !(r.categories || []).includes(S.cat)) return false;
      if (S.sub && !(r.subcategories || []).includes(S.sub)) return false;
      if (!q) return true;
      if (norm(r.name).includes(q)) return true;
      return (r.sections || []).some(s => (s.ingredients || []).some(i => norm(i.text).includes(q) || norm(i.name).includes(q)));
    });
  }
  function tags(r) {
    return (r.categories || []).map(c => `<span class="tag">${esc(c)}</span>`).join(' ') +
      ' ' + (r.subcategories || []).map(c => `<span class="tag sub">${esc(c)}</span>`).join(' ');
  }
  function recipeCards() {
    const list = filteredRecipes();
    if (!list.length) return '<p class="empty">No recipes here yet.</p>';
    return list.map(r => `<div class="card tap" data-go="recipe/${esc(r.id)}">
      ${r.untested ? '<span class="ribbon">Untested</span>' : ''}
      <h3>${esc(r.name)}</h3><div class="row">${tags(r)}</div>
      <div class="muted" style="margin-top:6px">${[r.prep_time && 'Prep ' + r.prep_time, r.cook_time && 'Cook ' + r.cook_time, r.servings && 'Serves ' + r.servings].filter(Boolean).map(esc).join(' · ')}</div></div>`).join('');
  }
  function catChips() {
    const subs = distinctSubs();
    return `<div class="chips">${['All', ...CATS].map(c => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="cat" data-v="${c}">${c}</button>`).join('')}</div>
      ${subs.length ? `<div class="chips">${subs.map(s => `<button class="chip sub ${S.sub === s ? 'on' : ''}" data-act="sub" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}`;
  }
  views.recipes = () => `<div class="row spread"><h1>Recipes</h1>${isAdmin() ? '<button class="alt" data-go="edit/new">+ New recipe</button>' : ''}</div>
    <input type="search" id="q" placeholder="Search recipes or ingredients" value="${esc(S.q)}" style="margin-bottom:10px">
    <div id="catchips">${catChips()}</div><div id="rlist">${recipeCards()}</div>`;

  // ---- ingredient checklist (shared by recipes and combos)
  function ingList(r, sec) {
    return '<ul class="ing-list">' + (sec.ingredients || []).map(i => {
      const k = r.id + '|' + i.id;
      return `<li><label><input type="checkbox" data-key="${esc(k)}" ${S.checks.has(k) ? 'checked' : ''}><span>${esc(i.text)}${isAdmin() && i.required ? ' <span class="star">★ required</span>' : ''}</span></label></li>`;
    }).join('') + '</ul>';
  }
  const steps = d => (d && d.length) ? `<ol class="steps">${d.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '<p class="muted">No directions yet.</p>';
  const paras = t => String(t || '').split('\n').filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');

  views.recipe = id => {
    const r = S.recipes.find(x => x.id === id);
    if (!r) return '<p class="empty">Recipe not found.</p><p class="center"><button data-go="recipes">Back</button></p>';
    const multi = (r.sections || []).length > 1;
    const meta = [r.servings && 'Serves ' + r.servings, r.prep_time && 'Prep ' + r.prep_time, r.cook_time && 'Cook ' + r.cook_time].filter(Boolean).map(esc).join(' · ');
    return `<p><button class="ghost tiny" data-go="recipes">← All recipes</button></p>
      <h1>${esc(r.name)}</h1><div class="row">${tags(r)}</div>
      ${r.untested ? '<div class="banner"><b>Untested</b> - found elsewhere, not made yet.</div>' : ''}
      ${meta ? `<p class="muted">${meta}</p>` : ''}${r.source ? `<p class="muted">Source: ${esc(r.source)}</p>` : ''}
      ${isAdmin() ? `<div class="row" style="margin:8px 0"><button class="alt tiny" data-go="edit/${esc(r.id)}">Edit</button>
        <button class="ghost tiny" data-act="toggle-untested" data-id="${esc(r.id)}">${r.untested ? 'Mark as tested' : 'Mark as untested'}</button>
        <button class="danger tiny" data-act="delete-recipe" data-id="${esc(r.id)}">Delete</button></div>` : ''}
      <div class="row spread" style="margin-top:10px"><h2>Ingredients</h2>
        <button class="alt tiny" data-act="uncheck" data-prefixes="${esc(r.id)}|">Uncheck all</button></div>
      ${(r.sections || []).map(sec => `<div class="card">${multi ? `<h3>${esc(sec.title)}</h3>` : ''}${ingList(r, sec)}
        <h3>Directions</h3>${steps(sec.directions)}</div>`).join('')}
      ${r.notes ? `<div class="card notes"><h3>Notes</h3>${paras(r.notes)}</div>` : ''}
      ${r.nutrition ? `<div class="card notes"><h3>Nutrition</h3>${paras(r.nutrition)}</div>` : ''}
      <p class="center"><button class="alt" data-act="combo-from" data-id="${esc(r.id)}">Use in a combo</button></p>`;
  };

  // ---- What's in the fridge?
  function fridgeNames() {
    const set = new Set();
    S.recipes.forEach(r => (r.sections || []).forEach(s => (s.ingredients || []).forEach(i => {
      const n = norm(i.name); if (n && !PANTRY.has(n)) set.add(n);
    })));
    return [...set].sort((a, b) => a.localeCompare(b));
  }
  function fridgeChips() {
    const q = norm(S.fq);
    const names = fridgeNames().filter(n => !q || n.includes(q));
    if (!names.length) return '<p class="muted">Nothing matches that search.</p>';
    return `<div class="chips">${names.map(n => `<button class="chip ${S.fridge.has(n) ? 'on' : ''}" data-act="fridge" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>`;
  }
  function fridgeResults() {
    if (!S.fridge.size) return '<p class="empty">Pick the ingredients you have, and matching recipes will show up here.</p>';
    const have = S.fridge;
    const recs = S.recipes.filter(r => allMet(reqNames(r.sections), have));
    const combos = S.combos.filter(c => !c.promoted_recipe_id && comboQualifies(c) && resolveParts(c, S.recipes) && allMet(comboReq(c, S.recipes), have));
    let html = '';
    if (recs.length) html += `<h2>You can make</h2>` + recs.map(r => `<div class="card tap" data-go="recipe/${esc(r.id)}">${r.untested ? '<span class="ribbon">Untested</span>' : ''}<h3>${esc(r.name)}</h3><div class="row">${tags(r)}</div></div>`).join('');
    if (combos.length) html += `<h2>Community combos</h2>` + combos.map(c => `<div class="card tap" data-go="combos"><h3>${esc(c.title)}</h3>
      <div class="muted">${resolveParts(c, S.recipes).map(p => esc(p.recipe.name + ' - ' + p.section.title)).join(' + ')}</div>
      <span class="badge good">Crowd favorite</span></div>`).join('');
    if (!html) {
      const anyReq = S.recipes.some(r => reqNames(r.sections).size);
      html = `<p class="empty">No full matches yet. A recipe is suggested only when you have all of its required ingredients.${anyReq ? '' : (isAdmin() ? ' No recipe has required ingredients yet - edit a recipe and tick "Required" next to its key ingredients.' : ' An admin still needs to mark the required ingredients on recipes.')}</p>`;
    }
    return html;
  }
  views.fridge = () => `<h1>What's in the fridge?</h1>
    <p class="muted">Salt, pepper and oil are assumed to be on hand.</p>
    <input type="search" id="fq" placeholder="Search ingredients" value="${esc(S.fq)}" style="margin-bottom:10px">
    <div class="row spread" style="margin-bottom:6px"><span class="muted" id="fcount">${S.fridge.size} selected</span><button class="ghost tiny" data-act="fridge-clear">Clear</button></div>
    <div id="fchips">${fridgeChips()}</div><div id="fresults">${fridgeResults()}</div>`;

  // ---- combos
  function voteBtns(c) {
    const b = (v, ico, n) => `<button class="vote ${c.my_vote === v ? 'on' : ''}" data-act="vote" data-id="${esc(c.id)}" data-v="${v}">${ico} ${n}</button>`;
    return `<div class="votes">${b('up', '👍', c.up)}${b('heart', '❤️', c.heart)}${b('neutral', '😐', c.neutral)}</div>`;
  }
  views.combos = () => {
    const list = S.combos.map(c => ({ c, parts: resolveParts(c, S.recipes) })).filter(x => x.parts);
    return `<div class="row spread"><h1>Combos</h1><button class="alt" data-act="combo-new">+ New combo</button></div>
      <p class="muted">Mix sections from different recipes, like the sauce from one and the filling from another. 3 👍, 2 ❤️, or 1 👍 + 1 ❤️ makes a combo show up in "What's in the fridge?".</p>
      ${list.length ? list.map(({ c, parts }) => {
        const q = comboQualifies(c);
        return `<div class="card"><h3>${esc(c.title)}</h3><div class="muted">by ${esc(c.created_by || 'someone')}</div>
          <div style="margin:6px 0">${parts.map(p => `<span class="tag">${esc(p.recipe.name)} - ${esc(p.section.title)}</span>`).join(' ')}</div>
          ${c.promoted_recipe_id ? '<span class="badge good">Now a full recipe</span>' : (q ? '<span class="badge good">Suggested in the fridge finder</span>' : '')}
          ${voteBtns(c)}
          <details><summary>Show ingredients and directions</summary>
            <div class="row spread" style="margin-top:6px"><span></span><button class="alt tiny" data-act="uncheck" data-prefixes="${esc([...new Set(parts.map(p => p.recipe.id + '|'))].join(','))}">Uncheck all</button></div>
            ${parts.map(p => `<h3>${esc(p.recipe.name)} - ${esc(p.section.title)}</h3>${ingList(p.recipe, p.section)}${steps(p.section.directions)}`).join('')}</details>
          <div class="row" style="margin-top:10px">
            ${isAdmin() && !c.promoted_recipe_id ? `<button class="tiny" data-act="promote" data-id="${esc(c.id)}">Add as full recipe</button>` : ''}
            ${(isAdmin() || c.created_by === S.user.username) ? `<button class="danger tiny" data-act="delete-combo" data-id="${esc(c.id)}">Delete</button>` : ''}</div></div>`;
      }).join('') : '<p class="empty">No combos yet. Be the first to make one!</p>'}`;
  };
  function draftHtml() {
    const d = S.draft;
    const opts = (sel, items, fn, ph) => `<option value="">${ph}</option>` + items.map(x => `<option value="${esc(fn(x)[0])}" ${fn(x)[0] === sel ? 'selected' : ''}>${esc(fn(x)[1])}</option>`).join('');
    return `<p><button class="ghost tiny" data-go="combos">← Back</button></p><h1>New combo</h1>
      <div class="card"><label class="field">Combo name<input type="text" id="ctitle" value="${esc(d.title)}" placeholder="e.g. Stuffed shells with my sauce" maxlength="80"></label>
      ${d.parts.map((p, i) => {
        const r = S.recipes.find(x => x.id === p.recipe_id);
        return `<div class="sec"><b class="small">Part ${i + 1}</b>
          <label class="field">Recipe<select data-part="${i}" data-k="recipe">${opts(p.recipe_id, S.recipes, x => [x.id, x.name], 'Choose a recipe')}</select></label>
          <label class="field">Section<select data-part="${i}" data-k="section" ${r ? '' : 'disabled'}>${opts(p.section_id, r ? r.sections : [], x => [x.id, x.title], 'Choose a section')}</select></label>
          ${d.parts.length > 2 ? `<button class="ghost tiny" data-act="part-rm" data-i="${i}">Remove part</button>` : ''}</div>`;
      }).join('')}
      <div class="row"><button class="ghost" data-act="part-add">+ Add another part</button></div>
      <p><button data-act="combo-save" style="width:100%">Share combo</button></p></div>`;
  }
  views['combo-new'] = () => { if (!S.draft) S.draft = { title: '', parts: [{ recipe_id: '', section_id: '' }, { recipe_id: '', section_id: '' }] }; return draftHtml(); };

  // ---- profile
  views.profile = () => {
    const u = S.user;
    return `<h1>Profile</h1><div class="card"><h2>${esc(u.username)}</h2>
      <p><span class="badge ${u.role === 'admin' ? 'good' : ''}">${u.role === 'admin' ? 'Admin' : 'Viewer'}</span></p>
      ${u.role !== 'admin' ? (u.admin_requested ? '<p class="msg ok">Your admin request is waiting for review.</p>' : '<p class="small">Want to add and edit recipes?</p><button class="alt" data-act="req-admin">Request admin access</button>') : '<p class="small">You can add and edit recipes and review combos.</p>'}
      <p style="margin-top:14px"><button class="ghost" data-act="logout">Log out</button></p></div>`;
  };

  // ---- admin
  async function loadAdmin() {
    S.adminLoading = true;
    try { S.admin = await rpc('rb_admin_overview', T()); } catch (e) { toast(e.message); S.admin = []; }
    S.adminLoading = false;
    if (route().name === 'admin') render();
  }
  views.admin = () => {
    if (!isAdmin()) return '<p class="empty">Admins only.</p>';
    if (S.admin === null) return '<p class="empty">Loading...</p>';
    const reqA = S.admin.filter(u => u.admin_requested), reqR = S.admin.filter(u => u.reset_requested);
    const row = (u, btns) => `<div class="row spread" style="padding:6px 0;border-bottom:1px dotted var(--sky)"><b>${esc(u.username)}</b><span class="row">${btns}</span></div>`;
    return `<h1>Admin</h1>
      <div class="card"><h2>Admin requests</h2>${reqA.length ? reqA.map(u => row(u, `<button class="tiny" data-act="adm-yes" data-id="${esc(u.id)}">Approve</button><button class="ghost tiny" data-act="adm-no" data-id="${esc(u.id)}">Decline</button>`)).join('') : '<p class="muted">None waiting.</p>'}</div>
      <div class="card"><h2>PIN reset requests</h2>${reqR.length ? reqR.map(u => row(u, `<button class="tiny" data-act="reset-yes" data-id="${esc(u.id)}">Approve</button><button class="ghost tiny" data-act="reset-no" data-id="${esc(u.id)}">Decline</button>`)).join('') : '<p class="muted">None waiting.</p>'}
        <p class="muted small">After approval, that person is asked for a new PIN (twice) at their next log in.</p></div>
      <div class="card"><h2>Everyone</h2>${S.admin.map(u => row(u, `<span class="muted small">${u.role}${u.must_reset ? ' · reset pending' : ''}</span>
        <button class="ghost tiny" data-act="role" data-id="${esc(u.id)}" data-role="${u.role === 'admin' ? 'viewer' : 'admin'}">Make ${u.role === 'admin' ? 'viewer' : 'admin'}</button>`)).join('')}</div>`;
  };

  // ---- recipe editor (admins)
  function blankRecipe() {
    return { name: '', categories: [], subcategories: [], untested: false, servings: '', prep_time: '', cook_time: '', source: '', notes: '', nutrition: '',
      sections: [{ id: 's' + uid(), title: 'Main', ingredients: [{ id: 'i' + uid(), text: '', name: '', required: false }], directions: [] }] };
  }
  function editorHtml() {
    const e = S.editor;
    const inp = (f, label, val, ph) => `<label class="field">${label}<input type="text" data-f="${f}" value="${esc(val)}" ${ph ? `placeholder="${esc(ph)}"` : ''}></label>`;
    const knownSubs = [...new Set(S.recipes.flatMap(r => r.subcategories || []))].sort();
    return `<p><button class="ghost tiny" data-act="edit-cancel">← Cancel</button></p><h1>${e.id ? 'Edit recipe' : 'New recipe'}</h1>
      <form id="edit" class="card" autocomplete="off">
        ${inp('name', 'Recipe name', e.name)}
        <div class="field">Categories (pick any)</div><div class="chips">${CATS.map(c => `<label class="check chip ${e.categories.includes(c) ? 'on' : ''}"><input type="checkbox" data-cat="${c}" ${e.categories.includes(c) ? 'checked' : ''}> ${c}</label>`).join('')}</div>
        ${inp('subs', 'Subcategories (optional, separate with commas)', (e.subcategories || []).join(', '), knownSubs.length ? 'e.g. ' + knownSubs.slice(0, 4).join(', ') : 'e.g. Soup, Salad')}
        <label class="check" style="margin:0 0 12px"><input type="checkbox" data-f="untested" ${e.untested ? 'checked' : ''}><span><b>Untested</b> (found elsewhere, not made yet)</span></label>
        <div class="row"><div style="flex:1">${inp('servings', 'Servings', e.servings)}</div><div style="flex:1">${inp('prep_time', 'Prep time', e.prep_time)}</div><div style="flex:1">${inp('cook_time', 'Cook time', e.cook_time)}</div></div>
        ${inp('source', 'Source (website, TikTok, family...)', e.source)}
        <h2>Sections</h2><p class="muted small">Use sections for parts made separately (filling, sauce, pasta...). Tick <b>Required</b> on the ingredients that must be on hand for the fridge finder.</p>
        ${e.sections.map((s, si) => `<div class="sec" data-id="${esc(s.id)}">
          <label class="field">Section name<input type="text" data-f="stitle" value="${esc(s.title)}"></label>
          ${s.ingredients.map((g, gi) => `<div class="ing-row" data-id="${esc(g.id)}">
            <input type="text" data-f="itext" value="${esc(g.text)}" placeholder="Ingredient, e.g. 2 cups chopped onion">
            <div class="row"><input type="text" data-f="iname" value="${esc(g.name)}" placeholder="Match name, e.g. onion" style="flex:1">
              <label class="check small"><input type="checkbox" data-f="ireq" ${g.required ? 'checked' : ''}>Required</label>
              <button type="button" class="ghost tiny" data-act="ing-rm" data-s="${si}" data-i="${gi}">✕</button></div></div>`).join('')}
          <button type="button" class="ghost tiny" data-act="ing-add" data-s="${si}">+ Ingredient</button>
          <label class="field" style="margin-top:10px">Directions (one step per line)<textarea data-f="dirs">${esc((s.directions || []).join('\n'))}</textarea></label>
          ${e.sections.length > 1 ? `<button type="button" class="danger tiny" data-act="sec-rm" data-s="${si}">Remove section</button>` : ''}</div>`).join('')}
        <button type="button" class="ghost" data-act="sec-add">+ Add section</button>
        <label class="field" style="margin-top:12px">Notes<textarea data-f="notes">${esc(e.notes)}</textarea></label>
        <label class="field">Nutrition<textarea data-f="nutrition">${esc(e.nutrition)}</textarea></label>
        <button type="submit" style="width:100%">Save recipe</button></form>`;
  }
  views.edit = () => editorHtml();
  function collectEditor() {
    const f = document.getElementById('edit'); if (!f || !S.editor) return;
    const g = k => (f.querySelector(`:scope > [data-f="${k}"], :scope > label > [data-f="${k}"], :scope > .row [data-f="${k}"]`) || {}).value || '';
    const e = S.editor;
    e.name = g('name'); e.servings = g('servings'); e.prep_time = g('prep_time'); e.cook_time = g('cook_time'); e.source = g('source');
    e.notes = g('notes'); e.nutrition = g('nutrition');
    e.subcategories = g('subs').split(',').map(s => s.trim()).filter(Boolean);
    e.untested = f.querySelector(':scope > label > [data-f="untested"]').checked;
    e.categories = [...f.querySelectorAll('[data-cat]:checked')].map(x => x.dataset.cat);
    e.sections = [...f.querySelectorAll('.sec')].map(sec => ({
      id: sec.dataset.id, title: sec.querySelector('[data-f="stitle"]').value,
      ingredients: [...sec.querySelectorAll('.ing-row')].map(row => ({
        id: row.dataset.id, text: row.querySelector('[data-f="itext"]').value, name: row.querySelector('[data-f="iname"]').value,
        required: row.querySelector('[data-f="ireq"]').checked
      })),
      directions: sec.querySelector('[data-f="dirs"]').value.split('\n').map(s => s.trim()).filter(Boolean)
    }));
  }
  async function saveEditor() {
    collectEditor();
    const e = S.editor;
    if (!e.name.trim()) throw new Error('Give the recipe a name.');
    const sections = e.sections.map(s => ({
      id: s.id, title: s.title.trim() || 'Main', directions: s.directions,
      ingredients: s.ingredients.filter(i => i.text.trim()).map(i => ({ id: i.id, text: i.text.trim(), name: norm(i.name) || guessName(i.text), required: !!i.required }))
    }));
    const id = await rpc('rb_save_recipe', { p_token: S.token, p_recipe: Object.assign({}, e, { name: e.name.trim(), sections }) });
    await reloadRecipes();
    S.editorKey = null; S.editor = null;
    toast('Saved!');
    location.hash = '#/recipe/' + id;
  }

  // ---------------------------------------------------------------- render
  function render() {
    if (!S.user) return renderAuth();
    const r = route();
    if (r.name === 'admin' && S.lastRoute !== 'admin') S.admin = null;
    if (r.name === 'edit' && S.editorKey !== r.arg) {
      const rec = r.arg === 'new' ? null : S.recipes.find(x => x.id === r.arg);
      S.editor = rec ? clone(rec) : blankRecipe(); S.editorKey = r.arg;
      ['servings', 'prep_time', 'cook_time', 'source', 'notes', 'nutrition'].forEach(k => { if (S.editor[k] == null) S.editor[k] = ''; });
      if (!isAdmin()) { location.hash = '#/recipes'; return; }
    }
    const keepScroll = S.lastRoute === r.name && S.lastArg === r.arg;
    const y = window.scrollY;
    S.lastRoute = r.name; S.lastArg = r.arg;
    const view = views[r.name] || views.recipes;
    $app.innerHTML = header() + '<main>' + view(r.arg) + '</main>' + nav(r.name);
    if (r.name === 'admin' && S.admin === null && !S.adminLoading) loadAdmin();
    window.scrollTo(0, keepScroll ? y : 0);
  }

  // --------------------------------------------------------------- events
  // Auth forms show errors inside the form instead of a toast
  async function authGuard(fn) { try { await fn(); } catch (e) { S.auth.msg = { t: 'err', m: e.message }; renderAuth(); } }
  document.addEventListener('submit', e => {
    e.preventDefault();
    const id = e.target.id;
    if (id === 'edit') return guard(saveEditor);
    if (id && id.startsWith('f-')) return authGuard(() => onAuthSubmit(id));
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'q') { S.q = t.value; document.getElementById('rlist').innerHTML = recipeCards(); }
    else if (t.id === 'fq') { S.fq = t.value; document.getElementById('fchips').innerHTML = fridgeChips(); }
    else if (t.id === 'ctitle' && S.draft) S.draft.title = t.value;
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset && t.dataset.key) {
      const k = t.dataset.key, on = t.checked;
      on ? S.checks.add(k) : S.checks.delete(k);
      guard(() => rpc('rb_set_check', { p_token: S.token, p_key: k, p_checked: on }));
    } else if (t.dataset && t.dataset.part !== undefined && S.draft) {
      const p = S.draft.parts[Number(t.dataset.part)];
      if (t.dataset.k === 'recipe') {
        p.recipe_id = t.value; const r = S.recipes.find(x => x.id === t.value);
        p.section_id = r && r.sections.length === 1 ? r.sections[0].id : '';
      } else p.section_id = t.value;
      render();
    } else if (t.dataset && t.dataset.cat !== undefined) {
      t.closest('label').classList.toggle('on', t.checked);
    }
  });

  document.addEventListener('click', e => {
    const goEl = e.target.closest('[data-go]');
    const actEl = e.target.closest('[data-act]');
    if (actEl) { e.preventDefault(); return handleAct(actEl); }
    if (goEl) { const to = goEl.dataset.go; if (location.hash === '#/' + to) render(); else location.hash = '#/' + to; }
  });

  function handleAct(el) {
    const d = el.dataset, act = d.act;
    switch (act) {
      case 'auth': S.auth = { mode: d.mode, username: S.auth.username, msg: null }; return renderAuth();
      case 'cat': S.cat = d.v; S.sub = ''; document.getElementById('catchips').innerHTML = catChips(); document.getElementById('rlist').innerHTML = recipeCards(); return;
      case 'sub': S.sub = S.sub === d.v ? '' : d.v; document.getElementById('catchips').innerHTML = catChips(); document.getElementById('rlist').innerHTML = recipeCards(); return;
      case 'fridge': {
        S.fridge.has(d.v) ? S.fridge.delete(d.v) : S.fridge.add(d.v);
        document.getElementById('fchips').innerHTML = fridgeChips(); document.getElementById('fresults').innerHTML = fridgeResults();
        document.getElementById('fcount').textContent = S.fridge.size + ' selected'; return;
      }
      case 'fridge-clear': S.fridge = new Set(); S.fq = ''; return render();
      case 'uncheck': return guard(async () => {
        const prefixes = d.prefixes.split(',').filter(Boolean);
        await Promise.all(prefixes.map(p => rpc('rb_clear_checks', { p_token: S.token, p_prefix: p })));
        [...S.checks].forEach(k => { if (prefixes.some(p => k.startsWith(p))) S.checks.delete(k); });
        render();
      });
      case 'vote': return guard(async () => {
        const c = S.combos.find(x => x.id === d.id);
        await rpc('rb_vote', { p_token: S.token, p_combo_id: d.id, p_vote: c.my_vote === d.v ? null : d.v });
        await reloadCombos(); render();
      });
      case 'combo-new': S.draft = null; location.hash = '#/combo-new'; return;
      case 'combo-from': S.draft = { title: '', parts: [{ recipe_id: d.id, section_id: (S.recipes.find(x => x.id === d.id).sections[0] || {}).id || '' }, { recipe_id: '', section_id: '' }] }; location.hash = '#/combo-new'; return;
      case 'part-add': S.draft.parts.push({ recipe_id: '', section_id: '' }); return render();
      case 'part-rm': S.draft.parts.splice(Number(d.i), 1); return render();
      case 'combo-save': return guard(async () => {
        const dr = S.draft;
        if (dr.title.trim().length < 2) throw new Error('Give your combo a name.');
        if (dr.parts.some(p => !p.recipe_id || !p.section_id)) throw new Error('Choose a recipe and section for every part.');
        await rpc('rb_create_combo', { p_token: S.token, p_title: dr.title.trim(), p_parts: dr.parts });
        S.draft = null; await reloadCombos(); toast('Combo shared!'); location.hash = '#/combos';
      });
      case 'promote': return guard(async () => {
        if (!confirm('Add this combo to the recipe list as a full recipe?')) return;
        const id = await rpc('rb_promote_combo', { p_token: S.token, p_id: d.id });
        await Promise.all([reloadRecipes(), reloadCombos()]); toast('Added as a recipe'); location.hash = '#/recipe/' + id;
      });
      case 'delete-combo': return guard(async () => {
        if (!confirm('Delete this combo?')) return;
        await rpc('rb_delete_combo', { p_token: S.token, p_id: d.id }); await reloadCombos(); render();
      });
      case 'req-admin': return guard(async () => { S.user = await rpc('rb_request_admin', T()); toast('Request sent'); render(); });
      case 'logout': return signOut(false);
      case 'toggle-untested': return guard(async () => {
        const r = clone(S.recipes.find(x => x.id === d.id)); r.untested = !r.untested;
        await rpc('rb_save_recipe', { p_token: S.token, p_recipe: r }); await reloadRecipes(); render();
      });
      case 'delete-recipe': return guard(async () => {
        if (!confirm('Delete this recipe for everyone? This cannot be undone.')) return;
        await rpc('rb_delete_recipe', { p_token: S.token, p_id: d.id }); await reloadRecipes(); toast('Deleted'); location.hash = '#/recipes';
      });
      case 'adm-yes': case 'adm-no': return guard(async () => { await rpc('rb_admin_resolve_admin', { p_token: S.token, p_user_id: d.id, p_approve: act === 'adm-yes' }); await loadAdmin(); });
      case 'reset-yes': case 'reset-no': return guard(async () => { await rpc('rb_admin_resolve_reset', { p_token: S.token, p_user_id: d.id, p_approve: act === 'reset-yes' }); await loadAdmin(); });
      case 'role': return guard(async () => { await rpc('rb_admin_set_role', { p_token: S.token, p_user_id: d.id, p_role: d.role }); await loadAdmin(); });
      // editor structure changes: save what was typed first, then change, then redraw
      case 'ing-add': collectEditor(); S.editor.sections[Number(d.s)].ingredients.push({ id: 'i' + uid(), text: '', name: '', required: false }); return render();
      case 'ing-rm': collectEditor(); S.editor.sections[Number(d.s)].ingredients.splice(Number(d.i), 1); return render();
      case 'sec-add': collectEditor(); S.editor.sections.push({ id: 's' + uid(), title: '', ingredients: [{ id: 'i' + uid(), text: '', name: '', required: false }], directions: [] }); return render();
      case 'sec-rm': collectEditor(); if (confirm('Remove this section?')) { S.editor.sections.splice(Number(d.s), 1); render(); } return;
      case 'edit-cancel': S.editorKey = null; S.editor = null; location.hash = '#/recipes'; return;
    }
  }

  window.addEventListener('hashchange', render);

  // ------------------------------------------------------------------ start
  async function init() {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (!S.token) return render();
    try {
      S.user = await rpc('rb_me', T());
      lsSet('rb_user', JSON.stringify(S.user));
      await loadAll();
    } catch (e) {
      if (e.network && lsGet('rb_user') && lsGet('rb_recipes')) {
        S.user = JSON.parse(lsGet('rb_user')); S.recipes = JSON.parse(lsGet('rb_recipes')); S.offline = true;
      } else { S.token = null; S.user = null; lsSet('rb_token', null); }
    }
    render();
  }

  init();
})();
