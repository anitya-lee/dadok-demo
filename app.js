/*
 * DADOK 데모 — 화면 라우터 엔진 (v2: 동적 상태·검색·편집모드 지원)
 * screens.js 의 SCREENS/상태를 읽어 화면을 렌더하고 상호작용을 처리한다.
 */
(function () {
  const imgEl = document.getElementById('screen-img');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const IMG_DIR = 'figma_screens/';
  const DEBUG = new URLSearchParams(location.search).has('debug');
  if (DEBUG) document.body.classList.add('debug');

  // ---- 프레임 스케일: 390×844 논리 좌표를 뷰포트에 균일 맞춤 ----
  const FRAME_W = 390, FRAME_H = 844;
  function fit() {
    const s = Math.min(window.innerWidth / FRAME_W, window.innerHeight / FRAME_H);
    document.documentElement.style.setProperty('--scale', s);
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  fit();

  // ---- 전역 상태 (화면 간 공유) ----
  const state = {
    name: '지은',                                   // 다독이 이름
    dest: { ...DEST_DATA[0] },                      // 선택된 도착지
    searchReturn: 'call01',                         // 검색 후 돌아갈 화면
    _nameBackup: '지은',
    chatMode: 'chat',                               // 다독이 대화 모드: 'chat' | 'silent'
    guardianShare: false,                           // 보호자 위치·영상 공유 토글
  };

  // 상태 딥링크: ?name=... / ?dest=... 로 특정 상태로 시작 (발표·테스트용)
  const Q = new URLSearchParams(location.search);
  if (Q.get('name')) { state.name = Q.get('name'); state._nameBackup = Q.get('name'); }
  if (Q.get('dest')) {
    const d = DEST_DATA.find((x) => x.name === Q.get('dest'));
    if (d) state.dest = { ...d };
  }

  let current = null;
  let hist = [];            // 뒤로가기 스택
  let timers = [];
  let intervals = [];
  const clearTimers = () => {
    timers.forEach(clearTimeout); timers = [];
    intervals.forEach(clearInterval); intervals = [];
  };
  const pct = (v) => v + '%';
  const textOf = (l) => l.text != null ? l.text
    : l.bind === 'name' ? state.name
    : l.bind === 'dest' ? state.dest.name
    : l.bind === 'destAddr' ? state.dest.addr : '';

  // ---- 액션 (hotspot action 으로 호출) ----
  const ACTIONS = {
    toSearchNormal: () => { state.searchReturn = 'call01'; go('search01'); },
    toSearchEdit:   () => { state.searchReturn = 'call01_edit'; go('search01'); },
    editDest:       () => { go('call01_edit'); },
    saveName:       () => { go('call03b'); },                 // 이름 확정
    cancelName:     () => { state.name = state._nameBackup; go('call03b'); }, // 되돌림
    finishOnboard:  () => { try { localStorage.setItem('dadok_onboarded', '1'); } catch (e) {} hist = []; go('home'); },
  };
  const ONENTER = {
    backupName: () => { state._nameBackup = state.name; },
  };

  // ---- 화면 이동 ----
  function go(id, opts) {
    opts = opts || {};
    const def = SCREENS[id];
    if (!def) { console.warn('알 수 없는 화면:', id); return; }
    if (current && opts.push !== false) hist.push(current);
    clearTimers(); clearSwipe();
    current = id;
    if (def.onEnter && ONENTER[def.onEnter]) ONENTER[def.onEnter]();
    if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);

    imgEl.src = IMG_DIR + def.img;
    stage.className = '';
    void stage.offsetWidth;
    stage.classList.add('tx-' + (def.tx || 'fade'));
    overlay.innerHTML = '';

    (def.overlays || []).forEach(addOverlayImg);
    if (def.build && BUILDERS[def.build]) BUILDERS[def.build](def);
    (def.labels || []).forEach(addLabel);
    (def.hotspots || []).forEach((h) => addHotspot(h));
    if (def.navbar) NAVBAR.forEach((h) => addHotspot(h, 'nav'));
    if (def.searchUI) buildSearchUI(def.searchUI);
    if (def.input) addInput(def.input);
    if (def.stepLoading) runStepLoading(def.stepLoading);
    if (def.slide) buildSlide(def.slide);
    if (def.timer) timers.push(setTimeout(() => go(def.timer.to), def.timer.delay));
    if (def.swipe) attachSwipe(def.swipe);

    renderJumpMenu();
  }

  function back() {
    if (hist.length) go(hist.pop(), { push: false });
  }
  function resolveTarget(t) {
    if (t === '__back__') return back();
    if (t === '__finish__') return ACTIONS.finishOnboard();
    return go(t);
  }

  // ---- 요소 빌더 ----
  function place(el, r) {
    el.style.left = pct(r.x); el.style.top = pct(r.y);
    el.style.width = pct(r.w); el.style.height = pct(r.h);
  }
  function addOverlayImg(o) {
    const im = document.createElement('img');
    im.className = 'overlay-img'; im.src = IMG_DIR + o.img; im.draggable = false;
    place(im, o); overlay.appendChild(im);
  }
  function addLabel(l) {
    const d = document.createElement('div');
    d.className = 'lbl lbl-' + (l.style || 'plain');
    place(d, l);
    if (l.style === 'nametag') {
      const s = document.createElement('span'); s.className = 'pill'; s.textContent = textOf(l);
      d.appendChild(s);
    } else {
      d.textContent = textOf(l);
    }
    overlay.appendChild(d);
  }
  function addHotspot(h, cls) {
    const b = document.createElement('button');
    b.className = 'hotspot' + (cls ? ' ' + cls : '');
    place(b, h);
    b.dataset.label = h.label || h.to || h.action || 'back';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (h.action && ACTIONS[h.action]) ACTIONS[h.action]();
      else if (h.back) back();
      else if (h.to) go(h.to);
    });
    overlay.appendChild(b);
    return b;
  }
  // 밀어서 확정(신고): 트랙 위에서 오른쪽으로 드래그(폭 30%↑) 또는 탭 → 발동. 프레임 scale 보정.
  function buildSlide(cfg) {
    const hit = document.createElement('button');
    hit.className = 'hotspot slide';
    place(hit, cfg.rect);
    hit.dataset.label = cfg.label || '밀어서';
    const scaleOf = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scale')) || 1;
    let sx = null;
    hit.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    hit.addEventListener('pointerup', (e) => {
      const dx = sx == null ? 0 : (e.clientX - sx) / scaleOf();
      sx = null;
      if (dx > hit.offsetWidth * 0.3 || Math.abs(dx) < 6) { // 오른쪽으로 밀거나 탭
        e.stopPropagation(); resolveTarget(cfg.to);
      }
    });
    overlay.appendChild(hit);
    return hit;
  }
  function addInput(cfg) {
    const inp = document.createElement('input');
    inp.className = 'text-input'; inp.type = 'text';
    inp.value = cfg.bind === 'name' ? state.name : (cfg.value || '');
    place(inp, cfg);
    inp.addEventListener('input', () => { if (cfg.bind === 'name') state.name = inp.value; });
    inp.addEventListener('click', (e) => e.stopPropagation());
    overlay.appendChild(inp);
    setTimeout(() => { inp.focus(); inp.select(); }, 120);
  }

  // ==== 실제 컴포넌트 빌더 (design-system 재구축) ====
  // 간단 DOM 헬퍼: el('div.cls', {attr}, [children|text])
  function el(spec, props, kids) {
    const [tag, ...cls] = spec.split('.');
    const n = document.createElement(tag || 'div');
    if (cls.length) n.className = cls.join(' ');
    if (props) for (const k in props) {
      if (k === 'html') n.innerHTML = props[k];
      else if (k === 'text') n.textContent = props[k];
      else if (k === 'on') for (const ev in props.on) n.addEventListener(ev, props.on[ev]);
      else if (k in n) { try { n[k] = props[k]; } catch (e) { n.setAttribute(k, props[k]); } }
      else n.setAttribute(k, props[k]);
    }
    if (kids != null) (Array.isArray(kids) ? kids : [kids]).forEach((c) =>
      c != null && n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
    return n;
  }
  const statusBar = () => el('div.c-status', null, [
    el('span', { text: '12:21' }),
    el('span.sig', { html: '<span>••••</span><span>5G</span>' }),
  ]);
  const backBtn = (cls) => el('button.' + (cls || 'back'), { text: '‹', on: { click: (e) => { e.stopPropagation(); back(); } } });

  // 재구축 하단 네비게이션 바 (baked 네비바와 동일: Figma 아이콘 SVG + 홈 강조)
  function buildNavbar() {
    const items = [
      { id: 'home', icon: 'nav_home.svg', label: '홈', home: true },
      { id: 'tab_dadok', icon: 'nav_dadok.svg', label: '다독이' },
      { id: 'tab_help', icon: 'nav_help.svg', label: '도움말' },
      { id: 'tab_myinfo', icon: 'nav_info.svg', label: '내 정보' },
    ];
    return el('nav.c-navbar', null, items.map((it) =>
      el('button.nb' + (it.home ? '.home' : ''), { on: { click: (e) => { e.stopPropagation(); go(it.id); } } },
        [el('img.ico', { src: IMG_DIR + 'move_assets/icons/' + it.icon, draggable: false }),
         el('span', { text: it.label })])));
  }

  // 로봇을 경로(pts, 프레임 px 좌표)를 따라 천천히 이동 (rAF; 화면 이탈 시 자동 정지)
  function animateRobot(robot, pts, dur) {
    if (!pts || pts.length < 2) return;
    const t0 = performance.now();
    function frame(now) {
      if (!document.contains(robot)) return;         // 화면 전환되면 정지
      const p = Math.min(1, (now - t0) / dur);
      const fi = p * (pts.length - 1);
      const i = Math.min(pts.length - 2, Math.floor(fi));
      const f = fi - i;
      const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f;
      const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
      const ang = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]) * 180 / Math.PI;
      robot.style.left = x + 'px'; robot.style.top = y + 'px';
      robot.style.transform = `translate(-50%,-50%) rotate(${ang - 90}deg)`;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svgPath(d, cls) { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); return p; }
  const rectPct = (x, y, w, h) => `left:${x}%;top:${y}%;width:${w}%;height:${h}%;`;

  // 공용 이름설정 모달 (dim+modal 엘리먼트 반환). onSave/onCancel 로 닫기 처리.
  function makeNameModal(onSave, onCancel) {
    const backup = state.name;
    const input = el('input.m-input', { type: 'text', value: state.name });
    input.addEventListener('input', () => { state.name = input.value; });
    input.addEventListener('click', (e) => e.stopPropagation());
    const swatches = ['#F5C63C', '#8B5CF6', '#C7C6C6', '#22C55E'];
    const modal = el('div.c-modal', null, [
      el('div.m-title', { text: '다독이 ID 설정' }),
      input,
      el('div.c-dots', null, swatches.map((c, i) => el('span.dot' + (i === 3 ? '.sel' : ''), { style: `background:${c};` }))),
      el('div.m-actions', null, [
        el('button.c-btn.ghost', { text: '취소', on: { click: (e) => { e.stopPropagation(); state.name = backup; onCancel && onCancel(); } } }),
        el('button.c-btn.primary', { text: '저장', on: { click: (e) => { e.stopPropagation(); onSave && onSave(); } } }),
      ]),
    ]);
    const dim = el('div.c-dim', { on: { click: (e) => { if (e.target === dim) { e.stopPropagation(); state.name = backup; onCancel && onCancel(); } } } }, modal);
    setTimeout(() => { input.focus(); input.select(); }, 150);
    return dim;
  }

  const BUILDERS = {
    // ---------- search01: 도착지 검색 (전체 재구축) ----------
    search01() {
      const input = el('input', { type: 'text', placeholder: '도착지 검색' });
      const list = el('div.s-list');
      function render(q) {
        q = (q || '').trim();
        const rows = q ? DEST_DATA.filter((d) => d.name.includes(q) || d.addr.includes(q)) : DEST_DATA;
        list.innerHTML = '';
        if (!rows.length) { list.appendChild(el('div.s-empty', { text: '검색 결과가 없어요' })); return; }
        rows.forEach((d) => {
          list.appendChild(el('button.s-row', {
            on: { click: (e) => { e.stopPropagation(); state.dest = { ...d }; go(state.searchReturn || 'call01'); } },
          }, [
            el('span.pin', { text: '◎' }),
            el('span.main', null, [el('b', { text: d.name }), el('small', { text: d.addr })]),
            el('span.dist', { text: d.dist }),
          ]));
        });
      }
      input.addEventListener('input', () => render(input.value));
      input.addEventListener('click', (e) => e.stopPropagation());

      const scr = el('div.scr', null, [
        statusBar(),
        el('div.c-appbar', null, [
          backBtn(),
          el('span.right', { html: '<span>📍</span><span>지도에서 찾기</span>' }),
        ]),
        el('div.s-loc', null, [el('span.dot'), el('span', { text: '현위치: 서울 관악구 신림로26길 12' })]),
        el('div.s-field', null, [el('span.gdot'), input]),
        el('div.s-chips', null, [
          el('button.s-chip', { html: '<span class="ci">🏠</span>집' }),
          el('button.s-chip', { html: '<span class="ci">💼</span>회사' }),
          el('button.s-chip', { html: '<span class="ci">＋</span>즐겨찾기' }),
        ]),
        list,
      ]);
      overlay.appendChild(scr);
      render('');
      setTimeout(() => input.focus(), 120);
    },

    // ---------- call01 / call01_edit: 호출 설정 바텀시트 (도착지 동적 반영) ----------
    callSheet(def) {
      const cfg = def.sheet || {};
      const cta = el('button.c-cta.cs-cta', {
        text: cfg.cta.text,
        on: { click: (e) => { e.stopPropagation(); if (cfg.cta.action) ACTIONS[cfg.cta.action](); else go(cfg.cta.to); } },
      });
      const rcard = (name, sub, onClick) => el('button.rcard', onClick ? { on: { click: (e) => { e.stopPropagation(); onClick(); } } } : null, [
        el('div', null, [el('b', { text: name }), el('small', { text: sub })]),
        el('span.chev', { text: '›' }),
      ]);
      const sheet = el('div.c-sheet.call-sheet', { style: `top:${cfg.top != null ? cfg.top : 36}%;` }, [
        el('div.grab'),
        el('div.cs-head', null, [
          el('button.back', { text: '‹', on: { click: (e) => { e.stopPropagation(); back(); } } }),
          el('span.t', { text: '호출 설정' }),
        ]),
        el('div.cs-label', { text: '시간 설정' }),
        el('div.cs-times', null, [
          el('button.tchip.sel', null, [el('b', { text: '즉시 호출' }), el('span', { text: '00:21' })]),
          el('button.tchip', { text: '00:30' }),
          el('button.tchip', { text: '00:40' }),
          el('button.tchip', { text: '00:50' }),
        ]),
        el('div.cs-route', null, [
          el('div.rail', null, [el('span.d1'), el('span.line'), el('span.d2')]),
          el('div.rcards', null, [
            rcard('서울대벤처타운역', '2번 출구', null),
            rcard(state.dest.name, '15분 도보', () => { if (cfg.destAction) ACTIONS[cfg.destAction](); }),
          ]),
        ]),
        el('button.cs-via', null, [el('span.plus', { text: '＋' }), el('span', { text: '경유지 추가' })]),
        el('div.cs-pay', null, [
          el('span.badge', { text: '신한' }),
          el('span.pname', { text: '신한카드' }),
          el('span.fare', null, [el('span.warn', { text: '⚠' }), el('span', { text: '예상' }), el('b', { text: '3,000원' })]),
        ]),
        cta,
      ]);
      overlay.appendChild(sheet);
    },

    // ---------- 이름표 말풍선 (call03 / call03b) — state.name 반영 ----------
    nametag(def) {
      (def.nametags || []).forEach((n) => {
        const tag = el('div.c-nametag', { style: `left:${n.x}%; top:${n.y}%;` }, [
          el('span.pill', { text: state.name }),
          n.pen === false ? null : el('span.pen', { text: '✎' }),
        ]);
        if (n.pen !== false) {
          tag.style.cursor = 'pointer';
          tag.addEventListener('click', (e) => { e.stopPropagation(); go('call04'); });
        }
        overlay.appendChild(tag);
      });
    },

    // ---------- call03: '대기 중' 카운트다운 배지 (baked 배지 위에 라이브 타이머) ----------
    waitBadge(def) {
      const cfg = def.waitBadge; const r = cfg.rect;
      let remain = cfg.seconds;
      const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
      const t = el('b', { text: fmt(remain) });
      const badge = el('div.c-wait', {
        style: `left:${r.x}%; top:${r.y}%; width:${r.w}%; height:${r.h}%;`,
      }, [el('span', { text: '대기 중' }), t]);
      overlay.appendChild(badge);
      const id = setInterval(() => {
        remain = Math.max(0, remain - 1);
        t.textContent = fmt(remain);
        if (remain <= 0) clearInterval(id);
      }, 1000);
      intervals.push(id);
    },

    // ---------- call04: 이름 설정 모달 (배경=이전 화면, 저장/취소 → 복귀) ----------
    nameModal() {
      overlay.appendChild(makeNameModal(() => back(), () => back()));
    },

    // ---------- 다독이 탭: ID 편집 + 대화모드 토글 (baked 위 컴포넌트로 덮기) ----------
    dadokTab() {
      // 로봇 머리 정면 이름표 (baked '지은' 위 덮기, state.name 반영)
      const headName = el('span', { text: state.name });
      overlay.appendChild(el('div.head-tag', { style: 'left:calc(50.5% - 1px); top:20.18%;' }, headName));

      const nameEl = el('span.dt-name', { text: state.name });
      const idCard = el('div.dt-card.dt-id', { style: rectPct(5, 38, 90, 11.4) }, [
        el('div.dt-lbl', { text: '다독이 ID' }),
        el('div.dt-idrow', null, [nameEl, el('span.dt-pen', { text: '✎' })]),
      ]);
      idCard.addEventListener('click', (e) => {
        e.stopPropagation();
        let dim;
        const close = () => { if (dim) dim.remove(); nameEl.textContent = state.name; headName.textContent = state.name; };
        dim = makeNameModal(close, close);
        overlay.appendChild(dim);
      });
      overlay.appendChild(idCard);

      // 대화 모드: baked 옵션 카드를 ID카드와 동일 폭(x5~95%) 불투명 카드로 덮어 토글 제어
      const modes = [
        { key: 'silent', title: '묵묵 모드', desc: '대화 없이 조용히 함께 이동해요', y: 61.6, h: 8 },
        { key: 'chat', title: '대화 모드', desc: '이동 중 다독과 가벼운 대화를 나눠요', y: 70.5, h: 8 },
      ];
      const cards = {};
      modes.forEach((m) => {
        const card = el('button.dt-opt' + (state.chatMode === m.key ? '.sel' : ''), {
          style: rectPct(14.39, m.y, 71.22, m.h),
          on: { click: (e) => {
            e.stopPropagation(); state.chatMode = m.key;
            modes.forEach((mm) => cards[mm.key].classList.toggle('sel', mm.key === m.key));
          } },
        }, [
          el('span.dt-opt-main', null, [el('b', { text: m.title }), el('small', { text: m.desc })]),
          el('span.dt-radio'),
        ]);
        cards[m.key] = card;
        overlay.appendChild(card);
      });
    },

    // ---------- move01 / move02: 이동 화면 (깨끗한 지도 + 경로 + 로봇 이동 + 펄스 위치) ----------
    moveScreen(def) {
      const c = def.move;
      const route = ROUTE_PATHS[c.route];
      // 로봇 이동 구간(방향 반영해 slice)
      const all = route.points;
      const seg = c.from <= c.to ? all.slice(c.from, c.to + 1) : all.slice(c.to, c.from + 1).slice().reverse();

      // 상태바
      overlay.appendChild(el('div.mv-status', null, [
        el('span', { text: '12:21' }),
        el('span.sig', { html: '<span>▪▪▪</span><span>5G</span>' }),
      ]));

      // 경로 SVG (ghost 회색 + active 초록)
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('viewBox', '0 0 390 844'); svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('class', 'mv-route');
      if (c.ghost && ROUTE_PATHS[c.ghost]) svg.appendChild(svgPath(ROUTE_PATHS[c.ghost].d, 'ghost'));
      svg.appendChild(svgPath('M' + seg.map((p) => p[0] + ',' + p[1]).join(' L'), 'active glow'));
      overlay.appendChild(svg);

      // 사용자 현재위치(펄스)
      const loc = c.loc || route.circle;
      overlay.appendChild(el('div.mv-loc', { style: `left:${loc[0]}px; top:${loc[1]}px;` },
        [el('span.halo'), el('span.pulse'), el('span.core')]));

      // 공사중 배지
      if (c.construction) {
        overlay.appendChild(el('div.mv-cons', {
          style: `left:${c.construction.x}px; top:${c.construction.y}px;`, text: c.construction.text || '공사 중',
        }));
      }

      // 로봇 (경로 위 고정 이미지 — 이동 애니메이션 없음)
      const robot = el('img.mv-robot', { src: IMG_DIR + 'move_assets/robot_t.png', draggable: false });
      const rp = c.robotAt || seg[0];
      robot.style.left = rp[0] + 'px'; robot.style.top = rp[1] + 'px';
      overlay.appendChild(robot);

      // 하단 정보 카드
      let card;
      if (c.card.type === 'warn') {
        card = el('div.mv-card.warn', null, [
          el('div.wico', { text: '⚠' }),
          el('div', null, [el('h3', { text: c.card.title }), el('p', { text: c.card.desc })]),
        ]);
      } else {
        card = el('div.mv-card', null, [el('h3', { text: c.card.title }), el('p', { html: c.card.desc })]);
      }
      if (c.card.to) { card.style.cursor = 'pointer'; card.addEventListener('click', (e) => { e.stopPropagation(); go(c.card.to); }); }
      overlay.appendChild(card);

      // 네비게이션 바
      overlay.appendChild(buildNavbar());
    },

    // ---------- arrive: 안전 도착(귀가 완료) ----------
    arrive() {
      overlay.appendChild(el('div.arrive', null, [
        el('div.check', null, el('span', { text: '✓' })),
        el('h2', { text: '안전하게 도착했어요' }),
        el('p', { html: '오늘도 무사히 귀가했어요.<br>다독이가 끝까지 함께했어요.' }),
        el('button.c-cta', { text: '홈으로', on: { click: (e) => { e.stopPropagation(); hist = []; go('home'); } } }),
      ]));
    },

    // ---------- moveCard: baked 이동 지도 위에 안내 카드만 덮기 ----------
    moveCard(def) {
      const c = def.moveCard, r = c.rect;
      const kids = [];
      if (c.icon === 'warn') { // Figma move02 카드와 동일: 다크 원 + 흰색 경고 삼각형
        const WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
          + '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>'
          + '<line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
        kids.push(el('div.ic', { html: WARN }));
      }
      kids.push(el('div.tx', null, [el('h3', { text: c.title }), el('p', { text: c.desc })]));
      overlay.appendChild(el('div.mv-infocard' + (c.icon ? '' : ' noicon'), { style: rectPct(r.x, r.y, r.w, r.h) }, kids));
    },

    // ---------- endScreen: 안내 종료 평가 (칩 토글 + 후기 텍스트 + 제출/닫기) ----------
    endScreen() {
      const D = state.endReview || (state.endReview = { chips: {}, text: '' });
      const homeBtn = (r) => { const b = el('button.hotspot', { style: rectPct(r.x, r.y, r.w, r.h),
        on: { click: (e) => { e.stopPropagation(); hist = []; go('home'); } } }); overlay.appendChild(b); };
      homeBtn({ x: 8, y: 25, w: 84, h: 4.6 });   // 상단 '닫기'
      const chips = [
        { k: '안정적인 대화', x: 8.8, y: 53, w: 26.4, h: 4.2 },
        { k: '대기 시간', x: 37.8, y: 53, w: 19, h: 4.2 },
        { k: '인사', x: 59.3, y: 53, w: 12.4, h: 4.2 },
        { k: '작별', x: 72.8, y: 53, w: 13, h: 4.2 },
        { k: '기타', x: 41, y: 57.8, w: 15, h: 4.2 },
      ];
      chips.forEach((c) => {
        const btn = el('button.end-chip' + (D.chips[c.k] ? ' sel' : ''), {
          text: c.k, style: rectPct(c.x, c.y, c.w, c.h),
          on: { click: (e) => { e.stopPropagation(); D.chips[c.k] = !D.chips[c.k]; btn.classList.toggle('sel', D.chips[c.k]); } },
        });
        overlay.appendChild(btn);
      });
      const ta = el('textarea.end-review', { placeholder: '후기를 남겨주세요', value: D.text, style: rectPct(8, 63.5, 84, 10.3) });
      ta.addEventListener('input', () => { D.text = ta.value; });
      ta.addEventListener('click', (e) => e.stopPropagation());
      overlay.appendChild(ta);
      homeBtn({ x: 8, y: 78, w: 84, h: 5.6 });   // '제출'
    },

    // ---------- toggle: baked 스위치 위에 인터랙티브 토글(on/off) ----------
    toggle(def) {
      const cfg = def.toggle, key = cfg.bind || 'guardianShare';
      const t = el('div.c-toggle' + (state[key] ? ' on' : ''),
        { style: rectPct(cfg.rect.x, cfg.rect.y, cfg.rect.w, cfg.rect.h) }, el('span.knob'));
      t.addEventListener('click', (e) => { e.stopPropagation(); state[key] = !state[key]; t.classList.toggle('on', state[key]); });
      overlay.appendChild(t);
    },
  };

  // ---- 검색 UI (search01) — 레거시(미사용) ----
  function buildSearchUI(cfg) {
    // 입력창 (초록 점 + 실제 input)
    const box = document.createElement('div');
    box.className = 'search-box'; place(box, cfg.inputRect);
    const dot = document.createElement('span'); dot.className = 'search-dot';
    const inp = document.createElement('input');
    inp.className = 'search-input'; inp.type = 'text'; inp.placeholder = '도착지 검색';
    box.appendChild(dot); box.appendChild(inp); overlay.appendChild(box);

    // 결과 리스트 패널
    const panel = document.createElement('div');
    panel.className = 'search-list'; place(panel, cfg.listRect); overlay.appendChild(panel);

    function render(q) {
      q = (q || '').trim();
      const rows = q ? DEST_DATA.filter((d) => d.name.includes(q) || d.addr.includes(q)) : DEST_DATA;
      panel.innerHTML = '';
      if (!rows.length) {
        const e = document.createElement('div'); e.className = 'search-empty';
        e.textContent = '검색 결과가 없어요';
        panel.appendChild(e); return;
      }
      rows.forEach((d) => {
        const row = document.createElement('button'); row.className = 'search-row';
        row.innerHTML = `<span class="s-pin">◎</span>`
          + `<span class="s-main"><b>${d.name}</b><small>${d.addr}</small></span>`
          + `<span class="s-dist">${d.dist}</span>`;
        row.addEventListener('click', (e) => {
          e.stopPropagation();
          state.dest = { name: d.name, addr: d.addr, dist: d.dist };
          go(state.searchReturn || 'call01');
        });
        panel.appendChild(row);
      });
    }
    inp.addEventListener('input', () => render(inp.value));
    inp.addEventListener('click', (e) => e.stopPropagation());
    render('');
    setTimeout(() => inp.focus(), 120);
  }

  // ---- call02 step indicator 순차 점등 ----
  function runStepLoading(s) {
    const strip = document.createElement('div');
    strip.className = 'step-loader'; place(strip, s.rect);
    const segs = [];
    for (let i = 0; i < s.segments; i++) {
      const seg = document.createElement('div'); seg.className = 'seg';
      strip.appendChild(seg); segs.push(seg);
    }
    overlay.appendChild(strip);
    const per = s.duration / s.segments;
    segs.forEach((seg, i) => timers.push(setTimeout(() => seg.classList.add('on'), Math.round(per * (i + 0.5)))));
    timers.push(setTimeout(() => go(s.to), s.duration));
  }

  // ---- 스와이프 up/down ----
  let swipe = null;
  function attachSwipe(cfg) { swipe = { cfg, startX: null, startY: null }; }
  function clearSwipe() { swipe = null; }
  function trySwipe(dx, dy) {
    if (!swipe) return;
    const c = swipe.cfg;
    if (Math.abs(dx) > Math.abs(dy)) {           // 수평 우선 (좌우 드래그)
      if (dx < -40 && c.left)  { const t = c.left;  clearSwipe(); resolveTarget(t); return; }
      if (dx >  40 && c.right) { const t = c.right; clearSwipe(); resolveTarget(t); return; }
    }
    if (dy < -40 && c.up)   { const t = c.up;   clearSwipe(); resolveTarget(t); }
    if (dy >  40 && c.down) { const t = c.down; clearSwipe(); resolveTarget(t); }
  }
  stage.addEventListener('wheel', (e) => {
    if (swipe && (Math.abs(e.deltaY) > 20 || Math.abs(e.deltaX) > 20)) trySwipe(e.deltaX, e.deltaY);
  }, { passive: true });
  stage.addEventListener('touchstart', (e) => {
    if (swipe) { swipe.startX = e.touches[0].clientX; swipe.startY = e.touches[0].clientY; }
  }, { passive: true });
  stage.addEventListener('touchmove', (e) => {
    if (swipe && swipe.startY != null) trySwipe(e.touches[0].clientX - swipe.startX, e.touches[0].clientY - swipe.startY);
  }, { passive: true });
  // 데스크톱: 마우스 드래그로도 좌우/상하 스와이프
  let mDrag = null;
  stage.addEventListener('mousedown', (e) => { if (swipe) mDrag = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('mouseup', (e) => {
    if (swipe && mDrag) { trySwipe(e.clientX - mDrag.x, e.clientY - mDrag.y); mDrag = null; }
  });

  // ---- 발표용 점프 메뉴 ----
  const jumpBtn = document.getElementById('jump-btn');
  const jumpMenu = document.getElementById('jump-menu');
  function renderJumpMenu() {
    if (!jumpMenu.dataset.built) {
      let html = '';
      JUMP_GROUPS.forEach((g) => {
        html += `<div class="grp">${g.name}</div>`;
        g.ids.forEach((id) => { html += `<button data-id="${id}">${id}</button>`; });
      });
      jumpMenu.innerHTML = html; jumpMenu.dataset.built = '1';
      jumpMenu.querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => { hist = []; go(b.dataset.id); jumpMenu.hidden = true; }));
    }
    jumpMenu.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.id === current;
      b.style.background = on ? '#EFF6FF' : '#F9FAFB';
      b.style.borderColor = on ? '#126BFC' : '#E5E7EB';
    });
  }
  jumpBtn.addEventListener('click', () => { jumpMenu.hidden = !jumpMenu.hidden; });
  document.addEventListener('keydown', (e) => { if (e.key === 'r') { hist = []; go(START_SCREEN); } });

  // ---- 시작 ----
  // ?onboard=1 이면 온보딩 강제 재노출(발표 재시연용)
  if (Q.has('onboard')) { try { localStorage.removeItem('dadok_onboarded'); } catch (e) {} }
  let onboarded = true;
  try { onboarded = !!localStorage.getItem('dadok_onboarded'); } catch (e) {}
  const hashId = location.hash.slice(1);
  let startId;
  if (SCREENS[hashId]) startId = hashId;              // 딥링크 우선
  else if (!onboarded) startId = 'tutorial_01';       // 첫 접근 → 온보딩
  else startId = START_SCREEN;                         // 이후 → 홈
  go(startId, { push: false });
})();
