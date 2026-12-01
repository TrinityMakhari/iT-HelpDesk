// Knowledge base (self-help articles).
import { api, get, post, put, del, qs } from '../api.js';
import { $, $$, esc, icon, fmtDate, markdown, toast, emptyState, debounce, formData, busy, confirmBox } from '../ui.js';

// The first built-in picture of an article, used as its card picture.
const firstPicture = (body) => { const m = String(body || '').match(/!\[[^\]]*\]\((kb\/[\w.-]+\.(?:png|jpe?g|webp|svg))\)/); return m ? m[1] : ''; };

/** Pictures uploaded in the editor are stored with the article data; load them into the page. */
export async function loadPictures(root) {
  for (const img of root.querySelectorAll('img[data-kbimg]')) {
    try { img.src = (await get('/api/kb/images/' + img.dataset.kbimg)).src; } catch { img.alt = 'Picture not available'; }
  }
}

export async function renderList(view, ctx) {
  const q = ctx.query;
  const list = await get('/api/kb' + qs({ q: q.q, categoryId: q.categoryId }));
  view.innerHTML = `
    <div class="page-head"><div><h1>Help articles</h1><p>Step-by-step guides to fix common problems yourself, often faster than waiting for a technician.</p></div>
      ${ctx.isIT ? `<a class="btn primary" href="#/kb/new">${icon('plus')}New article</a>` : ''}</div>
    <div class="card card-pad mb">
      <div class="input-icon">${icon('search')}<input class="input" id="kbq" value="${esc(q.q || '')}" placeholder="Search e.g. printer, password, Wi-Fi, Outlook…"></div>
      <div class="chips mt">${[{ id: '', name: 'All' }, ...ctx.meta.categories].map((c) => `<button class="chip ${String(q.categoryId || '') === String(c.id) ? 'active' : ''}" data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div>
    </div>
    ${list.length ? `<div class="grid g3">${list.map((a) => `
      <a class="card kb-card" href="#/kb/${a.id}">
        ${firstPicture(a.body) ? `<img class="kb-thumb" src="${esc(firstPicture(a.body))}" alt="" loading="lazy">` : ''}
        <div class="row between"><span class="tag">${esc(a.category || 'General')}</span>${a.published ? '' : '<span class="tag">Draft</span>'}</div>
        <h3>${esc(a.title)}</h3><p class="muted">${esc(a.summary || '')}</p>
        <span class="subtle row gap-sm">${icon('eye', 'sm')}${a.views} views · ${icon('thumb', 'sm')}${a.helpfulVotes}</span>
      </a>`).join('')}</div>`
      : `<div class="card">${emptyState('book', 'No articles found', 'Try other words, or report the problem and a technician will help.', '<a class="btn primary" href="#/tickets/new">Report a problem</a>')}</div>`}`;

  const go = (changes) => ctx.navigate('#/kb' + qs({ ...q, ...changes }));
  $('#kbq', view).addEventListener('input', debounce((e) => go({ q: e.target.value.trim() }), 500));
  $$('[data-cat]', view).forEach((b) => b.addEventListener('click', () => go({ categoryId: b.dataset.cat })));
  if (q.q) { const i = $('#kbq', view); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

export async function renderArticle(view, ctx) {
  const a = await get('/api/kb/' + ctx.params.id);
  view.innerHTML = `
    <a class="back" href="#/kb">${icon('left', 'sm')}All help articles</a>
    <div class="grid split">
      <article class="card card-pad">
        <span class="tag">${esc(a.category || 'General')}</span>
        <h1 class="mt-sm">${esc(a.title)}</h1>
        <p class="subtle">Updated ${esc(fmtDate(a.updatedAt))}${a.author ? ' · by ' + esc(a.author) : ''} · ${a.views} views</p>
        ${a.summary ? `<p class="muted">${esc(a.summary)}</p>` : ''}
        <div class="article mt" id="article-body">${markdown(a.body)}</div>
      </article>
      <aside class="stack">
        <div class="card card-pad"><h3>Did this help?</h3><p class="muted">Let us know so we can improve our guides.</p>
          <div class="row"><button class="btn success sm" id="yes">${icon('thumb', 'sm')}Yes, fixed it</button><a class="btn sm" href="#/tickets/new">Still need help</a></div></div>
        ${ctx.isIT ? `<div class="card card-pad"><h3 class="mb">Manage</h3><div class="row wrap"><a class="btn sm" href="#/kb/${a.id}/edit">${icon('edit', 'sm')}Edit</a>
          ${ctx.isMgr ? `<button class="btn ghost sm" id="del">${icon('trash', 'sm')}Delete</button>` : ''}</div>
          ${a.tags ? `<p class="subtle mt">Keywords: ${esc(a.tags)}</p>` : ''}</div>` : ''}
      </aside>
    </div>`;
  loadPictures($('#article-body', view));
  $('#yes', view).addEventListener('click', async (e) => {
    await post(`/api/kb/${a.id}/helpful`);
    e.target.closest('.card').innerHTML = `<h3>${icon('checkCircle')} Great!</h3><p class="muted">Thanks for the feedback.</p>`;
  });
  $('#del', view)?.addEventListener('click', async () => {
    if (!(await confirmBox('Delete article?', 'This article will be removed for everyone.', { danger: true, okText: 'Delete' }))) return;
    await del('/api/kb/' + a.id);
    toast('Article deleted');
    ctx.navigate('#/kb');
  });
}

export async function renderEdit(view, ctx) {
  const id = ctx.params.id;
  const a = id ? await get('/api/kb/' + id) : { title: '', summary: '', body: '', tags: '', categoryId: '', published: true };
  view.innerHTML = `
    <a class="back" href="${id ? '#/kb/' + id : '#/kb'}">${icon('left', 'sm')}Back</a>
    <div class="page-head"><h1>${id ? 'Edit article' : 'New help article'}</h1></div>
    <form class="card card-pad" id="f" novalidate>
      <div class="form-error hidden" id="err"></div>
      <div class="grid g2">
        <div class="field"><label>Title <span class="req">*</span></label><input class="input" name="title" maxlength="150" value="${esc(a.title)}"></div>
        <div class="field"><label>Category</label><select class="input" name="categoryId"><option value="">General</option>${ctx.meta.categories.map((c) => `<option value="${c.id}" ${a.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Short summary</label><input class="input" name="summary" maxlength="300" value="${esc(a.summary || '')}"></div>
      <div class="field"><label>Article text <span class="req">*</span></label>
        <textarea class="input mono" name="body" rows="16" maxlength="20000">${esc(a.body)}</textarea>
        <div class="row between mt-sm wrap"><div class="hint">Formatting: <span class="mono">## Heading</span>, <span class="mono">1. numbered</span>, <span class="mono">- bullet</span>, <span class="mono">**bold**</span>, picture: <span class="mono">![caption](img:…)</span></div>
          <label class="btn sm">${icon('image', 'sm')}Insert picture<input type="file" id="pic" accept="image/png,image/jpeg" hidden></label></div>
        <div class="hint">Use your own screenshots or photos of the Department's equipment. Pictures are made smaller automatically.</div></div>
      <div class="field"><label>Search keywords</label><input class="input" name="tags" maxlength="255" value="${esc(a.tags || '')}" placeholder="comma separated, e.g. printer, print, toner">
        <div class="hint">These help the system suggest this article when employees type a new ticket.</div></div>
      <label class="check"><input type="checkbox" name="published" ${a.published ? 'checked' : ''}> Published (visible to employees)</label>
      <div class="row between mt"><a class="btn ghost" href="${id ? '#/kb/' + id : '#/kb'}">Cancel</a><button class="btn primary" id="save">${icon('check')}Save article</button></div>
    </form>`;
  $('#pic', view).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const blob = await shrink(file);
      const fd = new FormData();
      fd.append('file', blob, 'picture.jpg');
      const r = await api('/api/kb/images', { method: 'POST', form: fd });
      const ta = $('textarea[name=body]', view);
      const at = ta.selectionStart || ta.value.length;
      const line = `\n![Describe what the picture shows](${r.ref})\n`;
      ta.value = ta.value.slice(0, at) + line + ta.value.slice(at);
      ta.focus();
      ta.setSelectionRange(at + 3, at + 3 + 'Describe what the picture shows'.length);
      toast('Picture added, type a short caption for it');
    } catch (ex) { toast(ex.message, 'error'); }
  });
  $('#f', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    const body = { ...d, categoryId: d.categoryId ? +d.categoryId : null };
    const btn = $('#save', view);
    busy(btn, true);
    try {
      const saved = id ? await put('/api/kb/' + id, body) : await post('/api/kb', body);
      toast('Article saved');
      ctx.navigate('#/kb/' + saved.id);
    } catch (ex) {
      $('#err', view).innerHTML = `${icon('alert', 'sm')}<span>${esc(ex.message)}</span>`;
      $('#err', view).classList.remove('hidden');
      busy(btn, false);
    }
  });
}

/** Make a photo or screenshot at most 1200 pixels wide and save it as a JPG, so articles load quickly. */
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1200 / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the picture.'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => reject(new Error('Could not read the picture. Use a PNG or JPG file.'));
    img.src = URL.createObjectURL(file);
  });
}
