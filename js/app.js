/* BUNCH 프로토타입 — 화면 이동 · 시트 · 인터랙션 */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const device = $('#device');
  const cssMs = (name) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;

  /* ───── 부품 만들기: 탭바 · 타일 · 사진 격자 · 눈금자 ───── */
  const TABS = [
    { key: 'collection', label: '컬렉션', on: 'nav-collection-on.svg', off: 'nav-collection-off.svg' },
    { key: 'discover', label: '발견', on: 'nav-discover-on.svg', off: 'nav-discover-off.svg' },
    { key: 'my', label: '마이', on: 'nav-my.svg', off: 'nav-my.svg' },
  ];
  $$('[data-tabnav]').forEach((nav) => {
    const cur = nav.dataset.tabnav;
    const idx = TABS.findIndex((t) => t.key === cur);
    nav.innerHTML = `
      <div class="glass tabbar">
        <span class="pill" style="transform:translateX(${idx * 100}%)"></span>
        ${TABS.map((t) => `
          <button class="tab t-4xs-m${t.key === cur ? ' is-on' : ''}" type="button" data-tab="${t.key}" ${t.key === cur ? 'aria-current="page"' : ''}>
            <img class="on" src="assets/${t.on}" alt=""><img class="off" src="assets/${t.off}" alt="">${t.label}
          </button>`).join('')}
      </div>
      <button class="glass tab-plus pressable" type="button" data-dead="+" aria-label="수집품 추가"><img src="assets/nav-plus.svg" alt=""></button>`;
  });

  $$('[data-tiles]').forEach((list) => {
    list.innerHTML = list.dataset.tiles.split(',').map((c) => `
      <div class="tile"><div class="ph bg-${c}"></div>
        <div class="tx"><p class="t-sm-sb">컬렉션 이름</p><p class="c t-2xs-r">수집품 12개</p></div></div>`).join('');
  });

  const grid = $('#picker-grid');
  let cells = `<button class="cell cell-camera" type="button" data-dead="카메라" aria-label="카메라"><span class="ic"><img src="assets/icon-camera.svg" alt=""></span></button>`;
  for (let i = 1; i <= 11; i++) {
    cells += `<button class="cell" type="button" data-photo="${i}" aria-label="사진 ${i}" aria-pressed="false">
      <img class="ph" src="assets/photos/p${i}.png" alt="" loading="lazy">
      <span class="sel-veil"></span><span class="check"><img src="assets/icon-check-16.svg" alt=""></span>
      <span class="rep t-4xs-sb">대표</span></button>`;
  }
  cells += `<div class="cell cell-empty"><img src="assets/icon-digicam-40.svg" alt="" width="40" height="40"></div>
    <div class="cell cell-strong"></div><div class="cell cell-line"></div>`;
  grid.innerHTML = cells;

  const ruler = $('#ruler');
  const buildRuler = () => {
    $$('i', ruler).forEach((n) => n.remove());
    const w = ruler.clientWidth || 390;
    const mid = w / 2;
    const heights = [4, 6, 8, 10, 5];
    const items = [62, 99, 131, 162, 225, 256, 287, 318, 350, 381].map((x) => mid + (x - 195));
    const frag = document.createDocumentFragment();
    for (let x = 1, k = 0; x < w; x += 4.5, k++) {
      if (items.some((p) => Math.abs(p - x) < 3) || Math.abs(x - mid) < 4) continue;
      const t = document.createElement('i');
      t.style.left = `${x}px`;
      t.style.height = `${heights[k % heights.length]}px`;
      frag.appendChild(t);
    }
    items.forEach((x) => {
      const t = document.createElement('i');
      t.className = 'item';
      t.style.left = `${x - 1}px`;
      frag.appendChild(t);
    });
    ruler.appendChild(frag);
  };

  /* ───── 화면 이동 ───── */
  const ANIM = ['enter-push', 'leave-push', 'enter-pop', 'leave-pop', 'enter-fade', 'leave-fade'];
  const screen = (name) => $(`#s-${name}`);
  let stack = ['splash'];
  screen('splash').classList.add('is-active');

  const swap = (from, to, mode) => {
    if (from === to) return;
    const a = screen(from), b = screen(to);
    [a, b].forEach((el) => el.classList.remove(...ANIM));
    void b.offsetWidth;
    a.classList.remove('is-active');
    a.classList.add(`leave-${mode}`);
    b.classList.add('is-active', `enter-${mode}`);
    const sc = $('.scroll', b);
    if (mode !== 'pop' && sc) sc.scrollTop = 0;
    const done = () => { a.classList.remove(`leave-${mode}`); b.classList.remove(`enter-${mode}`); };
    setTimeout(done, (mode === 'fade' ? cssMs('--dur-slow') : cssMs('--dur-base')) + 40);
    if (to === 'detail') requestAnimationFrame(buildRuler);
  };
  const push = (to) => { swap(stack.at(-1), to, 'push'); stack.push(to); };
  const pop = () => {
    if (stack.length < 2) return;
    const from = stack.pop();
    swap(from, stack.at(-1), 'pop');
  };
  const replace = (to, mode = 'fade') => { swap(stack.at(-1), to, mode); stack = [to]; };

  /* ───── 시트 · 팝오버 ───── */
  const overlay = (name) => $(`#o-${name}`);
  const openOverlay = (name) => {
    $$('.overlay.is-open').forEach((o) => closeOverlay(o.id.slice(2)));
    overlay(name).classList.add('is-open');
    if (name === 'picker') device.classList.add('is-recessed');
  };
  const closeOverlay = (name) => {
    overlay(name).classList.remove('is-open');
    if (name === 'picker') device.classList.remove('is-recessed');
  };
  const closeAll = () => $$('.overlay.is-open').forEach((o) => closeOverlay(o.id.slice(2)));

  /* ───── 타이핑하는 것처럼 보이기 ───── */
  const typeInto = (valEl, text) => {
    clearInterval(valEl._typing);
    valEl.textContent = '';
    const txt = document.createTextNode('');
    const caret = document.createElement('span');
    caret.className = 'caret';
    valEl.append(txt, caret);
    let i = 0;
    valEl._typing = setInterval(() => {
      txt.data = text.slice(0, ++i);
      if (i >= text.length) clearInterval(valEl._typing);
    }, 55);
  };

  /* ───── 스플래시 ───── */
  let splashTimer = setTimeout(() => replace('onboarding'), 2400);
  screen('splash').addEventListener('click', () => { clearTimeout(splashTimer); replace('onboarding'); });

  /* ───── 사진 고르기 ───── */
  const btnNext = $('#btn-next');
  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-photo]');
    if (!cell) return;
    const on = !cell.classList.contains('is-selected');
    $$('[data-photo]', grid).forEach((c) => { c.classList.remove('is-selected'); c.setAttribute('aria-pressed', 'false'); });
    cell.classList.toggle('is-selected', on);
    cell.setAttribute('aria-pressed', String(on));
    btnNext.disabled = !on;
  });

  /* ───── 인식 중 → 인식 완료 ───── */
  const add = screen('add');
  let scanTimer, scanOpenTimer;
  const resetAdd = () => {
    add.classList.remove('is-recognized');
    $('#thumb-main').hidden = true;
    $('#thumb-second').hidden = true;
    $('#photo-count').textContent = '1 / 5';
    $('#rec-empty').hidden = false;
    $('#rec-sum').hidden = true;
    $('#rec-hint').hidden = true;
    $('#btn-register').disabled = true;
  };
  const recognize = () => {
    add.classList.add('is-recognized');
    const main = $('#thumb-main');
    main.hidden = false;
    main.classList.remove('reveal'); void main.offsetWidth; main.classList.add('reveal');
    $('#rec-empty').hidden = true;
    $('#rec-sum').hidden = false;
    $('#rec-hint').hidden = false;
    $('#btn-register').disabled = false;
  };
  btnNext.addEventListener('click', () => {
    closeOverlay('picker');
    resetAdd();
    push('add');
    scanOpenTimer = setTimeout(() => {
      openOverlay('scan');
      scanTimer = setTimeout(() => { closeOverlay('scan'); recognize(); }, cssMs('--scan-time') || 2400);
    }, cssMs('--dur-base'));
  });
  $('#scan-cancel').addEventListener('click', () => {
    clearTimeout(scanTimer); clearTimeout(scanOpenTimer);
    closeOverlay('scan');
    pop();
    setTimeout(() => openOverlay('picker'), cssMs('--dur-base'));
  });

  /* ───── 수집품 추가 ───── */
  $('#thumb-add').addEventListener('click', () => {
    const second = $('#thumb-second');
    if (!second.hidden) return;
    second.hidden = false;
    second.classList.add('pop-in');
    $('#photo-count').textContent = '2 / 5';
  });

  /* 새 컬렉션 시트 */
  const ncVal = $('#nc-field .val');
  $('#nc-field').addEventListener('click', () => typeInto(ncVal, 'Y2K Digicams'));
  const themes = $('#themes');
  themes.addEventListener('click', (e) => {
    const t = e.target.closest('.theme');
    if (!t) return;
    $$('.theme', themes).forEach((x) => { x.classList.toggle('is-selected', x === t); x.setAttribute('aria-checked', String(x === t)); });
  });
  $('#btn-make').addEventListener('click', () => {
    closeOverlay('newcol');
    const chip = $('#chip-y2k');
    chip.hidden = false;
    chip.classList.remove('pop-in'); void chip.offsetWidth; chip.classList.add('pop-in');
  });

  /* ───── 소장 기록 ───── */
  const seg = $('#segment');
  const segThumb = $('.thumb-seg', seg);
  const segs = $$('.seg', seg);
  const moveSeg = (i) => { segThumb.style.transform = `translateX(${i * 100}%)`; };
  moveSeg(segs.findIndex((s) => s.classList.contains('is-on')));
  segs.forEach((s, i) => s.addEventListener('click', () => {
    segs.forEach((x) => { x.classList.toggle('is-on', x === s); x.setAttribute('aria-checked', String(x === s)); });
    moveSeg(i);
  }));
  const hearts = $$('#hearts .heart');
  hearts.forEach((h, i) => h.addEventListener('click', () => hearts.forEach((x, j) => x.classList.toggle('is-on', j <= i))));
  $$('[data-type]').forEach((f) => f.addEventListener('click', () => typeInto($('.val', f), f.dataset.type)));

  /* ───── 모델 정보: 필터 칩 ───── */
  const filters = $$('#filters .chip-sm');
  filters.forEach((c) => c.addEventListener('click', () => filters.forEach((x) => x.classList.toggle('is-on', x === c))));

  /* ───── 탭 이동 (알약이 미끄러짐) ───── */
  const TAB_SCREEN = { collection: 'collection', discover: 'discover' };
  const switchTab = (fromNav, key) => {
    const to = TAB_SCREEN[key];
    if (!to) return;
    const fromIdx = TABS.findIndex((t) => t.key === fromNav.dataset.tabnav);
    const toIdx = TABS.findIndex((t) => t.key === key);
    const cur = stack.at(-1);
    if (cur === to) return;
    const pill = $(`#s-${to} .pill`);
    pill.style.transition = 'none';
    pill.style.transform = `translateX(${fromIdx * 100}%)`;
    void pill.offsetWidth;
    pill.style.transition = '';
    replace(to);
    requestAnimationFrame(() => { pill.style.transform = `translateX(${toIdx * 100}%)`; });
  };

  /* ───── 공통 클릭 처리 ───── */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-open],[data-close],[data-go],[data-back],[data-toggle],[data-tab]');
    if (!t || t.disabled) return;
    if (t.dataset.dead !== undefined) return;
    if (t.matches('[data-tab]')) return switchTab(t.closest('[data-tabnav]'), t.dataset.tab);
    if (t.matches('[data-toggle]')) {
      t.setAttribute('aria-checked', String(t.getAttribute('aria-checked') !== 'true'));
      return;
    }
    if (t.matches('[data-open]')) return openOverlay(t.dataset.open);
    if (t.matches('[data-close]')) return closeOverlay(t.closest('.overlay').id.slice(2));
    if (t.matches('[data-back]')) return pop();
    if (t.matches('[data-go]')) {
      const to = t.dataset.go;
      if (to === 'onboarding') return; // 스플래시는 따로 처리
      const fromOverlay = t.closest('.overlay');
      if (fromOverlay) closeAll();
      if (to === 'collection') return replace('collection');
      push(to);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const o = $('.overlay.is-open');
    if (o && o.id !== 'o-scan') closeOverlay(o.id.slice(2));
  });
  window.addEventListener('resize', () => { if (stack.at(-1) === 'detail') buildRuler(); });
})();
