  // ═══════════════════════════════════════════════════════════════════════
  // 15b · LABS — ten advanced capabilities (v1.4.0)
  //   1 export · 2 prompt library · 3 bookmarks · 4 live stats · 5 answer diff
  //   6 perf meter · 7 voice typing · 8 prompt variables · 9 highlights+notes
  //   10 reading focus
  // ═══════════════════════════════════════════════════════════════════════

  // ── tiny UI kit (the boot sheet has its own; this one is self-contained) ──
  const lab = {
    row(title, desc) {
      const r = elx('div', 'au-row');
      r.innerHTML = `<div class="au-row-t"><b></b>${desc ? '<small></small>' : ''}</div>`;
      r.querySelector('b').textContent = title;
      if (desc) r.querySelector('small').textContent = desc;
      return r;
    },
    btn(label, ic, variant, run) {
      const b = elx('button', 'au-act');
      if (variant) b.dataset[variant] = '1';
      b.innerHTML = `${icon(ic, 13)} <span></span>`;
      b.querySelector('span').textContent = label;
      b.addEventListener('click', run);
      return b;
    },
    actionRow(title, desc, buttons) {
      const r = lab.row(title, desc);
      r.style.flexDirection = 'column';
      r.style.alignItems = 'stretch';
      r.style.gap = '8px';
      const wrap = elx('div');
      wrap.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
      buttons.forEach(([l, i, v, fn]) => wrap.appendChild(lab.btn(l, i, v, fn)));
      r.appendChild(wrap);
      return r;
    },
    select(options, value, onChange) {
      const s = elx('select', 'au-select');
      options.forEach(([v, label]) => {
        const o = elx('option');
        o.value = v; o.textContent = label;
        s.appendChild(o);
      });
      s.value = value;
      s.addEventListener('change', () => onChange(s.value));
      return s;
    },
    chip(text) { const c = elx('span', 'au-tag'); c.textContent = text; return c; },
  };

  // ── shared: conversation model ───────────────────────────────────────────
  const AU_CHIP_TEXT = new Set(['کپی', 'کد کپی شد', 'کپی شد', 'Copy', 'Copied', 'Copy code']);
  let convoCache = { at: 0, url: '', list: [] };

  function cleanText(node) {
    // read the rendered text without cloning the subtree
    let t = '';
    try { t = node.innerText || node.textContent || ''; } catch (_) { t = node.textContent || ''; }
    return t.split('\n')
      .filter((ln) => !AU_CHIP_TEXT.has(ln.trim()))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /** Full conversation (cached 900ms; menus and sheets ask constantly). */
  function convoMessages() {
    const t = Date.now();
    if (t - convoCache.at < 1500 && convoCache.url === location.href) return convoCache.list;
    const out = [];
    try {
      for (const it of outlineMod.actions.collect()) {
        const text = cleanText(it.node);
        if (!text) continue;
        out.push({ role: it.role, text, node: it.node });
      }
    } catch (e) { pushErr(e.message, 'convo'); }
    const seen = new Set();
    const list = out.filter((m) => {
      const k = m.role + '|' + m.text.slice(0, 120);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    convoCache = { at: t, url: location.href, list };
    return list;
  }

  function convoTitle() {
    const t = (document.title || '').replace(/ [-–|]\s*Arena.*$/i, '').trim();
    return t || 'Arena conversation';
  }

  function stamp() {
    const d = new Date(), p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  }

  function saveFile(name, text, mime = 'text/plain') {
    try {
      const blob = new Blob([text], { type: mime + ';charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = elx('a');
      a.href = url; a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
      return true;
    } catch (e) { pushErr(e.message, 'download'); return false; }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      try {
        const ta = elx('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (_) { return false; }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 1 · EXPORT — Markdown / JSON / HTML / text
  // ═══════════════════════════════════════════════════════════════════════
  const exportMod = defineModule('export', (() => {
    function toMarkdown() {
      const msgs = convoMessages();
      const head = `# ${convoTitle()}\n\n> Exported from arena.ai · ${new Date().toLocaleString()} · Arena Ultimate v${VERSION}\n\n---\n\n`;
      return head + msgs.map((m) => `### ${m.role === 'user' ? '🧑 You' : '🤖 Assistant'}\n\n${m.text}\n`).join('\n');
    }
    function toJson() {
      return JSON.stringify({
        title: convoTitle(),
        url: location.href,
        exportedAt: new Date().toISOString(),
        version: VERSION,
        messages: convoMessages().map((m) => ({ role: m.role, text: m.text })),
      }, null, 2);
    }
    function toHtml() {
      const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      const rows = convoMessages().map((m) => `
        <article class="msg ${m.role}">
          <h3>${m.role === 'user' ? 'You' : 'Assistant'}</h3>
          <pre>${esc(m.text)}</pre>
        </article>`).join('');
      return `<!doctype html><html dir="auto"><meta charset="utf-8"><title>${esc(convoTitle())}</title>
<style>
 body{font:15px/1.7 system-ui,sans-serif;max-width:880px;margin:36px auto;padding:0 18px;background:#0f1115;color:#e8e5df}
 h1{font-size:20px} h3{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#c8a24a}
 .msg{margin:0 0 18px;padding:14px 16px;border-radius:12px;background:#151a22;border:1px solid #232a36}
 .msg.user{background:#1b2230;border-color:#2b3648}
 pre{white-space:pre-wrap;word-break:break-word;margin:0;font:13.5px/1.65 ui-monospace,monospace}
 footer{margin-top:28px;color:#6b7280;font-size:12px;text-align:center}
</style>
<h1>${esc(convoTitle())}</h1>${rows}
<footer>Exported ${new Date().toLocaleString()} · Arena Ultimate v${VERSION}</footer></html>`;
    }
    function toText() {
      return convoMessages().map((m) => `${m.role === 'user' ? 'YOU' : 'AI'}:\n${m.text}\n`).join('\n');
    }
    const FORMATS = {
      markdown: { label: 'Markdown (.md)', make: toMarkdown, ext: 'md', mime: 'text/markdown' },
      json: { label: 'JSON (.json)', make: toJson, ext: 'json', mime: 'application/json' },
      html: { label: 'HTML (.html)', make: toHtml, ext: 'html', mime: 'text/html' },
      text: { label: 'Plain text (.txt)', make: toText, ext: 'txt', mime: 'text/plain' },
    };
    const fmt = () => (FORMATS[settings.exportFormat] ? settings.exportFormat : 'markdown');

    async function copy() {
      const f = FORMATS[fmt()];
      const ok = await copyText(f.make());
      toast(ok ? 'مکالمه کپی شد' : 'کپی نشد', ok ? 'success' : 'error');
    }
    function download() {
      const f = FORMATS[fmt()];
      const name = `${convoTitle().replace(/[^\w\u0600-\u06FF-]+/g, '-').slice(0, 60)}-${stamp()}.${f.ext}`;
      const ok = saveFile(name, f.make(), f.mime);
      toast(ok ? 'فایل ساخته شد' : 'دانلود نشد', ok ? 'success' : 'error');
    }
    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: {
        copy, download,
        copyMarkdown: async () => { const ok = await copyText(toMarkdown()); toast(ok ? 'مکالمه کپی شد' : 'کپی نشد', ok ? 'success' : 'error'); },
        formats: FORMATS,
      },
      status: () => String(convoMessages().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 2 · PROMPT LIBRARY — named reusable snippets
  // ═══════════════════════════════════════════════════════════════════════
  const libraryMod = defineModule('library', (() => {
    const KEY = 'library_v1';
    let items = null;

    function load() {
      if (items) return items;
      const raw = store.get(KEY, null);
      items = Array.isArray(raw) ? raw.filter((x) => x && x.text) : [
        { id: 'sum', title: 'خلاصه‌سازی دقیق', text: 'پاسخ را خلاصه کن و فقط نکات کلیدی را در ۵ بولت بیاور.', tags: ['خلاصه'] },
        { id: 'fa', title: 'ترجمه به فارسی', text: 'پاسخ را به فارسی روان و دقیق ترجمه کن. اصطلاحات فنی را انگلیسی نگه دار.', tags: ['ترجمه'] },
        { id: 'code', title: 'بازبینی کد', text: 'این کد را بازبینی کن: باگ‌ها، مسائل امنیتی و بهبودهای کارایی را فهرست کن و نسخهٔ اصلاح‌شده را بده.', tags: ['کد'] },
        { id: 'eli5', title: 'ساده‌سازی (ELI5)', text: 'همین مطلب را خیلی ساده و با مثال توضیح بده، انگار به یک نوجوان توضیح می‌دهی.', tags: ['آموزش'] },
        { id: 'table', title: 'جدول‌بندی', text: 'همهٔ اطلاعات بالا را در یک جدول Markdown منظم با ستون‌های منطقی ارائه بده.', tags: ['ساختار'] },
      ];
      return items;
    }
    function save() { store.set(KEY, items); bus.emit('library:change'); }
    const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

    return {
      init() { load(); },
      onSettle() {}, onSettings() {},
      actions: {
        all: () => load(),
        add({ title, text, tags = [] }) {
          const it = { id: uid(), title: (title || '').trim() || 'بدون عنوان', text: String(text || '').trim(), tags };
          if (!it.text) return null;
          load().unshift(it); save(); toast('پرامپت ذخیره شد', 'success', 1600); return it;
        },
        update(id, patch) {
          const it = load().find((x) => x.id === id);
          if (!it) return false;
          Object.assign(it, patch); save(); return true;
        },
        remove(id) { items = load().filter((x) => x.id !== id); save(); },
        duplicate(id) {
          const it = load().find((x) => x.id === id);
          if (!it) return null;
          const copy = { ...it, id: uid(), title: it.title + ' (کپی)' };
          load().unshift(copy); save(); return copy;
        },
        insert(id) {
          const it = load().find((x) => x.id === id);
          if (!it) return;
          promptMod.actions.insert({ text: it.text });
        },
        exportJson() { return JSON.stringify(load(), null, 2); },
        importJson(raw) {
          try {
            const arr = JSON.parse(raw);
            if (!Array.isArray(arr)) return false;
            const clean = arr.filter((x) => x && x.text).map((x) => ({
              id: uid(), title: String(x.title || 'Imported').slice(0, 80), text: String(x.text).slice(0, 8000),
              tags: Array.isArray(x.tags) ? x.tags.slice(0, 6).map(String) : [],
            }));
            items = [...clean, ...load()];
            save();
            toast(`${clean.length} پرامپت اضافه شد`, 'success');
            return clean.length;
          } catch (_) { toast('JSON نامعتبر', 'error'); return false; }
        },
        search(q) {
          const t = String(q || '').trim().toLowerCase();
          if (!t) return load();
          return load().filter((x) => (x.title + ' ' + x.text + ' ' + (x.tags || []).join(' ')).toLowerCase().includes(t));
        },
      },
      status: () => String(load().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 3 · BOOKMARKS — mark a spot in the conversation, jump back later
  // ═══════════════════════════════════════════════════════════════════════
  const bookmarkMod = defineModule('bookmarks', (() => {
    const KEY = 'bookmarks_v1';
    let store_ = null;
    const convKey = () => (location.pathname || '/') + '|' + (convoTitle() || '').slice(0, 60);

    function load() {
      if (!store_) store_ = store.get(KEY, {}) || {};
      return store_;
    }
    const list = () => load()[convKey()] || [];

    function messageAtViewport() {
      // the message whose middle is closest to the viewport centre
      const msgs = convoMessages();
      if (!msgs.length) return null;
      const mid = (innerHeight || 800) / 2;
      let best = null, bestD = Infinity;
      for (const m of msgs) {
        const r = m.node.getBoundingClientRect();
        if (!r.height) continue;                 // unmeasurable (pre-paint / jsdom)
        const d = Math.abs((r.top + r.bottom) / 2 - mid);
        if (d < bestD) { bestD = d; best = m; }
      }
      // nothing measurable → the newest message is the sensible target
      return best || msgs[msgs.length - 1] || null;
    }

    function add() {
      const m = messageAtViewport();
      if (!m) { toast('پیامی برای نشان‌گذاری نیست', 'warn'); return; }
      const arr = list();
      const entry = {
        id: 'b' + Date.now().toString(36),
        role: m.role,
        text: m.text.slice(0, 220),
        hash: m.text.slice(0, 80),
        ts: Date.now(),
      };
      arr.unshift(entry);
      const db = load();
      db[convKey()] = arr.slice(0, 100);
      store.set(KEY, db);
      bus.emit('bookmarks:change');
      toast('نشانک ذخیره شد', 'success', 1500);
      return entry;
    }
    function jump(entry) {
      const m = convoMessages().find((x) => x.text.slice(0, 80) === entry.hash);
      if (!m) { toast('این پیام در صفحه نیست', 'warn'); return false; }
      try {
        m.node.scrollIntoView({ behavior: 'smooth', block: 'center' });
        m.node.classList.add('au-flash');
        setTimeout(() => m.node.classList.remove('au-flash'), 1400);
        return true;
      } catch (_) { return false; }
    }
    function remove(id) {
      const db = load();
      db[convKey()] = list().filter((x) => x.id !== id);
      store.set(KEY, db);
      bus.emit('bookmarks:change');
    }
    return {
      init() { load(); }, onSettle() {}, onSettings() {},
      actions: { add, jump, remove, list, clear: () => { const db = load(); delete db[convKey()]; store.set(KEY, db); bus.emit('bookmarks:change'); } },
      status: () => String(list().length),
    };
  })());
  hotkey('alt+b', () => bookmarkMod.actions.add());

  // ═══════════════════════════════════════════════════════════════════════
  // 4 · STATS — conversation analytics & token estimate
  // ═══════════════════════════════════════════════════════════════════════
  const statsMod = defineModule('stats', (() => {
    function tokens(text) {
      // cheap multilingual estimate: ASCII ≈ 4 chars/token, Persian ≈ 2.2 chars/token
      const latin = (text.match(/[\x20-\x7E]/g) || []).length;
      const other = text.length - latin;
      return Math.round(latin / 4 + other / 2.2);
    }
    function compute() {
      const msgs = convoMessages();
      const s = {
        messages: msgs.length, user: 0, ai: 0, words: 0, chars: 0, tokens: 0,
        codeBlocks: 0, codeLines: 0, links: 0, lists: 0, readingMinutes: 0,
        persianChars: 0, latinChars: 0, longest: 0, perRole: { user: { words: 0, tokens: 0 }, ai: { words: 0, tokens: 0 } },
      };
      for (const m of msgs) {
        const t = m.text;
        if (m.role === 'user') s.user++; else s.ai++;
        const words = (t.match(/[^\s]+/g) || []).length;
        s.words += words;
        s.chars += t.length;
        const tk = tokens(t);
        s.tokens += tk;
        s.perRole[m.role === 'user' ? 'user' : 'ai'].words += words;
        s.perRole[m.role === 'user' ? 'user' : 'ai'].tokens += tk;
        s.persianChars += (t.match(/[\u0600-\u06FF]/g) || []).length;
        s.latinChars += (t.match(/[A-Za-z]/g) || []).length;
        s.links += (t.match(/https?:\/\//g) || []).length;
        s.lists += (t.match(/^\s*(?:[-*•]|\d+\.)\s/gm) || []).length;
        s.longest = Math.max(s.longest, words);
      }
      const codes = $$('.au-codeblock, ' + SEL.codeBlock);
      s.codeBlocks = codes.length;
      for (const c of codes.slice(0, 400)) {
        const pre = c.querySelector('pre');
        if (pre) s.codeLines += (pre.innerText || '').split('\n').length;
      }
      s.readingMinutes = Math.max(1, Math.round(s.words / 200));
      return s;
    }
    const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    function render(host) {
      const s = compute();
      host.innerHTML = '';
      const grid = elx('div', 'au-stats-grid');
      const cell = (label, value, sub) => {
        const c = elx('div', 'au-stat');
        c.innerHTML = `<b>${value}</b><span>${label}</span>${sub ? `<i>${sub}</i>` : ''}`;
        grid.appendChild(c);
      };
      cell('پیام', fmt(s.messages), `${s.user} شما · ${s.ai} AI`);
      cell('کلمه', fmt(s.words), `~${fmt(s.tokens)} توکن`);
      cell('کاراکتر', fmt(s.chars), `فارسی ${Math.round((s.persianChars / Math.max(1, s.chars)) * 100)}٪`);
      cell('بلاک کد', fmt(s.codeBlocks), `${fmt(s.codeLines)} خط`);
      cell('زمان خواندن', `~${s.readingMinutes}′`, '۲۰۰ کلمه/دقیقه');
      cell('بلندترین پیام', fmt(s.longest), 'کلمه');
      host.appendChild(grid);

      const bar = elx('div', 'au-stat-bar');
      const total = Math.max(1, s.perRole.user.tokens + s.perRole.ai.tokens);
      bar.innerHTML = `<span style="width:${(s.perRole.user.tokens / total) * 100}%"></span>`;
      host.appendChild(bar);
      const legend = elx('div', 'au-stat-legend');
      legend.innerHTML = `<span><i class="u"></i>شما ~${fmt(s.perRole.user.tokens)} توکن</span><span><i class="a"></i>AI ~${fmt(s.perRole.ai.tokens)} توکن</span>`;
      host.appendChild(legend);
      return s;
    }

    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: { compute, render },
      status: () => String(convoMessages().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 5 · ANSWER DIFF — compare the two answers in battle / side-by-side
  // ═══════════════════════════════════════════════════════════════════════
  const diffMod = defineModule('diff', (() => {
    function tokenize(t) {
      return String(t).replace(/\s+/g, ' ').trim().split(' ');
    }
    /** LCS word diff → [{op:'='|'-'|'+', text}] */
    function diffWords(a, b) {
      const A = tokenize(a), B = tokenize(b);
      const n = A.length, m = B.length;
      if (n * m > 400000) return [{ op: '=', text: '(too large to diff)' }];
      const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      const out = [];
      let i = 0, j = 0;
      const push = (op, text) => {
        if (out.length && out[out.length - 1].op === op) out[out.length - 1].text += ' ' + text;
        else out.push({ op, text });
      };
      while (i < n && j < m) {
        if (A[i] === B[j]) { push('=', A[i]); i++; j++; }
        else if (dp[i + 1][j] >= dp[i][j + 1]) { push('-', A[i]); i++; }
        else { push('+', B[j]); j++; }
      }
      while (i < n) push('-', A[i++]);
      while (j < m) push('+', B[j++]);
      return out;
    }

    function answers() {
      const msgs = convoMessages().filter((m) => m.role === 'ai');
      return msgs.slice(-2);
    }

    function render(host) {
      const pair = answers();
      host.innerHTML = '';
      if (pair.length < 2) {
        host.innerHTML = '<p class="au-muted" style="padding:10px 2px;font-size:12.5px">برای مقایسه، به دو پاسخ AI در یک صفحه نیاز است (حالت بتل یا کنارهم).</p>';
        return null;
      }
      const [a, b] = pair;
      const ops = diffWords(a.text, b.text);
      const same = ops.filter((o) => o.op === '=').reduce((n, o) => n + o.text.split(' ').length, 0);
      const plus = ops.filter((o) => o.op === '+').reduce((n, o) => n + o.text.split(' ').length, 0);
      const minus = ops.filter((o) => o.op === '-').reduce((n, o) => n + o.text.split(' ').length, 0);
      const total = Math.max(1, same + plus + minus);

      const head = elx('div', 'au-diff-head');
      head.innerHTML = `
        <div class="au-diff-bar"><span class="s" style="width:${(same / total) * 100}%"></span><span class="d" style="width:${(minus / total) * 100}%"></span><span class="i" style="width:${(plus / total) * 100}%"></span></div>
        <div class="au-diff-legend">
          <span><i class="u"></i>مشترک ${same}</span>
          <span><i class="d"></i>فقط پاسخ اول ${minus}</span>
          <span><i class="i"></i>فقط پاسخ دوم ${plus}</span>
          <b>${Math.round((same / total) * 100)}٪ شباهت</b>
        </div>`;
      host.appendChild(head);

      const outs = elx('div', 'au-diff-cols');
      const colA = elx('div', 'au-diff-col');
      const colB = elx('div', 'au-diff-col');
      colA.innerHTML = '<h4>پاسخ ۱</h4>'; colB.innerHTML = '<h4>پاسخ ۲</h4>';
      for (const o of ops) {
        if (o.op === '=') {
          colA.appendChild(document.createTextNode(o.text + ' '));
          colB.appendChild(document.createTextNode(o.text + ' '));
        } else if (o.op === '-') {
          const s = elx('span', 'au-del'); s.textContent = o.text + ' '; colA.appendChild(s);
        } else {
          const s = elx('span', 'au-ins'); s.textContent = o.text + ' '; colB.appendChild(s);
        }
      }
      outs.append(colA, colB);
      host.appendChild(outs);
      return { same, plus, minus, similarity: Math.round((same / total) * 100) };
    }
    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: { diffWords, render, answers },
      status: () => String(answers().length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 6 · PERF METER — live FPS / DOM / memory pill
  // ═══════════════════════════════════════════════════════════════════════
  const meterMod = defineModule('meter', (() => {
    const st = { el: null, raf: 0, frames: 0, last: 0, fps: 0, longTasks: 0, timer: null, observer: null };
    function build() {
      if (st.el && st.el.isConnected) return st.el;
      const el = elx('div', 'au-meter au-hit');
      el.innerHTML = `<span class="fps">–</span><span class="sep"></span><span class="nodes">–</span><span class="sep"></span><span class="mem">–</span>`;
      el.title = 'FPS · DOM nodes · memory (click to hide)';
      el.addEventListener('click', () => meterMod.actions.off());
      ensureRoot().appendChild(el);
      st.el = el;
      return el;
    }
    function tick(ts) {
      if (!moduleEnabled('meter')) return;
      if (!st.last) st.last = ts;
      st.frames++;
      if (ts - st.last >= 1000) {
        st.fps = Math.round((st.frames * 1000) / (ts - st.last));
        st.frames = 0; st.last = ts;
        paint();
      }
      st.raf = raf(tick);
    }
    function paint() {
      if (!st.el) return;
      const nodes = document.getElementsByTagName('*').length;
      const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
      const f = st.el.querySelector('.fps');
      f.textContent = st.fps + ' fps';
      f.dataset.bad = st.fps < 30 ? '2' : st.fps < 50 ? '1' : '0';
      st.el.querySelector('.nodes').textContent = nodes > 1000 ? (nodes / 1000).toFixed(1) + 'k' : nodes;
      st.el.querySelector('.mem').textContent = mem != null ? mem + 'MB' : '—';
    }
    function start() {
      if (st.raf) return;
      build().style.display = '';
      st.last = 0; st.frames = 0;
      st.raf = raf(tick);
      // long-task counter (Chrome)
      try {
        st.observer = new PerformanceObserver((l) => { st.longTasks += l.getEntries().length; });
        st.observer.observe({ entryTypes: ['longtask'] });
      } catch (_) {}
    }
    function stop() {
      if (st.raf) cancelAnimationFrame(st.raf);
      st.raf = 0;
      try { st.observer?.disconnect(); } catch (_) {}
      st.observer = null;
      if (st.el) st.el.isConnected ? (st.el.style.display = 'none') : st.el.remove();
    }
    return {
      init() { if (moduleEnabled('meter') || settings.meter) start(); },
      onSettle() {}, onSettings() { moduleEnabled('meter') ? start() : stop(); },
      actions: {
        on() { setSetting('meter', true); start(); toast('متر کارایی روشن شد', 'success', 1500); },
        off() { setSetting('meter', false); stop(); toast('متر کارایی خاموش شد', 'warn', 1500); },
        toggle() { moduleEnabled('meter') ? this.off() : this.on(); },
        get fps() { return st.fps; },
        get longTasks() { return st.longTasks; },
      },
      status: () => (moduleEnabled('meter') ? st.fps + 'fps' : 'OFF'),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 7 · VOICE TYPING — Web Speech API into the composer
  // ═══════════════════════════════════════════════════════════════════════
  const voiceMod = defineModule('voice', (() => {
    const st = { rec: null, on: false, interim: '', base: '' };
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    function supported() { return !!SR; }

    function start() {
      if (!SR) { toast('مرورگر از تشخیص گفتار پشتیبانی نمی‌کند', 'error'); return false; }
      if (st.on) return true;
      try {
        const rec = new SR();
        rec.lang = settings.voiceLang || (i18n.lang === 'fa' ? 'fa-IR' : 'en-US');
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (e) => {
          let finalText = '', interim = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            if (r.isFinal) finalText += r[0].transcript;
            else interim += r[0].transcript;
          }
          if (finalText) {
            st.base = (st.base + ' ' + finalText).trim();
            promptMod.actions.insert({ text: finalText.trim() + ' ', silent: true });
            paintChip();
          }
          st.interim = interim;
          paintChip();
        };
        rec.onerror = (e) => {
          if (e.error === 'not-allowed') toast('دسترسی میکروفون رد شد', 'error');
          else if (e.error !== 'no-speech') toast('خطای صدا: ' + e.error, 'warn');
        };
        rec.onend = () => {
          if (st.on) { try { rec.start(); } catch (_) {} }
          else { st.rec = null; paintChip(); }
        };
        rec.start();
        st.rec = rec; st.on = true;
        paintChip();
        toast('گوش می‌دهم… (Alt+V برای توقف)', 'success', 2200);
        return true;
      } catch (e) {
        pushErr(e.message, 'voice.start');
        toast('شروع نشد: ' + e.message, 'error');
        return false;
      }
    }
    function stop() {
      st.on = false;
      try { st.rec?.stop(); } catch (_) {}
      st.rec = null; st.interim = '';
      paintChip();
      toast('ضبط صدا متوقف شد', 'warn', 1500);
    }
    function toggle() { st.on ? stop() : start(); }

    let chip = null;
    function paintChip() {
      if (!st.on) { chip?.remove(); chip = null; return; }
      if (!chip || !chip.isConnected) {
        chip = elx('div', 'au-voice au-hit');
        chip.innerHTML = `<span class="dot"></span><b>در حال شنیدن</b><em></em><button>توقف</button>`;
        chip.querySelector('button').addEventListener('click', stop);
        ensureRoot().appendChild(chip);
      }
      chip.querySelector('em').textContent = st.interim.slice(-40);
    }
    return {
      init() { if (settings.voice) { /* armed but not auto-started */ } },
      onSettle() {}, onSettings() { if (!moduleEnabled('voice') && st.on) stop(); },
      actions: { start, stop, toggle, supported, get on() { return st.on; } },
      status: () => (st.on ? 'REC' : supported() ? 'IDLE' : 'N/A'),
      dot: () => (st.on ? 'busy' : null),
    };
  })());
  hotkey('alt+v', () => voiceMod.actions.toggle());

  // ═══════════════════════════════════════════════════════════════════════
  // 8 · PROMPT VARIABLES — {{date}} {{selection}} {{lastAnswer}} …
  // ═══════════════════════════════════════════════════════════════════════
  const varsMod = defineModule('vars', (() => {
    const LIST = [
      ['{{date}}', 'تاریخ امروز (YYYY-MM-DD)'],
      ['{{time}}', 'ساعت الان (HH:MM)'],
      ['{{datetime}}', 'تاریخ و ساعت کامل'],
      ['{{title}}', 'عنوان صفحه'],
      ['{{url}}', 'آدرس صفحه'],
      ['{{lang}}', 'زبان رابط'],
      ['{{messages}}', 'تعداد پیام‌های گفتگو'],
      ['{{lastAnswer}}', 'متن آخرین پاسخ AI (۱۵۰۰ کاراکتر آخر)'],
      ['{{selection}}', 'متنی که انتخاب کرده‌ای'],
    ];
    return {
      init() {}, onSettle() {}, onSettings() {},
      actions: {
        list: () => LIST,
        expand: (text) => promptMod.actions.expand(text),
        async insertVar(v) {
          const editor = await kit.awaitComposer(1200);
          if (!editor) return false;
          const cur = (editor.value != null ? editor.value : editor.innerText) || '';
          return (await kit.writeComposer(editor, cur + v)).ok;
        },
      },
      status: () => String(LIST.length),
    };
  })());

  // ═══════════════════════════════════════════════════════════════════════
  // 9 · HIGHLIGHTS + NOTES — CSS Custom Highlight API (no DOM mutation)
  // ═══════════════════════════════════════════════════════════════════════
  const notesMod = defineModule('notes', (() => {
    const KEY = 'notes_v1';
    const supported = () => !!(window.CSS && CSS.highlights && window.Highlight);
    const convKey = () => (location.pathname || '/') + '|' + (convoTitle() || '').slice(0, 60);
    let db = null;
    const load = () => (db = db || store.get(KEY, {}) || {});
    // NOTE: must be the *stored* array — unshifting into a throw-away [] is
    // the classic "it said saved but nothing was saved" bug.
    function arr() {
      const d0 = load();
      const k = convKey();
      if (!Array.isArray(d0[k])) d0[k] = [];
      return d0[k];
    }
    const list = () => arr().slice();

    function save() { store.set(KEY, load()); bus.emit('notes:change'); }

    /** Highlight the current selection inside the conversation (no DOM writes). */
    function mark() {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) { toast('اول یک متن را انتخاب کن', 'warn', 1800); return false; }
      const text = sel.toString().trim();
      if (text.length < 3) { toast('انتخاب خیلی کوتاه است', 'warn'); return false; }
      const item = { id: 'n' + Date.now().toString(36), text: text.slice(0, 1200), note: '', ts: Date.now() };
      arr().unshift(item);
      save();
      repaint();
      toast('هایلایت ثبت شد (Alt+N برای یادداشت)', 'success', 1800);
      return item;
    }

    /** Re-apply all highlights for this conversation via the Highlight registry. */
    function repaint() {
      if (!supported()) return;
      try {
        const terms = list().map((n) => n.text).filter(Boolean);
        if (!terms.length) { CSS.highlights.delete('au-marks'); return; }
        const ranges = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
          acceptNode(n) {
            if (!n.nodeValue || n.nodeValue.length < 3) return NodeFilter.FILTER_REJECT;
            if (n.parentElement?.closest('#au-root')) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          },
        });
        let node;
        const budget = { n: 0 };
        while ((node = walker.nextNode()) && budget.n < 4000) {
          budget.n++;
          const v = node.nodeValue;
          for (const t of terms) {
            const probe = t.slice(0, 60);
            const i = v.indexOf(probe);
            if (i >= 0) {
              const r = document.createRange();
              r.setStart(node, i);
              r.setEnd(node, Math.min(v.length, i + t.length));
              ranges.push(r);
              break;
            }
          }
        }
        if (ranges.length) CSS.highlights.set('au-marks', new Highlight(...ranges.slice(0, 500)));
        else CSS.highlights.delete('au-marks');
      } catch (e) { pushErr(e.message, 'notes.paint'); }
    }

    function remove(id) { const d0 = load(); d0[convKey()] = list().filter((n) => n.id !== id); save(); repaint(); }
    function setNote(id, note) {
      const it = arr().find((n) => n.id === id);
      if (!it) return;
      it.note = note;
      save();
    }
    return {
      init() { load(); setTimeout(repaint, 1500); },
      onSettle() { /* repaint is guarded by the 4k-node budget and called rarely */ },
      onSettings() {},
      actions: { mark, list, remove, setNote, repaint, supported },
      status: () => String(list().length),
    };
  })());
  hotkey('alt+n', () => notesMod.actions.mark());

  // ═══════════════════════════════════════════════════════════════════════
  // 10 · READING FOCUS — dim everything except the message you are reading
  // ═══════════════════════════════════════════════════════════════════════
  const readingMod = defineModule('reading', (() => {
    const st = { on: false, el: null, hover: null };
    function ensureStyle() {
      if (document.getElementById('au-reading-style')) return;
      const s = elx('style');
      s.id = 'au-reading-style';
      s.textContent = `
        body.au-reading ol.flex-col-reverse > * { opacity: .32; transition: opacity .18s ease; }
        body.au-reading ol.flex-col-reverse > *.au-reading-focus { opacity: 1; }
        body.au-reading .au-reading-veil { position: fixed; inset: 0; pointer-events: none; z-index: 1;
          background: radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 40%, rgba(0,0,0,.42) 100%); }
      `;
      (document.head || document.documentElement).appendChild(s);
    }
    function focusAt(clientY) {
      const containers = $$('ol.flex-col-reverse > *');
      let best = null, bestD = Infinity;
      for (const c of containers) {
        const r = c.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const d = Math.abs(r.top + r.height / 2 - clientY);
        if (d < bestD) { bestD = d; best = c; }
      }
      if (!best) return;
      if (st.hover === best) return;
      st.hover?.classList.remove('au-reading-focus');
      best.classList.add('au-reading-focus');
      st.hover = best;
    }
    function on() {
      st.on = true;
      ensureStyle();
      document.body.classList.add('au-reading');
      const v = elx('div', 'au-reading-veil');
      ensureRoot().appendChild(v);
      st.el = v;
      window.addEventListener('pointermove', onMove, { passive: true });
      focusAt(innerHeight / 2);
      toast('حالت مطالعه روشن شد — پیام زیر نشانگر پررنگ می‌ماند', 'success', 2200);
    }
    function off() {
      st.on = false;
      document.body.classList.remove('au-reading');
      st.hover?.classList.remove('au-reading-focus');
      st.hover = null;
      st.el?.remove(); st.el = null;
      window.removeEventListener('pointermove', onMove);
    }
    const onMove = debounce((e) => focusAt(e.clientY), 90);
    function toggle() { st.on ? off() : on(); }
    return {
      init() {}, onSettle() {}, onSettings() { if (!moduleEnabled('reading') && st.on) off(); },
      actions: { on, off, toggle, get on() { return st.on; } },
      get isOn() { return st.on; },
      status: () => (st.on ? 'ON' : 'OFF'),
      dot: () => (st.on ? 'on' : null),
    };
  })());
  hotkey('alt+r', () => readingMod.actions.toggle());

  // ═══════════════════════════════════════════════════════════════════════
  // WIDGETS — one "Labs" hub + a few first-class ones
  // ═══════════════════════════════════════════════════════════════════════

  addWidget({
    id: 'labs', icon: 'flask', tooltip: 'آزمایشگاه: صادرات، کتابخانه، نشانک، آمار، مقایسه', weight: 45,
    build(mm) {
      const lib = libraryMod.actions.all();
      mm.addTitle('flask', 'آزمایشگاه آرسنا', `v${VERSION}`);
      mm.addSection('خواندن و خروجی');
      mm.addItem({ icon: 'download', title: 'صادرات مکالمه', desc: 'Markdown، JSON، HTML، متن', run: () => { Menu.closeCurrent(); Sheet.open('export'); } });
      mm.addItem({ icon: 'message', title: 'آمار گفتگو', desc: 'کلمه، توکن، بلاک کد، زمان خواندن', run: () => { Menu.closeCurrent(); Sheet.open('stats'); } });
      mm.addItem({ icon: 'trophy', title: 'مقایسهٔ دو پاسخ', desc: 'تفاوت کلمه‌به‌کلمه در بتل/کنارهم', run: () => { Menu.closeCurrent(); Sheet.open('diff'); } });
      mm.addSection('کار کردن');
      mm.addItem({ icon: 'clipboardList', title: 'کتابخانهٔ پرامپت', desc: `${lib.length} پرامپت آماده`, run: () => { Menu.closeCurrent(); Sheet.open('library'); } });
      mm.addItem({ icon: 'pin', title: 'نشانک‌ها', desc: 'این لحظه از گفتگو را نشان کن', kbd: 'Alt+B', run: () => bookmarkMod.actions.add() });
      mm.addItem({ icon: 'save', title: 'پیش‌نویس‌های من', run: () => { Menu.closeCurrent(); Sheet.open('notes'); } });
      mm.addItem({ icon: 'flag', title: 'هایلایت و یادداشت', desc: 'روی متن انتخاب‌شده', kbd: 'Alt+N', run: () => notesMod.actions.mark() });
      mm.addSection('ابزار زنده');
      mm.addItem({
        icon: 'bolt', title: 'متر کارایی', switch: true, on: moduleEnabled('meter'), keepOpen: true,
        run: () => meterMod.actions.toggle(), dot: () => (moduleEnabled('meter') ? 'busy' : null),
      });
      mm.addItem({
        icon: 'play', title: 'دیکتهٔ صوتی', switch: true, on: voiceMod.actions.on, keepOpen: true,
        desc: voiceMod.actions.supported() ? 'گفتار → کادر نوشتن' : 'مرورگر پشتیبانی نمی‌کند',
        run: () => voiceMod.actions.toggle(),
      });
      mm.addItem({
        icon: 'eye', title: 'حالت مطالعه', switch: true, on: readingMod.actions.on, keepOpen: true,
        desc: 'فقط پیام زیر نشانگر پررنگ', run: () => readingMod.actions.toggle(), kbd: 'Alt+R',
      });
      mm.addSection('پرامپت پویا');
      mm.addItem({ icon: 'info', title: 'متغیرهای پرامپت', desc: '{{date}} {{selection}} {{lastAnswer}}…', keepOpen: true, run: () => { Menu.closeCurrent(); Sheet.open('vars'); } });
    },
  });

  addWidget({
    id: 'export', icon: 'download', tooltip: 'صادرات مکالمه (Markdown / JSON / HTML)', weight: 44,
    build(mm) {
      mm.addTitle('download', 'صادرات مکالمه', settings.exportFormat || 'markdown');
      for (const [id, f] of Object.entries(exportMod.actions.formats)) {
        mm.addItem({
          icon: id === 'markdown' ? 'codeCopy' : id === 'json' ? 'codeCopy' : id === 'html' ? 'external' : 'textAa',
          title: f.label, on: settings.exportFormat === id, switch: true, keepOpen: true,
          run: () => setSetting('exportFormat', id),
        });
      }
      mm.addSeparator();
      mm.addItem({ icon: 'copies', title: 'کپی در کلیپ‌بورد', run: () => exportMod.actions.copy() });
      mm.addItem({ icon: 'download', title: 'ذخیرهٔ فایل', desc: 'با تاریخ و عنوان گفتگو', run: () => exportMod.actions.download() });
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // SHEET TABS
  // ═══════════════════════════════════════════════════════════════════════

  // ── EXPORT ──
  Sheet.registerTab({
    id: 'export', title: 'صادرات',
    render(body) {
      const sec = lab.row('قالب خروجی', 'فایل یا کلیپ‌بورد');
      const sel = lab.select(
        Object.entries(exportMod.actions.formats).map(([k, v]) => [k, v.label]),
        settings.exportFormat || 'markdown',
        (v) => { setSetting('exportFormat', v); preview(); },
      );
      sec.appendChild(sel);
      body.appendChild(sec);

      const prev = elx('pre', 'au-preview');
      prev.style.maxHeight = '220px';
      prev.textContent = '(برای ساخت پیش‌نمایش، دکمه را بزن)';
      body.appendChild(prev);

      const info = elx('div');
      body.appendChild(info);
      body.appendChild(lab.actionRow('خروجی', 'کپی یا ذخیره با همان قالب', [
        ['کپی', 'copies', 'primary', () => exportMod.actions.copy()],
        ['ذخیرهٔ فایل', 'download', null, () => exportMod.actions.download()],
      ]));
      body.appendChild(lab.actionRow('پیش‌نمایش', 'فقط وقتی بخواهی ساخته می‌شود', [
        ['ساخت پیش‌نمایش', 'external', null, () => {
          const f = exportMod.actions.formats[settings.exportFormat] || exportMod.actions.formats.markdown;
          const txt = f.make();
          prev.textContent = txt.slice(0, 1200) + (txt.length > 1200 ? '\n\n…' : '');
        }],
      ]));
      info.innerHTML = '<p class="au-muted" style="font-size:11.5px;padding:2px 2px 6px">…</p>';
      // count lazily: opening the sheet must never wait for a full export pass
      (window.requestIdleCallback || setTimeout)(() => {
        const n = convoMessages().length;
        info.firstElementChild.textContent = `${n} پیام در این گفتگو`;
      }, { timeout: 900 });
    },
  });

  // ── STATS ──
  Sheet.registerTab({
    id: 'stats', title: 'آمار',
    render(body) {
      const host = elx('div');
      body.appendChild(host);
      statsMod.actions.render(host);
      body.appendChild(lab.actionRow('به‌روزرسانی', 'آمار در لحظه محاسبه می‌شود', [
        ['محاسبهٔ دوباره', 'reset', 'primary', () => statsMod.actions.render(host)],
      ]));
    },
  });

  // ── DIFF ──
  Sheet.registerTab({
    id: 'diff', title: 'مقایسه',
    render(body) {
      const host = elx('div');
      body.appendChild(host);
      diffMod.actions.render(host);
      body.appendChild(lab.actionRow('مقایسهٔ پاسخ‌ها', 'دو پاسخ آخر AI کلمه‌به‌کلمه مقایسه می‌شوند', [
        ['مقایسهٔ دوباره', 'reset', 'primary', () => diffMod.actions.render(host)],
      ]));
    },
  });

  // ── LIBRARY ──
  Sheet.registerTab({
    id: 'library', title: 'کتابخانه',
    render(body) {
      const search = elx('input', 'au-input');
      search.placeholder = 'جستجو در پرامپت‌ها…';
      search.style.marginBottom = '10px';
      body.appendChild(search);

      const listHost = elx('div');
      body.appendChild(listHost);

      const editor = elx('div', 'au-lib-editor');
      editor.innerHTML = `
        <input class="au-input t" placeholder="عنوان"/>
        <textarea class="au-input x" rows="3" placeholder="متن پرامپت…"></textarea>
        <div class="au-lib-actions"></div>`;
      const tIn = editor.querySelector('.t');
      const xIn = editor.querySelector('.x');
      const acts = editor.querySelector('.au-lib-actions');
      acts.append(
        lab.btn('ذخیره', 'save', 'primary', () => {
          if (!xIn.value.trim()) return;
          libraryMod.actions.add({ title: tIn.value, text: xIn.value });
          tIn.value = ''; xIn.value = '';
          paint();
        }),
        lab.btn('پاک کردن', 'eraser', null, () => { tIn.value = ''; xIn.value = ''; }),
      );
      body.appendChild(editor);

      function paint() {
        const q = search.value;
        const items = libraryMod.actions.search(q);
        listHost.innerHTML = '';
        if (!items.length) {
          listHost.innerHTML = '<p class="au-muted" style="font-size:12px;padding:8px 2px">چیزی پیدا نشد</p>';
          return;
        }
        for (const it of items) {
          const card = elx('div', 'au-lib-card');
          const head = elx('div', 'au-lib-head');
          const b = elx('b'); b.textContent = it.title;
          head.appendChild(b);
          (it.tags || []).forEach((tg) => head.appendChild(lab.chip(tg)));
          const p = elx('p'); p.textContent = it.text.slice(0, 160);
          const row = elx('div', 'au-lib-actions');
          row.append(
            lab.btn('درج', 'sendPlus', 'primary', () => libraryMod.actions.insert(it.id)),
            lab.btn('ویرایش', 'sliders', null, () => { tIn.value = it.title; xIn.value = it.text; xIn.focus(); }),
            lab.btn('کپی', 'copies', null, async () => { await copyText(it.text); toast('کپی شد', 'success', 1200); }),
            lab.btn('حذف', 'trash', 'danger', () => { libraryMod.actions.remove(it.id); paint(); }),
          );
          card.append(head, p, row);
          listHost.appendChild(card);
        }
      }
      search.addEventListener('input', debounce(paint, 120));
      paint();
    },
  });

  // ── BOOKMARKS + NOTES ──
  Sheet.registerTab({
    id: 'notes', title: 'نشانک‌ها',
    render(body) {
      const bHost = elx('div');
      const nHost = elx('div');
      const head1 = elx('div', 'au-section-h');
      head1.innerHTML = `<span class="au-ic">${icon('pin', 14)}</span><span>نشانک‌های این گفتگو</span>`;
      const head2 = elx('div', 'au-section-h');
      head2.style.marginTop = '14px';
      head2.innerHTML = `<span class="au-ic">${icon('flag', 14)}</span><span>هایلایت و یادداشت</span>`;
      body.append(head1, bHost, head2, nHost);

      function paintB() {
        const items = bookmarkMod.actions.list();
        bHost.innerHTML = '';
        if (!items.length) {
          bHost.innerHTML = '<p class="au-muted" style="font-size:12px;padding:6px 2px">هنوز نشانکی نیست — Alt+B</p>';
          return;
        }
        for (const it of items) {
          const card = elx('div', 'au-lib-card');
          const p = elx('p'); p.textContent = `${it.role === 'user' ? '🧑' : '🤖'} ${it.text.slice(0, 150)}`;
          const row = elx('div', 'au-lib-actions');
          row.append(
            lab.btn('پرش', 'arrowDown', 'primary', () => bookmarkMod.actions.jump(it)),
            lab.btn('حذف', 'trash', 'danger', () => { bookmarkMod.actions.remove(it.id); paintB(); }),
          );
          card.append(p, row);
          bHost.appendChild(card);
        }
      }
      function paintN() {
        const items = notesMod.actions.list();
        nHost.innerHTML = '';
        if (!notesMod.actions.supported()) {
          nHost.innerHTML = '<p class="au-muted" style="font-size:12px;padding:6px 2px">این مرورگر از هایلایت پشتیبانی نمی‌کند؛ یادداشت‌ها ذخیره می‌شوند.</p>';
        }
        if (!items.length) {
          nHost.innerHTML += '<p class="au-muted" style="font-size:12px;padding:6px 2px">متنی را انتخاب کن و Alt+N بزن</p>';
          return;
        }
        for (const it of items) {
          const card = elx('div', 'au-lib-card');
          const p = elx('p'); p.textContent = it.text.slice(0, 160);
          const ta = elx('textarea', 'au-input');
          ta.rows = 2; ta.placeholder = 'یادداشت…'; ta.value = it.note || '';
          ta.addEventListener('input', debounce(() => notesMod.actions.setNote(it.id, ta.value), 400));
          const row = elx('div', 'au-lib-actions');
          row.append(lab.btn('حذف', 'trash', 'danger', () => { notesMod.actions.remove(it.id); paintN(); }));
          card.append(p, ta, row);
          nHost.appendChild(card);
        }
      }
      paintB(); paintN();
      bus.on('bookmarks:change', paintB);
      bus.on('notes:change', paintN);
    },
  });

  // ── VARS ──
  Sheet.registerTab({
    id: 'vars', title: 'متغیرها',
    render(body) {
      body.appendChild(lab.row('متغیرهای پویا', 'در متن پرامپت هر جا لازم بود بنویس'));
      for (const [token, desc] of varsMod.actions.list()) {
        const r = lab.row(token, desc);
        r.style.cursor = 'copy';
        r.addEventListener('click', async () => {
          await copyText(token);
          toast('متغیر کپی شد', 'success', 1200);
        });
        body.appendChild(r);
      }
      body.appendChild(lab.actionRow('آزمایش', 'نتیجهٔ همین حالا روی پرامپت ذخیره‌شده', [
        ['نمایش خروجی', 'flask', 'primary', () => {
          const out = varsMod.actions.expand(settings.promptText || '');
          const pre = elx('pre', 'au-preview');
          pre.textContent = out || '(پرامپت خالی است)';
          body.appendChild(pre);
        }],
      ]));
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // PALETTE COMMANDS + GLOBAL HOTKEYS
  // ═══════════════════════════════════════════════════════════════════════
  try {
    palette.registerAll([
      { title: 'صادرات مکالمه', icon: 'download', keywords: 'export md json', run: () => Sheet.open('export') },
      { title: 'آمار گفتگو', icon: 'message', keywords: 'stats tokens words', run: () => Sheet.open('stats') },
      { title: 'مقایسهٔ دو پاسخ', icon: 'trophy', keywords: 'diff compare', run: () => Sheet.open('diff') },
      { title: 'کتابخانهٔ پرامپت', icon: 'clipboardList', keywords: 'library prompt', run: () => Sheet.open('library') },
      { title: 'نشانک‌گذاری اینجا', icon: 'pin', keywords: 'bookmark mark', run: () => bookmarkMod.actions.add() },
      { title: 'هایلایت متن انتخابی', icon: 'flag', keywords: 'highlight note', run: () => notesMod.actions.mark() },
      { title: 'متر کارایی', icon: 'bolt', keywords: 'fps perf meter', run: () => meterMod.actions.toggle() },
      { title: 'دیکتهٔ صوتی', icon: 'play', keywords: 'voice speech', run: () => voiceMod.actions.toggle() },
      { title: 'حالت مطالعه', icon: 'eye', keywords: 'reading focus', run: () => readingMod.actions.toggle() },
      { title: 'متغیرهای پرامپت', icon: 'info', keywords: 'variables template', run: () => Sheet.open('vars') },
    ]);
  } catch (_) {}
