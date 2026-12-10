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

  /* 사진 고르기 격자: 카메라 칸 + 사진 14장 (시안 순서). 고를 수 있는 건 camera-1, camera-2 뿐 */
  const grid = $('#picker-grid');
  const PHOTOS = ['camera-2', 'camera-1', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10', 'p11', 'p12', 'p13', 'p14'];
  const SELECTABLE = new Set(['camera-1', 'camera-2']);
  grid.innerHTML = `<button class="cell cell-camera" type="button" id="cell-camera"><span class="ic"><img src="assets/icon-camera.svg" alt="" width="24" height="24"></span><span class="t-xs-sb">카메라</span></button>`
    + PHOTOS.map((p, i) => `<button class="cell" type="button" data-photo="${p}" aria-label="사진 ${i + 1}" aria-pressed="false">
      <img class="ph" src="assets/photos/${p}.png" alt="" loading="lazy">
      ${p === 'p12' ? '<img class="mark" src="assets/icon-digicam-40.svg" alt="" width="40" height="40">' : ''}
      <span class="sel-veil"></span><span class="check"><img src="assets/icon-check-16.svg" alt=""></span></button>`).join('');

  /* 토스트: 2초 */
  const toastEl = $('#toast');
  let toastTimer;
  const toast = (msg) => {
    clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2000);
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
    if (to === 'detail') requestAnimationFrame(() => detailCarousel.reset());
    if (to === 'record') enterRecord();
    if (from === 'record') finishRecFill(); // 채우는 중에 나가도 값은 남김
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
  const openOverlay = (name, { keep = false, mode = 'pick' } = {}) => {
    $$('.overlay.is-open').forEach((o) => closeOverlay(o.id.slice(2)));
    overlay(name).classList.add('is-open');
    if (name === 'picker' && !keep) resetPicker(mode);
  };
  const closeOverlay = (name) => {
    overlay(name).classList.remove('is-open');
    if (name === 'picker') { clearTimeout(toastTimer); toastEl.classList.remove('is-on'); } // 시트와 함께 토스트도 닫음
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
  /* 같은 시트를 두 모드로 씀
     pick: 첫 등록 — 한 장만, "다음"
     add : 수집품 추가의 + — 이미 넣은 사진은 체크된 채 잠금, 남은 자리만큼 더 고름, "추가하기" */
  const btnNext = $('#btn-next');
  const MAX_PHOTOS = 5;
  let pickerMode = 'pick';
  let addedPhotos = []; // 수집품 추가 화면에 들어간 사진 (첫 번째가 대표)
  const PICKER_TEXT = {
    pick: { guide: '물건이 잘 보이는 사진 한 장을 골라주세요', btn: '다음' },
    add: { guide: '함께 보여줄 사진을 더 골라주세요', btn: '추가하기' },
  };
  const photoCells = () => $$('[data-photo]', grid);
  const newlyPicked = () => photoCells().filter((c) => c.classList.contains('is-selected') && !c.classList.contains('is-added'));
  function resetPicker(mode = 'pick') {
    pickerMode = mode;
    $('#picker-guide').textContent = PICKER_TEXT[mode].guide;
    btnNext.textContent = PICKER_TEXT[mode].btn;
    photoCells().forEach((c) => {
      const added = mode === 'add' && addedPhotos.includes(c.dataset.photo);
      c.classList.toggle('is-added', added);
      c.classList.toggle('is-selected', added);
      c.setAttribute('aria-pressed', String(added));
      c.setAttribute('aria-disabled', String(added));
    });
    btnNext.disabled = true;
    grid.scrollTop = 0;
  }
  grid.addEventListener('click', (e) => {
    if (e.target.closest('#cell-camera')) return toast('지금은 앨범 사진으로만 등록할 수 있어요');
    const cell = e.target.closest('[data-photo]');
    if (!cell || cell.classList.contains('is-added')) return; // 이미 넣은 사진은 다시 못 누름
    if (!SELECTABLE.has(cell.dataset.photo)) return toast('디지털카메라가 보이는 사진을 골라주세요');
    const on = !cell.classList.contains('is-selected');
    if (pickerMode === 'pick') {
      // 한 장만: 다른 사진을 고르면 앞의 선택은 풀림
      photoCells().forEach((c) => { c.classList.remove('is-selected'); c.setAttribute('aria-pressed', 'false'); });
    } else if (on && addedPhotos.length + newlyPicked().length >= MAX_PHOTOS) {
      return toast(`사진은 최대 ${MAX_PHOTOS}장까지 넣을 수 있어요`);
    }
    cell.classList.toggle('is-selected', on);
    cell.setAttribute('aria-pressed', String(on));
    btnNext.disabled = newlyPicked().length === 0;
  });

  /* ───── 인식 중 → 인식 완료 ───── */
  const add = screen('add');
  let scanTimer, scanOpenTimer;
  /* 누끼 파일(camera-N-cut.webp)이 아직 없으면 기존 누끼로 대신 보여 줌 */
  const recogImg = $('#recog-img');
  const CUT_FALLBACK = 'assets/photos/camera-cutout.png';
  const thumbMainImg = $('#thumb-main-img');
  [recogImg, thumbMainImg].forEach((img) => img.addEventListener('error', () => { if (!img.src.endsWith(CUT_FALLBACK)) img.src = CUT_FALLBACK; }));
  const thumbAdd = $('#thumb-add');
  const renderThumbs = () => {
    $$('.thumb-extra', $('#thumbs')).forEach((t) => t.remove());
    addedPhotos.slice(1).forEach((p) => {
      const t = document.createElement('div');
      t.className = 'thumb thumb-extra pop-in';
      t.innerHTML = `<img class="ph" src="assets/photos/${p}.png" alt="추가한 사진">`;
      thumbAdd.before(t);
    });
    $('#photo-count').textContent = `${Math.max(addedPhotos.length, 1)} / ${MAX_PHOTOS}`;
    thumbAdd.hidden = addedPhotos.length >= MAX_PHOTOS;
  };
  const resetAdd = () => {
    add.classList.remove('is-recognized');
    $('#thumb-main').hidden = true;
    renderThumbs();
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
  /* 다음 → 수집품 추가 화면 + 인식 중 모달(진행 바 2초) → 모달 닫히며 인식 완료
     어느 사진을 골라도 인식 결과는 같은 하늘색 디카 정보 */
  const SCAN_MS = 2000;
  btnNext.addEventListener('click', () => {
    const picked = newlyPicked();
    if (btnNext.disabled || !picked.length) return;
    if (pickerMode === 'add') return addPhotos(picked.map((c) => c.dataset.photo));
    const id = picked[0].dataset.photo;
    const src = `assets/photos/${id}.png`;
    $('#scan-img').src = src;
    thumbMainImg.src = `assets/photos/${id}-cut.webp`; // 지우개 켜짐 상태: 대표 썸네일도 누끼
    $('#thumb-main-orig').src = src;
    $('#recog-orig').src = src;
    setEraser(true);
    resetRecord(); // 새 수집품: 소장 기록도 처음부터
    $('#recog-img').src = `assets/photos/${id}-cut.webp`; // 인식 카드: 배경 지운 누끼
    addedPhotos = [id];
    closeOverlay('picker');
    resetAdd();
    push('add');
    scanOpenTimer = setTimeout(() => {
      openOverlay('scan');
      scanTimer = setTimeout(() => { closeOverlay('scan'); recognize(); }, SCAN_MS);
    }, cssMs('--dur-base'));
  });
  /* 등록하기 → 완료 시트: 앞은 고른 수집품 누끼, 뒤는 두 번째 사진(없으면 대표 원본) */
  $('#btn-register').addEventListener('click', () => {
    $('#done-cut').src = $('#recog-img').src;
    $('#done-back-img').src = `assets/photos/${addedPhotos[1] || addedPhotos[0]}.png`;
  });
  /* 배경 지우기: 켜짐 = 누끼(연한 배경), 꺼짐 = 원본(cover) · 대표 썸네일도 같은 상태 */
  const eraser = $('#eraser');
  function setEraser(on) {
    eraser.setAttribute('aria-pressed', String(on));
    $$('.recog-photo, #thumb-main .photo-box').forEach((b) => b.classList.toggle('is-original', !on));
  }
  eraser.addEventListener('click', () => setEraser(eraser.getAttribute('aria-pressed') !== 'true'));
  /* 닫기(X): 인식 취소 → 갤러리 시트로 (고른 사진은 유지) */
  $('#scan-cancel').addEventListener('click', () => {
    clearTimeout(scanTimer); clearTimeout(scanOpenTimer);
    closeOverlay('scan');
    pop();
    setTimeout(() => openOverlay('picker', { keep: true }), cssMs('--dur-base'));
  });

  /* ───── 수집품 추가: + 칸 → 같은 갤러리 시트(추가 모드) → "추가하기" ───── */
  thumbAdd.addEventListener('click', () => {
    if (addedPhotos.length >= MAX_PHOTOS) return;
    openOverlay('picker', { mode: 'add' });
  });
  function addPhotos(ids) {
    addedPhotos = [...addedPhotos, ...ids].slice(0, MAX_PHOTOS);
    closeOverlay('picker');
    renderThumbs();
  }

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
  const selectSeg = (i) => {
    seg.classList.remove('is-empty');
    segs.forEach((x, j) => { x.classList.toggle('is-on', j === i); x.setAttribute('aria-checked', String(j === i)); });
    moveSeg(i);
  };
  segs.forEach((s, i) => s.addEventListener('click', () => { seg.dataset.touched = '1'; selectSeg(i); }));
  const hearts = $$('#hearts .heart');
  /* 애정도: 하트 개수에 따라 보조 문구가 바뀜 (기본 4개) */
  const LOVE_TEXT = ['그냥 가지고 있어요', '가끔 꺼내 봐요', '정이 든 수집품이에요', '아끼는 수집품이에요', '절대 안 팔아요!'];
  const loveText = document.getElementById('love-text');
  const setLove = (n, animate) => {
    hearts.forEach((x, j) => { x.classList.toggle('is-on', j < n); x.setAttribute('aria-checked', String(j === n - 1)); });
    if (loveText.textContent === LOVE_TEXT[n - 1]) return;
    loveText.textContent = LOVE_TEXT[n - 1];
    if (animate) replayClass(loveText, 'love-fade');
  };
  const replayClass = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  hearts.forEach((h, i) => h.addEventListener('click', () => { setLove(i + 1, true); replayClass(h, 'heart-pop'); }));
  setLove(4, false);

  /* 자동 채움: 들어오고 0.3초 뒤 위→아래로 0.15초 간격, 칸마다 fade-in + 4px 위로(0.2초)
     사용자가 고친 칸은 덮어쓰지 않음 · 다시 들어오면 애니메이션 없이 저장된 값 */
  const today = () => { const d = new Date(); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`; };
  const recInputs = $$('#s-record .rec-in');
  recInputs.forEach((el) => el.addEventListener('input', () => { el.dataset.touched = '1'; }));
  const SEG_FILL = 1; // 양호
  const REC_FILL = [
    { el: $('#rec-date'), value: today },
    { el: $('#rec-price'), value: () => '120,000원' },
    { seg: true },
    { el: $('#rec-memo'), value: () => '여행 갈 때마다 들고 다니는 카메라' },
  ];
  let recFilled = false; // 한 번 채웠으면 다시 애니메이션하지 않음
  let recTimers = [];
  const replay = (el) => { el.classList.remove('fill-in'); void el.offsetWidth; el.classList.add('fill-in'); };
  const fillOne = (f, animate) => {
    if (f.done) return;
    f.done = true;
    if (f.seg) {
      if (seg.dataset.touched) return;
      selectSeg(SEG_FILL);
      if (animate) replay(segThumb);
      return;
    }
    if (f.el.dataset.touched) return;
    f.el.value = f.value();
    if (animate) replay(f.el);
  };
  const finishRecFill = () => {
    recTimers.forEach(clearTimeout); recTimers = [];
    [segThumb, ...recInputs].forEach((el) => el.classList.remove('fill-in')); // 다시 보일 때 애니메이션이 재생되지 않게
    if (recFilled) { REC_FILL.forEach((f) => fillOne(f, false)); } };
  const enterRecord = () => {
    if (recFilled) return finishRecFill(); // 다시 들어옴: 남은 칸도 애니메이션 없이 채움
    recFilled = true;
    REC_FILL.forEach((f, i) => recTimers.push(setTimeout(() => fillOne(f, true), 300 + i * 150)));
  };
  const resetRecord = () => {
    recTimers.forEach(clearTimeout); recTimers = [];
    recFilled = false;
    REC_FILL.forEach((f) => { f.done = false; });
    recInputs.forEach((el) => { el.value = ''; el.removeAttribute('data-touched'); el.classList.remove('fill-in'); });
    seg.removeAttribute('data-touched');
    seg.classList.add('is-empty');
    segs.forEach((x) => { x.classList.remove('is-on'); x.setAttribute('aria-checked', 'false'); });
    segThumb.classList.remove('fill-in');
  };

  /* ───── S7 공개 컬렉션 상세: 카드 캐러셀 + 눈금자 ─────
     위치 pos(카드 번호, 소수 가능) 하나로 카드와 눈금자를 함께 그림 → 둘은 항상 같은 곳을 가리킴 */
  const detailCarousel = (() => {
    const D_ITEMS = [
      { tag: '카메라', since: '2012', name: '소니 사이버샷 WX100', meta: '2012 · 카메라 · 상태 좋음', wish: 2, bg: '#abbfd2', g: [6, 7] },
      { tag: '오디오', since: '2003', name: '소니 워크맨 CD 플레이어', meta: '2003 · 오디오 · 상태 양호', wish: 5, bg: '#7991bc', g: [2, '3b'] },
      { tag: '같은 모델', since: '2011', name: '파나소닉 루믹스 FX77', meta: '2011 · 카메라 · 상태 양호', wish: 3, bg: '#d2dbe4', g: [4, 5] },
      { tag: 'LP', since: '2024', name: '블루 클리어 LP', meta: '2024 · LP · 상태 최상', wish: 7, bg: '#edf2f6', g: [6, 7] },
      { tag: '캠코더', since: '2019', name: '소니 핸디캠 DCR', meta: '2006 · 캠코더 · 상태 보통', wish: 1, bg: '#9cb7d0', g: [4, 5] },
    ];
    const N = D_ITEMS.length, START = 2;       // 처음엔 "같은 모델"(3번째)
    /* 카드 배치: 가운데 216×288, 양옆 204×272(10px 아래), 서로 8px 간격 — 겹치지 않음 */
    const C_W = 240, C_H = 318, S_W = 240, S_H = 300, GAP = 8, DROP = 47; // 시안 823:6862: 옆 카드 중심이 가운데보다 38px 아래
    const STEP = 239.5;                          // 가운데 ↔ 옆 카드 중심 거리(시안) = 카드 드래그 1장
    const FAR = S_W + GAP;                       // 옆 ↔ 그다음 카드 중심 거리(화면 밖)
    const TOP0 = 0;                              // 가운데 카드 위쪽 = 트랙 위쪽
    const TICK = 31;                             // 눈금 간격(px)
    const SIDE_TILT = 16.78, SIDE_OPACITY = 1;  // 시안: 옆 카드 ±16.78°, 투명도 없음
    const pad = (n) => String(n).padStart(2, '0');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const stage = $('#d-stage'), track = $('#d-track'), rulerEl = $('#ruler'), rTrack = $('#ruler-track');
    const numEl = $('#ruler-num'), info = $('#item-info');
    $('#ruler-total').textContent = pad(N);

    const cards = D_ITEMS.map((it, i) => {
      const el = document.createElement('div');
      el.className = 'dc';
      el.style.background = it.bg;
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', `No.${pad(i + 1)} ${it.name}`);
      el.innerHTML = `<div class="dc-g1"><img src="assets/s7/glow-${it.g[0]}.svg" alt=""></div><div class="dc-g2"><img src="assets/s7/glow-${it.g[1]}.svg" alt=""></div>
        <img class="dc-img" src="assets/s7/item-${i + 1}.png" alt="" draggable="false">
        <span class="dc-tag t-3xs-m">${it.tag}</span><span class="dc-mark" aria-hidden="true"><img src="assets/icon-bookmark-16.svg" alt="" width="16" height="16"></span>
        <span class="dc-no t-4xs-r">No.${pad(i + 1)}</span><span class="dc-since t-4xs-r">Since.${it.since}</span>`;
      track.appendChild(el);
      return el;
    });

    /* 눈금자: 카드마다 굵은 눈금 하나 + 가는 눈금 */
    const MINOR = 4.13, HEIGHTS = [4, 6, 8, 10, 5];
    for (let x = -260, k = 0; x <= (N - 1) * TICK + 260; x += MINOR, k++) {
      if (D_ITEMS.some((_, i) => Math.abs(x - i * TICK) < 3)) continue; // 굵은 눈금 자리는 비움
      const t = document.createElement('i');
      t.style.left = `${x.toFixed(2)}px`;
      t.style.height = `${HEIGHTS[k % HEIGHTS.length]}px`;
      rTrack.appendChild(t);
    }
    for (let i = 0; i < N; i++) {
      const t = document.createElement('i');
      t.className = 'item';
      t.style.left = `${i * TICK}px`;
      rTrack.appendChild(t);
    }

    let pos = START, shown = -1, anim = 0;
    const clampIdx = (i) => Math.max(0, Math.min(N - 1, i));
    const render = () => {
      const flat = reduce.matches;
      cards.forEach((el, i) => {
        const d = i - pos, a = Math.min(Math.abs(d), 1);
        const w = C_W - (C_W - S_W) * a, h = C_H - (C_H - S_H) * a;   // 크기 자체를 보간
        const ad = Math.abs(d);
        const cx = Math.sign(d) * (ad <= 1 ? STEP * ad : STEP + FAR * (ad - 1)); // 8px 간격 유지
        const r = flat ? 0 : Math.sign(d) * SIDE_TILT * a;     // 카드 중심 기준 회전(시안)
        el.style.width = `${w}px`; el.style.height = `${h}px`;
        el.style.transformOrigin = 'center center';
        el.style.transform = `translate(${cx - w / 2}px, ${TOP0 + DROP * a}px) rotate(${r}deg)`;
        el.style.opacity = String(1 - (1 - SIDE_OPACITY) * a);
        el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      });
      rTrack.style.transform = `translateX(${-pos * TICK}px)`;
      const idx = clampIdx(Math.round(pos));
      if (idx !== shown) showInfo(idx, shown);
    };
    const showInfo = (idx, prev) => {
      const it = D_ITEMS[idx];
      $('#ii-name').textContent = it.name;
      $('#ii-meta').textContent = it.meta;
      $('#ii-wish-t').textContent = `${it.wish}명이 위시에 담았어요`;
      $$('#ii-wish .avatars img').forEach((im, j) => { im.hidden = j >= it.wish; });
      numEl.textContent = pad(idx + 1);
      if (prev >= 0) {
        info.classList.remove('is-swap'); void info.offsetWidth; info.classList.add('is-swap');
        numEl.className = ''; void numEl.offsetWidth; numEl.className = idx > prev ? 'roll-up' : 'roll-down';
      }
      cards.forEach((c, i) => c.setAttribute('aria-current', String(i === idx)));
      shown = idx;
    };

    /* 스냅: 스프링(살짝 지나쳤다 돌아옴, 약 0.4초) · 동작 줄이기면 단순 이동 */
    const stop = () => { cancelAnimationFrame(anim); anim = 0; };
    const snapTo = (target, v0 = 0) => {
      stop();
      target = clampIdx(target);
      if (reduce.matches) {
        const from = pos, t0 = performance.now(), dur = 250;
        const step = (now) => {
          const k = Math.min(1, (now - t0) / dur);
          pos = from + (target - from) * (1 - Math.pow(1 - k, 3));
          render();
          if (k < 1) anim = requestAnimationFrame(step); else anim = 0;
        };
        anim = requestAnimationFrame(step);
        return;
      }
      const W = 15, Z = 0.68;          // 고유진동수 · 감쇠비 → 약 5% 오버슈트, 0.4초 안팎 정착
      let x = pos - target, v = Math.max(-8, Math.min(8, v0)), last = performance.now();
      const step = (now) => {
        let dt = Math.min(0.032, (now - last) / 1000); last = now;
        while (dt > 0) {                // 작은 단위로 나눠 적분(안정적)
          const h = Math.min(dt, 0.004);
          const acc = -W * W * x - 2 * Z * W * v;
          v += acc * h; x += v * h; dt -= h;
        }
        pos = target + x;
        if (Math.abs(x) < 0.0005 && Math.abs(v) < 0.005) { pos = target; render(); anim = 0; return; }
        render();
        anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    };

    /* 끝에서 더 당기면 버티듯 늘어남(고무줄) */
    const rubber = (p) => {
      if (p < 0) return -(-p * 0.5) / (1 + -p * 1.5);
      if (p > N - 1) { const o = p - (N - 1); return N - 1 + (o * 0.5) / (1 + o * 1.5); }
      return p;
    };

    /* 드래그: 카드(240px = 1장) · 눈금자(31px = 1장, 반대로 문지르면 같은 방향) */
    const bindDrag = (el, unit, onTap) => {
      let id = null, startX = 0, startPos = 0, moved = false, samples = [];
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        stop();
        id = e.pointerId; startX = e.clientX; startPos = pos; moved = false;
        samples = [{ x: e.clientX, t: e.timeStamp }];
      });
      el.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        const dx = e.clientX - startX;
        if (!moved && Math.abs(dx) > 6) { moved = true; el.setPointerCapture(id); el.classList.add('is-dragging'); }
        if (!moved) return;
        pos = rubber(startPos - dx / unit);
        render();
        samples.push({ x: e.clientX, t: e.timeStamp });
        while (samples.length > 2 && e.timeStamp - samples[0].t > 90) samples.shift();
      });
      const end = (e, cancelled) => {
        if (e.pointerId !== id) return;
        id = null; el.classList.remove('is-dragging');
        if (!moved) { if (!cancelled && onTap) onTap(e); else snapTo(Math.round(pos)); return; }
        const a = samples[0], b = samples[samples.length - 1];
        const vpx = b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;   // px/ms
        const vIdx = (-vpx / unit) * 1000;                          // 장/초
        const base = clampIdx(Math.round(startPos));
        let target = Math.round(pos);
        if (Math.abs(vpx) > 0.35 && Math.abs(e.clientX - startX) > 10) target = base + (vpx < 0 ? 1 : -1); // 튕기면 한 장
        snapTo(target, vIdx);
      };
      el.addEventListener('pointerup', (e) => end(e, false));
      el.addEventListener('pointercancel', (e) => end(e, true));
    };
    bindDrag(stage, STEP, (e) => {      // 양옆 카드를 탭하면 가운데로
      const c = e.target.closest('.dc');
      const i = c ? cards.indexOf(c) : -1;
      if (i >= 0 && i !== Math.round(pos)) snapTo(i); else snapTo(Math.round(pos));
    });
    bindDrag(rulerEl, TICK, () => snapTo(Math.round(pos)));

    const reset = () => { stop(); pos = START; shown = -1; info.classList.remove('is-swap'); numEl.className = ''; render(); };
    reset();
    return { reset, snapTo, get pos() { return pos; } };
  })();

  /* S7 카드 뒤 글로우: images/card-glow.png 가 없으면 radial + 노이즈 대체 */
  $$('.d-glow').forEach((g) => {
    const img = g.querySelector('img');
    const fallback = () => g.classList.add('is-fallback');
    img.addEventListener('error', fallback);
    if (img.complete && !img.naturalWidth) fallback();
  });

  /* 내 컬렉션 보기: 눈금자(장식) — S7 과 같은 간격 */
  (() => {
    const tr = $('#mc-ruler-track'), TICK = 31, MINOR = 4.13, HEIGHTS = [4, 6, 8, 10, 5];
    for (let x = -260, k = 0; x <= 260; x += MINOR, k++) {
      if (Math.abs(x - Math.round(x / TICK) * TICK) < 3) continue;
      const t = document.createElement('i');
      t.style.left = `${x.toFixed(2)}px`;
      t.style.height = `${HEIGHTS[k % HEIGHTS.length]}px`;
      tr.appendChild(t);
    }
    for (let i = -8; i <= 8; i++) {
      if (i === 0) continue; // 가운데는 현재 위치 선
      const t = document.createElement('i');
      t.className = 'item';
      t.style.left = `${i * TICK}px`;
      tr.appendChild(t);
    }
  })();

  /* 온보딩 링: 기존 크기의 90%, 화면 좌우 최소 32px. 글로우도 같은 비율 */
  (() => {
    const vis = $('.ob-visual'), ring = $('.ob-ring');
    const fit = () => {
      const w = vis.clientWidth, h = vis.clientHeight - 48; // 위아래 padding 24
      if (!w || h <= 0) return;
      const old = Math.min(w, 390, h);                  // 이전 규칙의 링 크기
      const next = Math.min(old * 0.9, w - 64);
      ring.style.width = `${next}px`;
      vis.style.setProperty('--ob-k', (next / old).toFixed(4));
    };
    new ResizeObserver(fit).observe(vis);
    fit();
  })();

  /* ───── S7 댓글 시트 ───── */
  const COMMENTS = [
    { who: '@fillmkim', avatar: 'assets/comments/avatar-1.png', time: '2일 전', text: '실버 디카들만 모아둔 거 권력 있으시네요ㅎ' },
    { who: '@yori', avatar: 'assets/comments/avatar-2.png', time: '2일 전', text: '저도 이 디카 있어요! 대박 그나저나 캐논 디카만 4개..\n너무 부러워요 잘 보고 갑니당:)' },
    { who: '@빈티쥐환자', avatar: 'assets/comments/avatar-3.png', time: '2일 전', text: '와우 혹시 다른 디카 추천도 해주실 수 있나요?' },
  ];
  const cmList = $('#cm-list');
  const cmItem = (c) => {
    const li = document.createElement('li');
    li.className = 'cm-item';
    li.innerHTML = `<div class="cm-g1" aria-hidden="true"><img src="assets/comments/glow-1.svg" alt=""></div><div class="cm-g2" aria-hidden="true"><img src="assets/comments/glow-2.svg" alt=""></div>
      <p class="cm-text"></p><div class="cm-meta"><span class="cm-who"><img src="${c.avatar}" alt=""><span></span></span><span class="cm-time">${c.time}</span></div>`;
    $('.cm-text', li).textContent = c.text;           // 입력값은 글자로만 넣음
    $('.cm-who span', li).textContent = c.who;
    return li;
  };
  const cmCount = () => {
    const n = cmList.children.length;
    $('#cm-count').textContent = n;
    $('#cm-btn-label').textContent = `댓글 ${n}`;
  };
  COMMENTS.forEach((c) => cmList.appendChild(cmItem(c)));
  cmCount();
  $('#cm-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#cm-input');
    const text = input.value.trim();
    if (!text) return input.focus();
    const li = cmItem({ who: '@me', avatar: 'assets/avatar-soo.svg', time: '방금', text });
    li.classList.add('pop-in');
    cmList.appendChild(li);
    cmCount();
    input.value = '';
    requestAnimationFrame(() => { cmList.scrollTop = cmList.scrollHeight; });
  });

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
})();
