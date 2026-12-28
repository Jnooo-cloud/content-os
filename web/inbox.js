/* Inbox: direct messages and comments. Loaded next to app.js and uses its helpers. */
const IPF = { ...PF, facebook: 'Facebook' };
const M = { rows: { dms: null, comments: null }, failed: {}, kind: 'dms', pf: 'all', only: store.get('inboxNew', true), q: '', open: null, keep: null, drafts: {}, shown: 60 };
const newCount = () => { const all = [...(M.rows.dms || []), ...(M.rows.comments || [])]; return M.rows.dms || M.rows.comments ? all.filter(r => r.new).length : ''; };
const ago = t => { const m = (Date.now() - Date.parse(t)) / 6e4; return m < 1 ? 'now' : m < 60 ? `${Math.floor(m)} min` : m < 1440 ? `${Math.floor(m / 60)} h` : m < 10080 ? `${Math.floor(m / 1440)} d` : day(t); };
const stampOf = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const left = t => { const m = (Date.parse(t) - Date.now()) / 6e4; return m < 60 ? `${Math.max(1, Math.floor(m))} minutes` : m < 2880 ? `${Math.floor(m / 60)} hours` : `${Math.floor(m / 1440)} days`; };
const write = (path, body) => fetch('/api/inbox/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Content-OS': '1' }, body: JSON.stringify(body) }).then(async r => { if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'That did not work.'); }, () => { throw Error('Content OS did not answer. Check in the app whether this went out before you send it again.'); });
let redraw = null;

function badgeNav() { const n = $('nav a[href="#/inbox"] .n'); if (n) n.textContent = newCount(); }
async function loadInbox(fresh) {
  await Promise.all(['dms', 'comments'].map(async k => {
    try { const r = await fetch(`/api/inbox/${k}${fresh ? '?fresh=1' : ''}`); if (!r.ok) throw 0; M.rows[k] = await r.json(); M.failed[k] = false; } catch { M.failed[k] = true; }
    badgeNav(); if ($('.inbox')) redraw?.();
  }));
}
async function setDone(rows, done) {
  try { await write('done', { ids: rows.map(r => r.id), done }); for (const r of rows) r.new = !done && r.open; } catch (e) { alert(e.message); }
  badgeNav(); redraw?.();
}

function inbox() {
  const list = h('div', { class: 'glass ilist' }), pane = h('div', { class: 'glass ipane' }), bar = h('div', { class: 'filters' }), sub = h('p', { class: 'sub' }), wrap = h('div', { class: 'inbox' }, list, pane);
  const rows = () => (M.rows[M.kind] || []).filter(r => (M.pf === 'all' || r.platform === M.pf) && (!M.only || r.new || r.id === M.keep) && (!M.q || `${r.name} ${r.user || ''} ${r.text} ${r.title || ''}`.toLowerCase().includes(M.q.toLowerCase())));
  const pick = r => { M.open = r.id; M.keep = r.id; wrap.classList.add('reading'); draw(); thread(r); };
  const search = h('input', { class: 'field right', type: 'search', placeholder: 'Search', 'aria-label': 'Search the inbox', value: M.q, oninput: e => { M.q = e.target.value; M.shown = 60; markBtn(); draw(); } });
  const mark = h('button', { type: 'button', class: 'field chip' }), todo = () => rows().filter(r => r.new);
  const markBtn = () => { const n = todo().length; mark.hidden = !n; mark.textContent = `Mark ${n} as done`; };
  mark.onclick = () => { const now = todo(); if (now.length && confirm(`Mark ${now.length} as done? This is only noted in Content OS, nobody is notified.`)) setDone(now, true); };
  let seen = null;
  function filters() {
    const set = (k, v) => { M[k] = v; M.shown = 60; if (k === 'kind') { M.pf = 'all'; M.open = M.keep = null; wrap.classList.remove('reading'); empty(); } if (k === 'only') { store.set('inboxNew', v); M.keep = M.open; } filters(); draw(); };
    const pfs = [...new Set((M.rows[M.kind] || []).map(r => r.platform))], n = k => (M.rows[k] || []).filter(r => r.new).length;
    bar.replaceChildren(...[pills([['dms', `Messages ${n('dms') || ''}`], ['comments', `Comments ${n('comments') || ''}`]], M.kind, v => set('kind', v), 'Kind'), pills([[true, 'New'], [false, 'All']], M.only, v => set('only', v), 'Show'),
      pfs.length > 1 && pills([['all', 'All platforms'], ...pfs.map(p => [p, IPF[p] || p])], M.pf, v => set('pf', v), 'Platform'),
      mark, search].filter(Boolean)); markBtn();
  }
  function draw() {
    const all = M.rows[M.kind], shown = rows(), focus = document.activeElement?.dataset?.id, top = list.scrollTop;
    sub.textContent = M.kind === 'dms' ? 'Instagram and Facebook messages. TikTok and LinkedIn do not share theirs' : 'Comments on your posts from the last 60 days';
    list.replaceChildren(...(!all ? [h('p', { class: 'empty' }, M.failed[M.kind] ? 'Could not load this from Zernio. Press the sync button to try again.' : 'Loading…')] : [M.failed[M.kind] && h('p', { class: 'small pad' }, 'The last update failed. These may be out of date.'), !shown.length && h('p', { class: 'empty' }, M.only && !M.q ? 'Nothing new.' : 'Nothing matches.'),
      ...shown.slice(0, M.shown).map(r => h('button', { type: 'button', class: 'irow', 'data-id': r.id, 'aria-current': r.id === M.open && 'true', onclick: () => pick(r) },
        h('span', { class: 'ava' }, (r.name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase(), h('i', { class: 'key', style: { '--c': color(r.platform) }, title: IPF[r.platform] })),
        h('span', { class: 'itx' }, h('span', { class: 'inm' }, h('b', {}, r.name), h('span', {}, ago(r.time))), h('span', { class: 'isn' }, r.text || 'Shared something')), r.new && h('i', { class: 'dot', title: 'New' }))),
      shown.length > M.shown && h('button', { type: 'button', class: 'field more', onclick: () => { M.shown += 60; draw(); } }, `Show ${Math.min(60, shown.length - M.shown)} more`)].filter(Boolean)));
    list.scrollTop = top;
    if (focus) [...list.querySelectorAll('.irow')].find(b => b.dataset.id === focus)?.focus({ preventScroll: true });
  }
  const empty = () => pane.replaceChildren(h('p', { class: 'empty' }, 'Pick a conversation on the left.'));
  const bubble = (m, who) => h('div', { class: `bub ${m.me ? 'me' : ''}` }, who && h('span', { class: 'small' }, who), m.story && h('span', { class: 'small' }, m.story === 'mention' ? 'Mentioned you in a story' : 'Replied to your story'),
    m.deleted ? h('em', {}, 'Message was deleted') : [m.text && h('p', {}, m.text), (m.files || []).map(f => h('p', {}, f.text, f.url ? h('a', { href: f.url, target: '_blank', rel: 'noreferrer' }, fileName(f.type)) : !f.text && fileName(f.type)))], h('time', {}, stampOf(m.time) + (m.failed ? ' · not delivered' : '')));
  const fileName = t => ({ ig_reel: 'Shared reel', reel: 'Shared reel', ig_post: 'Shared post', post: 'Shared post', ig_story: 'Shared story', story_mention: 'Story', image: 'Photo', video: 'Video', audio: 'Voice message', template: 'Automatic message' })[t] || 'Attachment';

  async function thread(r) {
    seen = r.time;
    const kind = M.kind, dm = kind === 'dms', log = h('div', { class: 'ilog', tabindex: '0', 'aria-label': 'Conversation' }, h('p', { class: 'empty' }, 'Loading…')), foot = h('div', { class: 'ifoot' });
    const doneBtn = h('button', { type: 'button', class: 'field' }), label = () => { doneBtn.textContent = r.new ? 'Mark as done' : 'Mark as new'; doneBtn.hidden = !r.new && !r.open; };
    doneBtn.onclick = async () => { const now = M.rows[kind].find(q => q.id === r.id) || r; await setDone([now], now.new); r.new = now.new; label(); filters(); }; label();
    pane.replaceChildren(h('div', { class: 'ihead' }, h('button', { type: 'button', class: 'icon backbtn', 'aria-label': 'Back to the list', onclick: () => { wrap.classList.remove('reading'); M.open = null; draw(); } }, icon('M15 5l-7 7 7 7')),
      h('div', { class: 'iwho' }, h('h2', {}, r.name), h('p', { class: 'small' }, [r.user && '@' + r.user, `${IPF[r.platform]} as ${r.as}`, r.followers != null && `${num(r.followers)} followers`, r.follows && 'follows you'].filter(Boolean).join(' · '))),
      doneBtn, r.url && h('a', { class: 'field', href: r.url, target: '_blank', rel: 'noreferrer' }, `Open in ${IPF[r.platform]}`)), log, foot);
    const still = () => M.open === r.id && M.kind === kind;
    const show = (kids, box) => { log.replaceChildren(...kids); foot.replaceChildren(box); log.scrollTop = log.scrollHeight; };
    if (!dm) return show([h('p', { class: 'small pad' }, `On: ${r.title}`), ...r.talk.map(m => bubble(m, m.me ? null : m.name))], r.canReply ? composer(r, kind, 'Your reply is public.', () => refresh(r)) : h('p', { class: 'small' }, 'This comment does not allow replies here.'));
    try {
      const t = await fetch('/api/inbox/messages?id=' + encodeURIComponent(r.id)).then(q => q.ok ? q.json() : Promise.reject()); if (!still()) return;
      const now = Date.now(), can = t.until && now < Date.parse(t.until), free = can && now < Date.parse(t.free);
      show([t.more && h('p', { class: 'small pad' }, 'Older messages are in the app.'), ...t.messages.map(m => bubble(m))].filter(Boolean),
        can ? composer(r, kind, free ? `You can reply freely for another ${left(t.free)}.` : `A personal reply is allowed for another ${left(t.until)}.`, () => refresh(r))
          : h('p', { class: 'small' }, t.until ? `Their last message is more than 7 days old, so ${IPF[r.platform]} only allows a reply in its own app.` : `They have not written to you, so ${IPF[r.platform]} only allows messages in its own app.`));
    } catch { if (still()) log.replaceChildren(h('p', { class: 'empty' }, 'Could not load this conversation.')); }
  }
  async function refresh(r) { const kind = M.kind; await loadInbox(); const now = M.rows[kind]?.find(q => q.id === r.id); if (M.open === r.id && now) thread(now); }
  function composer(r, kind, hint, sent) {
    const d = M.drafts[r.id] ||= { text: '', once: null }, max = kind === 'dms' ? 1000 : 2000, note = h('p', { class: 'small', role: 'status' }, hint);
    const box = h('textarea', { rows: 3, maxlength: max, placeholder: `Reply to ${r.name}`, 'aria-label': `Reply to ${r.name}` }), btn = h('button', { type: 'button', class: 'btn' }, 'Send');
    box.value = d.text; btn.disabled = !d.text.trim() || d.busy;
    box.oninput = () => { d.text = box.value; d.once = null; btn.disabled = !box.value.trim() || d.busy; };
    btn.onclick = async () => {
      if (d.busy || !d.text.trim()) return;
      d.busy = true; d.once ||= [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); btn.disabled = box.disabled = true; btn.textContent = 'Sending…';
      try { await write('send', { kind, id: r.id, text: d.text, once: d.once }); delete M.drafts[r.id]; note.textContent = 'Sent.'; r.new = false; badgeNav(); await sent(); }
      catch (e) { note.textContent = e.message; note.classList.add('bad'); btn.disabled = box.disabled = false; }
      d.busy = false; btn.textContent = 'Send';
    };
    return h('div', { class: 'compose' }, box, h('div', {}, note, btn));
  }
  redraw = () => { if (!bar.contains(document.activeElement) || document.activeElement !== search) filters(); else markBtn(); draw();
    // Something new in the open conversation: load it, but never while a reply is being written.
    const now = (M.rows[M.kind] || []).find(r => r.id === M.open); if (now && now.time > seen && !M.drafts[now.id]?.text && !M.drafts[now.id]?.busy) thread(now); };
  filters(); draw(); empty(); M.open = M.keep = null;
  return [head('Inbox', sub), bar, wrap];
}
setInterval(() => { if (!document.hidden && D) loadInbox(); }, 2 * 60e3);
