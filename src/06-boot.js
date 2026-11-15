  // ═══════════════════════════════════════════════════════════════════════
  // 16 · SETTINGS SHEET — tab builders (schema-driven, live-applied)
  // ═══════════════════════════════════════════════════════════════════════
  const ui = {
    section(title, iconName, sub) {
      const s = elx('div', 'au-section');
      const h = elx('div', 'au-section-h');
      h.innerHTML = `<span class="au-ic">${icon(iconName, 14)}</span><span>${title}</span>${sub ? `<small>${sub}</small>` : ''}`;
      const body = elx('div');
      s.appendChild(h); s.appendChild(body);
      return { root: s, body };
    },
    rowSwitch({ title, desc, get, set }) {
      const row = elx('div', 'au-row');
      row.innerHTML = `<div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
      const c = elx('div', 'au-row-c');
      const sw = elx('div', 'au-switch');
      sw.setAttribute('role', 'switch');
      sw.tabIndex = 0;
      const paint = () => { sw.dataset.on = get() ? '1' : '0'; };
      const flip = () => { set(!get()); paint(); };
      sw.addEventListener('click', flip);
      sw.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
      paint();
      c.appendChild(sw); row.appendChild(c);
      return row;
    },
    rowRange({ title, desc, min, max, step, get, set, format }) {
      const row = elx('div', 'au-row');
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      row.style.gap = '7px';
      row.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
        <div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>
        <b class="au-mono" style="color:var(--au-accent);font-size:11px">${format(get())}</b></div>`;
      const input = elx('input', 'au-range');
      input.type = 'range'; input.min = min; input.max = max; input.step = step || 1; input.value = get();
      const label = row.querySelector('.au-mono');
      const paint = (v) => {
        input.style.setProperty('--fill', ((v - min) / (max - min) * 100) + '%');
        label.textContent = format(+v);
      };
      paint(get());
      input.addEventListener('input', () => { paint(+input.value); set(+input.value); });
      row.appendChild(input);
      return row;
    },
    rowNum({ title, desc, min, max, get, set }) {
      const row = elx('div', 'au-row');
      row.innerHTML = `<div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
      const c = elx('div', 'au-row-c');
      const wrap = elx('div', 'au-num');
      const btnM = elx('button'); btnM.textContent = '−';
      const val = elx('b'); val.textContent = get();
      const btnP = elx('button'); btnP.textContent = '+';
      btnM.addEventListener('click', () => { const v = clamp(get() - 1, min, max); set(v); val.textContent = v; });
      btnP.addEventListener('click', () => { const v = clamp(get() + 1, min, max); set(v); val.textContent = v; });
      wrap.append(btnM, val, btnP);
      c.appendChild(wrap); row.appendChild(c);
      return row;
    },
    rowAction({ title, desc, buttons }) {
      const row = elx('div', 'au-row');
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      row.style.gap = '8px';
      row.innerHTML = `<div class="au-row-t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
      const wrap = elx('div');
      wrap.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
      buttons.forEach(([label, ic, variant, run]) => {
        const b = elx('button', 'au-act');
        if (variant) b.dataset[variant] = '1';
        b.innerHTML = `${icon(ic, 13)} ${label}`;
        b.addEventListener('click', run);
        wrap.appendChild(b);
      });
      row.appendChild(wrap);
      return row;
    },
    rowCustom(node) { const r = elx('div', 'au-row'); r.style.display = 'block'; r.appendChild(node); return r; },
  };

  function afterChange() { bus.emit('settings:change', { key: '*', value: null }); }

  // ─────────────────────────────────────────────────────────────────────
  // TAB: ظاهر و چیدمان
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'appearance', title: 'ظاهر و چیدمان',
    render(body) {
      const t1 = ui.section('چیدمان نوار', 'layout');
      // ── settings panel placement (v1.4.1) ──
      const tSide = ui.section('جای پنل تنظیمات', 'panel', 'این پنل را بکش یا جای پیش‌فرضش را انتخاب کن');
      const pick = elx('div', 'au-sidepick');
      const SIDES = [
        ['right', 'راست', '▐'],
        ['left', 'چپ', '▌'],
        ['bottom', 'پایین', '▄'],
        ['float', 'شناور', '◱'],
      ];
      const paintPick = () => {
        pick.querySelectorAll('button').forEach((b) => (b.dataset.on = b.dataset.side === settings.sheetSide ? '1' : '0'));
      };
      SIDES.forEach(([val, label, glyph]) => {
        const b = elx('button');
        b.dataset.side = val;
        b.innerHTML = `<span>${glyph}</span>${label}`;
        b.addEventListener('click', () => {
          saveSettings({ sheetSide: val, sheetPos: null });
          settings.sheetPos = null;
          Sheet.applyPlacement();
          paintPick();
          toast('جای پنل عوض شد', 'success', 1400);
        });
        pick.appendChild(b);
      });
      tSide.body.append(ui.rowCustom(pick));
      paintPick();
      const sizeRow = elx('input', 'au-range au-sheet-size');
      sizeRow.type = 'range';
      sizeRow.min = 320; sizeRow.max = 780; sizeRow.step = 10;
      sizeRow.value = settings.sheetSize || 430;
      sizeRow.addEventListener('input', () => {
        settings.sheetSize = +sizeRow.value;
        Sheet.applyPlacement();
      });
      sizeRow.addEventListener('change', () => saveSettings({ sheetSize: +sizeRow.value }));
      const sizeWrap = elx('div');
      sizeWrap.style.padding = '4px 0 2px';
      sizeWrap.appendChild(sizeRow);
      tSide.body.append(
        ui.rowCustom(sizeWrap),
        ui.rowCustom((() => {
          const d = elx('div');
          d.style.cssText = 'font-size:11px;color:var(--au-text-dim);line-height:1.7;padding:2px 2px 0';
          d.textContent = 'راهنما: نوار بالای پنل را بگیر و بکش تا شناور شود · لبهٔ کنار را بکش تا عرض عوض شود';
          return d;
        })()),
      );
      body.appendChild(tSide.root);

      t1.body.append(
        ui.rowCustom((() => {
          const wrap = elx('div');
          wrap.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:7px;padding:10px 0 4px';
          const opts = [
            ['dock', 'ردیف افقی', 'dockBottom', 'یک ردیف کامل — پیش‌فرض'],
            ['cluster', 'ستون شیشه‌ای', 'cluster', 'عمودی، کنار لبه'],
            ['pill', 'قرص باریک', 'pill', 'فقط آیکون‌ها'],
          ];
          opts.forEach(([id, name, ic, desc]) => {
            const card = elx('div');
            card.className = 'au-card-opt';
            card.style.cssText = 'cursor:pointer;border:1px solid var(--au-border-strong);border-radius:12px;padding:12px 8px;text-align:center;transition:all .15s ease;background:rgba(255,255,255,.02)';
            card.innerHTML = `<div style="color:${settings.layout === id ? 'var(--au-accent)' : 'var(--au-text-dim)'};display:flex;justify-content:center">${icon(ic, 22)}</div>
              <b style="display:block;font-size:11px;margin-top:6px">${name}</b>
              <small style="font-size:9px;color:var(--au-text-faint);display:block;margin-top:2px;line-height:1.5">${desc}</small>`;
            if (settings.layout === id) { card.style.borderColor = 'rgba(233,193,118,.55)'; card.style.background = 'rgba(233,193,118,.07)'; }
            card.addEventListener('click', () => {
              saveSettings({ layout: id, pos: null });
              wrap.querySelectorAll('.au-card-opt').forEach((c) => { c.style.borderColor = ''; c.style.background = 'rgba(255,255,255,.02)'; });
              card.style.borderColor = 'rgba(233,193,118,.55)'; card.style.background = 'rgba(233,193,118,.07)';
              rerenderAll(); Sheet.close(); toast('چیدمان تغییر کرد', 'success', 1400);
            });
            wrap.appendChild(card);
          });
          return wrap;
        })())
      );
      t1.body.append(
        ui.rowSwitch({ title: 'حالت کوچک', desc: 'نوار به نشان کوچک جمع می‌شود', get: () => settings.mini, set: (v) => { setSetting('mini', v); renderDock(); bindDockDrag(); } }),
        ui.rowSwitch({ title: 'محو شدن هنگام اسکرول', desc: 'برای خواندن راحت‌تر، نوار کمرنگ می‌شود', get: () => settings.autoHide, set: (v) => setSetting('autoHide', v) }),
        ui.rowSwitch({ title: 'نمایش نوار وضعیت (HUD)', desc: 'وضعیت اسکرول، پیام‌ها و… گوشه‌ی صفحه', get: () => settings.hud, set: (v) => { setSetting('hud', v); HUD.refresh(); } }),
        ui.rowSwitch({ title: 'نشان طلایی وقتی نوار پنهان است', get: () => settings.launcher, set: (v) => { setSetting('launcher', v); applyToolbarVisibility(); } }),
        ui.rowRange({ title: 'شفافیت نوار', min: 30, max: 100, step: 2, get: () => Math.round(settings.opacity * 100), set: (v) => { setSetting('opacity', v / 100); if (state.dockEl) state.dockEl.style.opacity = v / 100; }, format: (v) => v + '٪' }),
        ui.rowAction({
          title: 'بازگردانی موقعیت', desc: 'نوار به گوشه‌ی پیش‌فرض برگردد',
          buttons: [
            ['ری‌دک وسط', 'dockBottom', '', () => { saveSettings({ pos: null, edge: 'bottom', align: 'center' }); rerenderAll(); }],
            ['گوشه راست', 'pin', '', () => { saveSettings({ pos: null, edge: 'bottom', align: 'end' }); rerenderAll(); }],
            ['نوار پنهان', 'eyeOff', 'danger', () => { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); }],
          ],
        }),
      );

      const t2 = ui.section('ماژول‌ها', 'layers', 'روشن/خاموش');
      const mods = [
        ['collapse', 'کدهای جمع‌شونده', 'fold'],
        ['copy', 'کپی سریع', 'copies'],
        ['scroll', 'اسکرول خودکار', 'scroll'],
        ['perf', 'حالت سبک', 'bolt'],
        ['font', 'تایپوگرافی فارسی', 'fontFa'],
        ['prompt', 'پرامپت خلاصه', 'sparkles'],
        ['outline', 'مسیر گفتگو', 'outline'],
        ['tools', 'ابزارهای حرفه‌ای', 'sparkles'],
        ['zen', 'حالت تمرکز', 'eyeOff'],
        ['search', 'جستجوی درون‌گفتگو', 'search'],
        ['draft', 'پیش‌نویس خودکار', 'save'],
        ['quote', 'نقل قول', 'message'],
        ['governor', 'نگهبان کارایی', 'bolt'],
      ];
      for (const [id, name, ic] of mods) {
        t2.body.append(ui.rowSwitch({
          title: name,
          get: () => moduleEnabled(id),
          set: (v) => { setSetting(id, v); modules[id]?.onSettings?.(); },
        }));
      }
      t2.body.append(ui.rowAction({
        title: 'ابزارهای پیشرفته',
        buttons: [
          ['عیب‌یابی', 'bolt', '', () => openDiag()],
          ['میانبرها', 'keyboard', '', () => openShortcuts()],
          ['پالت فرمان', 'search', '', () => { Sheet.close(); setTimeout(() => palette.open(), 120); }],
        ],
      }));

      body.append(t1.root, t2.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: کدها (collapse + copy rails)
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'code', title: 'کدها',
    render(body) {
      const t1 = ui.section('بلاک‌های کد', 'fold');
      t1.body.append(
        ui.rowSwitch({ title: 'فعال بودن جمع‌شدن کدها', get: () => moduleEnabled('collapse'), set: (v) => { setSetting('collapse', v); collapseMod.onSettings(); } }),
        ui.rowSwitch({ title: 'جمع‌کردن خودکار کدهای جدید', desc: 'همه‌ی بلاک‌های تازه جمع می‌شوند', get: () => settings.autoCollapse, set: (v) => { setSetting('autoCollapse', v); if (v) collapseMod.actions.collapseAll(); } }),
        ui.rowSwitch({ title: 'راهنمای شناور روی هدر', get: () => settings.collapseHints, set: (v) => setSetting('collapseHints', v) }),
        ui.rowSwitch({ title: 'ریل ابزار کنار بلاک', desc: 'دکمه‌های جمع‌کردن و کپی کنار کد', get: () => settings.collapseShowFooter, set: (v) => { setSetting('collapseShowFooter', v); blockKit.refreshAll(); } }),
        ui.rowAction({
          title: 'عملیات سریع',
          buttons: [
            ['جمع همه', 'collapseAll', '', () => collapseMod.actions.collapseAll()],
            ['باز کردن همه', 'expandAll', '', () => collapseMod.actions.expandAll()],
          ],
        }),
      );
      const t2 = ui.section('کپی', 'copies');
      t2.body.append(
        ui.rowSwitch({ title: 'دکمه کپی کنار کدها', get: () => settings.copyCodeColumn, set: (v) => { setSetting('copyCodeColumn', v); blockKit.refreshAll(); } }),
        ui.rowSwitch({ title: 'کپی پیام کاربر', get: () => settings.copyUser, set: (v) => { setSetting('copyUser', v); copyMod.onSettings(); } }),
        ui.rowSwitch({ title: 'کپی پاسخ AI', get: () => settings.copyAi, set: (v) => { setSetting('copyAi', v); copyMod.onSettings(); } }),
        ui.rowSwitch({ title: 'در حالت مقایسه/بتل', desc: 'به‌طور پیش‌فرض مخفی است تا شلوغ نشود', get: () => settings.copyAiCarousel, set: (v) => { setSetting('copyAiCarousel', v); copyMod.onSettings(); } }),
      );
      body.append(t1.root, t2.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: اسکرول
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'scroll', title: 'اسکرول',
    render(body) {
      const t = ui.section('اسکرول خودکار', 'scroll');
      t.body.append(
        ui.rowSwitch({ title: 'فعال باشد', get: () => moduleEnabled('scroll'), set: (v) => { setSetting('scroll', v); scrollMod.onSettings(); } }),
        ui.rowSwitch({ title: 'هنگام باز شدن صفحه روشن باشد', get: () => settings.scrollStartOn, set: (v) => setSetting('scrollStartOn', v) }),
        ui.rowRange({ title: 'حساسیت ته بودن', desc: 'فاصله‌ی مجاز از انتهای چت', min: 30, max: 260, step: 10, get: () => settings.scrollNearPx, set: (v) => setSetting('scrollNearPx', v), format: (v) => v + 'px' }),
        ui.rowAction({
          title: 'عملیات',
          buttons: [
            ['رفتن به ته', 'arrowDown', '', () => scrollMod.actions.bottom()],
            ['توقف / ادامه', 'pause', '', () => scrollMod.actions.toggle()],
          ],
        }),
        ui.rowCustom((() => { const p = elx('div'); p.style.cssText = 'padding:10px 0;font-size:10.5px;color:var(--au-text-faint);line-height:1.9'; p.innerHTML = 'میان‌برها: <span class="au-kbd">End</span> چسبیدن به ته · <span class="au-kbd">Alt+S</span> روشن/خاموش · اسکرول به بالا = مکث خودکار<br>در همه‌ی حالت‌ها (چت مستقیم، ایجنت، بتل، کنار‌هم) کار می‌کند.'; return p; })())
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: تایپوگرافی
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'font', title: 'تایپوگرافی',
    render(body) {
      const t = ui.section('فونت فارسی', 'fontFa', 'Segoe UI ویندوز');
      t.body.append(
        ui.rowSwitch({ title: 'فعال باشد', get: () => moduleEnabled('font'), set: (v) => { setSetting('font', v); fontMod.onSettings(); } }),
        ui.rowRange({ title: 'اندازه فارسی', desc: 'مستقل از انگلیسی', min: 80, max: 160, step: 5, get: () => settings.fontFaScale, set: (v) => fontMod.actions.setFa(v), format: (v) => v + '٪' }),
        ui.rowRange({ title: 'اندازه کلی / انگلیسی', desc: 'زوم صفحه (مانند Ctrl+=)', min: 80, max: 160, step: 5, get: () => settings.fontZoom, set: (v) => fontMod.actions.setZoom(v), format: (v) => v + '٪' }),
        ui.rowAction({
          title: 'ریست', buttons: [['بازگشت به ۱۰۰٪', 'reset', '', () => fontMod.actions.reset()]],
        }),
        ui.rowCustom((() => { const p = elx('div'); p.style.cssText = 'padding:10px 0;font-size:10.5px;color:var(--au-text-faint);line-height:1.9'; p.innerHTML = 'فارسی با فونت <b style="color:var(--au-text-dim)">Segoe UI</b> خود ویندوز رندر می‌شود و انگلیسی فونت سایت می‌ماند. میان‌برها: <span class="au-kbd">Alt</span> <span class="au-kbd">=</span>/<span class="au-kbd">−</span> اندازه کلی · <span class="au-kbd">Alt+Shift</span> <span class="au-kbd">=</span>/<span class="au-kbd">−</span> فارسی · <span class="au-kbd">Alt+0</span> ریست'; return p; })())
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: پرامپت
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'prompt', title: 'پرامپت',
    render(body) {
      const t = ui.section('پرامپت خلاصه', 'sparkles', 'ذخیره‌ی محلی');
      const ta = elx('textarea', 'au-textin');
      ta.placeholder = 'مثلاً: پاسخ را خلاصه و به فارسی بنویس…';
      ta.value = settings.promptText || '';
      const counter = elx('div');
      counter.style.cssText = 'font-size:10px;color:var(--au-text-faint);text-align:left;padding:4px 0;direction:ltr';
      const paint = () => (counter.textContent = `${ta.value.length} chars`);
      paint();
      ta.addEventListener('input', paint);
      const save = elx('div');
      save.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;padding-top:8px';
      const b1 = elx('button', 'au-act'); b1.dataset.primary = '1'; b1.innerHTML = `${icon('save', 13)} ذخیره`;
      const b2 = elx('button', 'au-act'); b2.innerHTML = `${icon('sendPlus', 13)} درج در کادر`;
      const b3 = elx('button', 'au-act'); b3.dataset.danger = '1'; b3.innerHTML = `${icon('eraser', 13)} پاک کردن`;
      b1.addEventListener('click', () => { setSetting('promptText', ta.value); toast('پرامپت ذخیره شد', 'success'); });
      b2.addEventListener('click', () => { setSetting('promptText', ta.value); promptMod.actions.insert(); });
      b3.addEventListener('click', () => { ta.value = ''; paint(); setSetting('promptText', ''); });
      save.append(b1, b2, b3);
      t.body.append(ui.rowCustom((() => { const w = elx('div'); w.append(ta, counter, save); return w; })()));

      const sel = elx('input', 'au-textin');
      sel.setAttribute('dir', 'ltr');
      sel.placeholder = 'textarea.composer-input  (اختیاری)';
      sel.value = settings.promptSelector || '';
      sel.addEventListener('change', () => setSetting('promptSelector', sel.value.trim()));
      t.body.append(ui.rowCustom((() => {
        const w = elx('div');
        w.innerHTML = '<div style="font-size:11px;color:var(--au-text-dim);padding:4px 0 6px">سلکتور سفارشی کادر نوشتن (اگر تشخیص خودکار نگرفت)</div>';
        w.appendChild(sel);
        return w;
      })()));
      t.body.append(
        ui.rowSwitch({ title: 'ارسال خودکار پس از درج', desc: 'در صورت فعال بودن، دکمه ارسال هم زده می‌شود', get: () => settings.promptAutoSend, set: (v) => setSetting('promptAutoSend', v) }),
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: کارایی
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'perf', title: 'کارایی',
    render(body) {
      const t = ui.section('حالت سبک (DOM Optimizer)', 'bolt', 'برای چت‌های سنگین');
      t.body.append(
        ui.rowSwitch({ title: 'فعال باشد', desc: 'پیشنهاد: فقط وقتی اسکرول کند شد روشن کن', get: () => moduleEnabled('perf'), set: (v) => perfMod.actions.enable(v) }),
        ui.rowSwitch({ title: 'پنهان‌سازی پیام‌های قدیمی', get: () => settings.perfAutoClean, set: (v) => setSetting('perfAutoClean', v) }),
        ui.rowNum({ title: 'تعداد پیام‌های نمایان', min: 2, max: 40, get: () => settings.perfVisibleMessages, set: (v) => { setSetting('perfVisibleMessages', v); perfMod.onSettings(); } }),
        ui.rowSwitch({ title: 'فشرده‌سازی کد Shiki', desc: 'حذف هزاران span رنگی از پیام‌های قدیمی', get: () => settings.perfFlatten, set: (v) => setSetting('perfFlatten', v) }),
        ui.rowSwitch({ title: 'حذف ترنزیشن‌های سنگین', get: () => settings.perfKillTransitions, set: (v) => { setSetting('perfKillTransitions', v); perfMod.onSettings(); } }),
        ui.rowSwitch({ title: 'حذف بلورهای GPU', desc: 'روی کارت‌های ضعیف مؤثر است', get: () => settings.perfKillBlurs, set: (v) => { setSetting('perfKillBlurs', v); perfMod.onSettings(); } }),
        ui.rowSwitch({ title: 'Containment (جداسازی لایه‌ها)', get: () => settings.perfContainment, set: (v) => { setSetting('perfContainment', v); perfMod.onSettings(); } }),
        ui.rowAction({ title: 'عملیات', buttons: [['پاک‌سازی فوری', 'broom', '', () => perfMod.actions.clean()], ['نمایش همه پیام‌ها', 'eye', '', () => perfMod.actions.showAll()]] }),
      );
      body.append(t.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: ابزارهای حرفه‌ای
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'pro', title: 'ابزارهای حرفه‌ای',
    render(body) {
      const t1 = ui.section('تمرکز و پیمایش', 'eyeOff');
      t1.body.append(
        ui.rowSwitch({ title: 'حالت تمرکز (Zen)', desc: 'سایدبار و کروم سایت پنهان می‌شود؛ گفتگو در مرکز', get: () => zenMod.actions.on, set: (v) => zenMod.actions.set(v) }),
        ui.rowSwitch({ title: 'جستجو در گفتگو', desc: `میان‌بر ${MOD}+F — با هایلایت و پیمایش نتایج`, get: () => moduleEnabled('search'), set: (v) => setSetting('search', v) }),
        ui.rowAction({ title: 'اجرای سریع', buttons: [
          ['باز کردن جستجو', 'search', '', () => { Sheet.close(); setTimeout(() => searchMod.actions.open(), 150); }],
          ['تمرکز روشن/خاموش', 'eyeOff', '', () => zenMod.actions.toggle()],
        ] }),
      );
      const t2 = ui.section('نوشتن', 'message');
      t2.body.append(
        ui.rowSwitch({ title: 'ذخیرهٔ خودکار پیش‌نویس', desc: 'متن کادر نوشتن بعد از رفرش گم نمی‌شود', get: () => moduleEnabled('draft'), set: (v) => setSetting('draft', v) }),
        ui.rowSwitch({ title: 'بازیابی خودکار پیش‌نویس', desc: 'اگر کادر خالی بود، خودکار پر شود', get: () => settings.draftAutoRestore, set: (v) => setSetting('draftAutoRestore', v) }),
        ui.rowSwitch({ title: 'نقل قول با انتخاب متن', desc: 'متن را انتخاب کن → چیپ «نقل قول» → داخل کادر', get: () => moduleEnabled('quote'), set: (v) => setSetting('quote', v) }),
        ui.rowAction({ title: 'پیش‌نویس', buttons: [
          ['بازیابی همین حالا', 'reset', '', () => draftMod.actions.restore()],
          ['حذف پیش‌نویس', 'trash', 'danger', () => { draftMod.actions.clear(); toast('پیش‌نویس پاک شد', 'info'); }],
        ] }),
      );
      const t3 = ui.section('کارایی و پایداری', 'bolt');
      t3.body.append(
        ui.rowSwitch({ title: 'نگهبان کارایی (Governor)', desc: 'صفحهٔ سنگین → حالت سبک خودکار؛ سبک شد → ترمیم', get: () => moduleEnabled('governor'), set: (v) => setSetting('governor', v) }),
        ui.rowSwitch({ title: 'حالت سبک اجباری', desc: 'برای سیستم‌های ضعیف: حذف تزئینات و انیمیشن‌های سنگین', get: () => !!settings.lite, set: (v) => { setSetting('lite', v); modules.governor?.actions?.auto(v, 'manual'); } }),
        ui.rowCustom((() => {
          const p = elx('div');
          p.style.cssText = 'padding:10px 0;font-size:10.5px;color:var(--au-text-faint);line-height:1.9';
          const s0 = modules.governor?.actions?.stats?.() || {};
          p.innerHTML = `وضعیت فعلی: نودهای صفحه <b class="au-mono" style="color:var(--au-accent)">${s0.nodeCount || '—'}</b>
            · حالت سبک: <b style="color:${s0.autoLite ? 'var(--au-green)' : 'var(--au-text-faint)'}">${s0.autoLite ? 'روشن' : 'خاموش'}</b>
            <br>موتور این نسخه هیچ اسکن کامل DOM و هیچ حلقهٔ خودبیدارشونده‌ای ندارد؛ در تب پس‌زمینه هم کاملاً می‌خوابد.`;
          return p;
        })())
      );
      body.append(t1.root, t2.root, t3.root);
    },
  });

  // ─────────────────────────────────────────────────────────────────────
  // TAB: درباره / میان‌برها
  // ─────────────────────────────────────────────────────────────────────
  Sheet.registerTab({
    id: 'about', title: 'درباره',
    render(body) {
      const t = ui.section('Arena Ultimate', 'logo', `v${VERSION}`);
      const intro = elx('div');
      intro.style.cssText = 'padding:12px 0 4px;font-size:11px;color:var(--au-text-dim);line-height:2';
      intro.innerHTML = `
        سوئیت یکپارچه‌ای که ۶ اسکریپت جدا را در <b style="color:var(--au-text)">یک نوار ابزار شیک</b> ادغام می‌کند:
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;margin-top:8px;font-size:10.5px">
          <span>🪄 کدهای جمع‌شونده</span><span>⚡ بهینه‌ساز DOM</span>
          <span>⧉ کپی شناور</span><span>⬇ اسکرول خودکار</span>
          <span>ف Segoe UI فارسی</span><span>✧ پرامپت خلاصه</span>
        </div>
        <div style="margin-top:10px">همه‌ی تنظیمات در حافظه‌ی Tampermonkey ذخیره می‌شود و روی همه‌ی صفحات <b style="color:var(--au-text)">arena.ai</b> اعمال می‌گردد.</div>`;
      t.body.append(ui.rowCustom(intro));
      t.body.append(ui.rowAction({
        title: 'میان‌برها و ابزارها',
        buttons: [
          ['راهنمای میان‌برها', 'keyboard', '', () => openShortcuts()],
          ['عیب‌یابی', 'bolt', '', () => openDiag()],
          ['پنهان‌کردن نوار', 'eyeOff', 'danger', () => { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); Sheet.close(); }],
        ],
      }));
      body.append(t.root);
    },
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 17 · PALETTE COMMANDS — every meaningful action in one registry
  // ═══════════════════════════════════════════════════════════════════════
  function registerPalette() {
    const C = (c) => palette.register(c);
    // navigation
    Sheet.tabs.forEach((t) => C({ title: 'تنظیمات: ' + t.title, icon: 'sliders', hint: 'مرکز کنترل', keywords: 'settings ' + t.id, run: () => Sheet.open(t.id) }));
    C({ title: 'عیب‌یابی و وضعیت موتور', icon: 'bolt', kbd: '', run: () => openDiag() });
    C({ title: 'راهنمای میان‌برهای صفحه‌کلید', icon: 'keyboard', run: () => openShortcuts() });
    C({ title: 'پنهان‌کردن نوار ابزار', icon: 'eyeOff', run: () => { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); } });
    C({ title: 'ری‌دک نوار (وسط-پایین)', icon: 'dockBottom', run: () => { saveSettings({ pos: null, edge: 'bottom', align: 'center', layout: 'dock', mini: false }); rerenderAll(); } });
    C({ title: 'چیدمان: ستون شیشه‌ای', icon: 'cluster', run: () => { saveSettings({ layout: 'cluster', pos: null, mini: false }); rerenderAll(); } });
    C({ title: 'حالت کوچک نوار', icon: 'mini', run: () => { setSetting('mini', !settings.mini); renderDock(); bindDockDrag(); } });
    // collapse
    C({ title: 'جمع کردن همه‌ی کدها', icon: 'collapseAll', kbd: 'Alt+C', keywords: 'code collapse', run: () => collapseMod.actions.collapseAll() });
    C({ title: 'باز کردن همه‌ی کدها', icon: 'expandAll', kbd: 'Alt+X', keywords: 'code expand', run: () => collapseMod.actions.expandAll() });
    C({ title: 'جمع‌کردن خودکار کدها: روشن/خاموش', icon: 'fold', run: () => setSetting('autoCollapse', !settings.autoCollapse) });
    // copy
    C({ title: 'کپی آخرین پاسخ AI', icon: 'clipboardList', keywords: 'copy markdown', run: () => {
      const list = $$('.bg-surface-primary').filter((n) => kit.isAIMessage(n));
      const last = list[list.length - 1];
      if (!last) return toast('پاسخی پیدا نشد', 'warn');
      kit.copyText(messageMarkdown(last, false)).then((ok) => toast(ok ? 'کپی شد' : 'کپی نشد', ok ? 'success' : 'error'));
    } });
    // scroll
    C({ title: 'اسکرول خودکار: روشن/خاموش', icon: 'scroll', kbd: 'Alt+S', run: () => scrollMod.actions.toggle() });
    C({ title: 'رفتن به ته چت', icon: 'arrowDown', run: () => scrollMod.actions.bottom() });
    C({ title: 'رفتن به بالای چت', icon: 'scroll', run: () => scrollMod.actions.top() });
    // professional tools
    C({ title: 'حالت تمرکز (Zen): روشن/خاموش', icon: 'eyeOff', kbd: 'Alt+Z', keywords: 'focus zen', run: () => zenMod.actions.toggle() });
    C({ title: 'جستجو در گفتگو', icon: 'search', kbd: `${MOD}+F`, keywords: 'find search', run: () => searchMod.actions.open() });
    C({ title: 'بازیابی پیش‌نویس', icon: 'reset', keywords: 'draft restore', run: () => draftMod.actions.restore() });
    C({ title: 'حذف پیش‌نویس', icon: 'trash', keywords: 'draft clear', run: () => { draftMod.actions.clear(); toast('پیش‌نویس پاک شد', 'info'); } });
    C({ title: 'قفل/آزاد کردن نوار (Drag lock)', icon: 'pin', keywords: 'lock drag', run: () => { setSetting('locked', !settings.locked); toast(settings.locked ? 'نوار قفل شد (Alt+درگ برای جابه‌جایی)' : 'قفل نوار باز شد', 'success'); } });
    C({ title: 'حالت سبک اجباری: روشن/خاموش', icon: 'bolt', keywords: 'lite performance', run: () => modules.governor?.actions?.toggle?.() });
    // perf
    C({ title: 'حالت سبک: روشن/خاموش', icon: 'bolt', keywords: 'performance optimizer', run: () => perfMod.actions.enable(!moduleEnabled('perf')) });
    C({ title: 'پاک‌سازی فوری DOM', icon: 'broom', run: () => perfMod.actions.clean() });
    // font
    C({ title: 'فونت فارسی بزرگ‌تر', icon: 'zoomIn', kbd: 'Alt+Shift+=', run: () => fontMod.actions.setFa(settings.fontFaScale + 5) });
    C({ title: 'فونت فارسی کوچک‌تر', icon: 'zoomOut', kbd: 'Alt+Shift+−', run: () => fontMod.actions.setFa(settings.fontFaScale - 5) });
    C({ title: 'ریست اندازه‌ها (۱۰۰٪)', icon: 'reset', kbd: 'Alt+0', run: () => fontMod.actions.reset() });
    // prompt
    C({ title: 'درج پرامپت خلاصه در کادر', icon: 'sendPlus', kbd: 'Alt+P', run: () => promptMod.actions.insert() });
    C({ title: 'ویرایش پرامپت خلاصه', icon: 'sliders', run: () => Sheet.open('prompt') });

  }
  registerPalette();

  // ═══════════════════════════════════════════════════════════════════════
  // 18 · GLOBAL HOTKEYS (suite level)
  // ═══════════════════════════════════════════════════════════════════════
  hotkey('alt+t', () => Sheet.toggle());
  // alt+1…6 = quick-open widget menus
  hotkey('alt+1', () => openMenuById('collapse'));
  hotkey('alt+2', () => openMenuById('copy'));
  hotkey('alt+3', () => openMenuById('scroll'));
  hotkey('alt+4', () => openMenuById('perf'));
  hotkey('alt+5', () => openMenuById('font'));
  hotkey('alt+6', () => openMenuById('prompt'));
  function openMenuById(id) {
    const b = state.dockEl?.querySelector(`[data-widget="${id}"]`);
    b?.click();
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 19 · SETTINGS FAN-OUT — one change, everyone listens
  // ═══════════════════════════════════════════════════════════════════════
  // Which settings keys each module actually reacts to.
  const MODULE_DEPS = {
    collapse: ['collapse', 'autoCollapse', 'collapseHints', 'collapseShowFooter', 'copy', 'copyCodeColumn'],
    copy: ['copy', 'copyUser', 'copyAi', 'copyAiCarousel', 'copyCodeColumn'],
    scroll: ['scroll', 'scrollStartOn', 'scrollNearPx'],
    perf: ['perf', 'perfVisibleMessages', 'perfFlatten', 'perfKillTransitions', 'perfKillBlurs', 'perfContainment', 'perfAutoClean'],
    font: ['font', 'fontFaScale', 'fontZoom'],
    prompt: ['prompt', 'promptText', 'promptSelector', 'promptAutoSend'],
    draft: ['draft', 'draftAutoRestore'],
    quote: ['quote'],
    search: ['search'],
    zen: ['zen'],
    governor: ['governor', 'lite'],
    outline: ['outline'],
    // v1.4.0 labs
    meter: ['meter'],
    voice: ['voice', 'voiceLang'],
    reading: ['reading'],
    export: ['exportFormat'],
    library: ['library'],
    bookmarks: ['bookmarks'],
    stats: ['stats'],
    diff: ['diff'],
    vars: ['vars'],
    notes: ['notes'],
  };

  const dirty = new Set();
  let flushTimer = null;

  function markDirty(key) {
    const global = ['layout', 'mini', 'opacity', 'hud', 'toolbarHidden', 'launcher', 'pos', 'edge', 'align', 'locked', 'snap', 'hotkeys', 'hiddenModules'];
    if (key === '*' || global.includes(key)) {
      Object.keys(MODULE_DEPS).forEach((m) => dirty.add(m));
      return;
    }
    for (const m in MODULE_DEPS) if (MODULE_DEPS[m].includes(key)) dirty.add(m);
  }

  function flushDirty() {
    const list = [...dirty];
    dirty.clear();
    if (!list.length) return;
    for (const name of list) {
      try { modules[name]?.onSettings?.(); }
      catch (e) { console.warn('[AU] module settings error', name, e); pushErr(e.message, 'onSettings:' + name); }
    }
    if (state.dockEl) {
      state.dockEl.dataset.layout = settings.layout;
      state.dockEl.classList.toggle('au-mini', !!settings.mini);
      applyToolbarVisibility();
      applyDockPosition();
    }
    HUD.refresh();
  }

  bus.on('settings:change', ({ key }) => {
    markDirty(key || '*');
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flushDirty, 140);   // coalesce bursts (slider drags)
  });

  // ═══════════════════════════════════════════════════════════════════════
  // 20 · REACTIVITY — one MutationObserver + one rAF frame loop
  // ═══════════════════════════════════════════════════════════════════════
  let settleTimer = null;
  let lastUrl = location.href;

  /**
   * ═══ OVERLAY JANITOR (v1.4.0) ═══════════════════════════════════════════
   * A full-screen AU overlay that stayed mounted and interactive is the most
   * destructive failure mode there is: it swallows every wheel event (so the
   * page "can't scroll any more") and every click. Users hit this after long
   * sessions where a menu/sheet/palette was closed by a route change instead
   * of by its own handler.
   *
   * The janitor reconciles overlays with their owning state every 1.6s and
   * force-removes anything that is not logically open.
   * ═══════════════════════════════════════════════════════════════════════ */
  const janitorStats = { swept: 0, last: 0, runs: 0 };

  /**
   * Overlay janitor — deliberately CHEAP.
   * Every tick does only two property reads; the expensive full-screen scan
   * (getComputedStyle + rects) runs at most once every 5th tick and only while
   * something is actually open. Idle cost: ~2 string compares.
   */
  function sweepOverlays(deep = false) {
    try {
      const root = document.getElementById('au-root');
      if (!root) return;

      // ── cheap invariants (always) ──────────────────────────────────────
      if (root.style.pointerEvents !== 'none') root.style.pointerEvents = 'none';

      const sheet = document.querySelector('.au-sheet');
      const sheetOpen = !!(sheet && sheet.classList.contains('au-open'));
      const menuOpen = !!state.openMenu;
      const modalOpen = !!state.paletteOpen || !!document.querySelector('.au-modal-bg');
      const anyOpen = sheetOpen || menuOpen || modalOpen;
      janitorStats.runs++;

      // fast path: nothing open → nothing can be orphaned
      if (!anyOpen && !deep) {
        const orphan = document.querySelector('#au-root .au-menu, #au-root .au-modal-bg');
        if (!orphan) return;                       // ← the common case: 2 reads, done
      }

      // ── orphan removal ────────────────────────────────────────────────
      if (!state.paletteOpen) {
        document.querySelectorAll('#au-root .au-modal-bg').forEach((bg) => {
          if (bg.querySelector('.au-palette') && state.paletteOpen) return;
          if (bg.dataset.auKeep === '1') return;
          bg.remove(); janitorStats.swept++;
        });
      }
      document.querySelectorAll('#au-root .au-menu').forEach((m) => {
        if (state.openMenu && state.openMenu.el === m) return;
        if (m.classList.contains('au-open')) return;
        m.remove(); janitorStats.swept++;
      });
      if (sheet && !sheetOpen && !sheet.hidden) { sheet.hidden = true; janitorStats.swept++; }
      const sheetBg = document.querySelector('.au-sheet-bg');
      if (sheetBg && !sheetOpen && !sheetBg.hidden) { sheetBg.hidden = true; janitorStats.swept++; }

      // ── deep scan: only every 5th tick while an overlay is open ───────
      if (!deep || (janitorStats.runs % 5 !== 0)) return;
      document.querySelectorAll('#au-root .au-hit').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.pointerEvents === 'none') return;
        const r = el.getBoundingClientRect();
        const covers = r.width * r.height > innerWidth * innerHeight * 0.8;
        const invisible = (cs.opacity !== '' && +cs.opacity === 0) || cs.visibility === 'hidden' || cs.display === 'none';
        const owned = el.classList.contains('au-open') ||
          (state.openMenu && state.openMenu.el === el) ||
          (state.paletteOpen && el.classList.contains('au-palette')) ||
          el.closest('.au-sheet.au-open') || el.closest('.au-modal-bg');
        if (covers && invisible && !owned) { el.style.pointerEvents = 'none'; janitorStats.swept++; }
      });
      janitorStats.last = Date.now();
    } catch (e) { pushErr(e.message, 'janitor'); }
  }

  function startJanitor() {
    // 4s cadence: overlays are also swept on every close + route change, which
    // catches 99% of orphans immediately. The timer is only a safety net.
    setInterval(() => {
      if (!alive() || document.hidden) return;
      if (Date.now() - lastInput() > 8000) return;   // idle page → skip
      sweepOverlays(true);
    }, 4000);
    ['popstate', 'hashchange'].forEach((ev) => window.addEventListener(ev, () => setTimeout(() => sweepOverlays(true), 150)));
    // immediate sweep right after any menu/sheet closes (the real orphan source)
    bus.on('overlay:closed', () => setTimeout(() => sweepOverlays(true), 240));
    setTimeout(() => sweepOverlays(true), 1200);
  }

  function overlayOpen() {
    return !!(state.openMenu ||
      document.querySelector('.au-menu.au-open, .au-sheet.au-open, .au-modal-bg, .au-confirm-bg'));
  }

  function runSettle() {
    if (!alive() || !state.started) return;
    if (overlayOpen()) { state._settleWhileOpen = true; return; }  // never fight the user's menu
    const t0 = performance.now();
    try {
      if (!document.getElementById('au-root')) rebuildUI();
      // NOTE: 'scroll' MUST be here. It used to be woken only by the text
      // ticker (characterData), so messages inserted as new nodes (childList)
      // never re-pinned the view — the "auto-scroll dies after a while" bug.
      for (const name of ['scroll', 'collapse', 'copy', 'perf', 'draft']) {
        try { modules[name]?.onSettle?.(); } catch (e) { console.warn('[AU] settle error', name, e); }
      }
      // incremental: only new code blocks; full reconcile at most every 6s
      try { blockKit.scanNew(); } catch (_) {}
    } finally {
      // two-strike budget → shed decorations; 5 fast passes → recover
      const cost = performance.now() - t0;
      const g = modules.governor?.actions;
      if (!g) return;
      if (cost > 45) {
        state._slow = (state._slow || 0) + 1;
        state._fast = 0;
        if (state._slow >= 2) { g.auto(true, `settle ${cost.toFixed(0)}ms`); state._slow = 0; }
      } else if (cost < 12) {
        state._fast = (state._fast || 0) + 1;
        state._slow = 0;
        if (state._fast >= 5 && g.lite && !settings.lite) { g.auto(false, 'recovered'); state._fast = 0; }
      }
    }
  }

  function scheduleSettle() {
    if (!alive()) return;                            // page torn down / bfcache
    if (document.hidden) return;                     // never work in background tabs
    if (overlayOpen()) { state._settleWhileOpen = true; return; }

    // avalanche protector: >12 settles / 3s → exponential back-off
    const t = Date.now();
    state._settleTimes = (state._settleTimes || []).filter((x) => t - x < 3000);
    state._settleTimes.push(t);
    const storm = state._settleTimes.length;
    const delay = storm > 12 ? Math.min(4000, 220 * Math.pow(2, Math.min(5, storm - 12))) : 220;

    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      (window.requestIdleCallback || setTimeout)(() => runSettle(), { timeout: 900 });
    }, delay);
  }

  /** After any overlay closes, flush the work we intentionally deferred. */
  function resumeAfterOverlay() {
    if (!state._settleWhileOpen) return;
    state._settleWhileOpen = false;
    state._settleTimes = [];
    scheduleSettle();
  }

  // frame loop (scroll / resize) — runs only on real input & only while visible
  let frameQueued = false;
  let lastFrameAt = 0;
  function onFrame() {
    if (frameQueued || document.hidden || !state.started) return;
    const t = performance.now();
    if (t - lastFrameAt < 16) return;               // hard cap ~60fps
    frameQueued = true;
    raf(() => {
      frameQueued = false;
      lastFrameAt = performance.now();
      if (document.hidden) return;
      const lite = document.body.classList.contains('au-lite');
      try { modules.copy?.onFrame?.(); } catch (_) {}     // chips are light; keep them
      if (!lite) try { modules.collapse?.onFrame?.(); } catch (_) {}  // rails need rects
      autoHideTick();
    });
  }

  // hide-on-scroll
  let hideTimer = null, lastVpTop = 0;
  function autoHideTick() {
    if (!settings.autoHide || !state.dockEl || state.openMenu || state.hoverToolbar) return;
    const vp = kit.getScrollViewport();
    const top = vp ? vp.scrollTop : window.scrollY;
    const delta = top - lastVpTop;
    lastVpTop = top;
    if (delta > 8) state.dockEl.classList.add('au-autohide');
    else if (delta < -8) state.dockEl.classList.remove('au-autohide');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => state.dockEl?.classList.remove('au-autohide'), 900);
  }

  function bindGlobalListeners() {
    // scroll: cheap — invalidate cached geometry + schedule ONE rAF (no DOM scans)
    window.addEventListener('scroll', () => {
      kit.invalidateZone();
      onFrame();
    }, { passive: true, capture: true });
    window.addEventListener('resize', () => {
      kit.invalidateZone();
      onFrame(); applyDockPosition(); HUD.refresh();
    }, { passive: true });

    document.addEventListener('pointerdown', () => {}, true);
    document.addEventListener('pointerenter', () => {}, true);

    // hover state (dock de-autohides)
    document.addEventListener('pointerover', (e) => {
      const over = !!e.target.closest?.('.au-dock, .au-menu');
      if (over !== state.hoverToolbar) {
        state.hoverToolbar = over;
        if (over) state.dockEl?.classList.remove('au-autohide');
      }
    }, true);

    // SPA navigation watcher
    setInterval(() => {
      if (!alive()) return;
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        logEvent('nav ' + lastUrl.slice(0, 80));
        scheduleSettle();
      }
    }, 900);

    // error guard — never let a module kill the page
    window.addEventListener('error', (e) => {
      if (String(e?.message || '').includes('AU_')) logEvent('err ' + e.message);
    });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 21 · BOOT — bullet-proof, zero-dependency on the composer
  // ───────────────────────────────────────────────────────────────────────
  // v1.0.1 lesson learned: the old boot waited for `form textarea` to appear.
  // If Arena's composer changed shape (or is rendered late), the whole suite
  // silently never started. New model:
  //
  //   Phase 1 · SHELL  — the instant <body> exists: inject CSS + build the
  //                      toolbar inside our own #au-root. ALWAYS happens.
  //   Phase 2 · MODULES— only when the tab is visible (hydration safety):
  //                      start observers, rails, chips, etc.
  //   Phase 3 · WATCHDOG — every 2s: if React (or anything) removed our root
  //                      or dock, rebuild it. If modules never started, retry.
  // ═══════════════════════════════════════════════════════════════════════
  const bootState = {
    shellStarted: false,
    modulesStarted: false,
    hotkeysInstalled: false,
    listenersBound: false,
    watchdog: null,
  };

  function ensureBodyThen(fn) {
    if (document.body) return fn();
    const mo = new MutationObserver(() => {
      if (document.body) { mo.disconnect(); fn(); }
    });
    mo.observe(document.documentElement, { childList: true });
    // DOMContentLoaded safety net (some engines fire it before our observer)
    document.addEventListener('DOMContentLoaded', () => {
      try { mo.disconnect(); } catch (_) {}
      if (document.body) fn();
    }, { once: true });
  }

  // ── ultra-early badge: visible proof the script is alive (<50ms) ──
  function ensureEarlyBadge() {
    try {
      if (document.getElementById('au-early')) return;
      const b = document.createElement('div');
      b.id = 'au-early';
      b.textContent = 'AU';
      b.title = 'Arena Ultimate — در حال بارگذاری…';
      // CSSOM inline (CSP-proof) so the badge is ALWAYS visible, stylesheet or not
      const st = (k, v) => { try { b.style[k] = v; } catch (_) {} };
      st('position', 'fixed'); st('left', '12px'); st('bottom', '12px'); st('zIndex', '2147483600');
      st('width', '44px'); st('height', '44px'); st('borderRadius', '50%');
      st('display', 'flex'); st('alignItems', 'center'); st('justifyContent', 'center');
      st('background', '#e9c176'); st('color', '#241a09'); st('fontWeight', '800');
      st('fontSize', '13px'); st('fontFamily', 'system-ui, sans-serif');
      st('boxShadow', '0 8px 26px rgba(0,0,0,.5)'); st('opacity', '0.95'); st('pointerEvents', 'none');
      st('letterSpacing', '.3px');
      (document.body || document.documentElement).appendChild(b);
    } catch (_) {}
  }
  function removeEarlyBadge() { try { document.getElementById('au-early')?.remove(); } catch (_) {} }

  function phase(p) {
    try { document.documentElement.setAttribute('data-au-phase', p); } catch (_) {}
  }

  function buildShell() {
    ensureRoot();
    renderDock();
    bindDockDrag();
    applyToolbarVisibility();
    HUD.refresh();
    applyDockPosition();
    try { emergencyRefresh(); } catch (_) {}   // CSP lane can style the new shell immediately
    removeEarlyBadge();
    phase('shell');
  }

  function rebuildUI() {
    setTimeout(() => { try { emergencyRefresh(); } catch (_) {} }, 0);
    ensureRoot();
    renderDock();
    bindDockDrag();
    applyToolbarVisibility();
    HUD.refresh();
    applyDockPosition();
  }

  /** True when a node belongs to our own UI (prevents observer self-loops). */
  function isOurs(node) {
    const elNode = node.nodeType === 1 ? node : node.parentElement;
    if (!elNode) return false;
    return !!(elNode.closest && elNode.closest('#au-root, .au-toasts, .au-menu, .au-sheet, .au-quote, .au-draft, .au-search, .au-guide'));
  }

  function startObservers() {
    // ONE observer for the whole suite. Key anti-freeze rules:
    //  · our own mutations are ignored  → no feedback loop
    //  · text-only stream updates collapse into one throttled settle (not per token)
    if (state._mo) return;
    state._mo = new MutationObserver((muts) => {
      let relevant = false;
      for (const m of muts) {
        if (m.type === 'childList') {
          for (const n of m.addedNodes) {
            if (n.nodeType === 1 && !isOurs(n)) { relevant = true; break; }
          }
          if (!relevant) {
            for (const n of m.removedNodes) {
              if (n.nodeType === 1 && !isOurs(n)) { relevant = true; break; }
            }
          }
        } else if (m.type === 'characterData') {
          // streaming text — handled by the throttled ticker, not per-token
          state._textDirty = true;
        }
        if (relevant) break;
      }
      if (relevant) scheduleSettle();
    });
    state._mo.observe(document.body, { childList: true, subtree: true, characterData: true });

    // streaming ticker: cheap, 1×/sec, only while visible & enabled
    setInterval(() => {
      if (!alive() || document.hidden) return;
      if (!state._textDirty) return;
      state._textDirty = false;
      modules.scroll?.onSettle?.();          // keep "stick to bottom" accurate
      if (!document.body.classList.contains('au-lite')) modules.copy?.onFrame?.();
    }, 1000);

    // initial settle passes (hydration ladder — cheap, idempotent)
    scheduleSettle();
    setTimeout(scheduleSettle, 1200);
    setTimeout(scheduleSettle, 3200);
  }

  function startModules() {
    for (const name of Object.keys(modules)) {
      try { modules[name].init?.(); logEvent('init ' + name); }
      catch (e) { console.warn('[AU] init error', name, e); logEvent('init-error ' + name); }
    }
    // HUD segments (Map registry → idempotent)
    HUD.register('scroll', () => ({
      html: `${icon(scrollMod.actions.stick ? 'scroll' : 'pause', 13)}<span>${scrollMod.actions.stick ? 'اسکرول' : 'مکث'}</span>`,
      on: scrollMod.actions.stick,
      title: 'اسکرول خودکار — کلیک = تغییر',
      onClick: () => scrollMod.actions.toggle(),
    }));
    HUD.register('perf', () => {
      if (!moduleEnabled('perf')) return null;
      return {
        html: `${icon('bolt', 13)}<span class="au-mono">${perfMod.status()}</span>`,
        on: true,
        title: 'پیام‌های نمایان / کل — کلیک = پاک‌سازی',
        onClick: () => perfMod.actions.clean(),
      };
    });
    HUD.register('cmd', () => ({ html: `<span class="au-mono">${MOD}+K</span>`, title: 'پالت فرمان', onClick: () => palette.open() }));
    HUD.refresh();
  }

  function startModulesPhase() {
    if (bootState.modulesStarted) return;
    if (!isVisibleTab()) { state.pendingStart = true; return; }
    bootState.modulesStarted = true;
    state.started = true;
    startModules();
    startObservers();
    startJanitor();
    logEvent('modules started');
    console.info('%c[AU] modules ready', 'color:#34d399');
  }

  function startWatchdog() {
    if (bootState.watchdog) return;
    bootState.watchdog = setInterval(() => {
      try {
        if (!alive()) return;
        const root = document.getElementById('au-root');
        // 0) root exists but was re-parented / body swapped → re-home it
        try { rehomeRoot(); } catch (_) {}
        // 1) our root got wiped (React full re-render / SPA shell swap)
        if (!root) {
          console.warn('[AU] root missing — rebuilding');
          bootState.shellStarted = false;
          bootSuite();
          return;
        }
        // 2) dock missing but should be visible
        if (!state.toolbarHidden && !root.querySelector('.au-dock')) {
          renderDock(); bindDockDrag(); applyToolbarVisibility();
        }
        // 2b) dock exists but lost its drag handlers (React adopted nodes)
        const dock = root.querySelector('.au-dock');
        if (dock && !dock.dataset.auDragBound) bindDockDrag();
        // 3) hidden toolbar but launcher lost
        if (state.toolbarHidden && settings.launcher && !root.querySelector('.au-launcher')) {
          applyToolbarVisibility();
        }
        // 4) modules never started (tab was hidden at boot)
        if (!bootState.modulesStarted && isVisibleTab()) startModulesPhase();
      } catch (e) { console.warn('[AU] watchdog', e); }
    }, 2000);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 21.5 · HEALTH CHECK + RESCUE PANEL
  // ═══════════════════════════════════════════════════════════════════════
  function dockVisible() {
    const d = document.querySelector('.au-dock');
    if (!d || !d.isConnected) return false;
    try {
      const cs = getComputedStyle(d);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      if (parseFloat(cs.opacity) < 0.03) return false;
      const r = d.getBoundingClientRect();
      // zero-size rect = "layout not measurable" (headless / pre-paint), NOT hidden
      if (!r.width || !r.height) return true;
      return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    } catch (_) { return true; }
  }

  function health() {
    return {
      version: VERSION,
      url: location.href.slice(0, 120),
      phase: document.documentElement.getAttribute('data-au-phase') || '—',
      styles: { lane: styleState.lane, ok: styleState.ok },
      root: !!document.getElementById('au-root'),
      dock: !!document.querySelector('.au-dock'),
      dockVisible: dockVisible(),
      launcher: !!document.querySelector('.au-launcher'),
      modules: bootState.modulesStarted,
      widgets: document.querySelectorAll('.au-dock .au-btn').length,
      codeBlocks: document.querySelectorAll('[data-code-block="true"]').length,
      composer: !!document.querySelector('form textarea, form [contenteditable="true"]'),
      errors: errBuf.slice(-6),
    };
  }

  function row(ok, label, hint) {
    return `<div class="au-keyrow" style="direction:rtl">
      <span>${ok ? '✅' : '❌'} ${label}</span>
      <b style="font-size:10px;color:${ok ? 'var(--au-green)' : 'var(--au-red)'};font-family:var(--au-mono)">${hint || (ok ? 'OK' : 'FAIL')}</b>
    </div>`;
  }

  function openRescue(reason) {
    try {
      const h = health();
      const errs = h.errors.map((e) => `${e.t} ${e.what}`).join('\n') || '—';
      const report = `Arena Ultimate v${VERSION} — health report\n${JSON.stringify({ ...h, errors: undefined }, null, 2)}\n\nErrors:\n${errs}`;
      const { el: m } = modal(`
        <h3><span class="au-ic">${icon('bolt', 18)}</span>مرکز نجات و سلامت — v${VERSION}</h3>
        <p class="au-muted">
          اگر این پنجره را می‌بینی، یعنی اسکریپت <b>اجرا شده</b>. این چک‌لیست دقیقاً می‌گوید کجا گیر کرده.
          ${reason ? `<br><b style="color:var(--au-amber)">دلیل باز شدن: ${reason}</b>` : ''}
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11px">
          ${row(!!h.styles.ok, 'استایل‌ها', h.styles.lane)}
          ${row(h.root, 'ریشه UI', h.root ? 'ok' : 'missing')}
          ${row(h.dock, 'نوار ابزار', h.dock ? `${h.widgets} دکمه` : 'missing')}
          ${row(h.dockVisible, 'قابل دیدن بودن', h.dockVisible ? 'visible' : 'hidden/offscreen')}
          ${row(h.modules, 'ماژول‌ها', h.modules ? 'running' : 'not started')}
          ${row(h.composer, 'کادر چت', h.composer ? 'found' : 'not found (بعضی صفحات ندارند)')}
        </div>
        <h4 style="margin:14px 0 6px;font-size:12px">خطاهای اخیر</h4>
        <div style="font-family:var(--au-mono);font-size:10px;direction:ltr;color:var(--au-text-dim);max-height:110px;overflow:auto;line-height:1.7;white-space:pre-wrap">${errs}</div>
        <div class="au-inline-actions" style="padding:14px 0 0">
          <button class="au-act" data-act="fix">${icon('reset', 13)} تعمیر فوری</button>
          <button class="au-act" data-act="rebuild">${icon('layers', 13)} بازسازی کامل</button>
          <button class="au-act" data-act="safe">${icon('eyeOff', 13)} حالت ایمن</button>
          <button class="au-act" data-act="copy">${icon('copy', 13)} کپی گزارش</button>
          <button class="au-act" data-act="reset" data-danger="1">${icon('trash', 13)} ریست تنظیمات</button>
        </div>
        <p class="au-muted" style="margin-top:10px;font-size:10px">
          میان‌بر این پنل: <span class="au-kbd">Alt</span>+<span class="au-kbd">Shift</span>+<span class="au-kbd">D</span>
          · از کنسول: <span class="au-mono">ArenaUltimate.health()</span>
        </p>`, {});
      m.querySelector('[data-act="fix"]').addEventListener('click', () => { quickFix(); m.parentElement.remove(); });
      m.querySelector('[data-act="rebuild"]').addEventListener('click', () => { hardRebuild(); m.parentElement.remove(); });
      m.querySelector('[data-act="safe"]').addEventListener('click', () => { safeMode(); m.parentElement.remove(); });
      m.querySelector('[data-act="reset"]').addEventListener('click', () => { store.del(STORE_KEY); location.reload(); });
      m.querySelector('[data-act="copy"]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(report); toast('گزارش کپی شد', 'success'); }
        catch (_) { console.log(report); toast('در کنسول چاپ شد', 'info'); }
      });
    } catch (e) {
      console.error('[AU] rescue panel failed', e);
      alert('Arena Ultimate v' + VERSION + '\nhealth=' + JSON.stringify(health()));
    }
  }

  /** Non-destructive repair: reset position/visibility, re-inject styles, rebuild. */
  function quickFix() {
    saveSettings({ pos: null, edge: 'bottom', align: 'end', layout: 'dock', mini: false, toolbarHidden: false, opacity: 0.96, launcher: true });
    injectCSS(true);
    hardRebuild();
    setTimeout(() => {
      if (!dockVisible()) openRescue('پس از تعمیر سریع هنوز دیده نمی‌شود');
      else toast('نوار بازیابی شد', 'success');
    }, 500);
  }

  /** Nuclear repair: rebuild every node from scratch (with loop protection). */
  function hardRebuild() {
    const t = Date.now();
    state._rebuilds = (state._rebuilds || []).filter((x) => t - x < 15000);
    if (state._rebuilds.length >= 3) {
      pushErr('rebuild-loop stopped', 'hardRebuild');
      openRescue('بازسازی مکرر متوقف شد تا حلقه ایجاد نشود');
      return false;
    }
    state._rebuilds.push(t);
    try {
      document.getElementById('au-root')?.remove();
      ROOT = null;
      bootState.shellStarted = false;
      bootState.hotkeysInstalled = bootState.hotkeysInstalled; // hotkeys stay bound once
      injectCSS(true);
      bootSuite();
      bindDockDrag();
      phase('ready');
      toast('UI بازسازی شد', 'success', 1800);
      return true;
    } catch (e) { pushErr(e.stack || e.message, 'hardRebuild'); openRescue('خرابی در بازسازی'); return false; }
  }

  /** Safe mode: only the toolbar + settings, all optional modules off. */
  function safeMode() {
    const optional = ['perf', 'font', 'scroll', 'copy', 'quote', 'draft', 'search', 'tools', 'governor', 'outline'];
    saveSettings({ hiddenModules: [...new Set([...(settings.hiddenModules || []), ...optional])], lite: true, toolbarHidden: false, pos: null, mini: false, opacity: 1 });
    optional.forEach((k) => { try { settings[k] = false; } catch (_) {} });
    hardRebuild();
    toast('حالت ایمن فعال شد — فقط نوار و تنظیمات', 'warn', 3000);
  }

  /** Post-boot verification: guarantees a visible toolbar or explains why not. */
  function verifyBoot() {
    try {
      if (!bootState.shellStarted) { bootSuite(); }
      if (settings.toolbarHidden) { /* user hid it on purpose — launcher must exist */ }
      let tries = 0;
      const check = () => {
        tries++;
        const okNow = settings.toolbarHidden
          ? !!document.querySelector('.au-launcher')
          : dockVisible();
        if (okNow) { phase('ready'); return; }
        if (tries === 1) {                       // silent self-heal: position/visibility only
          console.warn('[AU] self-heal: resetting position state');
          saveSettings({ pos: null, edge: 'bottom', align: 'end', mini: false, toolbarHidden: false, opacity: 0.96 });
          applyDockPosition();
          setTimeout(check, 500);
        } else if (tries === 2) {
          console.warn('[AU] self-heal round 2 → rebuild');
          if (hardRebuild() !== false) setTimeout(check, 700);
        } else {
          openRescue('نوار پس از سه تلاش خودکار دیده نشد');
        }
      };
      setTimeout(check, 600);
    } catch (e) { pushErr(e.stack || e.message, 'verifyBoot'); }
  }

  // register the overlay→settle bridge once
  _resumeCb = resumeAfterOverlay;

  function bootSuite() {
    if (bootState.shellStarted) return;
    bootState.shellStarted = true;
    phase('booting');

    try {
      const ok = injectCSS(true);
      phase(ok ? 'styled' : 'style-failed');
      if (!ok) pushErr('style pipeline failed (CSP?)', 'injectCSS');
    } catch (e) { console.warn('[AU] css inject failed', e); pushErr(e.message, 'injectCSS'); }

    try { buildShell(); }
    catch (e) {
      // last-resort: raw fallback pill so the user always sees *something*
      console.error('[AU] shell build failed', e);
      try {
        const f = elx('div', 'au-launcher au-hit');
        f.innerHTML = '<b style="font:700 13px system-ui">AU</b>';
        f.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#e9c176;color:#241a09;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.5)';
        f.title = 'Arena Ultimate — بازسازی نوار';
        f.onclick = () => { bootState.shellStarted = false; f.remove(); bootSuite(); };
        document.body.appendChild(f);
      } catch (_) {}
    }

    try {
      if (!bootState.hotkeysInstalled) { installHotkeys(); bootState.hotkeysInstalled = true; }
    } catch (e) { console.warn('[AU] hotkeys failed', e); }

    try {
      if (!bootState.listenersBound) { bindGlobalListeners(); bootState.listenersBound = true; }
    } catch (e) { console.warn('[AU] listeners failed', e); }

    document.documentElement.setAttribute('data-au', VERSION);
    console.info(`%c[AU] shell ready · v${VERSION} · dock=${!!document.querySelector('.au-dock')}`, 'color:#e9c176;font-weight:bold');

    // attention pulse + one-time welcome toast so the user instantly spots the toolbar
    try {
      const d = document.querySelector('.au-dock');
      if (d) { d.classList.add('au-hop'); setTimeout(() => d.classList.remove('au-hop'), 600); }
      if (d && !bootState.seenWelcome) {
        bootState.seenWelcome = true;
        setTimeout(() => toast('Arena Ultimate فعال شد — نوار پایین صفحه ⤓', 'success', 3200), 600);
      }
    } catch (_) {}

    startModulesPhase();
    startWatchdog();
    verifyBoot();
  }

  // tab visibility: modules may only touch React-managed DOM while visible
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (state.pendingStart && !bootState.modulesStarted) {
      state.pendingStart = false;
      startModulesPhase();
    }
    if (!bootState.shellStarted) bootSuite();
  });

  // manual rescue — type ArenaUltimate.boot() in the console
  function manualBoot() {
    bootState.shellStarted = false;
    bootSuite();
    return 'booted';
  }

  // ── entry ────────────────────────────────────────────────────────────
  // document-start: html exists but body is usually still null. We can
  // already inject styles and show the early badge, so the user gets visual
  // feedback within milliseconds of the page starting to load.
  try {
    injectCSS(false);
    ensureEarlyBadge();
    phase('early');
  } catch (_) {}

  const bootEntry = () => {
    bootSuite();
    // ultra-early safety: if the SPA nukes <body> content on route change
    setTimeout(() => {
      if (document.body && !document.getElementById('au-root')) { bootState.shellStarted = false; bootSuite(); }
    }, 3000);
    // late re-verify (slow networks / late hydration)
    setTimeout(verifyBoot, 4000);
  };

  if (IN_FRAME) {
    // never boot the suite inside ad/utility iframes — but DO boot if this
    // frame actually hosts the arena app (composer shows up).
    let guard = 0;
    const t = setInterval(() => {
      guard++;
      if (!IN_FRAME || document.querySelector('form textarea, form [contenteditable="true"]')) {
        clearInterval(t);
        ensureBodyThen(bootEntry);
      } else if (guard > 20) {
        clearInterval(t);
      }
    }, 500);
  } else {
    ensureBodyThen(bootEntry);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 22 · PUBLIC API — for power users & debugging
  // ═══════════════════════════════════════════════════════════════════════
  const api = {
    version: VERSION,
    loaded: false,
    get settings() { return { ...settings }; },
    set: (k, v) => { if (k in DEFAULTS) { setSetting(k, v); return true; } return false; },
    toggleModule: (id) => { setSetting(id, !settings[id]); modules[id]?.onSettings?.(); return settings[id]; },
    openSettings: (tab) => Sheet.open(tab),
    i18n: { get lang() { return 'fa'; }, get isEn() { return false; }, t: (s) => s },
    // v1.4.0 labs surface (handy from the console)
    exportConvo: (fmt) => { if (fmt) setSetting('exportFormat', fmt); return exportMod.actions.download(); },
    composerDebug: () => kit.composerDebug(),
    composerTest: async () => {
      const ed = kit.getComposer();
      if (!ed) return { ok: false, reason: 'no composer found' };
      const res = await kit.writeComposer(ed, (ed.value ?? ed.textContent ?? '') .toString());
      return { ok: res.ok, strategy: res.strategy, tag: ed.tagName, editable: ed.getAttribute('contenteditable') };
    },
    palette: () => palette.open(),
    toast,
    diag: openDiag,
    shortcuts: openShortcuts,
    modules,
    actions: {
      collapseAll: () => collapseMod.actions.collapseAll(),
      expandAll: () => collapseMod.actions.expandAll(),
      copyLastAI: () => {
        const list = $$('.bg-surface-primary').filter((n) => kit.isAIMessage(n));
        const last = list[list.length - 1];
        if (!last) return toast('پاسخی پیدا نشد', 'warn');
        kit.copyText(messageMarkdown(last, false)).then((ok) => toast(ok ? 'کپی شد' : 'کپی نشد', ok ? 'success' : 'error'));
      },
      scrollToggle: () => scrollMod.actions.toggle(),
      scrollBottom: () => scrollMod.actions.bottom(),
      insertPrompt: () => promptMod.actions.insert(),
      perfEnable: (v) => perfMod.actions.enable(v !== false),
    },
    boot: manualBoot,
    health,
    rescue: () => openRescue('دستی'),
    safeMode,
    quickFix,
    rebuild: hardRebuild,
    hideToolbar() { state.toolbarHidden = true; saveSettings({ toolbarHidden: true }); applyToolbarVisibility(); },
    showToolbar() { state.toolbarHidden = false; saveSettings({ toolbarHidden: false }); applyToolbarVisibility(); },
    _debug: Object.assign(() => ({ settings, modules, state, blocks: blockKit.map.size }), {
      sheetOpen: (t) => Sheet.open(t),
      sheetClose: () => Sheet.close(),
    }),
  };
  // IMPORTANT: assign the object itself. Object.assign would flatten live
  // getters (api.settings / api.modules) into stale snapshots — that bug made
  // safe-mode / settings look like they never applied.
  try { api.loaded = true; W.ArenaUltimate = api; } catch (_) {}

  console.log(`%c[AU] Arena Ultimate v${VERSION} loaded`, 'color:#e9c176;font-weight:bold');

  } catch (__fatal) {
    // ═════════════════════════════════════════════════════════════════════
    // LAST LINE OF DEFENCE — nothing may fail silently.
    // ═════════════════════════════════════════════════════════════════════
    try { window.__AU_FATAL__ = __fatal; } catch (_) {}
    try { console.error('%c[AU] FATAL — Arena Ultimate crashed on load', 'color:#f87171;font-weight:bold', __fatal); } catch (_) {}

    try {
      // red badge instead of an invisible failure
      let b = document.getElementById('au-early');
      if (!b) {
        b = document.createElement('div');
        b.id = 'au-early';
        b.textContent = 'AU!';
        (document.body || document.documentElement).appendChild(b);
      } else {
        b.textContent = 'AU!';
      }
      b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483600;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#f87171;color:#1a0505;font:800 12px system-ui,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.5);cursor:pointer';
      const msg = (__fatal && (__fatal.stack || __fatal.message)) || String(__fatal);
      b.title = 'Arena Ultimate crashed:\n' + msg + '\n\n(click = copy the report)';
      b.addEventListener('click', () => {
        const txt = 'Arena Ultimate FATAL (v1.2.1)\n' + msg;
        try { navigator.clipboard.writeText(txt); } catch (_) {}
        console.log(txt);
      });
    } catch (_) {}

    // minimal API so console rescue still works
    try {
      const w = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;
      w.ArenaUltimate = w.ArenaUltimate || {};
      w.ArenaUltimate.version = '1.2.1';
      w.ArenaUltimate.loaded = false;
      w.ArenaUltimate.fatal = { message: String((__fatal && __fatal.message) || __fatal), stack: String((__fatal && __fatal.stack) || '') };
      w.ArenaUltimate.health = () => ({ booted: false, fatal: w.ArenaUltimate.fatal });
      w.ArenaUltimate.rescue = () => { try { alert('Arena Ultimate FATAL:\n' + w.ArenaUltimate.fatal.stack); } catch (_) {} };
      w.ArenaUltimate.boot = () => { try { location.reload(); } catch (_) {} };
    } catch (_) {}
  }
})();
