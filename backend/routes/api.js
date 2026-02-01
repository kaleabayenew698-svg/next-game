const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const UserGame = require('../models/UserGame');
const BingoEvent = require('../models/BingoEvent');
const DisplayState = require('../models/DisplayState');

// helper to get or create a dynamic model for a stack table (collection)
function getStackModel(tableName) {
  const modelName = `Stack_${tableName}`;
  if (mongoose.models[modelName]) return mongoose.models[modelName];
  // Schema matches requested columns: id, game, stack, selected, total, derash, date
  const StackSchema = new mongoose.Schema({
    id: { type: String },
    game: { type: Number, required: true },
    stack: { type: String },
    selected: { type: Number },
    stake: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    derash: { type: Number, default: 0 },
    date: { type: Date, default: Date.now }
  }, { collection: tableName });
  return mongoose.model(modelName, StackSchema, tableName);
}

router.post('/users', async (req, res) => {
  const { chatId, username, phone } = req.body;
  if (!chatId) return res.status(400).json({ error: 'chatId required' });
  try {
    const user = await User.findOneAndUpdate(
      { chatId },
      { $set: { username, phone, telegramId: chatId } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return res.json(user);
  } catch (err) {
    // handle duplicate key or other errors
    console.error('Error upserting user', err.message || err);
    return res.status(500).json({ error: 'could not create or update user' });
  }
});

router.get('/balance/:chatId', async (req, res) => {
  const { chatId } = req.params;
  const user = await User.findOne({ chatId });
  if (!user) return res.status(404).json({ error: 'user not found' });
  res.json({ balance: user.balance });
});

router.post('/deposit', async (req, res) => {
  const { chatId, amount } = req.body;
  if (!chatId || !amount) return res.status(400).json({ error: 'chatId and amount required' });
  const user = await User.findOneAndUpdate({ chatId }, { $inc: { balance: amount } }, { new: true, upsert: true });
  await Transaction.create({ to: chatId, amount, type: 'deposit' });
  res.json({ balance: user.balance });
});

router.post('/transfer', async (req, res) => {
  const { fromChatId, toChatId, amount } = req.body;
  if (!fromChatId || !toChatId || !amount) return res.status(400).json({ error: 'fromChatId, toChatId and amount required' });
  const from = await User.findOne({ chatId: fromChatId });
  if (!from || from.balance < amount) return res.status(400).json({ error: 'insufficient funds' });
  const to = await User.findOneAndUpdate({ chatId: toChatId }, { $inc: { balance: amount } }, { new: true, upsert: true });
  from.balance -= amount;
  await from.save();
  await Transaction.create({ from: fromChatId, to: toChatId, amount, type: 'transfer' });
  res.json({ fromBalance: from.balance, toBalance: to.balance });
});

router.get('/transactions/:chatId', async (req, res) => {
  const { chatId } = req.params;
  const txs = await Transaction.find({ $or: [{ from: chatId }, { to: chatId }] }).sort({ createdAt: -1 }).limit(50);
  res.json(txs);
});

router.post('/game/play', async (req, res) => {
  const { chatId, stake, stackTable, gameNumber, selectedNumber } = req.body;
  const stakeNum = Number(stake || 0);
  if (!chatId || !stakeNum || stakeNum <= 0) return res.status(400).json({ error: 'chatId and stake required' });
  const user = await User.findOne({ chatId });
  if (!user || user.balance < stakeNum) return res.status(400).json({ error: 'insufficient funds' });

  // Derive game number when possible so we can enforce one-selection-per-user-per-game
  let gnum = gameNumber;
  if (!gnum && stackTable) {
    const lower = String(stackTable).toLowerCase();
    if (lower === 'stack10a') gnum = 9000;
    else if (lower === 'stack10b') gnum = 8000;
    else if (lower.match(/^stack(\d+)/i)) {
      // fallback mapping for other stack names is not guaranteed — leave gnum null
      gnum = null;
    }
  }

  // If we know the game number, block if the user already has a placed selection
  try {
    if (gnum != null) {
      const existing = await UserGame.findOne({ userId: chatId, gameNumber: gnum, status: 'placed' });
      if (existing) return res.status(400).json({ error: 'user already selected a number for this game' });
    }
  } catch (err) {
    console.warn('user selection check failed', err && err.message ? err.message : err);
  }

  // Deduct stake (reserve) immediately
  user.balance -= stakeNum;
  await user.save();
  await Transaction.create({ from: chatId, to: null, amount: stakeNum, type: 'transfer', meta: { note: 'stake_reserved' } });

  try {
    // If stackTable provided, record the play in that collection
    let createdStackEntry = null;
    if (stackTable) {
      const StackModel = getStackModel(stackTable);
      // map stackTable to default game numbers when not provided
      let gnumForStack = gameNumber;
      if (!gnumForStack) {
        if (String(stackTable).toLowerCase() === 'stack10a') gnumForStack = 9000;
        else if (String(stackTable).toLowerCase() === 'stack10b') gnumForStack = 8000;
      }
      // Prevent duplicate selected number for same game (first-come wins)
      try {
        if (gnumForStack != null && typeof selectedNumber === 'number') {
          const existingSelected = await StackModel.findOne({ game: gnumForStack, selected: selectedNumber }).lean();
          if (existingSelected) {
            // refund and return error
            try { user.balance += stakeNum; await user.save(); await Transaction.create({ to: chatId, amount: stakeNum, type: 'transfer', meta: { note: 'refund_duplicate_number' } }); } catch (e) {}
            return res.status(400).json({ error: 'number already selected' });
          }
        }
      } catch (e) { /* ignore check errors and proceed */ }

      // create entry using requested column names
        createdStackEntry = await StackModel.create({
        game: gnumForStack || null,
        stack: stackTable,
        selected: typeof selectedNumber === 'number' ? selectedNumber : null,
        stake: stakeNum,
        derash: (Number.isFinite(stakeNum) && typeof selectedNumber === 'number') ? (stakeNum * Number(selectedNumber) * 0.8) : (Number.isFinite(stakeNum) ? (stakeNum * 0.8) : 0)
      });
      // update fields
      createdStackEntry.id = createdStackEntry._id.toString();
      if (gnumForStack) {
        const count = await StackModel.countDocuments({ game: gnumForStack });
        createdStackEntry.total = count;
      }
      await createdStackEntry.save();
    }

    // create a UserGame record
    if (typeof selectedNumber === 'number') {
      // prefer previously derived gnum, otherwise try to map as before
      let ugGame = gnum || gameNumber;
      if (!ugGame && stackTable) {
        const lower = String(stackTable).toLowerCase();
        if (lower === 'stack10a') ugGame = 9000;
        else if (lower === 'stack10b') ugGame = 8000;
      }
      try {
        // Try to create a UserGame entry. Unique index on (userId, gameNumber) will prevent duplicates.
          if (ugGame != null) {
          const toCreate = { gameNumber: ugGame, userId: chatId, selected: selectedNumber, stake: stakeNum, status: 'placed' };
          if (createdStackEntry && createdStackEntry._id) toCreate.stackEntryId = String(createdStackEntry._id);
          await UserGame.create(toCreate);
        } else {
          // If we don't have a game number, still create a UserGame with gameNumber:null is not allowed by schema; skip.
        }
      } catch (err) {
      // Duplicate key or other error: refund the stake and return an error
      try { user.balance += stakeNum; await user.save(); await Transaction.create({ to: chatId, amount: stakeNum, type: 'transfer', meta: { note: 'refund_duplicate_selection' } }); } catch (e) {}
        if (err && err.code === 11000) return res.status(400).json({ error: 'user already selected a number for this game' });
        console.error('UserGame create error', err && err.message ? err.message : err);
      }
    }
  } catch (err) {
    console.error('Error recording play entries', err.message || err);
    // continue — we still succeeded in deducting the stake
  }

  return res.json({ success: true, balance: user.balance });
});

// Endpoint for Web App to confirm/complete a stake (called from Telegram Web App)
router.post('/game/confirm', async (req, res) => {
  const { chatId, stake, externalId } = req.body; // externalId optional idempotency key
  if (!chatId || !stake) return res.status(400).json({ error: 'chatId and stake required' });
  try {
    const user = await User.findOne({ chatId });
    if (!user) return res.status(404).json({ error: 'user not found' });
    if (typeof stake !== 'number' || stake <= 0) return res.status(400).json({ error: 'invalid stake' });
    if (user.balance < stake) return res.status(400).json({ error: 'insufficient funds' });

    // Deduct stake first (reserve)
    user.balance -= stake;
    await user.save();
    await Transaction.create({ from: chatId, to: null, amount: stake, type: 'transfer', meta: { note: 'stake_reserved', externalId } });

    // Run game logic (server-side) - same 50/50
    const win = Math.random() < 0.5;
    if (win) {
      // award stake as win (net +stake)
      user.balance += stake * 2; // return stake + winnings (so net +stake)
      await Transaction.create({ from: null, to: chatId, amount: stake * 2, type: 'game-win', meta: { stake, externalId } });
    } else {
      // stake already deducted, record loss
      await Transaction.create({ from: chatId, to: null, amount: stake, type: 'game-loss', meta: { stake, externalId } });
    }
    await user.save();

    return res.json({ success: true, win, balance: user.balance });
  } catch (err) {
    console.error('game.confirm error', err.message || err);
    return res.status(500).json({ error: 'could not confirm game' });
  }
});

// Return total selected count for a given stack table and game number
router.get('/game/total', async (req, res) => {
  try {
    const stackTable = req.query.stackTable || req.query.table || null;
    let gameNumber = req.query.gameNumber ? Number(req.query.gameNumber) : null;
    if (!stackTable && !gameNumber) return res.status(400).json({ error: 'stackTable or gameNumber required' });
    // If stackTable present but gameNumber missing, map common stacks
    if (!gameNumber && stackTable) {
      const lower = String(stackTable).toLowerCase();
      if (lower === 'stack10a') gameNumber = 9000;
      else if (lower === 'stack10b') gameNumber = 8000;
    }
    // Determine StackModel
    if (!stackTable) return res.status(400).json({ error: 'stackTable required when querying totals' });
    const StackModel = getStackModel(stackTable);
    const match = {};
    if (gameNumber) match.game = gameNumber;

    // Use aggregation to compute total count and derash (80% of summed stakes)
    const agg = await StackModel.aggregate([
      { $match: match },
      { $group: { _id: null, total: { $sum: 1 }, stakeSum: { $sum: { $ifNull: ["$stake", 0] } }, derashSum: { $sum: { $ifNull: ["$derash", 0] } } } }
    ]);
    const data = (agg && agg.length) ? agg[0] : { total: 0, stakeSum: 0, derashSum: 0 };
    // allow an override stake (amount) param so derash can be computed as (stake * total * 0.8)
    const stakeParam = req.query.stake ? Number(req.query.stake) : (req.query.amount ? Number(req.query.amount) : null);
    let computedDerash = 0;
    if (stakeParam && Number.isFinite(stakeParam) && (data.total || 0) > 0) {
      computedDerash = stakeParam * Number(data.total || 0) * 0.8;
    } else {
      // fall back to summing stakes stored in rows
      computedDerash = (data.stakeSum || 0) * 0.8;
    }
    return res.json({ total: data.total || 0, derash: computedDerash });
  } catch (err) {
    console.error('game.total error', err.message || err);
    return res.status(500).json({ error: 'could not retrieve total' });
  }
});

// Return list of selected numbers for a given stack table and game number
router.get('/game/selected', async (req, res) => {
  try {
    const stackTable = req.query.stackTable || req.query.table || null;
    let gameNumber = req.query.gameNumber ? Number(req.query.gameNumber) : null;
    if (!stackTable && !gameNumber) return res.status(400).json({ error: 'stackTable or gameNumber required' });
    if (!gameNumber && stackTable) {
      const lower = String(stackTable).toLowerCase();
      if (lower === 'stack10a') gameNumber = 9000;
      else if (lower === 'stack10b') gameNumber = 8000;
    }
    if (!stackTable) return res.status(400).json({ error: 'stackTable required' });
    const StackModel = getStackModel(stackTable);
    const query = {};
    if (gameNumber) query.game = gameNumber;
    query.selected = { $ne: null };
    const docs = await StackModel.find(query, { selected: 1 }).lean();
    const numbers = Array.from(new Set(docs.map(d => Number(d.selected)).filter(n => Number.isFinite(n)))).sort((a,b)=>a-b);
    return res.json({ selected: numbers });
  } catch (err) {
    console.error('game.selected error', err.message || err);
    return res.status(500).json({ error: 'could not retrieve selected numbers' });
  }
});

// Return the user's selected number for the given game (if any)
router.get('/game/user-selection', async (req, res) => {
  try {
    const chatId = req.query.chatId || req.query.userId || null;
    const stackTable = req.query.stackTable || req.query.table || null;
    let gameNumber = req.query.gameNumber ? Number(req.query.gameNumber) : null;
    if (!chatId) return res.status(400).json({ error: 'chatId required' });
    if (!stackTable && !gameNumber) return res.status(400).json({ error: 'stackTable or gameNumber required' });
    if (!gameNumber && stackTable) {
      const lower = String(stackTable).toLowerCase();
      if (lower === 'stack10a') gameNumber = 9000;
      else if (lower === 'stack10b') gameNumber = 8000;
    }

    // Prefer UserGame collection which records per-user selections.
    const q = { userId: chatId };
    if (gameNumber) q.gameNumber = gameNumber;
    const ug = await UserGame.findOne(q).lean();
    if (ug && ug.selected != null) return res.json({ selected: Number(ug.selected) });

    // If no UserGame entry found, return null (no selection by this user for that game)
    return res.json({ selected: null });
  } catch (err) {
    console.error('game.user-selection error', err && err.message ? err.message : err);
    return res.status(500).json({ error: 'could not retrieve user selection' });
  }
});

// Create a bingo event (broadcast to other clients)
router.post('/game/bingo', async (req, res) => {
  try {
    // Expect boardNumbers: a 5x5 array of numbers (center may be 'X' or 0)
    const { userId, gameNumber, boardHtml, boardNumber, boardNumbers } = req.body;
    if (!boardNumbers || !Array.isArray(boardNumbers) || boardNumbers.length !== 5) return res.status(400).json({ error: 'boardNumbers 5x5 required' });

    // load current drawn numbers
    let state = await DisplayState.findOne({ key: 'main' }).lean();
    const drawn = (state && Array.isArray(state.drawn)) ? state.drawn.map(Number).filter(n=>Number.isFinite(n)) : [];

    // validate bingo: check rows, cols, diagonals. center (2,2) considered free if 0 or 'X'.
    function isMarked(val) {
      if (val === 'X' || val === 'x' || val === 0) return true;
      const n = Number(val);
      if (!Number.isFinite(n)) return false;
      return drawn.includes(n);
    }

    let win = false;
    // rows
    for (let r=0;r<5 && !win;r++) {
      let ok = true;
      for (let c=0;c<5;c++) { if (!isMarked(boardNumbers[r][c])) { ok = false; break; } }
      if (ok) win = true;
    }
    // cols
    for (let c=0;c<5 && !win;c++) {
      let ok = true;
      for (let r=0;r<5;r++) { if (!isMarked(boardNumbers[r][c])) { ok = false; break; } }
      if (ok) win = true;
    }
    // diagonals
    if (!win) {
      let ok = true; for (let i=0;i<5;i++) if (!isMarked(boardNumbers[i][i])) { ok=false; break; } if (ok) win=true;
    }
    if (!win) {
      let ok = true; for (let i=0;i<5;i++) if (!isMarked(boardNumbers[i][4-i])) { ok=false; break; } if (ok) win=true;
    }

    const ev = await BingoEvent.create({ userId: userId || null, gameNumber: gameNumber || null, boardHtml: boardHtml || '', boardNumber: boardNumber || null, accepted: !!win });
    return res.json({ success: true, id: String(ev._id), createdAt: ev.createdAt, win: !!win, drawnCount: drawn.length });
  } catch (err) {
    console.error('game.bingo post error', err.message || err);
    return res.status(500).json({ error: 'could not create bingo event' });
  }
});

// Return the latest bingo event
router.get('/game/bingo/latest', async (req, res) => {
  try {
    const ev = await BingoEvent.findOne({}).sort({ createdAt: -1 }).lean();
    if (!ev) return res.json({ found: false });
    return res.json({ found: true, event: ev });
  } catch (err) {
    console.error('game.bingo.latest error', err.message || err);
    return res.status(500).json({ error: 'could not fetch latest bingo' });
  }
});

// Record a drawn number (display should POST drawn numbers here)
router.post('/game/drawn', async (req, res) => {
  try {
    const { number } = req.body;
    if (typeof number !== 'number' || !Number.isFinite(number)) return res.status(400).json({ error: 'number required' });
    const upd = await DisplayState.findOneAndUpdate({ key: 'main' }, { $addToSet: { drawn: number }, $set: { updatedAt: new Date() } }, { upsert: true, new: true });
    return res.json({ success: true, drawn: upd.drawn });
  } catch (err) {
    console.error('game.drawn post error', err.message || err);
    return res.status(500).json({ error: 'could not record drawn number' });
  }
});

// Return current drawn numbers
router.get('/game/drawn', async (req, res) => {
  try {
    const state = await DisplayState.findOne({ key: 'main' }).lean();
    return res.json({ drawn: (state && Array.isArray(state.drawn)) ? state.drawn : [] });
  } catch (err) {
    console.error('game.drawn get error', err.message || err);
    return res.status(500).json({ error: 'could not fetch drawn numbers' });
  }
});


// Publish a pending selection for the display overlay to pick up
router.post('/display/pending', async (req, res) => {
  try {
    const { number, userId, username, first_name, last_name, gameNumber, stackTable } = req.body;
    if (typeof number !== 'number' || !Number.isFinite(number)) return res.status(400).json({ error: 'number required' });
    const doc = await DisplayState.findOneAndUpdate({ key: 'main' }, { $set: { pending: { number, userId: userId || null, username: username || null, first_name: first_name || null, last_name: last_name || null, gameNumber: gameNumber || null, stackTable: stackTable || null, createdAt: new Date() }, updatedAt: new Date() } }, { upsert: true, new: true });
    return res.json({ success: true, pending: doc.pending });
  } catch (err) {
    console.error('display.pending post error', err && err.message ? err.message : err);
    return res.status(500).json({ error: 'could not publish pending selection' });
  }
});


// Cancel a user's placed bet for a given game (refund stake)
router.post('/game/cancel', async (req, res) => {
  try {
    const { chatId, gameNumber } = req.body;
    console.log('POST /game/cancel body=', req.body);
    if (!chatId) return res.status(400).json({ error: 'chatId required' });
    let gnum = gameNumber;
    // allow stackTable mapping if provided
    if (!gnum && req.body.stackTable) {
      const lower = String(req.body.stackTable).toLowerCase();
      if (lower === 'stack10a') gnum = 9000;
      else if (lower === 'stack10b') gnum = 8000;
    }
    // If no gameNumber supplied, try to find the user's latest placed UserGame and cancel that
    let ug = null;
    if (!gnum) {
      ug = await UserGame.findOne({ userId: chatId, status: 'placed' }).sort({ createdAt: -1 });
      if (ug) gnum = ug.gameNumber;
    }
    if (!gnum) return res.status(400).json({ error: 'gameNumber or stackTable required (or user has no placed bet)' });

    if (!ug) ug = await UserGame.findOne({ userId: chatId, gameNumber: gnum, status: 'placed' });
    if (!ug) {
      // If client did not supply a gameNumber originally, allow fallback to most recent placed bet
      if (gameNumber == null) {
        const fallback = await UserGame.findOne({ userId: chatId, status: 'placed' }).sort({ createdAt: -1 });
        if (fallback) {
          console.log('Fallback to recent UserGame for cancel:', { foundGameNumber: fallback.gameNumber, selected: fallback.selected, stake: fallback.stake });
          ug = fallback;
          gnum = ug.gameNumber;
        }
      } else {
        // gameNumber was provided but no UserGame found; attempt to find and remove a stack row using provided `selected` and `stackTable`.
        const sel = (typeof req.body.selected !== 'undefined') ? Number(req.body.selected) : (typeof req.body.selectedNumber !== 'undefined' ? Number(req.body.selectedNumber) : null);
        if (sel == null) {
          return res.status(404).json({ error: 'no placed bet found for user in this game' });
        }
        const candidates = req.body.stackTable ? [String(req.body.stackTable)] : ['stack10a','stack10b','stack20a','stack20b','stack30a','stack30b','stack50a','stack50b','stack100a','stack100b','stack200a','stack200b'];
        let removedAny = false;
        let foundStake = 0;
        for (const cname of candidates) {
          try {
            const StackModel = getStackModel(cname);
            const removed = await StackModel.findOneAndDelete({ game: gnum, selected: sel }).catch(()=>null);
            if (removed) {
              removedAny = true;
              foundStake = Number(removed.stake || 0);
              break;
            }
          } catch (e) {}
        }
        if (!removedAny) return res.status(404).json({ error: 'no placed bet found for user in this game' });
        // refund from found stake and return success
        const user = await User.findOne({ chatId });
        if (!user) return res.status(404).json({ error: 'user not found' });
        user.balance = (Number(user.balance) || 0) + foundStake;
        await user.save();
        await Transaction.create({ to: chatId, amount: foundStake, type: 'refund', meta: { note: 'cancelled_bet_stack_only', gameNumber: gnum } });
        // clear display pending if matches selected
        try {
          const ds = await DisplayState.findOne({ key: 'main' }).lean();
          if (ds && ds.pending && Number(ds.pending.number) === Number(sel)) {
            await DisplayState.findOneAndUpdate({ key: 'main' }, { $unset: { pending: '' }, $set: { updatedAt: new Date() } }).catch(()=>{});
          }
        } catch (e) {}
        return res.json({ success: true, refunded: foundStake, balance: user.balance });
      }
    }
    if (!ug) return res.status(404).json({ error: 'no placed bet found for user in this game' });

    // determine stake amount to refund; prefer UserGame.stake but fall back to stack entry row if stored as 0
    let stakeAmt = (typeof ug.stake === 'number' && ug.stake > 0) ? ug.stake : 0;
    // if stakeAmt is zero, try to locate the original StackModel row and read its stake
    if (!stakeAmt) {
      const candidates = req.body.stackTable ? [String(req.body.stackTable)] : ['stack10a','stack10b','stack20a','stack20b','stack30a','stack30b','stack50a','stack50b','stack100a','stack100b','stack200a','stack200b'];
      for (const cname of candidates) {
        try {
          const StackModel = getStackModel(cname);
          let found = null;
          if (ug.stackEntryId) {
            found = await StackModel.findById(ug.stackEntryId).lean().catch(()=>null);
          }
          if (!found) {
            // try matching by fields
            found = await StackModel.findOne({ game: gnum, selected: ug.selected }).lean().catch(()=>null);
          }
          if (found) {
            stakeAmt = Number(found.stake || 0);
            // store stackEntryId for future reliable deletions
            if (!ug.stackEntryId && found._id) ug.stackEntryId = String(found._id);
            break;
          }
        } catch (e) { /* ignore and continue */ }
      }
    }
    // mark usergame as cancelled and persist possible stackEntryId update
    ug.status = 'cancelled';
    try { await ug.save(); } catch (e) { console.warn('failed to save UserGame status on cancel', e && e.message ? e.message : e); }

    // attempt to remove the corresponding StackModel entry using stored stackEntryId or matching fields (best-effort)
    try {
      const candidates = req.body.stackTable ? [String(req.body.stackTable)] : ['stack10a','stack10b','stack20a','stack20b','stack30a','stack30b','stack50a','stack50b','stack100a','stack100b','stack200a','stack200b'];
      let removedAny = false;
      if (ug.stackEntryId) {
        // try provided stackTable first, then fall back to scanning candidates
        for (const cname of candidates) {
          try {
            const StackModel = getStackModel(cname);
            const removed = await StackModel.findOneAndDelete({ _id: ug.stackEntryId }).catch(()=>null);
            if (removed) { removedAny = true; break; }
          } catch (e) {}
        }
      }
      // If not removed by id, try to remove by matching game/selected/stake fields
      if (!removedAny) {
        for (const cname of candidates) {
          try {
            const StackModel = getStackModel(cname);
            const removed = await StackModel.findOneAndDelete({ game: gnum, selected: ug.selected, stake: stakeAmt }).catch(()=>null);
            if (removed) { removedAny = true; break; }
          } catch (e) {}
        }
      }
      // If we removed the stack row, also remove the number from DisplayState.pending if it matches
      if (removedAny) {
        try {
          const ds = await DisplayState.findOne({ key: 'main' }).lean();
          if (ds && ds.pending && Number(ds.pending.number) === Number(ug.selected)) {
            await DisplayState.findOneAndUpdate({ key: 'main' }, { $unset: { pending: '' }, $set: { updatedAt: new Date() } }).catch(()=>{});
          }
        } catch (e) {}
      }
    } catch (e) {}

    // refund user balance
    const user = await User.findOne({ chatId });
    if (!user) return res.status(404).json({ error: 'user not found' });
    user.balance = (Number(user.balance) || 0) + Number(stakeAmt || 0);
    await user.save();
    await Transaction.create({ to: chatId, amount: stakeAmt, type: 'refund', meta: { note: 'cancelled_bet', gameNumber: gnum } });

    return res.json({ success: true, refunded: stakeAmt, balance: user.balance });
  } catch (err) {
    console.error('game.cancel error', err && err.message ? err.message : err);
    return res.status(500).json({ error: 'could not cancel bet' });
  }
});

// Retrieve the current pending selection (if any)
router.get('/display/pending', async (req, res) => {
  try {
    const state = await DisplayState.findOne({ key: 'main' }).lean();
    return res.json({ pending: (state && state.pending) ? state.pending : null });
  } catch (err) {
    console.error('display.pending get error', err && err.message ? err.message : err);
    return res.status(500).json({ error: 'could not fetch pending selection' });
  }
});

// Acknowledge (clear) the pending selection if it matches the supplied number (optional)
router.post('/display/ack', async (req, res) => {
  try {
    const { number } = req.body;
    const state = await DisplayState.findOne({ key: 'main' }).lean();
    if (!state || !state.pending) return res.json({ success: true, cleared: false });
    if (number == null || Number(state.pending.number) === Number(number)) {
      await DisplayState.findOneAndUpdate({ key: 'main' }, { $unset: { pending: '' }, $set: { updatedAt: new Date() } }, { new: true });
      return res.json({ success: true, cleared: true });
    }
    return res.json({ success: true, cleared: false });
  } catch (err) {
    console.error('display.ack error', err && err.message ? err.message : err);
    return res.status(500).json({ error: 'could not ack pending selection' });
  }
});

module.exports = router;

