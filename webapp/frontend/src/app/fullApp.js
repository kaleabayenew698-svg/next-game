// Cleaned Web App script: renders 1-200 grid and shows a 5x5 B I N G O modal.
(function () {
  const infoEl = document.getElementById('info');
  const resultEl = document.getElementById('result');
  const confirmBtn = document.getElementById('confirm');
  const buttonsContainer = document.getElementById('buttons');
  const refreshBtn = document.getElementById('refresh');
  const selVal = document.getElementById('sel-val');

  const params = new URLSearchParams(window.location.search);
  let amount = params.get('amount') ? Number(params.get('amount')) : null;
  const chatId = params.get('chatId') || '';
  const username = params.get('username') || '';
  const first_name = params.get('first_name') || '';
  const last_name = params.get('last_name') || '';
  // new params: stack, stage, wallet, token, session timeout (seconds)
  const stackParam = params.get('stack');
  // preserve raw stack param (may be '10', 'stack10a' or numeric). Keep as string when non-numeric.
  let stack = null;
  if (stackParam) {
    const asNum = Number(stackParam);
    stack = Number.isFinite(asNum) ? asNum : String(stackParam).trim();
  }
  const stageParam = params.get('stage') || params.get('activeStage');
  let stage = stageParam ? Number(stageParam) : null;
  let wallet = params.get('wallet') || params.get('userWallet') || '';
  const token = params.get('token') || '';
  // default session countdown to 60 seconds (1 minute) if not provided
  const sessionSecs = params.get('session') ? Number(params.get('session')) : (params.get('session_timeout') ? Number(params.get('session_timeout')) : 60);

  let selected = amount || null;
  // user's own selection for the current game (if any)
  let userSelectedNumber = null;
  // persist accepted numbers in this session (buttons will turn green and be disabled)
  const acceptedNumbers = new Set();
  let BOARD = null; // optional blocks-of-25 fallback
  const loadingOverlay = document.getElementById('loadingOverlay');
  const stackValEl = document.getElementById('stack-val');
  const stageValEl = document.getElementById('stage-val');
  const sessionTimerEl = document.getElementById('session-timer');
  // prefer explicit wallet display element, fallback to menu wallet
  const walletValEl = document.getElementById('wallet-val') || document.getElementById('menu-wallet-val');
  const headerWalletEl = document.getElementById('wallet-val') || document.getElementById('header-wallet') || document.getElementById('menu-wallet-val');
  const headerStackEl = document.getElementById('stack-header-val');
  const menuWalletEl = document.getElementById('menu-wallet-val');
  const menuStackEl = document.getElementById('menu-stack-val');
  const menuActiveEl = document.getElementById('menu-active-val');
  const menuTotalEl = document.getElementById('menu-total-selected');
  const menuTimerEl = document.getElementById('menu-timer');
  const menuDerashEl = document.getElementById('menu-derash-val');
  let activeGame = Number(menuActiveEl && menuActiveEl.textContent ? Number(menuActiveEl.textContent) : 1) || 1;
  const profileAvatar = document.getElementById('profile-avatar');
  const profileMenu = document.getElementById('profile-menu');
  const profileName = document.getElementById('profile-name');
  const profileUsername = document.getElementById('profile-username');
  const profileWallet = document.getElementById('profile-wallet');
  const profileChat = document.getElementById('profile-chatid');
  const profileCloseBtn = document.getElementById('profile-close');
  const nightIcon = document.getElementById('night-icon');

  let sessionTimerHandle = null;
  let sessionRemaining = sessionSecs > 0 ? sessionSecs : 0;
  // keep per-suffix session remaining so game variant a/b have independent timers
  const sessionRemainingBySuffix = { a: sessionSecs > 0 ? sessionSecs : 0, b: sessionSecs > 0 ? sessionSecs : 0 };
  // active suffix for the two game variants: 'a' or 'b'
  let activeSuffix = (activeGame === 2) ? 'b' : 'a';

  // compute base stack name from amount (if present), e.g. amount=10 -> stack10
  function baseStackFromAmount(amt) {
    const allowed = [10,20,30,50,100,200];
    if (!amt) return null;
    const n = Number(amt);
    if (allowed.includes(n)) return `stack${n}`;
    return null;
  }

  // mapping of full table name -> game number
  const GAME_NUMBER_MAP = {
    stack10a: 9000, stack10b: 8000,
    stack20a: 7000, stack20b: 6000,
    stack30a: 5000, stack30b: 4000,
    stack50a: 3000, stack50b: 2000,
    stack100a: 11000, stack100b: 12000,
    stack200a: 20000, stack200b: 30000
  };

  function currentStackTable() {
    // base can come from `amount` (10,20...) or from `stack` param which may be numeric or already prefixed
    let base = null;
    const fromAmount = baseStackFromAmount(amount);
    if (fromAmount) base = fromAmount;
    else if (stack) {
      if (typeof stack === 'number') base = `stack${stack}`;
      else {
        const s = String(stack).trim();
        base = s.startsWith('stack') ? s : `stack${s}`;
      }
    }
    if (!base) return null;
    return `${base}${activeSuffix}`;
  }

  function currentGameNumber() {
    const t = currentStackTable();
    return t && GAME_NUMBER_MAP[t] ? GAME_NUMBER_MAP[t] : null;
  }
  // (game-number mapping removed in revert)

  function showLoading(msg) {
    if (!loadingOverlay) return;
    const txt = loadingOverlay.querySelector('.loading-text');
    if (txt && msg) txt.textContent = msg;
    loadingOverlay.style.display = '';
  }

  function hideLoading() {
    if (!loadingOverlay) return;
    loadingOverlay.style.display = 'none';
  }

  // Load and show the full-screen display overlay (display.js)
  function loadAndShowDisplay() {
    try {
      // populate display data for header (derash, wallet, logo)
      try {
        const derashVal = (menuDerashEl && typeof menuDerashEl.textContent === 'string') ? menuDerashEl.textContent : null;
        const logoImg = document.getElementById('logo') && document.getElementById('logo').src ? document.getElementById('logo').src : 'image/smart.png';
        window.__displayData = window.__displayData || {};
        window.__displayData.derash = derashVal;
        window.__displayData.wallet = wallet != null ? wallet : '';
        window.__displayData.logo = logoImg;
        // add bert (bet amount) and game (computed game number) for display header
        try {
          const betDisplay = (amount ? String(amount) : (stack ? String(stack) : null)) || null;
          window.__displayData.bert = betDisplay;
        } catch (e) {}
        try { window.__displayData.game = typeof currentGameNumber === 'function' ? currentGameNumber() : null; } catch (e) {}
      } catch (e) { /* ignore */ }

      if (window.__display && typeof window.__display.show === 'function') { window.__display.show(); return; }
      // Try multiple candidate paths for display.js to ensure it loads when frontend served from different bases
      const candidates = [];
      if (window.__displayData && window.__displayData.displayScript) candidates.push(window.__displayData.displayScript);
      candidates.push('./src/components/display.js');
      candidates.push('src/components/display.js');
      candidates.push('./display.js');
      candidates.push('display.js');
      candidates.push('/display.js');

      const tryLoad = (idx) => {
        if (idx >= candidates.length) { console.warn('Failed to load display.js from candidates'); return; }
        const src = candidates[idx];
        if (!src) return tryLoad(idx+1);
        const s = document.createElement('script'); s.src = src; s.async = true;
        let handled = false;
        s.onload = () => {
          handled = true;
          try { if (window.__display && typeof window.__display.show === 'function') window.__display.show(); } catch (e) { console.warn('display show failed', e); }
        };
        s.onerror = () => {
          if (handled) return;
          // try next candidate
          tryLoad(idx+1);
        };
        document.body.appendChild(s);
      };
      tryLoad(0);
    } catch (e) { console.warn('loadAndShowDisplay error', e); }
  }

  // Toast helper
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(message, type = 'error', timeout = 3500) {
    if (!toastEl) { alert(message); return; }
    toastEl.className = 'toast';
    if (type === 'success') toastEl.classList.add('success');
    else if (type === 'error') toastEl.classList.add('error');
    toastEl.textContent = message;
    toastEl.style.display = '';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.style.display = 'none'; toastTimer = null; }, timeout);
  }

  // API base will be resolved at runtime by probing likely backends.
  let API_BASE = null;

  // Build candidate API bases to try (in order).
  function buildApiCandidates() {
    const qs = new URLSearchParams(window.location.search);
    const explicit = qs.get('api') || qs.get('backend') || qs.get('backendUrl');
    const candidates = [];
    if (explicit) {
      let v = explicit.trim();
      if (!v.startsWith('http://') && !v.startsWith('https://')) v = `${window.location.protocol}//${v}`;
      v = v.replace(/\/$/, '');
      if (!v.endsWith('/api')) v = v + '/api';
      candidates.push(v);
    }
    // same origin where frontend was served (may not proxy /api)
    try { candidates.push(`${window.location.origin}/api`); } catch (e) {}
    // Only probe the same-host port 3000 when the frontend is running on localhost/127.0.0.1
    try {
      const host = (window.location && window.location.hostname) ? window.location.hostname : '';
      if (host === 'localhost' || host === '127.0.0.1' || host === '' || host === '::1') {
        try { candidates.push(`${window.location.protocol}//${window.location.hostname}:3000/api`); } catch (e) {}
        candidates.push('http://127.0.0.1:3000/api');
        candidates.push('http://localhost:3000/api');
      }
    } catch (e) {}
    return candidates.filter(Boolean);
  }

  // Probe candidates and pick the first that responds with JSON to a lightweight endpoint.
  async function resolveApiBase() {
    if (API_BASE) return API_BASE;
    const candidates = buildApiCandidates();
    for (const base of candidates) {
      try {
        // Prefer pinging an endpoint that won't return 400.
        // If we have a chatId, try /balance/:chatId which returns JSON even if user missing.
        let probeUrl = null;
        if (chatId) probeUrl = `${base.replace(/\/$/, '')}/balance/${encodeURIComponent(chatId)}`;
        else {
          // try to derive a stackTable from amount or stack params
          const st = (typeof currentStackTable === 'function') ? currentStackTable() : null;
          const baseStack = (!st && amount) ? baseStackFromAmount(amount) : null;
          const probeStack = st || baseStack || 'stack10a';
          probeUrl = `${base.replace(/\/$/, '')}/game/total?stackTable=${encodeURIComponent(probeStack)}`;
        }
        const resp = await fetch(probeUrl, { method: 'GET' });
        // Accept JSON responses or 404/204 with JSON; skip HTML (likely index.html)
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          API_BASE = base.replace(/\/$/, '');
          return API_BASE;
        }
        const txt = await resp.text();
        if (txt && txt.trim().startsWith('<')) continue;
        try { JSON.parse(txt); API_BASE = base.replace(/\/$/, ''); return API_BASE; } catch (e) {}
      } catch (e) {
        // try next candidate
      }
    }
    // fallback: use same-origin /api even if it returned HTML earlier
    API_BASE = `${window.location.origin}/api`;
    return API_BASE;
  }

  // Try to load /board.json (optional); prefer window.bingoCards at render time
  (async function loadBoard() {
    showLoading('Loading board...');
    try {
      const resp = await fetch('/board.json');
      if (resp.ok) {
        const j = await resp.json();
        BOARD = j.blocks || null;
      }
    } catch (err) {
      BOARD = BOARD || null;
    } finally {
      hideLoading();
    }
  })();

  function renderInfo() {
    if (infoEl) infoEl.innerText = `ChatId: ${chatId}\nUser: ${username} ${first_name} ${last_name}`;
    // determine current game number early so Bet can be derived from it if needed
    const menuGameEl = document.getElementById('menu-game-num');
    const gnumForRender = (typeof currentGameNumber === 'function') ? currentGameNumber() : null;
    if (selVal) selVal.textContent = selected !== null ? selected : '—';
    // show Bet as `amount` (preferred) or `stack` param
    let betDisplay = (amount ? String(amount) : (stack ? String(stack) : null));
    // if neither amount nor stack provided, try to derive from current game number mapping
    if (!betDisplay) {
      try {
        const gnum = gnumForRender || (menuGameEl && Number(menuGameEl.textContent) ? Number(menuGameEl.textContent) : null);
        if (gnum && typeof GAME_NUMBER_MAP === 'object') {
          for (const k of Object.keys(GAME_NUMBER_MAP)) {
            if (GAME_NUMBER_MAP[k] === gnum) {
              const m = k.match(/stack(\d+)/i);
              if (m && m[1]) { betDisplay = m[1]; break; }
            }
          }
        }
      } catch (e) {}
    }
    if (stackValEl) stackValEl.textContent = betDisplay || '—';
    if (headerStackEl) headerStackEl.textContent = betDisplay || '—';
    if (stageValEl) stageValEl.textContent = stage ? String(stage) : '—';
    if (sessionTimerEl) sessionTimerEl.textContent = sessionRemaining > 0 ? formatTime(sessionRemaining) : '—';
    if (walletValEl) walletValEl.textContent = formatWallet(wallet);
    // also populate header wallet if present
    if (headerWalletEl) {
      // headerWalletEl may be the span or the container; handle both
      if (headerWalletEl.tagName && headerWalletEl.tagName.toLowerCase() === 'span') headerWalletEl.textContent = wallet || '—';
      else headerWalletEl.textContent = `Wallet: ${wallet || '—'}`;
    }
    if (menuWalletEl) menuWalletEl.textContent = formatWallet(wallet);
    if (menuTotalEl && typeof menuTotalEl.textContent === 'string') menuTotalEl.textContent = menuTotalEl.textContent || '0';
    if (menuDerashEl) menuDerashEl.textContent = menuDerashEl.textContent || '0';
    if (menuTimerEl) menuTimerEl.textContent = sessionRemaining > 0 ? formatTime(sessionRemaining) : '—';
    // show the Bet on the Bet menu: prefer `amount`, fallback to `stack`
    if (menuStackEl) menuStackEl.textContent = betDisplay || '—';
    if (menuActiveEl) menuActiveEl.textContent = activeGame ? String(activeGame) : '1';
    // ensure menu game number reflects computed value or existing DOM value
    try {
      const finalGnum = gnumForRender || (menuGameEl && Number(menuGameEl.textContent) ? Number(menuGameEl.textContent) : null);
      if (menuGameEl) menuGameEl.textContent = finalGnum != null ? String(finalGnum) : (menuGameEl.textContent || '—');
    } catch (e) {}
    // profile
    if (profileAvatar) {
      const initials = (first_name || username || '').split(' ').map(s=>s[0]||'').join('').slice(0,2).toUpperCase() || '?';
      profileAvatar.textContent = initials;
    }
    if (profileName) profileName.textContent = `${first_name || ''} ${last_name || ''}`.trim() || username || '';
    if (profileUsername) profileUsername.textContent = username ? `@${username}` : '';
    if (profileWallet) profileWallet.textContent = wallet != null ? `Wallet: ${formatWallet(wallet)}` : '';
    if (profileChat) profileChat.textContent = chatId ? `ChatId: ${chatId}` : '';
    // update game number in the Game menu (auto-display based on amount/stack and active variant)
    try {
      const gnum = (typeof currentGameNumber === 'function') ? currentGameNumber() : null;
      if (menuGameEl) menuGameEl.textContent = gnum != null ? String(gnum) : '—';
      // after toggling active game, refresh totals
      try { fetchTotalSelected(); } catch (e) {}
    } catch (e) {
      if (menuGameEl) menuGameEl.textContent = '—';
    }
  }

  function formatWallet(w) {
    if (w === null || w === undefined || w === '') return '—';
    const n = Number(w);
    if (!Number.isFinite(n)) return String(w);
    // show integer or two-decimal as needed
    if (Number.isInteger(n)) return String(n);
    return n.toFixed(2);
  }

  // Modal elements
  const modal = document.getElementById('modal');
  const modalNumber = document.getElementById('modal-number');
  const modalAccept = document.getElementById('modal-accept');
  const modalClose = document.getElementById('modal-close');
  let modalCancel = document.getElementById('modal-cancel');
  const modalSelectedNumber = document.getElementById('modalSelectedNumber');
  const modalConfirmNumber = document.getElementById('modalConfirmNumber');
  const modalBoardNumber = document.getElementById('modalBoardNumber');
  const modalConfirmWrap = document.getElementById('modalConfirmWrap');
  const modalSelectedWrap = document.getElementById('modalSelectedWrap');
  const modalBoardWrap = document.getElementById('modalBoardWrap');

  function findBoardForNumber(num) {
    if (window.bingoCards && Array.isArray(window.bingoCards)) {
      for (let i = 0; i < window.bingoCards.length; i++) {
        // respect stack if provided: distribute boards by (index % 6)
        const boardIndexOne = i + 1;
        if (stack && Number.isInteger(stack)) {
          const want = ((boardIndexOne - 1) % 6) + 1; // 1..6
          if (want !== stack) continue;
        }
        const b = window.bingoCards[i];
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 5; c++) {
            if (b[r][c] === num) return { index: i + 1, board: b };
          }
        }
      }
      return { index: 1, board: window.bingoCards[0] };
    }
    return null;
  }

  function buildBoardHtmlForNumber(num) {
    let html = '';
    html += '<div class="board">';
    html += '<div class="board-row header">';
    ['B', 'I', 'N', 'G', 'O'].forEach(l => { html += `<div class="cell header-cell">${l}</div>`; });
    html += '</div>';

    if (window.bingoCards && Array.isArray(window.bingoCards) && window.bingoCards.length) {
      // window.bingoCards is expected as array of 5x5 boards
      let boardFound = null;
      for (const b of window.bingoCards) {
        for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (b[r][c] === num) boardFound = b;
        if (boardFound) break;
      }
      const board = boardFound || window.bingoCards[0];
      for (let r = 0; r < 5; r++) {
        html += '<div class="board-row">';
        for (let c = 0; c < 5; c++) {
          const isCenter = (r === 2 && c === 2);
          const current = board[r][c];
          const content = isCenter ? 'X' : String(current);
          const classes = ['cell'];
          html += `<div class="${classes.join(' ')}">${content}</div>`;
        }
        html += '</div>';
      }

    } else if (BOARD && Array.isArray(BOARD)) {
      // BOARD is an array of 25-number blocks
      let blockIndex = 0;
      for (let i = 0; i < BOARD.length; i++) if (BOARD[i].includes(num)) { blockIndex = i; break; }
      const block = BOARD[blockIndex] || BOARD[0];
      let idx = 0;
      for (let r = 0; r < 5; r++) {
        html += '<div class="board-row">';
        for (let c = 0; c < 5; c++) {
          const isCenter = (r === 2 && c === 2);
          const current = block[idx++];
          const content = isCenter ? 'X' : String(current);
          const classes = ['cell'];
          html += `<div class="${classes.join(' ')}">${content}</div>`;
        }
        html += '</div>';
      }

    } else {
      // computed fallback: block of 25 containing num
      const blockIndex = Math.floor((num - 1) / 25);
      const start = blockIndex * 25 + 1;
      let current = start;
      for (let r = 0; r < 5; r++) {
        html += '<div class="board-row">';
        for (let c = 0; c < 5; c++) {
          const isCenter = (r === 2 && c === 2);
          const content = isCenter ? 'X' : String(current);
          const classes = ['cell'];
          html += `<div class="${classes.join(' ')}">${content}</div>`;
          current++;
        }
        html += '</div>';
      }
    }

    html += '</div>';
    return html;
  }

  function showModal(val) {
    if (!modal || !modalNumber) return;
    // If user already selected a different number for this game, prevent viewing/choosing another
    if (userSelectedNumber != null && Number(val) !== Number(userSelectedNumber)) {
      try { showToast(`You already selected ${userSelectedNumber} for this game.`, 'error', 4000); } catch (e) {}
      return;
    }
    modal.dataset.value = String(val);
    const num = Number(val) || 1;
    modalNumber.innerHTML = buildBoardHtmlForNumber(num);
    // Populate header fields
    const selText = String(num);
    const confText = selected !== null ? String(selected) : (amount !== null ? String(amount) : '—');
    const found = findBoardForNumber(num);
    // Prefer `selected` as the Board # when it looks like a valid card id, otherwise use the found board index
    let boardText = '—';
    if (typeof selected === 'number' && !isNaN(selected) && window.bingoCards && selected >= 1 && selected <= window.bingoCards.length) {
      boardText = String(selected);
    } else if (found && found.index) {
      boardText = String(found.index);
    }
    if (modalSelectedNumber) modalSelectedNumber.textContent = selText;
    if (modalConfirmNumber) modalConfirmNumber.textContent = confText;
    if (modalBoardNumber) modalBoardNumber.textContent = boardText;

    // Hide confirm when it's placeholder or duplicates selected or board
    if (modalConfirmWrap) {
      const hide = !confText || confText === '—' || confText === selText || confText === boardText;
      modalConfirmWrap.style.display = hide ? 'none' : '';
    }
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    // show cancel button when this modal is for the user's own selected number
    try {
      if (modalCancel) {
        if (userSelectedNumber != null && Number(userSelectedNumber) === Number(num)) {
          modalCancel.style.display = '';
          if (modalAccept) modalAccept.style.display = 'none';
        } else {
          modalCancel.style.display = 'none';
          if (modalAccept) modalAccept.style.display = '';
        }
      }
    } catch (e) {}
    // Mirror user's selected number to the full-screen display overlay without showing it now.
    // Store as a pending selection so display.js will apply it after its countdown finishes.
    try {
      window.__selectedBetNumber = num;
      window.__displayData = window.__displayData || {};
      window.__displayData.user = { chatId: chatId || null, username: username || null, first_name: first_name || null, last_name: last_name || null };
      window.__displayData.selectedBoardNumber = num;
      try {
        // lazy-load displayService and publish pending via service so code is modular
        try {
          (async () => {
            try {
              const mod = await import('../services/displayService.js');
              const pending = { number: num, user: { chatId: chatId || null, username: username || null, first_name: first_name || null, last_name: last_name || null } };
              try { mod.publishPending(pending); } catch (e) {}
            } catch (e) {}
          })();
        } catch (e) {}
      } catch (e) {}
      // If display overlay already exists, set its pending select so it will render after countdown
          try {
            const ov = document.getElementById('display-overlay');
            const pendingUser = { chatId: chatId || null, username: username || null, first_name: first_name || null, last_name: last_name || null };
            if (ov) {
              ov._pendingSelectNumber = num;
              ov._initialSelected = num;
              try { if (typeof ov.renderPendingBoard === 'function') ov.renderPendingBoard(num, pendingUser); } catch(e) {}
            }
          } catch (e) {}
    } catch (e) { /* ignore display mirror errors */ }
  }

  // profile menu toggle
  if (profileAvatar) profileAvatar.addEventListener('click', (e) => {
    if (!profileMenu) return;
    profileMenu.style.display = (profileMenu.style.display === 'none' || !profileMenu.style.display) ? 'block' : 'none';
    e.stopPropagation();
  });
  if (profileCloseBtn) profileCloseBtn.addEventListener('click', () => { if (profileMenu) profileMenu.style.display='none'; });
  // close profile menu when clicking outside
  document.addEventListener('click', (e) => { if (profileMenu && e.target !== profileAvatar && !profileMenu.contains(e.target)) profileMenu.style.display='none'; });

  // menu item click handling (e.g. Wallet)
  try {
    const menuItems = document.querySelectorAll('.menu .menu-item');
    menuItems.forEach(mi => {
      mi.addEventListener('click', (ev) => {
        const txt = (mi.textContent || '').trim().toLowerCase();
        if (txt.startsWith('wallet')) {
          // show profile menu to reveal wallet details
          if (profileMenu) profileMenu.style.display = 'block';
          // ensure wallet fields are up-to-date
          renderInfo();
          // visually highlight the menu item briefly
          mi.classList.add('active');
          setTimeout(() => mi.classList.remove('active'), 800);
        }
        if (txt.startsWith('active game')) {
          // toggle active game between 1 and 2 and switch suffix a/b
          activeGame = (activeGame === 1) ? 2 : 1;
          activeSuffix = (activeGame === 2) ? 'b' : 'a';
          if (menuActiveEl) menuActiveEl.textContent = String(activeGame);
          // update the Game menu number
          const menuGameEl = document.getElementById('menu-game-num');
          const gnum = currentGameNumber();
          if (menuGameEl) menuGameEl.textContent = gnum != null ? String(gnum) : '—';
          // also update session/state display area
          if (stackValEl) stackValEl.textContent = stack ? String(stack) : '—';
          if (stageValEl) stageValEl.textContent = stage ? String(stage) : '—';
          // clear local accepted numbers and local selection (they belong to previous game)
          try { acceptedNumbers.clear(); } catch (e) {}
          selected = null;
          // clear accepted/selected classes from grid buttons immediately
          if (buttonsContainer) {
            const allBtns = buttonsContainer.querySelectorAll('button[data-val]');
            allBtns.forEach(b => { b.classList.remove('accepted'); b.classList.remove('selected'); b.disabled = false; });
          }
          // refresh totals/selected for new game
          try { fetchTotalSelected(); } catch (e) {}
          try { fetchSelectedNumbers(); } catch (e) {}
          // briefly highlight the menu item
          mi.classList.add('active');
          setTimeout(() => mi.classList.remove('active'), 600);
        }
        // add other menu handlers here if needed
      });
    });
  } catch (e) {
    console.warn('Menu wiring failed', e);
  }

  // Session timer handling
  function startSessionTimer() {
    if (!sessionSecs || sessionSecs <= 0) return;
    // use current sessionRemaining (already set) so we resume paused timers correctly
    if (sessionTimerHandle) clearInterval(sessionTimerHandle);
    sessionTimerHandle = setInterval(() => {
      sessionRemaining--;
      if (sessionTimerEl) sessionTimerEl.textContent = sessionRemaining > 0 ? formatTime(sessionRemaining) : 'Expired';
      // keep menu timer in sync
      if (menuTimerEl) menuTimerEl.textContent = sessionRemaining > 0 ? formatTime(sessionRemaining) : 'Expired';
      // persist current remaining for the active suffix
      try { sessionRemainingBySuffix[activeSuffix] = sessionRemaining; } catch (e) {}
      if (sessionRemaining <= 0) {
        clearInterval(sessionTimerHandle);
        // session expired: disable confirm and show overlay
        if (confirmBtn) confirmBtn.disabled = true;
        // show full-screen display when timer ends
        try { loadAndShowDisplay(); } catch (e) { showLoading('Session expired'); }
      }
    }, 1000);
  }

  // expose a global hook so display overlay can restart the session timer when a bingo win occurs
  try { window.startSessionTimer = startSessionTimer; } catch (e) {}

  function formatTime(secs) {
    if (!Number.isFinite(secs) || secs <= 0) return '00:00';
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = Math.floor(secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  // Poll the backend for total selected for the current stack/game
  let totalPollHandle = null;
  let selectedPollHandle = null;
  // current list of selected numbers from DB
  let dbSelectedNumbers = [];
  async function fetchTotalSelected() {
    if (!menuTotalEl) return;
    // build a reliable stackTable and gameNumber
    let st = (typeof currentStackTable === 'function') ? currentStackTable() : null;
    // fallback: build from amount if needed
    if (!st && amount) {
      const base = baseStackFromAmount(amount);
      if (base) st = `${base}${activeSuffix}`;
    }
    const gnum = (typeof currentGameNumber === 'function') ? currentGameNumber() : null;
    if (!st && !gnum) {
      menuTotalEl.textContent = '0';
      if (menuDerashEl) menuDerashEl.textContent = '0';
      return;
    }
    try {
      // ensure API_BASE resolved
      await resolveApiBase();
      const q = new URLSearchParams();
      if (st) q.set('stackTable', st);
      if (gnum) q.set('gameNumber', String(gnum));
      // pass stake/amount so backend can compute derash = stake * total * 0.8 when needed
      if (amount) q.set('amount', String(amount));
      const resp = await fetch(`${API_BASE}/game/total?${q.toString()}`);
      if (!resp.ok) throw new Error('failed');
      const ct = resp.headers.get('content-type') || '';
      let j = null;
      if (ct.includes('application/json')) {
        j = await resp.json();
      } else {
        // try parse text as JSON, otherwise bail
        const txt = await resp.text();
        try { j = JSON.parse(txt); } catch (e) { throw new Error('invalid-json'); }
      }
      const totalVal = (j && (typeof j.total === 'number' || typeof j.total === 'string')) ? Number(j.total) : 0;
      const derashVal = (j && (typeof j.derash === 'number' || typeof j.derash === 'string')) ? Number(j.derash) : 0;
      menuTotalEl.textContent = String(totalVal);
      if (menuDerashEl) menuDerashEl.textContent = Number.isInteger(derashVal) ? String(derashVal) : derashVal.toFixed(2);
    } catch (err) {
      // keep previous value on error
      console.warn('fetchTotalSelected error', err && err.message ? err.message : err);
    }
  }

  // fetch selected numbers and mark buttons accepted
  async function fetchSelectedNumbers() {
    const st = (typeof currentStackTable === 'function') ? currentStackTable() : null;
    const gnum = (typeof currentGameNumber === 'function') ? currentGameNumber() : null;
    if (!st) return;
    try {
      await resolveApiBase();
      const q = new URLSearchParams();
      q.set('stackTable', st);
      if (gnum) q.set('gameNumber', String(gnum));
      const resp = await fetch(`${API_BASE}/game/selected?${q.toString()}`);
      if (!resp.ok) throw new Error('failed');
      const ct = resp.headers.get('content-type') || '';
      let j = null;
      if (ct.includes('application/json')) j = await resp.json();
      else {
        const txt = await resp.text();
        try { j = JSON.parse(txt); } catch (e) { throw new Error('invalid-json'); }
      }
      const arr = Array.isArray(j.selected) ? j.selected.map(n=>Number(n)).filter(Number.isFinite) : [];
      dbSelectedNumbers = arr;
      // update acceptedNumbers set and update buttons
      dbSelectedNumbers.forEach(n => acceptedNumbers.add(n));
      // update grid buttons to reflect accepted state
      if (buttonsContainer) {
        const allBtns = buttonsContainer.querySelectorAll('button[data-val]');
        allBtns.forEach(b => {
          const v = Number(b.dataset.val);
          if (acceptedNumbers.has(v)) {
            b.classList.remove('selected');
            b.classList.add('accepted');
            // keep the user's own accepted number clickable so they can view/cancel
            if (userSelectedNumber != null && Number(userSelectedNumber) === Number(v)) {
              b.disabled = false;
              b.onclick = () => showModal(v);
            } else {
              b.disabled = true;
            }
          } else {
            b.classList.remove('accepted');
            // if the current user already selected a different number, disable other buttons
            if (userSelectedNumber != null) b.disabled = true; else b.disabled = false;
          }
        });
      }
    } catch (err) {
      console.warn('fetchSelectedNumbers error', err && err.message ? err.message : err);
    }
  }

  // Fetch this user's selection (if any) for the current game
  async function fetchUserSelection() {
    if (!chatId) return null;
    try {
      await resolveApiBase();
      const q = new URLSearchParams();
      q.set('chatId', chatId);
      const st = (typeof currentStackTable === 'function') ? currentStackTable() : null;
      if (st) q.set('stackTable', st);
      const gnum = (typeof currentGameNumber === 'function') ? currentGameNumber() : null;
      if (gnum) q.set('gameNumber', String(gnum));
      const resp = await fetch(`${API_BASE}/game/user-selection?${q.toString()}`);
      if (!resp.ok) return null;
      const j = await resp.json();
      const n = (j && (j.selected != null)) ? Number(j.selected) : null;
      userSelectedNumber = (Number.isFinite(n)) ? n : null;
      // if user already selected, reflect it in `selected` so UI shows it
      if (userSelectedNumber != null) selected = userSelectedNumber;
      // update UI to reflect user selection immediately
      try { makeGrid(); } catch (e) {}
      try { renderInfo(); } catch (e) {}
      try { if (confirmBtn) confirmBtn.disabled = (userSelectedNumber != null); } catch (e) {}
      return userSelectedNumber;
    } catch (err) {
      console.warn('fetchUserSelection error', err && err.message ? err.message : err);
      userSelectedNumber = null;
      return null;
    }
  }

  function startTotalPoll() {
    // fetch immediately then poll every 5s
    fetchTotalSelected();
    fetchSelectedNumbers();
    if (totalPollHandle) clearInterval(totalPollHandle);
    totalPollHandle = setInterval(fetchTotalSelected, 5000);
    if (selectedPollHandle) clearInterval(selectedPollHandle);
    selectedPollHandle = setInterval(fetchSelectedNumbers, 5000);
  }

  // Dark theme handling: toggle and persist preference
  function applyDarkMode(enabled) {
    try {
      if (enabled) document.body.classList.add('dark');
      else document.body.classList.remove('dark');
      // reflect icon state for small visual cue
      if (nightIcon) {
        if (enabled) nightIcon.classList.add('dark-active'); else nightIcon.classList.remove('dark-active');
      }
      localStorage.setItem('darkMode', enabled ? '1' : '0');
    } catch (e) { console.warn('applyDarkMode error', e); }
  }

  if (nightIcon) {
    // initialize from localStorage
    const saved = localStorage.getItem('darkMode');
    const enabled = saved === '1' || (saved === null && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    applyDarkMode(enabled);
    nightIcon.addEventListener('click', () => {
      const isDark = document.body.classList.contains('dark');
      applyDarkMode(!isDark);
    });
  }

  // Fetch authoritative wallet/balance from backend (overrides URL `wallet` param)
  async function fetchWalletFromServer() {
    if (!chatId) return;
    try {
      const resp = await fetch(`${API_BASE}/balance/${encodeURIComponent(chatId)}`);
      if (!resp.ok) throw new Error('no-balance');
      const j = await resp.json();
      if (j && j.balance != null) {
        wallet = j.balance;
        renderInfo();
      }
    } catch (e) {
      // ignore — keep URL-provided wallet as fallback
      console.warn('fetchWalletFromServer failed', e && e.message ? e.message : e);
    }
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.add('hidden');
    modal.removeAttribute('aria-hidden');
    delete modal.dataset.value;
  }

  function makeGrid() {
    if (!buttonsContainer) return;
    buttonsContainer.innerHTML = '';
    for (let i = 1; i <= 200; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = i;
      btn.dataset.val = i;
      // If this number is already accepted (from DB or previous play), mark accepted (green) and disable
      if (acceptedNumbers.has(i)) {
        btn.classList.add('accepted');
        // If this accepted number belongs to the current user, allow clicking it to cancel
        if (userSelectedNumber != null && i === userSelectedNumber) {
          btn.disabled = false;
          btn.addEventListener('click', () => showModal(i));
        } else {
          btn.disabled = true;
        }
      } else {
        // If this user already selected a number for this game, prevent selecting another
        if (userSelectedNumber != null) {
          if (i === userSelectedNumber) {
            btn.classList.add('selected');
            // allow clicking own selected number to view/cancel
            btn.disabled = false;
            btn.addEventListener('click', () => showModal(i));
          } else {
            // disable other buttons so user cannot pick another number
            btn.disabled = true;
          }
        } else {
          // otherwise show selected state if it matches `selected`
          if (i === selected) btn.classList.add('selected');
          btn.addEventListener('click', () => showModal(i));
        }
      }
      buttonsContainer.appendChild(btn);
    }
  }

  if (modalAccept) modalAccept.addEventListener('click', async () => {
    modalAccept.disabled = true;
    const val = Number(modal && modal.dataset.value ? modal.dataset.value : 0);
    if (!val) return closeModal();
    // Enforce single selection per user per game: if user already selected any number, block placing another
    if (userSelectedNumber != null) {
      // If it's the same number, nothing to do; otherwise inform user
      if (Number(userSelectedNumber) === Number(val)) {
        showToast('You have already selected this number for the game.', 'success', 3000);
      } else {
        showToast(`You already selected ${userSelectedNumber} for this game.`, 'error', 4000);
      }
      modalAccept.disabled = false;
      closeModal();
      return;
    }
    // Determine stake amount: prefer explicit `amount` param, fallback to selected if provided
    const stake = Number(amount || 0);
    if (!stake || stake <= 0) {
      // no stake provided — inform user to select a stake first
      alert('No stake amount provided. Please choose a stake before accepting.');
      return;
    }
    // parse numeric wallet
    const walletNum = Number(wallet) || 0;
    if (stake > walletNum) {
      // insufficient balance — show popup toast
      showToast('Insufficient balance — please deposit to play.', 'error', 5000);
      closeModal();
      return;
    }

    // proceed: mark selected, update UI and call backend to debit / play
    const prev = buttonsContainer && buttonsContainer.querySelector('button.selected'); if (prev) prev.classList.remove('selected');
    const newBtn = buttonsContainer && buttonsContainer.querySelector(`button[data-val="${val}"]`); if (newBtn) newBtn.classList.add('selected');
    selected = val; renderInfo();

    // call backend to perform the play (this should update DB and return new balance)
    showLoading('Placing bet...');
    try {
      await resolveApiBase();
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;
      const body = { chatId, stake, stackTable: (typeof currentStackTable === 'function' ? currentStackTable() : null), gameNumber: (typeof currentGameNumber === 'function' ? currentGameNumber() : null), selectedNumber: val };
      const res = await fetch(`${API_BASE}/game/play`, { method: 'POST', headers, body: JSON.stringify(body) });
      const ct = res.headers.get('content-type') || '';
      let json = null;
      if (ct.includes('application/json')) json = await res.json(); else {
        const txt = await res.text(); try { json = JSON.parse(txt); } catch (e) { throw new Error('invalid-json'); }
      }
      if (!res.ok) throw new Error(json.error || JSON.stringify(json));
      // Expect backend to return updated balance as `balance` in response
        // update wallet if backend returned balance
        if (json && json.balance != null) {
            wallet = json.balance;
            renderInfo();
          }
          // mark the accepted button so it stays green and disabled
          const btn = buttonsContainer && buttonsContainer.querySelector(`button[data-val="${val}"]`);
          if (btn) {
              btn.classList.remove('selected');
              btn.classList.add('accepted');
              // keep the selecting user's own accepted button clickable so they can view/cancel
              if (userSelectedNumber != null && Number(userSelectedNumber) === Number(val)) {
                btn.disabled = false;
                btn.onclick = () => showModal(val);
              } else {
                btn.disabled = true;
              }
          }
          acceptedNumbers.add(val);
          // mark this as the user's selected number for this game
          try { userSelectedNumber = val; selected = val; if (confirmBtn) confirmBtn.disabled = true; } catch (e) {}
          // refresh authoritative totals/selected from backend to avoid stale optimistic values
          try { await fetchTotalSelected(); } catch (e) {}
          try { await fetchSelectedNumbers(); } catch (e) {}
          // Store selected number for display.js to access
          window.__selectedBetNumber = val;
          // communicate to display: user info and selected board
          try {
            window.__displayData = window.__displayData || {};
            window.__displayData.user = { chatId: chatId || null, username: username || null, first_name: first_name || null, last_name: last_name || null };
            window.__displayData.selectedBoardNumber = val;
            // Do not show the full-screen display immediately. The overlay
            // will be shown when the session countdown expires (see
            // `startSessionTimer()` which calls `loadAndShowDisplay()` on expiry).
            // Store the selection so the display can read it when it opens.
            try {
              // ensure globals available for display to pick up later
              window.__selectedBetNumber = val;
              window.__displayData = window.__displayData || {};
              window.__displayData.user = window.__displayData.user || { chatId: chatId || null, username: username || null, first_name: first_name || null, last_name: last_name || null };
              window.__displayData.selectedBoardNumber = val;
              // also persist a lightweight flag so reloads keep the pending selection
              try {
                const pending = { number: val, user: { chatId: chatId || null, username: username || null, first_name: first_name || null, last_name: last_name || null } };
                localStorage.setItem('display_pending_selected_v1', JSON.stringify(pending));
                try { window.dispatchEvent(new CustomEvent('display:pendingLocal', { detail: pending })); } catch (e) {}
                try { /* publish is silent */ } catch (e) {}
              } catch (e) {}
              // Publish pending selection to backend so remote display clients can pick it up
              try {
                const payload = { number: Number(val), userId: chatId || null, username: username || null, first_name: first_name || null, last_name: last_name || null, gameNumber: (typeof currentGameNumber === 'function' ? currentGameNumber() : null), stackTable: (typeof currentStackTable === 'function' ? currentStackTable() : null) };
                try { await resolveApiBase(); } catch (e) {}
                // expose API base to display clients running in other windows so they poll the correct backend
                try { window.__displayData = window.__displayData || {}; window.__displayData.apiBase = API_BASE; } catch (e) {}
                try { fetch(`${API_BASE}/display/pending`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(()=>{}); } catch (e) {}
              } catch (e) {}
            } catch (e) {}
          } catch (e) {}
          
          if (resultEl) resultEl.textContent = `Bet accepted — ${stake} placed.`;
          // optimistic update of total and derash displays
          try {
            if (menuTotalEl) menuTotalEl.textContent = String(Number(menuTotalEl.textContent || '0') + 1);
            if (menuDerashEl) {
              // derash per play = stake * 0.8 (total derash = stake * count_selected * 0.8)
              const add = Number(stake || 0) * 0.8;
              const newVal = Number(menuDerashEl.textContent || '0') + add;
              menuDerashEl.textContent = Number.isInteger(newVal) ? String(newVal) : newVal.toFixed(2);
            }
          } catch (e) {}
        // show brief success toast via alert fallback
        try { window.navigator && window.navigator.vibrate && window.navigator.vibrate(50); } catch (e) {}
        // small visual confirmation
        setTimeout(() => { if (resultEl) resultEl.textContent = `Bet accepted — ${stake} placed.`; }, 50);
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (msg.toLowerCase().includes('insufficient')) {
        showToast('Insufficient funds — please deposit to play.', 'error', 5000);
      } else {
        showToast('Error placing bet: ' + msg, 'error', 5000);
      }
      if (resultEl) resultEl.textContent = 'Error placing bet: ' + msg;
      // on error, unselect the chosen number (do not mark accepted)
      const selBtn = buttonsContainer && buttonsContainer.querySelector(`button[data-val="${val}"]`);
      if (selBtn && !acceptedNumbers.has(val)) selBtn.classList.remove('selected');
      selected = null; renderInfo();
    } finally {
      hideLoading();
      closeModal();
      modalAccept.disabled = false;
    }
  });
  // Cancel bet handler (if modalCancel button exists)
  if (modalCancel) modalCancel.addEventListener('click', async () => {
    try {
      const val = Number(modal && modal.dataset.value ? modal.dataset.value : 0);
      if (!val) return closeModal();
      // call backend to cancel user's placed bet
      showLoading('Cancelling bet...');
      await resolveApiBase();
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;
      const body = { chatId, gameNumber: (typeof currentGameNumber === 'function' ? currentGameNumber() : null), stackTable: (typeof currentStackTable === 'function' ? currentStackTable() : null), selected: val };
      const res = await fetch(`${API_BASE}/game/cancel`, { method: 'POST', headers, body: JSON.stringify(body) });
      const ct = res.headers.get('content-type') || '';
      let json = null;
      if (ct.includes('application/json')) json = await res.json(); else { const txt = await res.text(); try { json = JSON.parse(txt); } catch(e){} }
      if (!res.ok) throw new Error((json && json.error) ? json.error : 'cancel failed');
      // update wallet and UI
      if (json && json.balance != null) { wallet = json.balance; }
      // clear local selection
      try { acceptedNumbers.delete(val); } catch(e){}
      userSelectedNumber = null; selected = null;
      try { localStorage.removeItem('display_pending_selected_v1'); } catch(e){}
      try { fetchTotalSelected(); } catch(e){}
      try { fetchSelectedNumbers(); } catch(e){}
      makeGrid(); renderInfo();
      showToast('Bet cancelled — amount refunded', 'success', 3500);
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      showToast('Error cancelling bet: ' + msg, 'error', 5000);
    } finally {
      hideLoading(); closeModal();
    }
  });
  if (modalClose) modalClose.addEventListener('click', closeModal);
  if (refreshBtn) refreshBtn.addEventListener('click', () => { window.location.reload(); });

  if (confirmBtn) confirmBtn.addEventListener('click', async () => {
    if (!resultEl) return;
    resultEl.textContent = 'Processing...';
    const stake = Number(selected || amount || 0);
    if (!stake || stake <= 0) { resultEl.textContent = 'Please select a stake first.'; return; }
    showLoading('Processing...');
    try {
      await resolveApiBase();
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = 'Bearer ' + token;
      const body = {
        chatId,
        stake,
        externalId: `webapp-${Date.now()}`,
        stack: stack || null,
        stage: stage || null,
        wallet: wallet || null,
        stackTable: currentStackTable(),
        gameNumber: currentGameNumber(),
        user: { username, first_name, last_name }
      };
      const res = await fetch(`${API_BASE}/game/confirm`, { method: 'POST', headers, body: JSON.stringify(body) });
      const ct = res.headers.get('content-type') || '';
      let json = null;
      if (ct.includes('application/json')) json = await res.json(); else {
        const txt = await res.text(); try { json = JSON.parse(txt); } catch (e) { throw new Error('invalid-json'); }
      }
      if (!res.ok) throw new Error(json.error || JSON.stringify(json));
      // update wallet if returned
      if (json && json.balance != null) {
        wallet = json.balance;
        renderInfo();
      }
      resultEl.textContent = JSON.stringify(json, null, 2);
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (msg.toLowerCase().includes('insufficient')) showToast('Insufficient funds — please deposit to play.', 'error', 5000);
      else showToast('Error: ' + msg, 'error', 5000);
      resultEl.textContent = 'Error: ' + msg;
    } finally {
      hideLoading();
    }
  });

  // init: resolve API base, fetch authoritative wallet, then render UI and start timers/polls
  (async function init() {
    try {
      // bootstrap modular app-main so future code can import services
      try { await import('../app-main.js'); } catch (e) {}
      await resolveApiBase();
    } catch (e) { /* ignore */ }
    try { await fetchWalletFromServer(); } catch (e) { /* ignore */ }
    try { await fetchUserSelection(); } catch (e) { /* ignore */ }
    makeGrid();
    renderInfo();
    // start session timer if provided
    startSessionTimer();
    // start polling totals
    startTotalPoll();

    // ensure overlay hidden after init
    hideLoading();
  })();
})();
