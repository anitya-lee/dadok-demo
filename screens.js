/*
 * DADOK 데모 — 화면 & 전환 설정 (v2)
 * 좌표: 화면 대비 백분율(%) { x, y, w, h }.  ?debug=1 로 핫스팟 시각화.
 *
 * 화면 속성:
 *   img, tx, navbar
 *   overlays[] : { img, x,y,w,h }              추가 이미지(예: call03 지도 위 call01 패널)
 *   labels[]   : { x,y,w,h, style, bind|text } 동적/정적 텍스트(원본 위 마스킹)
 *                 style: nametag(다크 pill+민트) | dest(흰 배경 굵은 글씨) | greenbtn
 *                 bind: name | dest | destAddr
 *   hotspots[] : { x,y,w,h, to | back:true | action, label }
 *   slide      : { rect:{x,y,w,h}, to }          밀어서 확정(신고) — 오른쪽 드래그 or 탭
 *   move       : { route, from, to, loc, ghost, construction, card }  이동 화면 재구축(moveScreen)
 *   build      : 'search01'|'callSheet'|'nametag'|'waitBadge'|'nameModal'|'moveScreen'|'dadokTab'
 *   searchUI   : { inputRect, listRect }        실제 타이핑 검색 (search01)
 *   input      : { x,y,w,h, bind:'name' }        실제 타이핑 입력 (call04)
 *   stepLoading, timer, swipe:{up,down}          (up/down 대상: 화면id 또는 '__back__')
 *   onEnter    : 'backupName' 등
 */

// 도착지 검색 데이터셋
const DEST_DATA = [
  { name: '다산미니원룸', addr: '서울 관악구 신림로22길 29', dist: '758m' },
  { name: '커피인어뱃',   addr: '서울 관악구 신림로30길 28', dist: '4.3km' },
  { name: '플레이',       addr: '서울 관악구 신림로14길 37-3', dist: '2.6km' },
  { name: '대성원룸',     addr: '서울 관악구 신림로26길 24-13', dist: '215m' },
  { name: '스테이올',     addr: '서울특별시 관악구 신림로 152 3층', dist: '398m' },
  { name: '세진원룸',     addr: '서울 관악구 신림로28길 49-7', dist: '752m' },
  { name: '올리하우스',   addr: '서울 관악구 신림로30길 17-19', dist: '752m' },
  { name: '왕조원룸',     addr: '서울 관악구 신림로22길 17', dist: '752m' },
  { name: '지성원룸',     addr: '서울 관악구 신림로18가길 25', dist: '752m' },
  { name: '우창원룸',     addr: '서울 관악구 신림로18가길 24', dist: '752m' },
  { name: '청어람',       addr: '서울 관악구 신림로22길 23', dist: '1.1km' },
];

const SCREENS = {
  /* ---------- 온보딩 (첫 접근 시 노출) ---------- */
  tutorial_01: { // 다독이 360도 감지 안내
    img: 'tutorial_01.png', tx: 'fade',
    hotspots: [
      { x: 75, y: 8, w: 23, h: 4.5, action: 'finishOnboard', label: '건너뛰기' },
      { x: 5, y: 87, w: 90, h: 6.5, to: 'tutorial_02', label: '다음' },
    ],
    swipe: { left: 'tutorial_02' }, // 좌측 드래그 → 다음
  },
  tutorial_02: { // 비상버튼 안내 → 홈
    img: 'tutorial_02.png', tx: 'slide',
    hotspots: [
      { x: 75, y: 8, w: 23, h: 4.5, action: 'finishOnboard', label: '건너뛰기' },
      { x: 5, y: 87, w: 90, h: 6.5, action: 'finishOnboard', label: '다음(홈)' },
    ],
    swipe: { left: '__finish__', right: 'tutorial_01' }, // 좌→홈, 우→이전
  },

  /* ---------- Flow 1: 홈 ---------- */
  home: {
    img: 'ver01.png', tx: 'fade', navbar: true,
    hotspots: [
      { x: 5, y: 24, w: 90, h: 6, action: 'toSearchNormal', label: '검색바' },
    ],
  },

  /* ---------- Flow 2: 다독 호출 ---------- */
  search01: {
    img: 'search01.png', tx: 'slide', build: 'search01',
  },
  search02: { // 레거시(점프 메뉴용) — 목록 탭 시 호출설정
    img: 'search02.png', tx: 'fade',
    hotspots: [
      { x: 3, y: 5, w: 14, h: 5.5, back: true, label: '뒤로' },
      { x: 0, y: 33, w: 100, h: 62, to: 'call01', label: '목적지 선택' },
    ],
  },
  call01: { // 일반 호출 설정 (바텀시트 재구축)
    img: 'call01.png', tx: 'slide', build: 'callSheet',
    sheet: { top: 36, cta: { text: '다독이 호출', to: 'call02' }, destAction: 'toSearchNormal' },
  },
  call02: {
    img: 'call02.png', tx: 'fade', navbar: true,
    stepLoading: { rect: { x: 4, y: 83.2, w: 92, h: 3.2 }, segments: 4, duration: 5000, to: 'call03' },
  },
  call03: {
    img: 'call03.png', tx: 'fade', navbar: true,
    // 이름표는 baked 사용 — call03은 항상 기본 이름 상태로만 도달(이름변경은 call03b/call04)
    build: 'waitBadge',
    waitBadge: { rect: { x: 66.8, y: 50.6, w: 31.5, h: 5.4 }, seconds: 84 }, // 01:24부터 카운트다운(baked 완전 커버)
    hotspots: [
      { x: 5, y: 60, w: 90, h: 6.5, to: 'move01', label: '잠금해제' },
    ],
    swipe: { up: 'call03b' }, // 스크롤 업 → 상세 모달
  },

  /* ---------- Flow 4: 이동 중 ---------- */
  move01: { // 이동 중 (원본 Figma: 공사 구간 표시 + 정상 귀가 경로)
    img: 'move01.png', tx: 'fade', navbar: true,
    swipe: { up: 'call03b' }, // 하단 카드 위로 슬라이드 → 호출_detail(call03b) 전체 노출
    timer: { delay: 8000, to: 'move02' },
  },
  call03b: {
    img: 'call03b_clean.png', tx: 'up', navbar: true,
    build: 'nametag', nametags: [{ x: 33, y: 41 }],
    hotspots: [
      { x: 7, y: 79, w: 42, h: 6, action: 'editDest', label: '도착지 수정' },
    ],
    swipe: { down: '__back__' }, // 스크롤 다운 → 이전(call03 또는 move01)
  },
  call01_edit: { // 도착지 수정 모드: call03 지도 배경 + 호출설정 시트 재구축
    img: 'call03.png', tx: 'up', build: 'callSheet',
    sheet: { top: 36, cta: { text: '도착지 수정 완료', to: 'call03' }, destAction: 'toSearchEdit' },
  },
  call04: { // 다독이 ID(이름) 설정 모달 — 배경=call03b(clean), 딤+모달 재구축
    img: 'call03b_clean.png', tx: 'fade', onEnter: 'backupName', build: 'nameModal',
  },
  move02: { // 공사 구간 확인 → 우회 안내 (원본 Figma) — 정체구간 5초
    img: 'move02.png', tx: 'fade', navbar: true,
    timer: { delay: 5000, to: 'move01b' },
  },
  move01b: { // 우회 지도(move02) + move01의 '안전하게 귀가 중' 카드
    img: 'move02.png', tx: 'fade', navbar: true, build: 'moveCard',
    moveCard: { rect: { x: 0, y: 75.5, w: 100, h: 12.5 },
      title: '다독이와 안전하게 귀가 중', desc: '00:36분 도착 예정이에요' },
    swipe: { up: 'call03b' }, // 위로 슬라이드 → 호출_detail 전체 노출
    timer: { delay: 6000, to: 'rear01' }, // 다른 길 안내 이후 → 후방 접근 팝업
  },
  move_resume: { // 신고/지켜봄 종료 후 이동 재개 → 5초 후 안내 종료
    img: 'move01.png', tx: 'fade', navbar: true,
    swipe: { up: 'call03b' }, // 위로 슬라이드 → 호출_detail 전체 노출
    timer: { delay: 5000, to: 'end01' },
  },
  end01: { // 안내 종료 평가 (종료_ver.01) — baked 칩·텍스트영역 제거본 + 실제 컴포넌트
    img: 'end01_clean.png', tx: 'fade', navbar: true, build: 'endScreen',
  },

  /* ---------- Flow 5: 이동 중 후방 접근 ---------- */
  rear01: { // 후방 접근 팝업: CCTV + 밀어서 신고 / 미조치 5초 → 지켜봄 팝업
    img: 'rear01.png', tx: 'fade', navbar: true,
    hotspots: [
      { x: 2, y: 80.5, w: 14, h: 9, to: 'rear02', label: '조용히 지켜보기(눈)' },
    ],
    slide: { rect: { x: 16, y: 80.5, w: 81, h: 9 }, to: 'report02', label: '밀어서 신고' },
    timer: { delay: 5000, to: 'rear02' }, // 5초간 미조치 → 지켜봄 팝업
  },
  rear02: { // 조용히 지켜보기 팝업 (03:52) — 보호자 공유 토글 + 닫기 → 이동 재개
    img: 'rear02.png', tx: 'up', navbar: true, build: 'toggle',
    toggle: { rect: { x: 78, y: 52, w: 12.5, h: 3.4 }, bind: 'guardianShare' },
    hotspots: [
      { x: 8, y: 63.5, w: 84, h: 7, to: 'rear03', label: '닫기 → 후방접근_03' },
    ],
  },
  rear03: { // 편안히 걸어도 돼요 (후방접근_03) → 5초 후 안내 종료
    img: 'rear03.png', tx: 'fade', navbar: true,
    hotspots: [
      { x: 0, y: 5, w: 100, h: 82, to: 'end01', label: '안내 종료' },
    ],
    timer: { delay: 5000, to: 'end01' },
  },

  /* ---------- Flow 6: 이동 중 신고 ---------- */
  report01: { // 후방 위험 고조 (빨강 04:25) — 밀어서 신고
    img: 'report01.png', tx: 'fade', navbar: true,
    hotspots: [
      { x: 2, y: 80.5, w: 14, h: 9, to: 'rear02', label: '조용히 지켜보기(눈)' },
    ],
    slide: { rect: { x: 16, y: 80.5, w: 81, h: 9 }, to: 'report02', label: '밀어서 신고' },
  },
  report02: { // 신고 완료 (슬라이더 완료 상태) — 잠깐 노출 후 신고했어요
    img: 'report02.png', tx: 'fade', navbar: true,
    timer: { delay: 1200, to: 'report03' },
  },
  report03: { // 신고했어요, 같이 이동해요 (빨강 전면) — 3초 후 112 접수
    img: 'report03.png', tx: 'cut',
    hotspots: [
      { x: 0, y: 0, w: 100, h: 100, to: 'report04', label: '다음' },
    ],
    timer: { delay: 3000, to: 'report04' },
  },
  report04: { // 112 접수 상세 → 상황 종료 → 이동 재개
    img: 'report04.png', tx: 'fade',
    hotspots: [
      { x: 5, y: 90, w: 90, h: 7, to: 'move_resume', label: '상황 종료' },
    ],
  },

  /* ---------- Flow 3: 하단 탭 ---------- */
  tab_dadok:  { img: 'dadok_tab_v5.png',  tx: 'fade', navbar: true, build: 'dadokTab' },
  tab_help:   { img: 'help_tab.png',   tx: 'fade', navbar: true },
  tab_myinfo: { img: 'myinfo_tab.png', tx: 'fade', navbar: true },
};

/* 하단 네비게이션 바 (navbar:true 화면에 자동 오버레이) */
const NAVBAR = [
  { x: 0,  y: 90.5, w: 25, h: 9.5, to: 'home',       label: '홈' },
  { x: 25, y: 90.5, w: 25, h: 9.5, to: 'tab_dadok',  label: '다독이' },
  { x: 50, y: 90.5, w: 25, h: 9.5, to: 'tab_help',   label: '도움말' },
  { x: 75, y: 90.5, w: 25, h: 9.5, to: 'tab_myinfo', label: '내 정보' },
];

const JUMP_GROUPS = [
  { name: '온보딩', ids: ['tutorial_01', 'tutorial_02'] },
  { name: 'Flow 1 홈', ids: ['home'] },
  { name: 'Flow 2 호출', ids: ['search01', 'call01', 'call02', 'call03'] },
  { name: 'Flow 4 이동', ids: ['move01', 'move02', 'move01b', 'move_resume', 'end01', 'call03b', 'call04', 'call01_edit'] },
  { name: 'Flow 5 후방접근', ids: ['rear01', 'rear02', 'rear03'] },
  { name: 'Flow 6 신고', ids: ['report01', 'report02', 'report03', 'report04'] },
  { name: 'Flow 3 탭', ids: ['tab_dadok', 'tab_help', 'tab_myinfo'] },
];

const START_SCREEN = 'home';
