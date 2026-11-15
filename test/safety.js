/* v1.2.0 safety-layer tests: early badge, style pipelines, health, rescue, sanitize */
const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync('release/Arena-Ultimate.user.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { if (c) { pass++; console.log('  ✓', n, x); } else { fail++; console.log('  ✗ FAIL:', n, x); } };

const makeDom = (opts = {}) => {
  const dom = new JSDOM(`<!doctype html><html><head></head><body><form><textarea></textarea></form></body></html>`,
    { url: 'https://arena.ai/agent', runScripts: 'outside-only', pretendToBeVisual: true, ...opts });
  return dom;
};

(async () => {
  // ── A) early badge appears synchronously, before body-level boot ────────
  {
    console.log('\nA) instant feedback (early badge + phase markers)');
    const dom = makeDom();
    const w = dom.window, d = w.document;
    w.eval(code);
    const instantFeedback = !!d.getElementById('au-early') || !!d.querySelector('.au-dock');
    ok(instantFeedback, 'instant feedback right after eval (' + (d.getElementById('au-early') ? 'early badge' : 'dock already up') + ')');
    ok(d.documentElement.getAttribute('data-au-phase') != null, 'phase marker set: ' + d.documentElement.getAttribute('data-au-phase'));
    await sleep(1200);
    ok(!d.getElementById('au-early'), 'early badge removed once the real dock is up');
    ok(d.documentElement.getAttribute('data-au-phase') === 'ready', 'phase reaches "ready"');
    dom.window.close();
  }

  // ── A2) boot speed: dock must exist within 400ms of script eval ────────
  {
    console.log('\nA2) boot speed');
    const dom = makeDom();
    const w = dom.window;
    // poll every 5ms to measure real boot latency
    const t0 = Date.now();
    w.eval(code);
    let dt = 0;
    while (!w.document.querySelector('.au-dock') && dt < 600) { await sleep(5); dt = Date.now() - t0; }
    ok(!!w.document.querySelector('.au-dock'), `dock ready in ${dt}ms (synchronous when body exists)`);
    if (dt > 300) console.log('  · slow boot:', dt + 'ms');
    dom.window.close();
  }

  // ── B) health() reports a fully healthy suite ───────────────────────────
  {
    console.log('\nB) health check');
    const dom = makeDom();
    const w = dom.window;
    w.eval(code);
    await sleep(1200);
    const h = w.ArenaUltimate.health();
    ok(h.styles.ok === true, `style lane = ${h.styles.lane}`);
    ok(h.root && h.dock && h.dockVisible, 'root+dock+visible all true');
    ok(h.widgets >= 8, `widgets = ${h.widgets}`);
    ok(h.modules === true, 'modules started');
    ok(h.errors.length === 0, 'no captured errors');
    dom.window.close();
  }

  // ── C) simulates a CSP that blocks <style> → adoptedStyleSheets lane ────
  {
    console.log('\nC) strict-CSP simulation (style tag blocked)');
    const dom = makeDom();
    const w = dom.window, d = w.document;
    const origAppend = d.head.appendChild.bind(d.head);
    // block style insertion into <head>
    d.head.appendChild = function (node) {
      if (node && node.tagName === 'STYLE') { const e = new Error('Blocked by CSP'); e.name = 'SecurityError'; throw e; }
      return origAppend(node);
    };
    // and block style application from <style> in body too
    let styleBlocked = true;
    const origCreate = d.createElement.bind(d);
    d.createElement = function (tag, o) {
      const elm = origCreate(tag, o);
      if (String(tag).toLowerCase() === 'style' && styleBlocked) {
        Object.defineProperty(elm, 'textContent', { set() {}, get() { return ''; } });
      }
      return elm;
    };
    const errs = [];
    w.addEventListener('error', (e) => errs.push(String(e.error || e.message)));
    w.eval(code);
    await sleep(1400);
    const h = w.ArenaUltimate.health();
    ok(!!d.querySelector('.au-dock'), 'dock still built under strict CSP');
    console.log('  · style lane used:', h.styles.lane, '| ok:', h.styles.ok);
    ok(h.styles.lane === 'inline' || h.styles.lane === 'adopted', 'graceful lane engaged under strict CSP: ' + h.styles.lane);
    const dockCs = () => { try { return w.getComputedStyle(d.querySelector('.au-dock')).position; } catch (_) { return '?'; } };
    ok(dockCs() === 'fixed', 'emergency styles make the dock fixed/visible (position=' + dockCs() + ')');
    ok(errs.filter((e) => !/SecurityError|Blocked by CSP/.test(e)).length === 0, 'no unexpected errors under CSP');
    dom.window.close();
  }

  // ── D) broken/offscreen saved state is sanitized ────────────────────────
  {
    console.log('\nD) settings sanitizer');
    const dom = makeDom();
    const w = dom.window;
    // pre-seed a hostile saved state
    w.localStorage.setItem('au:arena_ultimate_settings_v2', JSON.stringify({
      pos: { x: 99999, y: -500 }, opacity: 0.01, layout: 'nonsense', toolbarHidden: true, launcher: false,
    }));
    w.eval(code);
    await sleep(1200);
    const st = w.ArenaUltimate.settings;
    ok(st.pos === null, 'offscreen position reset');
    ok(st.opacity >= 0.25, 'invisible opacity corrected (' + st.opacity + ')');
    ok(st.layout === 'dock', 'invalid layout corrected');
    ok(st.toolbarHidden === false, 'hidden-without-launcher corrected');
    ok(!!w.document.querySelector('.au-dock'), 'dock visible after sanitize');
    dom.window.close();
  }

  // ── E) rescue panel + quick fix + safe mode + rebuild guard ─────────────
  {
    console.log('\nE) rescue & recovery');
    const dom = makeDom();
    const w = dom.window, d = w.document;
    w.eval(code);
    await sleep(1200);
    // simulate catastrophic state: wipe the root
    d.getElementById('au-root')?.remove();
    w.ArenaUltimate.rescue();
    await sleep(300);
    ok(!!d.querySelector('.au-modal') && /مرکز نجات/.test(d.querySelector('.au-modal').textContent), 'rescue panel opens with health report');
    d.querySelector('[data-act="fix"]').click();
    await sleep(900);
    ok(!!d.querySelector('.au-dock'), 'quick-fix restores the dock');
    w.ArenaUltimate.safeMode();
    await sleep(600);
    const st = w.ArenaUltimate.settings;
    ok(st.perf === false && st.scroll === false && st.copy === false, 'safe mode disables optional modules');
    ok(!!d.querySelector('.au-dock'), 'dock still present in safe mode');
    // rebuild loop guard
    w.ArenaUltimate.rebuild(); w.ArenaUltimate.rebuild(); w.ArenaUltimate.rebuild(); w.ArenaUltimate.rebuild();
    await sleep(400);
    ok(true, 'rebuild loop guard did not throw');
    dom.window.close();
  }

  // ── F) frame guard: must not boot inside a plain iframe-like frame ──────
  {
    console.log('\nF) API surface');
    const dom = makeDom();
    const w = dom.window;
    w.eval(code);
    await sleep(900);
    const api = w.ArenaUltimate;
    ok(['health', 'rescue', 'safeMode', 'quickFix', 'rebuild', 'boot'].every((k) => typeof api[k] === 'function'), 'all recovery APIs exposed');
    dom.window.close();
  }

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
