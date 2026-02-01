// Full-screen display overlay for end-of-session presentation
(function(){
  // Sync keys used by app.js for countdown/next-draw so both windows show the same timer
  const STORAGE_NEXT = 'display_next_draw_v1';
  const STORAGE_OVERLAY_OPEN = 'display_overlay_open_v1';

  // Listen for storage events so countdown and overlay state stay in sync across windows
  try {
    window.addEventListener('storage', (ev) => {
      try {
        if (!ev.key) return;
        // If app or another display scheduled a next draw, update visible countdown
        if (ev.key === STORAGE_NEXT) {
          // dispatch a custom event so overlay instances can pick it up
          const detail = { nextTs: Number(ev.newValue) || null };
          window.dispatchEvent(new CustomEvent('display:nextUpdated', { detail }));
        }
        if (ev.key === STORAGE_OVERLAY_OPEN) {
          const open = ev.newValue === '1';
          window.dispatchEvent(new CustomEvent('display:overlayOpen', { detail: { open } }));
        }
      } catch (e) {}
    });
    // Also listen for a local custom event dispatched by the app when it updates pending selection
    window.addEventListener('display:pendingLocal', (ev) => {
      try {
        const p = ev && ev.detail ? ev.detail : null;
        try { console.log('display.js: received display:pendingLocal event', p); } catch (e) {}
        if (!p || !p.number) return;
        // ensure overlay exists
        try { if (!(window.__display && typeof window.__display.show === 'function')) { /* nothing */ } else { window.__display.show(); } } catch (e) {}
        const ov = document.getElementById('display-overlay');
        if (ov) {
          try {
            if (typeof ov.renderPendingBoard === 'function') ov.renderPendingBoard(Number(p.number), p.user || null);
            else if (typeof ov.selectNumber === 'function') ov.selectNumber(Number(p.number));
          } catch (e) {}
        }
      } catch (e) {}
    });
  } catch (e) {}
  function createStyles() {
    const css = `
      #display-overlay { position:fixed; inset:0; background:#000; color:#fff; z-index:100000; display:flex; align-items:center; justify-content:center; }
      #display-wrap { width:95%; height:90%; background:linear-gradient(180deg,#071428 0%, #07283a 100%); border-radius:10px; display:flex; gap:20px; padding:18px; box-sizing:border-box; position:relative; flex-direction:row; padding-top:74px; }
      #display-header { position:absolute; left:32px; right:32px; top:18px; display:flex; align-items:center; justify-content:space-between; gap:12px; z-index:10002; background:rgba(0,0,0,0.28); padding:8px 12px; border-radius:8px; }
      #display-header .logo { display:flex; align-items:center; gap:12px; }
      #display-header img { height:44px; width:auto; display:block; }
      #display-header .meta { display:flex; gap:18px; align-items:center; font-weight:700; color:#fff; }
      #display-left { flex:1 1 0; overflow:auto; padding:8px; }
      #display-right { width:320px; display:flex; flex-direction:column; gap:16px; align-items:center; }
      .numbers-grid { display:flex; gap:12px; align-items:flex-start; }
      .numbers-column { display:flex; flex-direction:column; gap:8px; }
      .num-cell { background:rgba(255,255,255,0.04); padding:12px 8px; border-radius:6px; text-align:center; font-size:18px; cursor:pointer; user-select:none; }
      .num-cell.selected { background:#0b74de; color:#fff; font-weight:700; }
      .num-cell.accepted { background:#1b9a3e; color:#fff; }
      .right-circles { display:flex; flex-direction:column; gap:12px; align-items:center; }
      .circle { width:88px; height:88px; border-radius:50%; background:linear-gradient(180deg,#0b74de,#053b7a); display:flex; align-items:center; justify-content:center; font-size:28px; font-weight:700; box-shadow:0 6px 18px rgba(11,116,222,0.18); }
      .circle-large { width:120px; height:120px; font-size:36px; }
      .circle-small { width:72px; height:72px; font-size:22px; }
      .board-display { width:100%; background:rgba(255,255,255,0.03); border-radius:8px; padding:12px; box-sizing:border-box; }
      .selected-board-bot { width:100%; background:rgba(255,255,255,0.04); border-radius:8px; padding:10px; box-sizing:border-box; margin-top:6px; min-height:120px; }
      .board-row { display:flex; gap:6px; margin-bottom:6px; }
      .board-cell { width:44px; height:44px; display:flex; align-items:center; justify-content:center; background:#fff; color:#000; border-radius:6px; font-weight:700; }
      .board-center { background:#0b74de; color:#fff; }
      .display-close { position:absolute; right:18px; top:18px; background:transparent; border:1px solid rgba(255,255,255,0.12); color:#fff; padding:6px 10px; border-radius:6px; cursor:pointer; z-index:10003; }
      @media (max-width:900px) { #display-right { width:220px; } .circle { width:66px;height:66px;font-size:20px } .board-cell{width:36px;height:36px} }
    `;
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  }

  function renderBoardForNumber(num, container) {
    container.innerHTML = '';
    const title = document.createElement('div'); title.style.marginBottom='8px'; title.textContent = 'Board for: ' + num; container.appendChild(title);
    const boardWrap = document.createElement('div'); boardWrap.className = 'board-display';

    // try to find board from window.bingoCards
    let board = null;
    if (window.bingoCards && Array.isArray(window.bingoCards)) {
      for (const b of window.bingoCards) {
        for (let r=0;r<5;r++) for (let c=0;c<5;c++) if (b[r][c] === num) board = b;
      }
      board = board || window.bingoCards[0];
      for (let r=0;r<5;r++) {
        const row = document.createElement('div'); row.className='board-row';
        for (let c=0;c<5;c++) {
          const cell = document.createElement('div'); cell.className='board-cell';
          if (r===2 && c===2) { cell.textContent='X'; cell.classList.add('board-center'); }
          else cell.textContent = String(board[r][c]);
          row.appendChild(cell);
        }
        boardWrap.appendChild(row);
      }
    } else if (window.BOARD && Array.isArray(window.BOARD) && window.BOARD.length) {
      // BOARD is array of 25-number blocks
      let blockIndex = 0; for (let i=0;i<window.BOARD.length;i++) if (window.BOARD[i].includes(num)) { blockIndex = i; break; }
      const block = window.BOARD[blockIndex] || window.BOARD[0];
      let idx=0;
      for (let r=0;r<5;r++) { const row=document.createElement('div'); row.className='board-row'; for (let c=0;c<5;c++){ const cell=document.createElement('div'); cell.className='board-cell'; if (r===2&&c===2){cell.textContent='X';cell.classList.add('board-center')} else { cell.textContent=String(block[idx++]); } row.appendChild(cell);} boardWrap.appendChild(row);}    
    } else {
      // fallback compute block of 25
      const blockIndex = Math.floor((num - 1) / 25);
      const start = blockIndex * 25 + 1;
      let current = start;
      for (let r=0;r<5;r++) { const row=document.createElement('div'); row.className='board-row'; for (let c=0;c<5;c++){ const cell=document.createElement('div'); cell.className='board-cell'; if (r===2&&c===2){cell.textContent='X';cell.classList.add('board-center')} else { cell.textContent=String(current++); } row.appendChild(cell);} boardWrap.appendChild(row);}    
    }
    container.appendChild(boardWrap);
  }

  function createOverlay() {
    if (document.getElementById('display-overlay')) return;
    createStyles();
    const overlay = document.createElement('div'); overlay.id = 'display-overlay';

    const wrap = document.createElement('div'); wrap.id='display-wrap';
    const left = document.createElement('div'); left.id='display-left';
    const right = document.createElement('div'); right.id='display-right';

    // numbers grid
    const grid = document.createElement('div'); grid.className='numbers-grid';
    const STORAGE_DRAWN = 'display_drawn_v1';
    const STORAGE_RECENT = 'display_recent_v1';
    // restore recent and drawn from localStorage so reloads don't reset sequence
    let recent = [];
    try {
      const r = JSON.parse(localStorage.getItem(STORAGE_RECENT) || '[]');
      if (Array.isArray(r)) recent = r.map(n=>Number(n)).filter(Number.isFinite);
    } catch (e) { recent = []; }
    // set of numbers already drawn by the display (no duplicates)
    const drawnSet = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_DRAWN) || '[]');
      if (Array.isArray(saved)) saved.forEach(n => { const v = Number(n); if (Number.isFinite(v)) drawnSet.add(v); });
    } catch (e) {}
    const boardContainer = document.createElement('div');
    // Define five columns with ranges: 1-15,16-30,31-45,46-60,61-75
    const ranges = [[1,15],[16,30],[31,45],[46,60],[61,75]];
    const COL_LABELS = ['B','I','N','G','O'];
    ranges.forEach((r,ci) => {
      const col = document.createElement('div'); col.className = 'numbers-column';
      const header = document.createElement('div'); header.style.fontWeight='700'; header.style.marginBottom='6px'; header.textContent = COL_LABELS[ci] || `${r[0]}-${r[1]}`;
      col.appendChild(header);
        for (let i=r[0]; i<=r[1]; i++){
          const cell = document.createElement('div'); cell.className='num-cell'; cell.textContent = String(i); cell.dataset.val = i; cell.addEventListener('click', ()=>{ selectNumber(Number(cell.dataset.val)); });
          col.appendChild(cell);
        }
      grid.appendChild(col);
    });
    left.appendChild(grid);

    // header bar (logo + meta)
    const headerBar = document.createElement('div'); headerBar.id = 'display-header';
    const logoWrap = document.createElement('div'); logoWrap.className = 'logo';
    const metaWrap = document.createElement('div'); metaWrap.className = 'meta';
    // logo image (optional)
    const logoImg = document.createElement('img'); logoImg.alt = 'logo';
    if (window.__displayData && window.__displayData.logo) logoImg.src = window.__displayData.logo; else logoImg.src = 'image/smart.png';
    logoWrap.appendChild(logoImg);
    const derashSpan = document.createElement('div'); derashSpan.id = 'display-derash'; derashSpan.textContent = window.__displayData && window.__displayData.derash != null ? `Derash: ${window.__displayData.derash}` : 'Derash: —';
    const walletSpan = document.createElement('div'); walletSpan.id = 'display-wallet'; walletSpan.textContent = window.__displayData && window.__displayData.wallet != null ? `Wallet: ${window.__displayData.wallet}` : 'Wallet: —';
    const bertSpan = document.createElement('div'); bertSpan.id = 'display-bert'; bertSpan.textContent = window.__displayData && window.__displayData.bert != null ? `Bert: ${window.__displayData.bert}` : 'Bert: —';
    const gameSpan = document.createElement('div'); gameSpan.id = 'display-game'; gameSpan.textContent = window.__displayData && window.__displayData.game != null ? `Game: ${window.__displayData.game}` : 'Game: —';
    const selectedNumberSpan = document.createElement('div'); selectedNumberSpan.id = 'display-selected-number'; selectedNumberSpan.setAttribute('style', 'font-weight: 700; background: rgba(76, 175, 80, 0.9); padding: 6px 12px; border-radius: 8px; color: rgb(255, 255, 255); margin-left: 8px;'); selectedNumberSpan.textContent = window.__selectedBetNumber != null ? `Selected: ${window.__selectedBetNumber}` : 'Selected: —';
    const countdownSpan = document.createElement('div');
    countdownSpan.id = 'display-countdown';
    countdownSpan.setAttribute('style', 'font-weight: 900; background: rgba(217, 48, 37, 0.9); padding: 6px 8px; border-radius: 8px; color: rgb(255, 255, 255); margin-left: 8px;');
    countdownSpan.textContent = '2';
    metaWrap.appendChild(derashSpan); metaWrap.appendChild(walletSpan); metaWrap.appendChild(bertSpan); metaWrap.appendChild(gameSpan);
    metaWrap.appendChild(selectedNumberSpan);
    metaWrap.appendChild(countdownSpan);
    headerBar.appendChild(logoWrap); headerBar.appendChild(metaWrap);
    // attach headerBar to overlay root later

    // add sound toggle to header
    const soundBtn = document.createElement('button');
    soundBtn.className = 'sound-btn';
    soundBtn.type = 'button';
    soundBtn.title = 'Toggle sound';
    soundBtn.style.background = 'transparent';
    soundBtn.style.border = '1px solid rgba(255,255,255,0.08)';
    soundBtn.style.color = '#fff';
    soundBtn.style.padding = '6px 10px';
    soundBtn.style.borderRadius = '6px';
    soundBtn.style.cursor = 'pointer';
    const soundOn = window.__displayData && window.__displayData.soundEnabled !== undefined ? !!window.__displayData.soundEnabled : true;
    soundBtn.textContent = soundOn ? '🔊' : '🔈';
    soundBtn.dataset.sound = soundOn ? '1' : '0';
    // WebAudio: initialize only after a trusted user gesture to avoid autoplay restrictions
    let __display_audio_ctx = null;
    function initAudioContextFromEvent(e) {
      try {
        // only create AudioContext for trusted user gestures
        if (!e || !e.isTrusted) return;
        if (!__display_audio_ctx) __display_audio_ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (err) { __display_audio_ctx = null; }
    }
    // attach to several trusted gesture events once
    try {
      const onceInit = function(ev){ initAudioContextFromEvent(ev); document.removeEventListener('pointerdown', onceInit); document.removeEventListener('keydown', onceInit); document.removeEventListener('touchstart', onceInit); };
      document.addEventListener('pointerdown', onceInit, { once: true });
      document.addEventListener('keydown', onceInit, { once: true });
      document.addEventListener('touchstart', onceInit, { once: true });
    } catch (e) {}
    function playBeep() {
      try {
        const ctx = __display_audio_ctx;
        // Only play if we have a running AudioContext (created/resumed by a user gesture)
        if (!ctx || ctx.state !== 'running') return;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.02;
        o.connect(g); g.connect(ctx.destination);
        // start/stop safely
        o.start(); setTimeout(()=>{ try{ o.stop(); }catch(e){} }, 120);
      } catch (e) { /* ignore audio errors */ }
    }
    soundBtn.addEventListener('click', (ev)=>{
      const enabled = soundBtn.dataset.sound === '1';
      const next = enabled ? '0' : '1';
      soundBtn.dataset.sound = next;
      soundBtn.textContent = next === '1' ? '🔊' : '🔈';
      window.__displayData = window.__displayData || {};
      window.__displayData.soundEnabled = next === '1';
      if (next === '1') playBeep();
    });
    headerBar.appendChild(soundBtn);

    // right: header, two circles and selected-board rectangle under them
    const circlesWrap = document.createElement('div'); circlesWrap.className='right-circles';
    const circ1 = document.createElement('div'); circ1.className='circle circle-large'; circ1.textContent='-';
    circ1.setAttribute('data-busy','0');
    const circ2 = document.createElement('div'); circ2.className='circle circle-small'; circ2.textContent='-';
    // initialize from recent/drawn state if available so circle isn't stuck at '-'
    try { if (recent && recent.length) { circ1.textContent = String(recent[0]); circ2.textContent = recent[1] != null ? String(recent[1]) : '-'; } else if (drawnSet && drawnSet.size) { const arr=Array.from(drawnSet); const last=arr[arr.length-1]; if (last) circ1.textContent=String(last); } } catch(e){}
    circlesWrap.appendChild(circ1); circlesWrap.appendChild(circ2);
    // make first circle trigger the next draw when clicked
    try {
      circ1.style.cursor = 'pointer';
      circ1.title = 'Click to draw next number';
      circ1.addEventListener('click', () => {
        // prevent concurrent draws
        if (circ1.getAttribute('data-busy') === '1') return;
        try { circ1.setAttribute('data-busy','1'); circ1.dataset.busy = '1'; } catch(e){}
        try {
          const n = drawNextNumber();
          try { if (window.__displayData && window.__displayData.soundEnabled !== false) playBeep(); } catch (e) {}
          try { circ1.style.transform = 'scale(1.08)'; setTimeout(()=>{ circ1.style.transform = ''; }, 220); } catch (e) {}
        } catch (e) {}
        setTimeout(()=>{ try { circ1.removeAttribute('data-busy'); circ1.dataset.busy = '0'; circ1.setAttribute('data-busy','0'); } catch(e){} }, 300);
      });
    } catch (e) { /* ignore */ }
    right.appendChild(circlesWrap);

    // selected board rectangle (bot) under circles
    const boardArea = document.createElement('div'); boardArea.className = 'selected-board-bot'; boardArea.style.width='100%'; boardArea.style.flex='0 0 auto';
    right.appendChild(boardArea);
    // ensure the internal board container is shown inside the visible boardArea
    try { boardArea.appendChild(boardContainer); } catch (e) {}
    
    // If the app provided a selected board number, store it and defer showing
    try {
      // also support persisted pending selection placed by `app.js`
      let persisted = null;
      let persistedUser = null;
      try {
        const raw = localStorage.getItem('display_pending_selected_v1');
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.number) {
              persisted = Number(parsed.number);
              persistedUser = parsed.user || null;
            } else {
              const asNum = Number(raw);
              if (Number.isFinite(asNum)) persisted = asNum;
            }
          } catch (e) {
            const asNum = Number(raw);
            if (Number.isFinite(asNum)) persisted = asNum;
          }
        }
      } catch (e) { persisted = null; persistedUser = null; }
      const initialSelected = (window.__displayData && window.__displayData.selectedBoardNumber) ? Number(window.__displayData.selectedBoardNumber) : (window.__selectedBetNumber != null ? Number(window.__selectedBetNumber) : (Number.isFinite(persisted) ? persisted : null));
          if (initialSelected) {
        // hide the interactive grid/circles while countdown runs
        try { grid.style.display = 'none'; } catch (e) {}
        try { circlesWrap.style.display = 'none'; } catch (e) {}
        // store on overlay and update recent array
        try {
          overlay._initialSelected = initialSelected;
              overlay._pendingSelectNumber = initialSelected;
              // attach persisted user (if present) so renderPendingBoard can show name
              if (persistedUser) overlay._pendingUser = persistedUser;
          recent.unshift(initialSelected); if (recent.length > 2) recent.pop();
          localStorage.setItem(STORAGE_RECENT, JSON.stringify(recent.slice(0,2)));
          // Render the selected board immediately into the bottom area so user's client sees it
          try { renderBoardForNumber(initialSelected, boardContainer); } catch (e) {}
          try {
            // include user label when available; prefer persistedUser then window.__displayData.user
            let userLabel = '';
            try {
              const u = persistedUser || (window.__displayData && window.__displayData.user) ? (persistedUser || window.__displayData.user) : null;
              if (u) userLabel = (u.first_name || u.last_name) ? `${(u.first_name||'').trim()} ${(u.last_name||'').trim()}`.trim() : (u.username ? `@${u.username}` : '');
            } catch (e) { userLabel = ''; }
            selectedNumberSpan.textContent = userLabel ? `Selected: ${initialSelected} — ${userLabel}` : `Selected: ${initialSelected}`;
          } catch (e) {}
        } catch(e){}
      }
    // mark overlay-open in localStorage so reloads and other windows can restore it
    try { localStorage.setItem('display_overlay_open_v1', '1'); } catch (e) {}
    } catch (e) {}
    // add golden 'Bingo' button under the board display
    try {
      const bingoBtn = document.createElement('button');
      bingoBtn.id = 'bingo-btn';
      bingoBtn.type = 'button';
      bingoBtn.textContent = 'Bingo';
      bingoBtn.title = 'Bingo';
      bingoBtn.style.width = '100%';
      bingoBtn.style.marginTop = '8px';
      bingoBtn.style.padding = '10px 14px';
      bingoBtn.style.borderRadius = '8px';
      bingoBtn.style.border = '1px solid rgba(0,0,0,0.12)';
      bingoBtn.style.background = 'linear-gradient(180deg,#ffd966,#c79b00)';
      bingoBtn.style.color = '#111';
      bingoBtn.style.fontWeight = '700';
      bingoBtn.style.cursor = 'pointer';
      bingoBtn.style.boxShadow = '0 6px 14px rgba(0,0,0,0.18)';
      bingoBtn.setAttribute('aria-label', 'Bingo');
      // click handler: broadcast bingo event to backend
      bingoBtn.addEventListener('click', async () => {
        try {
          // collect board numbers from the rendered board (5x5)
          const rows = boardArea.querySelectorAll('.board-row');
          const boardNumbers = [];
          for (let r = 0; r < rows.length; r++) {
            const cols = rows[r].querySelectorAll('.cell, .board-cell');
            const rowArr = [];
            for (let c = 0; c < cols.length; c++) {
              const txt = (cols[c].textContent || '').trim();
              if (txt === 'X' || txt === 'x') rowArr.push('X');
              else {
                const n = Number(txt);
                rowArr.push(Number.isFinite(n) ? n : 0);
              }
            }
            boardNumbers.push(rowArr);
          }
          const payload = {
            userId: (window.__displayData && window.__displayData.user && window.__displayData.user.chatId) ? window.__displayData.user.chatId : null,
            userName: (window.__displayData && window.__displayData.user && (window.__displayData.user.first_name || window.__displayData.user.username)) ? (window.__displayData.user.first_name || window.__displayData.user.username) : null,
            gameNumber: (window.__displayData && window.__displayData.game) ? window.__displayData.game : null,
            boardHtml: boardArea.innerHTML || '',
            boardNumber: recent && recent.length ? recent[0] : null,
            boardNumbers
          };
          const API_BASE = (window.__displayData && window.__displayData.apiBase) ? window.__displayData.apiBase.replace(/\/$/, '') : (window.location.origin + '/api');
          try {
            const url = (API_BASE.endsWith('/api') ? API_BASE : API_BASE + '/api') + '/game/bingo';
            const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            const j = await resp.json().catch(()=>({}));
            if (resp.ok) {
              try { localStorage.setItem('display_last_bingo_v1', String(j.id || j._id || '')); } catch (e) {}
              if (j.win) {
                window.alert('Bingo accepted — win!');
                // notify app to restart session timer if available
                try { if (window.startSessionTimer && typeof window.startSessionTimer === 'function') { window.startSessionTimer(); } } catch (e) {}
              } else {
                window.alert('Bingo rejected — not a winning board.');
                // visually mark the board as rejected
                try { boardArea.style.opacity = '0.5'; boardArea.style.filter = 'grayscale(60%)'; } catch (e) {}
              }
            } else {
              window.alert('Bingo broadcast failed: ' + (j && j.error ? j.error : resp.statusText));
            }
          } catch (e) { window.alert('Bingo broadcast error'); }
        } catch (e) {}
      });
      right.appendChild(bingoBtn);
    } catch (e) { /* ignore if DOM creation fails */ }

    wrap.appendChild(left); wrap.appendChild(right);
    // add header bar to overlay so it's visible above the main wrap
    overlay.appendChild(headerBar);
    overlay.appendChild(wrap);
    document.body.appendChild(overlay);
    try { localStorage.setItem('display_overlay_open_v1', '1'); } catch (e) {}

    // Auto-draw sequence: single 5s header countdown, then draw numbers every 1s until complete
    (function attachAutoSequence() {
      const COUNTDOWN_MS = 5000; // initial 5 seconds countdown
      const DRAW_INTERVAL_MS = 1000; // draw every 1 second after countdown
      let nextTs = null;
      let tickIv = null;
      let inCountdown = true; // show header countdown only during initial countdown

      function updateCountdown() {
        if (!countdownSpan) return;
        if (!nextTs) { countdownSpan.textContent = ''; return; }
        const rem = Math.max(0, Math.ceil((nextTs - Date.now())/1000));
        countdownSpan.textContent = String(rem);
      }

      function startAuto() {
        if (overlay._autoRunning) return;
        overlay._autoRunning = true;
        // mark countdown as active so incoming selectNumber calls are deferred
        overlay._countdownActive = true;
        // ensure large circle shows '-' during countdown
        try { if (circ1) circ1.textContent = '-'; } catch(e){}
        // if another window scheduled a next draw, honor it
        try {
          const stored = Number(localStorage.getItem(STORAGE_NEXT));
          if (Number.isFinite(stored) && stored > Date.now()) nextTs = stored; else nextTs = Date.now() + COUNTDOWN_MS;
        } catch (e) { nextTs = Date.now() + COUNTDOWN_MS; }
        // persist next draw timestamp so other windows (app/display) can sync
        try { localStorage.setItem(STORAGE_NEXT, String(nextTs)); } catch (e) {}
        updateCountdown();
        tickIv = setInterval(() => {
          const now = Date.now();
          if (now >= nextTs) {
            try {
              if (inCountdown) {
                // countdown finished: mark countdown inactive so select requests can proceed
                inCountdown = false;
                overlay._countdownActive = false;
                try { if (countdownSpan) countdownSpan.textContent = ''; } catch(e){}
                try { if (circ1) { circ1.setAttribute('data-busy','1'); circ1.dataset.busy = '1'; } } catch(e){}
                const first = (typeof drawNextNumber === 'function') ? drawNextNumber() : null;
                try { if (first != null && circ1) circ1.textContent = String(first); } catch(e){}
                try { setTimeout(()=>{ if (circ1) { circ1.removeAttribute('data-busy'); circ1.dataset.busy='0'; } }, 200); } catch(e){}
                nextTs = Date.now() + DRAW_INTERVAL_MS;
                try { localStorage.setItem(STORAGE_NEXT, String(nextTs)); } catch (e) {}
                // if an initial selection was provided by the app, render it now
                try {
                  const pending = overlay._pendingSelectNumber || overlay._initialSelected;
                  if (pending) {
                    // restore interactive UI
                    try { grid.style.display = ''; } catch(e){}
                    try { circlesWrap.style.display = ''; } catch(e){}
                    try { selectNumber(Number(pending)); } catch(e){}
                    overlay._pendingSelectNumber = null;
                    overlay._initialSelected = null;
                    try { localStorage.removeItem('display_pending_selected_v1'); } catch(e) {}
                  } else {
                    // ensure grid/circles visible after countdown
                    try { grid.style.display = ''; } catch(e){}
                    try { circlesWrap.style.display = ''; } catch(e){}
                  }
                } catch (e) {}
              } else {
                // regular draw interval
                try { if (circ1) { circ1.setAttribute('data-busy','1'); circ1.dataset.busy = '1'; } } catch(e){}
                const d = (typeof drawNextNumber === 'function') ? drawNextNumber() : null;
                try { if (d != null && circ1) circ1.textContent = String(d); } catch(e){}
                try { setTimeout(()=>{ if (circ1) { circ1.removeAttribute('data-busy'); circ1.dataset.busy='0'; } }, 200); } catch(e){}
                nextTs = Date.now() + DRAW_INTERVAL_MS;
                try { localStorage.setItem(STORAGE_NEXT, String(nextTs)); } catch (e) {}
              }
              // if all numbers drawn, stop
              try { if (drawnSet.size >= 75) { overlay.stopAuto && overlay.stopAuto(); } } catch(e){}
            } catch (e) {}
          }
          if (inCountdown) updateCountdown();
        }, 150);
        overlay._autoTick = tickIv;
      }

      function stopAuto() {
        overlay._autoRunning = false;
        nextTs = null;
        try { if (overlay._autoTick) clearInterval(overlay._autoTick); } catch(e){}
        overlay._autoTick = null;
        try { if (countdownSpan) countdownSpan.textContent = ''; } catch(e){}
        // clear persisted next draw so other windows stop counting
        try { localStorage.removeItem(STORAGE_NEXT); } catch (e) {}
        inCountdown = true;
      }

      // expose controls on overlay
      overlay.startAuto = startAuto;
      overlay.stopAuto = stopAuto;
      // start automatically when overlay is first shown
      try { startAuto(); } catch (e) {}
    })();

    function selectNumber(n) {
      // if countdown still active, defer selection until it completes
      try { if (overlay._countdownActive) { overlay._pendingSelectNumber = n; return; } } catch (e) {}
      // update selected UI
      const prev = grid.querySelector('.num-cell.selected'); if (prev) prev.classList.remove('selected');
      const cell = grid.querySelector(`.num-cell[data-val="${n}"]`); if (cell) cell.classList.add('selected');
      // update recent circles
      recent.unshift(n); if (recent.length>2) recent.pop();
      try { localStorage.setItem(STORAGE_RECENT, JSON.stringify(recent.slice(0,2))); } catch (e) {}
      try { if (circ1) circ1.textContent = recent[0] != null ? String(recent[0]) : '-'; } catch(e){}
      try { if (circ2) circ2.textContent = recent[1] != null ? String(recent[1]) : '-'; } catch(e){}
      // NOTE: do not alter the selected board display in the bottom area when drawing numbers.
      // The bottom board is reserved for the user's selected board (pending) and is managed
      // by `overlay.renderPendingBoard` which renders into `boardContainer`.
    }

    // mark a number as accepted (drawn) visually
    function markAcceptedNumber(n) {
      try {
        const cell = grid.querySelector(`.num-cell[data-val="${n}"]`);
        if (cell) {
          cell.classList.remove('selected');
          cell.classList.add('accepted');
          cell.style.pointerEvents = 'none';
        }
      } catch (e) {}
    }

    // pick a unique random number between 1 and 75 (inclusive), stop after 75 draws
    function pickUniqueNumber() {
      if (drawnSet.size >= 75) return null;
      let attempt = 0;
      const MAX = 75;
      while (attempt < 1000) {
        const n = Math.floor(Math.random() * MAX) + 1;
        if (!drawnSet.has(n)) return n;
        attempt++;
      }
      // fallback linear scan
      for (let i = 1; i <= MAX; i++) if (!drawnSet.has(i)) return i;
      return null;
    }

    // draw next number: show it in the first circle, push previous to second, mark column
    function drawNextNumber() {
      const n = pickUniqueNumber();
      if (n == null) return null;
      drawnSet.add(n);
      try { localStorage.setItem(STORAGE_DRAWN, JSON.stringify(Array.from(drawnSet))); } catch (e) {}
      // update recent and circles immediately so UI reflects draw
      try {
        recent.unshift(n); if (recent.length>2) recent.pop();
        try { localStorage.setItem(STORAGE_RECENT, JSON.stringify(recent.slice(0,2))); } catch(e){}
        if (circ1) {
          circ1.textContent = recent[0] != null ? String(recent[0]) : '-';
          // Highlight if user's selected number matches
          if (window.__selectedBetNumber != null && recent[0] === window.__selectedBetNumber) {
            circ1.style.background = 'rgba(76, 175, 80, 0.9)';
            circ1.style.color = '#fff';
            circ1.style.fontWeight = '900';
          }
        }
        if (circ2) circ2.textContent = recent[1] != null ? String(recent[1]) : '-';
      } catch(e){}
      // reuse selectNumber to update bottom board
      selectNumber(n);
      // mark as accepted visually
      markAcceptedNumber(n);
      // report drawn number to backend so server has authoritative drawn list
      try {
        const API_BASE = (window.__displayData && window.__displayData.apiBase) ? window.__displayData.apiBase.replace(/\/$/, '') : (window.location.origin + '/api');
        try { fetch((API_BASE.endsWith('/api') ? API_BASE : API_BASE + '/api') + '/game/drawn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number: n }) }).catch(()=>{}); } catch(e){}
      } catch (e) {}
      return n;
    }

    // expose a helper to programmatically mark accepted numbers (optional)
    overlay.selectNumber = selectNumber;
    // expose helper to render a pending board into the bottom rectangle immediately
    overlay.renderPendingBoard = function(n, user) {
      try {
        if (n == null) return;
        renderBoardForNumber(Number(n), boardContainer);
        // prefer explicit user arg, fallback to global window.__displayData.user
        let userLabel = '';
        try {
          const src = user || (window.__displayData && window.__displayData.user) ? (user || window.__displayData.user) : null;
          const u = src || null;
          if (u) userLabel = (u.first_name || u.last_name) ? `${(u.first_name||'').trim()} ${(u.last_name||'').trim()}`.trim() : (u.username ? `@${u.username}` : '');
        } catch (e) { userLabel = ''; }
        try { selectedNumberSpan.textContent = userLabel ? `Selected: ${Number(n)} — ${userLabel}` : `Selected: ${Number(n)}`; } catch(e){}
      } catch(e){}
    };
    // expose a programmatic draw method to trigger a draw without requiring a click
    overlay.draw = drawNextNumber;
    return overlay;
  }

  // Public API
  window.__display = window.__display || {};
  window.__display.show = function() { try { const o = createOverlay(); if (o) o.style.display='flex'; } catch(e){ console.warn('display.show', e); } };
  window.__display.close = function() { try { const o = document.getElementById('display-overlay'); if (o) document.body.removeChild(o); } catch(e){} try { localStorage.removeItem('display_overlay_open_v1'); } catch(e){} };

  // If a previous window requested the overlay to be open, restore it on load
  try {
    const wasOpen = localStorage.getItem('display_overlay_open_v1') === '1';
    if (wasOpen) {
      try { window.__display.show(); } catch (e) {}
    }
  } catch (e) {}

  // Global custom-event handlers (fired by storage listener) to sync countdown and overlay state
  try {
    window.addEventListener('display:nextUpdated', (ev) => {
      try {
        const nextTs = ev && ev.detail ? Number(ev.detail.nextTs) : null;
        if (!nextTs || !Number.isFinite(nextTs)) return;
        const cd = document.getElementById('display-countdown');
        if (cd) {
          try { cd.textContent = String(Math.max(0, Math.ceil((nextTs - Date.now())/1000))); } catch (e) {}
        }
        const ov = document.getElementById('display-overlay');
        if (ov && ov._autoRunning) {
          // update overlay's internal nextTs if running
          try { ov._proxiedNextTs = nextTs; } catch (e) {}
        }
      } catch (e) {}
    });

    window.addEventListener('display:overlayOpen', (ev) => {
      try {
        const open = ev && ev.detail ? !!ev.detail.open : false;
        if (open) try { window.__display.show(); } catch (e) {}
      } catch (e) {}
    });
  } catch (e) {}

  // Poll for latest bingo events and show popup when a new bingo is announced
  (function pollBingo() {
    const STORAGE_LAST = 'display_last_bingo_v1';
    let lastSeen = null;
    try { lastSeen = localStorage.getItem(STORAGE_LAST); } catch (e) { lastSeen = null; }
    let consecutive404 = 0;
    let stoppedOn404 = false;
    async function check() {
      if (stoppedOn404) return;
      try {
        const API_BASE = (window.__displayData && window.__displayData.apiBase) ? window.__displayData.apiBase.replace(/\/$/, '') : (window.location.origin + '/api');
        const url = (API_BASE.endsWith('/api') ? API_BASE : API_BASE + '/api') + '/game/bingo/latest';
        const resp = await fetch(url);
        if (resp.status === 404) {
          consecutive404 += 1;
          if (consecutive404 >= 6) {
            stoppedOn404 = true;
            console.warn('Bingo polling stopped: endpoint not found (404)');
          }
          return;
        }
        consecutive404 = 0;
        if (!resp.ok) return;
        const j = await resp.json().catch(()=>null);
        if (!j || !j.found || !j.event) return;
        const id = String(j.event._id || j.event.id || j.event._id || '');
        if (!id) return;
        if (lastSeen && id === String(lastSeen)) return;
        // new bingo — show popup overlay with provided boardHtml
        lastSeen = id;
        try { localStorage.setItem(STORAGE_LAST, String(id)); } catch (e) {}
        try {
          const popup = document.createElement('div'); popup.style.position='fixed'; popup.style.inset='0'; popup.style.background='rgba(0,0,0,0.6)'; popup.style.display='flex'; popup.style.alignItems='center'; popup.style.justifyContent='center'; popup.style.zIndex = 200000;
          const box = document.createElement('div'); box.style.background='#fff'; box.style.color='#000'; box.style.padding='18px'; box.style.borderRadius='10px'; box.style.maxWidth='720px'; box.style.width='90%'; box.style.maxHeight='90%'; box.style.overflow='auto';
          const title = document.createElement('div'); title.style.fontWeight='700'; title.style.marginBottom='8px'; title.textContent = 'Bingo announced';
          const info = document.createElement('div'); info.style.fontSize='13px'; info.style.marginBottom='8px'; info.textContent = `From: ${j.event.userId || 'unknown'} — Game: ${j.event.gameNumber || '—'}`;
          const content = document.createElement('div'); content.innerHTML = j.event.boardHtml || String(j.event.boardNumber || '-');
          const closeBtn = document.createElement('button'); closeBtn.textContent = 'Close'; closeBtn.style.marginTop='12px'; closeBtn.style.padding='8px 10px'; closeBtn.style.borderRadius='6px'; closeBtn.style.cursor='pointer';
          closeBtn.addEventListener('click', () => { try { document.body.removeChild(popup); } catch (e) {} });
          box.appendChild(title); box.appendChild(info); box.appendChild(content); box.appendChild(closeBtn); popup.appendChild(box); document.body.appendChild(popup);
        } catch (e) {}
      } catch (e) {}
    }
    // check immediately then poll every 2s
    check();
    setInterval(check, 2000);
  })();

  // Poll for pending selection published by web app clients and render into the bottom area
  (function pollPendingSelection() {
    const POLL_MS = 1500;
    let lastPendingNumber = null;
    async function checkPending() {
      try {
        const API_BASE = (window.__displayData && window.__displayData.apiBase) ? window.__displayData.apiBase.replace(/\/$/, '') : (window.location.origin + '/api');
        const url = (API_BASE.endsWith('/api') ? API_BASE : API_BASE + '/api') + '/display/pending';
        const resp = await fetch(url).catch(()=>null);
        if (!resp || !resp.ok) return;
        const j = await resp.json().catch(()=>null);
        if (!j || !j.pending) return;
        const p = j.pending;
        if (!p || !p.number) return;
        // if server pending lacks user info, try to read persisted JSON from localStorage
        let pendingUser = p.user || null;
        try {
          if ((!pendingUser || (!pendingUser.username && !pendingUser.first_name && !pendingUser.last_name)) && localStorage.getItem('display_pending_selected_v1')) {
            try {
              const raw = localStorage.getItem('display_pending_selected_v1');
              const parsed = JSON.parse(raw);
              if (parsed && parsed.user) pendingUser = parsed.user;
            } catch (e) { /* ignore parse errors */ }
          }
        } catch (e) { /* ignore storage errors */ }
        if (Number(p.number) === Number(lastPendingNumber)) return;
        lastPendingNumber = Number(p.number);
        // Ensure overlay exists, create if missing
        try { if (!(window.__display && typeof window.__display.show === 'function')) { /* nothing */ } else { window.__display.show(); } } catch (e) {}
        const ov = document.getElementById('display-overlay');
        // render via overlay API when available and hide the interactive grid/circles
            if (ov) {
          try {
            if (typeof ov.renderPendingBoard === 'function') {
              ov.renderPendingBoard(lastPendingNumber, pendingUser || p);
            } else if (typeof ov.selectNumber === 'function') {
              // selectNumber would mark the grid; prefer renderPendingBoard when possible
              try { ov.selectNumber(lastPendingNumber); } catch(e) {}
            } else {
              // fallback: set pending fields so overlay will pick up
              ov._pendingSelectNumber = lastPendingNumber;
              ov._initialSelected = lastPendingNumber;
            }
            // hide the interactive grid and circle controls so the bottom board remains unchanged
            try {
              const gridEl = ov.querySelector('.numbers-grid'); if (gridEl) gridEl.style.display = 'none';
            } catch(e){}
            try {
              const circlesEl = ov.querySelector('.right-circles'); if (circlesEl) circlesEl.style.display = 'none';
            } catch(e){}
            try {
              const boardBot = ov.querySelector('.selected-board-bot'); if (boardBot) boardBot.style.display = '';
            } catch(e){}
          } catch (e) {}
        }
        // update header label if possible
        try {
          const headerSel = document.getElementById('display-selected-number');
          if (headerSel) headerSel.textContent = `Selected: ${lastPendingNumber}`;
          const u = pendingUser || p || null;
          if (u && (u.username || u.first_name || u.last_name)) {
            const userLabel = `${u.first_name || ''} ${u.last_name || ''}`.trim() || (u.username ? `@${u.username}` : '');
            if (headerSel) headerSel.textContent = `Selected: ${lastPendingNumber} — ${userLabel}`;
          }
        } catch (e) {}
        // acknowledge (clear) pending on server so other displays don't re-render repeatedly
        try {
          const ackUrl = (API_BASE.endsWith('/api') ? API_BASE : API_BASE + '/api') + '/display/ack';
          fetch(ackUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number: lastPendingNumber }) }).catch(()=>{});
        } catch (e) {}
      } catch (e) {}
    }
    checkPending();
    setInterval(checkPending, POLL_MS);
  })();

    // Additionally poll localStorage for pending selection as a robust fallback
  try {
    let _lastLocalPending = null;
    setInterval(() => {
      try {
        const raw = localStorage.getItem('display_pending_selected_v1');
        if (!raw) return;
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch (e) { parsed = { number: Number(raw) }; }
        if (!parsed || !parsed.number) return;
        if (Number(parsed.number) === Number(_lastLocalPending)) return;
        _lastLocalPending = Number(parsed.number);
        try { console.log('display.js: picked up local pending', parsed); } catch (e) {}
        // ensure overlay exists
        try { if (!(window.__display && typeof window.__display.show === 'function')) { /* nothing */ } else { window.__display.show(); } } catch (e) {}
        const ov = document.getElementById('display-overlay');
        if (!ov) return;
        try {
          if (typeof ov.renderPendingBoard === 'function') ov.renderPendingBoard(Number(parsed.number), parsed.user || null);
          else if (typeof ov.selectNumber === 'function') ov.selectNumber(Number(parsed.number));
        } catch (e) {}
        // also update header label
        try {
          const headerSel = document.getElementById('display-selected-number');
          if (headerSel) headerSel.textContent = `Selected: ${Number(parsed.number)}`;
          const u = parsed.user || null;
          if (u && (u.username || u.first_name || u.last_name)) {
            const userLabel = `${u.first_name || ''} ${u.last_name || ''}`.trim() || (u.username ? `@${u.username}` : '');
            if (headerSel) headerSel.textContent = `Selected: ${Number(parsed.number)} — ${userLabel}`;
          }
        } catch (e) {}
      } catch (e) {}
    }, 1000);
  } catch (e) {}

})();
