const { Telegraf, Markup } = require('telegraf');
const axios = require('axios');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

dotenv.config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:3000/api';
// Default to local dev webapp (Vite) if not configured so testing works out of the box
// Use localhost URL (preferred for some dev setups)
const WEBAPP_URL = process.env.WEBAPP_URL || 'http://localhost:5173/';

const REGISTER_PROMPT = 'Before you continue, please finish registration. Use /register. Thanks!';

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN missing in .env');
  process.exit(1);
}

console.log(`Using WEBAPP_URL=${WEBAPP_URL}`);

// Helper to send a Web App button when the URL is HTTPS, otherwise guide developer how to expose local server via HTTPS (ngrok)
async function sendWebAppOrGuide(ctx, baseUrl, paramsObj, buttonText, preText) {
  const params = new URLSearchParams(paramsObj).toString();
  // normalize baseUrl: remove trailing slashes
  const cleanedBase = String(baseUrl).replace(/\/+$/g, '');
  const candidate = `${cleanedBase}/?${params}`;
  const displayText = `${preText}\n${candidate}`;
  if (String(cleanedBase).toLowerCase().startsWith('https://')) {
    const inlineKeyboard = {
      reply_markup: {
        inline_keyboard: [[{ text: buttonText, web_app: { url: candidate } }]]
      }
    };
    return ctx.reply(displayText, inlineKeyboard);
  }
  // Not HTTPS — give instructions for local development with ngrok
  const hostSuggestion = 'https://<your-ngrok-id>.ngrok.io';
  const example = `${hostSuggestion}/?${params}`;
  const msg = [`Telegram requires HTTPS for Web App buttons.`,
    `Your current WEBAPP_URL is not HTTPS: ${baseUrl}`,
    `For local testing you can expose your dev server over HTTPS. Example with ngrok:`,
    "1) Install ngrok from https://ngrok.com/ and login.",
    "2) Run: ngrok http 5173 -host-header=localhost",
    `3) Set WEBAPP_URL to the HTTPS forwarding URL ngrok shows (e.g. ${hostSuggestion})`,
    `4) Restart the bot and try again.`,
    `Attempted Web App URL:`,
    candidate,
    `Example ngrok URL to use (replace <your-ngrok-id>):`,
    example
  ].join('\n');
  await ctx.reply(msg);
  console.warn('Attempted to send non-HTTPS web_app button:', candidate);
}

const bot = new Telegraf(BOT_TOKEN);
const pendingPlay = new Map();
const pendingDeposit = new Map();
const pendingUsername = new Map();

async function ensureUser(ctx) {
  const chatId = String(ctx.from.id);
  try {
    const res = await axios.post(`${BACKEND_URL}/users`, { chatId, username: ctx.from.username });
    return res.data;
  } catch (e) {
    console.error(e?.response?.data || e.message);
  }
}

async function isRegistered(ctx) {
  const chatId = String(ctx.from.id);
  try {
    const res = await axios.get(`${BACKEND_URL}/balance/${chatId}`);
    return res.status === 200;
  } catch (e) {
    if (e?.response?.status === 404) return false;
    return false;
  }
}

bot.start(async (ctx) => {
  return sendWelcome(ctx, { hideRegister: false });
});

// Helper to send the welcome photo/text with optional register button
async function sendWelcome(ctx, opts = { hideRegister: false }) {
  const imagesDirs = [path.join(__dirname, 'image'), path.join(__dirname, 'images')];
  let photoPath = null;
  try {
    for (const dir of imagesDirs) {
      const preferred = path.join(dir, 'smart.png');
      if (fs.existsSync(preferred)) {
        photoPath = preferred;
        break;
      }
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir).filter(f => /\.(jpe?g|png|webp)$/i.test(f));
        if (files.length) {
          photoPath = path.join(dir, files[0]);
          break;
        }
      }
    }
  } catch (e) {
    console.error('Error reading images', e.message);
  }

  const caption = `🎉 Welcome To smart games ! 🎉\n\n🕹️ Every Square Counts – Grab Your Cartela, Join the Game, and Let the Fun Begin!`;

  const buttons = [];
  // first row: play and maybe register
  if (opts.hideRegister) {
    buttons.push([Markup.button.callback('▶️ Play Now', 'play_now')]);
  } else {
    buttons.push([Markup.button.callback('▶️ Play Now', 'play_now'), Markup.button.callback('📝 Register', 'register')]);
  }
  buttons.push([Markup.button.callback('💰 Check Balance', 'check_balance'), Markup.button.callback('➕ Make Deposit', 'make_deposit')]);
  buttons.push([Markup.button.callback('🆘 Support', 'support'), Markup.button.callback('📖 Instructions', 'instructions')]);
  buttons.push([Markup.button.callback('✏️ Change Username', 'change_username'), Markup.button.callback('🏆 Win Pattern', 'win_pattern')]);

  const keyboard = Markup.inlineKeyboard(buttons);

  try {
    if (photoPath) {
      const source = fs.createReadStream(photoPath);
      return await ctx.replyWithPhoto({ source }, { caption, ...keyboard });
    }
    return await ctx.reply(caption, keyboard);
  } catch (e) {
    console.error('Failed to send welcome message', e.message);
    return ctx.reply(caption, keyboard);
  }
}

// Register command for users who haven't registered yet
function askForPhone(ctx) {
  const keyboard = Markup.keyboard([
    [Markup.button.contactRequest('📲 Share Phone')],
    ['❌ Cancel']
  ]).oneTime().resize();
  return ctx.reply('Please Share Your Phone Number', keyboard);
}

bot.command('register', (ctx) => {
  return askForPhone(ctx);
});

bot.action('register', async (ctx) => {
  await ctx.answerCbQuery();
  return askForPhone(ctx);
});

bot.command('instruction', (ctx) => {
  (async () => {
    if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
    const text = `እንኮን ወደ ካርቴላ ቢንጎ መጡ

1 ለመጫወት ወደቦቱ ሲገቡ register የሚለውን በመንካት ስልክ ቁጥሮትን ያጋሩ

2 menu ውስጥ በመግባት deposit fund የሚለውን በመንካት በሚፈልጉት የባንክ አካውንት ገንዘብ ገቢ ያድርጉ 

3 menu ውስጥ በመግባት start play የሚለውን በመንካት መወራረድ የሚፈልጉበትን የብር መጠን ይምረጡ።


1 ወደጨዋታው እድገቡ ከሚመጣሎት 100 የመጫወቻ ቁጥሮች መርጠው accept የሚለውን በመንካት የቀጥሉ

2 ጨዋታው ለመጀመር የተሰጠውን ጊዜ ሲያልቅ ቁጥሮች መውጣት ይጀምራል

3 የሚወጡት ቁጥሮች የመረጡት ካርቴላ ላይ መኖሩን እያረጋገጡ ያቅልሙ

4 ያቀለሙት አንድ መስመር ወይንም አራት ጠርዝ ላይ ሲመጣ ቢንጎ በማለት ማሸነፍ የችላሉ
 —አንድ መስመር ማለት
    አንድ ወደጎን ወይንም ወደታች ወይንም ዲያጎናል ሲዘጉ
 — አራት ጠርዝ ልይ ሲመጣሎት 

5 እነዚህ ማሸነፊያ ቁጥሮች ሳይመጣሎት bingo እሚለውን ከነኩ ከጨዋታው ይባረራሉ

ማሳሰቢያ

1 የጨዋታ ማስጀመሪያ ሰከንድ (countdown) ሲያልቅ ያሉት ተጫዋች ብዛት ከ2 በታች ከሆነ ያ ጨዋታ አይጀምርም 
2 ጨዋታ ከጀመረ በህዋላ ካርቴላ መምረጫ ቦርዱ ይፀዳል
3 እርሶ በዘጉበት ቁጥር ሌላ ተጫዋች ዘግቶ ቀድሞ bingo ካለ አሸናፊነትዋን ያጣሉ

📝ስለሆነም እንዚህን ማሳሰቢያዎች ተመልክተው እንዲጠቀሙበት ካርቴላ ቢንጎ ያሳስባል`;
    ctx.reply(text);
  })();
});

bot.command('contact', (ctx) => {
  (async () => {
    if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
    const contact = process.env.CONTACT || 'owner@example.com';
    ctx.reply(`Contact: ${contact}`);
  })();
});

bot.command('balance', async (ctx) => {
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const chatId = String(ctx.from.id);
  try {
    const res = await axios.get(`${BACKEND_URL}/balance/${chatId}`);
    const username = ctx.from.username || `${(ctx.from.first_name||'').trim()} ${(ctx.from.last_name||'').trim()}`.trim() || 'Unknown';
    const balance = (res.data && res.data.balance != null) ? Number(res.data.balance).toFixed(2) : '0.00';
    const text = `Username:     ${username}\nBalance:      ${balance} ETB`;
    ctx.reply(text);
  } catch (e) {
    ctx.reply('Could not fetch balance.');
  }
});

bot.command('deposit', async (ctx) => {
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const parts = ctx.message.text.split(' ');
  const amount = Number(parts[1]);
  if (!amount || amount <= 0) return ctx.reply('Usage: /deposit <amount>');
  if (amount < 50) return ctx.reply('Only minimum deposit is 50 ETB. Please deposit at least 50.');
  const chatId = String(ctx.from.id);
  try {
    const res = await axios.post(`${BACKEND_URL}/deposit`, { chatId, amount });
    ctx.reply(`Deposited ${amount}. New balance: ${res.data.balance}`);
  } catch (e) {
    ctx.reply('Deposit failed.');
  }
});

bot.command('transfer', async (ctx) => {
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const parts = ctx.message.text.split(' ');
  const to = parts[1];
  const amount = Number(parts[2]);
  if (!to || !amount) return ctx.reply('Usage: /transfer <toChatId> <amount>');
  const fromChatId = String(ctx.from.id);
  try {
    const res = await axios.post(`${BACKEND_URL}/transfer`, { fromChatId, toChatId: String(to), amount });
    ctx.reply(`Transfer sent. Your balance: ${res.data.fromBalance}`);
  } catch (e) {
    const msg = e?.response?.data?.error || 'Transfer failed.';
    ctx.reply(msg);
  }
});

bot.command('transaction', async (ctx) => {
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const chatId = String(ctx.from.id);
  try {
    const res = await axios.get(`${BACKEND_URL}/transactions/${chatId}`);
    if (!res.data.length) return ctx.reply('No recent transactions.');
    const lines = res.data.slice(0, 10).map(t => `${t.type} ${t.amount} ${t.from || ''}->${t.to || ''} (${new Date(t.createdAt).toLocaleString()})`);
    ctx.reply(lines.join('\n'));
  } catch (e) {
    ctx.reply('Could not fetch transactions.');
  }
});

bot.command('play', async (ctx) => {
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const parts = ctx.message.text.split(' ');
  const stake = Number(parts[1]);
  if (!stake || stake <= 0) return ctx.reply('Usage: /play <amount>');
  const chatId = String(ctx.from.id);
  try {
    const res = await axios.post(`${BACKEND_URL}/game/play`, { chatId, stake });
    if (res.data.win) ctx.reply(`You won! New balance: ${res.data.balance}`);
    else ctx.reply(`You lost. New balance: ${res.data.balance}`);
  } catch (e) {
    const msg = e?.response?.data?.error || 'Game failed.';
    ctx.reply(msg);
  }
});

bot.command('game', (ctx) => {
  (async () => {
    if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
    return ctx.telegram.invoke('sendMessage', { chat_id: ctx.chat.id, text: 'Use /play <amount> to play.' });
  })();
});

// Inline button actions
bot.action('play_now', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const caption = '💰 Choose Your Stake, Play Your Luck – The Bigger the Bet, The Bigger the Glory!';
  const row1 = [Markup.button.callback('💰 10', 'stake_10'), Markup.button.callback('💰 20', 'stake_20'), Markup.button.callback('💰 30', 'stake_30')];
  const row2 = [Markup.button.callback('💰 50', 'stake_50'), Markup.button.callback('💰 100', 'stake_100'), Markup.button.callback('💰 200', 'stake_200')];
  const keyboard = Markup.inlineKeyboard([row1, row2]);
  return ctx.reply(caption, keyboard);
});

// allow selecting stack from the bot
bot.command('stack', async (ctx) => {
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const caption = 'Select a stack (1-6) to open the Web App for that stack';
  const rows = [];
  for (let i = 1; i <= 6; i++) rows.push([Markup.button.callback(`Stack ${i}`, `stack_${i}`)]);
  const keyboard = Markup.inlineKeyboard(rows);
  return ctx.reply(caption, keyboard);
});

bot.action(/stack_(\d+)/, async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const stack = Number(ctx.match[1]);
  const chatId = String(ctx.from.id);
  const paramsObj = {
    chatId,
    username: ctx.from.username || '',
    first_name: ctx.from.first_name || '',
    last_name: ctx.from.last_name || '',
    stack: String(stack)
  };
  return sendWebAppOrGuide(ctx, WEBAPP_URL, paramsObj, `Open Stack ${stack} Web App`, `Opening Web App for stack ${stack}:`);
});

// Handle stake callbacks (e.g. stake_10)
bot.action(/stake_(\d+)/, async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const amount = Number(ctx.match[1]);
  const chatId = String(ctx.from.id);
  // Build Web App URL with query params for the webapp to use
  // fetch user's wallet/balance from backend and include it
  let wallet = '';
  try {
    const res = await axios.get(`${BACKEND_URL}/balance/${chatId}`);
    wallet = (res.data && res.data.balance != null) ? String(res.data.balance) : '';
  } catch (e) {
    console.warn('Could not fetch balance for', chatId, e?.message || e);
  }
  const paramsObj = {
    amount: String(amount),
    chatId,
    username: ctx.from.username || '',
    first_name: ctx.from.first_name || '',
    last_name: ctx.from.last_name || '',
    wallet: wallet
  };
  return sendWebAppOrGuide(ctx, WEBAPP_URL, paramsObj, `Open Web App — ${amount} ETB`, `Proceed to confirm stake ${amount} ETB using the Web App:`);
});

bot.action('register', async (ctx) => {
  await ctx.answerCbQuery();
  return askForPhone(ctx);
});

bot.action('check_balance', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const chatId = String(ctx.from.id);
  try {
    const res = await axios.get(`${BACKEND_URL}/balance/${chatId}`);
    const username = ctx.from.username || `${(ctx.from.first_name||'').trim()} ${(ctx.from.last_name||'').trim()}`.trim() || 'Unknown';
    const balance = (res.data && res.data.balance != null) ? Number(res.data.balance).toFixed(2) : '0.00';
    const text = `Username:     ${username}\nBalance:      ${balance} ETB`;
    return ctx.reply(text);
  } catch (e) {
    return ctx.reply('Could not fetch balance.');
  }
});

// Handle contact shared by user
bot.on('contact', async (ctx) => {
  const chatId = String(ctx.from.id);
  const contact = ctx.message.contact;
  try {
    // attempt to register/update user with phone
    await axios.post(`${BACKEND_URL}/users`, { chatId, username: ctx.from.username, phone: contact.phone_number });
    await ctx.reply('Thanks\n\n\nPlease Wait. We are copying your previous data to your new account.', Markup.removeKeyboard());
    // send welcome message but hide register button
    try {
      await sendWelcome(ctx, { hideRegister: true });
    } catch (err) {
      console.error('Error sending welcome after contact', err?.message || err);
    }
  } catch (e) {
    console.error('Contact registration error', e?.response?.data || e.message);
    await ctx.reply('Registration failed. Please try again later.', Markup.removeKeyboard());
  }
});

// Handle cancel from reply keyboard
bot.hears(/^(?:cancel|❌ cancel|❌)$/i, (ctx) => {
  const chatId = String(ctx.from.id);
  if (pendingPlay.has(chatId)) pendingPlay.delete(chatId);
  return ctx.reply('Registration cancelled.', Markup.removeKeyboard());
});

bot.action('make_deposit', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const chatId = String(ctx.from.id);
  pendingDeposit.set(chatId, { awaitingAmount: true });
  const text = `Here are the min you can deposit\nMin Amount:       50 ETB\n\nPlease enter the amount:`;
  return ctx.reply(text);
});

// Handle deposit method selection (manual vs chapa)
bot.action('deposit_method_manual', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const chatId = String(ctx.from.id);
  // present manual provider options
  const row1 = [Markup.button.callback('Telebirr', 'deposit_provider_telebirr'), Markup.button.callback('CBE', 'deposit_provider_cbe')];
  const row2 = [Markup.button.callback('Abisiniya', 'deposit_provider_abisiniya'), Markup.button.callback('CEB Birr', 'deposit_provider_ceb')];
  const row3 = [Markup.button.callback('Safari', 'deposit_provider_safari')];
  const keyboard = Markup.inlineKeyboard([row1, row2, row3]);
  // update state
  const state = pendingDeposit.get(chatId) || {};
  state.awaitingAmount = false;
  state.awaitingProvider = true;
  pendingDeposit.set(chatId, state);
  return ctx.reply('Select manual deposit provider:', keyboard);
});

bot.action('deposit_method_chapa', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const chatId = String(ctx.from.id);
  const state = pendingDeposit.get(chatId) || {};
  state.awaitingAmount = false;
  state.method = 'chapa';
  state.awaitingTx = true;
  pendingDeposit.set(chatId, state);
  return ctx.reply('Please enter transaction number for Chapa:');
});

// Handle manual provider callbacks
bot.action(/deposit_provider_(.+)/, async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const provider = ctx.match[1];
  const chatId = String(ctx.from.id);
  const state = pendingDeposit.get(chatId) || {};
  state.awaitingProvider = false;
  // map provider slug to display name and account info
  const providers = {
    telebirr: { name: 'Telebirr', holder: 'Smart Corp', account: '0912345678' },
    cbe: { name: 'CBE', holder: 'kaleab', account: '1234567890' },
    abisiniya: { name: 'Abisiniya Bank', holder: 'Abebe', account: '2345678901' },
    ceb: { name: 'CEB Birr', holder: 'Chernet', account: '3456789012' },
    safari: { name: 'Safari', holder: 'SafariOps', account: '4567890123' }
  };
  const info = providers[provider] || { name: provider, holder: 'N/A', account: 'N/A' };
  state.provider = info.name;
  state.awaitingTx = true;
  pendingDeposit.set(chatId, state);
  const text = `Provider: ${info.name}\nname= ${info.holder}\nAccount: ${info.account}\n\nPlease enter transaction number:`;
  return ctx.reply(text);
});

bot.action('support', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const text = `Telegram - @cartelabingo_support\nPhone - +251931162223\nPhone - +251931162223`;
  return ctx.reply(text);
});

bot.action('instructions', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const text = `እንኮን ወደ ካርቴላ ቢንጎ መጡ

1 ለመጫወት ወደቦቱ ሲገቡ register የሚለውን በመንካት ስልክ ቁጥሮትን ያጋሩ

2 menu ውስጥ በመግባት deposit fund የሚለውን በመንካት በሚፈልጉት የባንክ አካውንት ገንዘብ ገቢ ያድርጉ 

3 menu ውስጥ በመግባት start play የሚለውን በመንካት መወራረድ የሚፈልጉበትን የብር መጠን ይምረጡ።


1 ወደጨዋታው እድገቡ ከሚመጣሎት 100 የመጫወቻ ቁጥሮች መርጠው accept የሚለውን በመንካት የቀጥሉ

2 ጨዋታው ለመጀመር የተሰጠውን ጊዜ ሲያልቅ ቁጥሮች መውጣት ይጀምራል

3 የሚወጡት ቁጥሮች የመረጡት ካርቴላ ላይ መኖሩን እያረጋገጡ ያቅልሙ

4 ያቀለሙት አንድ መስመር ወይንም አራት ጠርዝ ላይ ሲመጣ ቢንጎ በማለት ማሸነፍ የችላሉ
 —አንድ መስመር ማለት
    አንድ ወደጎን ወይንም ወደታች ወይንም ዲያጎናል ሲዘጉ
 — አራት ጠርዝ ልይ ሲመጣሎት 

5 እነዚህ ማሸነፊያ ቁጥሮች ሳይመጣሎት bingo እሚለውን ከነኩ ከጨዋታው ይባረራሉ

ማሳሰቢያ

1 የጨዋታ ማስጀመሪያ ሰከንድ (countdown) ሲያልቅ ያሉት ተጫዋች ብዛት ከ2 በታች ከሆነ ያ ጨዋታ አይጀምርም 
2 ጨዋታ ከጀመረ በህዋላ ካርቴላ መምረጫ ቦርዱ ይፀዳል
3 እርሶ በዘጉበት ቁጥር ሌላ ተጫዋች ዘግቶ ቀድሞ bingo ካለ አሸናፊነትዋን ያጣሉ

📝ስለሆነም እንዚህን ማሳሰቢያዎች ተመልክተው እንዲጠቀሙበት ካርቴላ ቢንጎ ያሳስባል`;
  return ctx.reply(text);
});

// add a /instructions command alias (plural)
bot.command('instructions', (ctx) => {
  (async () => {
    if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
    const text = `እንኮን ወደ ካርቴላ ቢንጎ መጡ

1 ለመጫወት ወደቦቱ ሲገቡ register የሚለውን በመንካት ስልክ ቁጥሮትን ያጋሩ

2 menu ውስጥ በመግባት deposit fund የሚለውን በመንካት በሚፈልጉት የባንክ አካውንት ገንዘብ ገቢ ያድርጉ 

3 menu ውስጥ በመግባት start play የሚለውን በመንካት መወራረድ የሚፈልጉበትን የብር መጠን ይምረጡ።


1 ወደጨዋታው እድገቡ ከሚመጣሎት 100 የመጫወቻ ቁጥሮች መርጠው accept የሚለውን በመንካት የቀጥሉ

2 ጨዋታው ለመጀመር የተሰጠውን ጊዜ ሲያልቅ ቁጥሮች መውጣት ይጀምራል

3 የሚወጡት ቁጥሮች የመረጡት ካርቴላ ላይ መኖሩን እያረጋገጡ ያቅልሙ

4 ያቀለሙት አንድ መስመር ወይንም አራት ጠርዝ ላይ ሲመጣ ቢንጎ በማለት ማሸነፍ የችላሉ
 —አንድ መስመር ማለት
    አንድ ወደጎን ወይንም ወደታች ወይንም ዲያጎናል ሲዘጉ
 — አራት ጠርዝ ልይ ሲመጣሎት 

5 እነዚህ ማሸነፊያ ቁጥሮች ሳይመጣሎት bingo እሚለውን ከነኩ ከጨዋታው ይባረራሉ

ማሳሰቢያ

1 የጨዋታ ማስጀመሪያ ሰከንድ (countdown) ሲያልቅ ያሉት ተጫዋች ብዛት ከ2 በታች ከሆነ ያ ጨዋታ አይጀምርም 
2 ጨዋታ ከጀመረ በህዋላ ካርቴላ መምረጫ ቦርዱ ይፀዳል
3 እርሶ በዘጉበት ቁጥር ሌላ ተጫዋች ዘግቶ ቀድሞ bingo ካለ አሸናፊነትዋን ያጣሉ

📝ስለሆነም እንዚህን ማሳሰቢያዎች ተመልክተው እንዲጠቀሙበት ካርቴላ ቢንጎ ያሳስባል`;
    ctx.reply(text);
  })();
});

bot.action('change_username', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const chatId = String(ctx.from.id);
  pendingUsername.set(chatId, true);
  return ctx.reply('Please enter a new username');
});

bot.action('win_pattern', async (ctx) => {
  await ctx.answerCbQuery();
  if (!await isRegistered(ctx)) return ctx.reply(REGISTER_PROMPT);
  const imagesDirs = [path.join(__dirname, 'image'), path.join(__dirname, 'images')];
  let imgPath = null;
  try {
    for (const dir of imagesDirs) {
      const pjpg = path.join(dir, 'pattern.jpg');
      const ppng = path.join(dir, 'pattern.png');
      const pwebp = path.join(dir, 'pattern.webp');
      if (fs.existsSync(pjpg)) { imgPath = pjpg; break; }
      if (fs.existsSync(ppng)) { imgPath = ppng; break; }
      if (fs.existsSync(pwebp)) { imgPath = pwebp; break; }
    }
  } catch (e) {
    console.error('Error finding pattern image', e.message);
  }

  const caption = '🎯 From straight lines to funky shapes – every pattern is a chance to WIN BIG! Know the pattern, play smart, and shout BINGO when the stars align!';
  try {
    if (imgPath) {
      const source = fs.createReadStream(imgPath);
      return await ctx.replyWithPhoto({ source }, { caption });
    }
    return ctx.reply(caption);
  } catch (e) {
    console.error('Failed to send pattern image', e.message);
    return ctx.reply(caption);
  }
});

// Set username command
bot.command('setname', async (ctx) => {
  const parts = ctx.message.text.split(' ');
  const newName = parts[1];
  if (!newName) return ctx.reply('Usage: /setname <new_username>');
  const chatId = String(ctx.from.id);
  try {
    await axios.post(`${BACKEND_URL}/users`, { chatId, username: newName });
    return ctx.reply(`Username updated to ${newName}`);
  } catch (e) {
    return ctx.reply('Failed to update username.');
  }
});

// Cancel pending operations like pendingPlay
bot.command('cancel', (ctx) => {
  const chatId = String(ctx.from.id);
  if (pendingPlay.has(chatId)) {
    pendingPlay.delete(chatId);
    return ctx.reply('Play cancelled.');
  }
  return ctx.reply('Nothing to cancel.');
});

// Handle numeric replies when waiting for stake
bot.on('message', async (ctx, next) => {
  const text = (ctx.message && ctx.message.text) ? ctx.message.text.trim() : '';
  const chatId = String(ctx.from.id);
  // handle pending username change
  if (pendingUsername.has(chatId)) {
    if (text === '/cancel' || /^\u2716|^❌/i.test(text)) {
      pendingUsername.delete(chatId);
      return ctx.reply('Username change cancelled.', Markup.removeKeyboard());
    }
    const newName = text.trim();
    if (!newName) return ctx.reply('Please enter a valid username or /cancel.');
    try {
      await axios.post(`${BACKEND_URL}/users`, { chatId, username: newName });
      pendingUsername.delete(chatId);
      return ctx.reply('Username updated successfully!');
    } catch (e) {
      pendingUsername.delete(chatId);
      return ctx.reply('Failed to update username. Please try again later.');
    }
  }
  // handle pending deposit input first
  if (pendingDeposit.has(chatId)) {
    const state = pendingDeposit.get(chatId) || {};
    if (text === '/cancel' || /^\u2716|^❌/i.test(text)) {
      pendingDeposit.delete(chatId);
      return ctx.reply('Deposit cancelled.', Markup.removeKeyboard());
    }
    // if we're waiting for the user to send the amount
    if (state.awaitingAmount) {
      const amount = Number(text);
      if (!amount || amount <= 0) return ctx.reply('Please send a valid numeric amount or /cancel.');
      if (amount < 50) return ctx.reply('Only minimum deposit is 50 ETB. Please enter an amount of at least 50.');
      // store amount and ask for method
      state.amount = amount;
      state.awaitingAmount = false;
      state.awaitingMethod = true;
      pendingDeposit.set(chatId, state);
      const caption = 'Choose Deposit Method';
      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('Manual', 'deposit_method_manual'), Markup.button.callback('Chapa', 'deposit_method_chapa')]
      ]);
      return ctx.reply(caption, keyboard);
    }

    // if we're waiting for a transaction id
    if (state.awaitingTx) {
      const tx = text;
      if (!tx || !tx.trim()) return ctx.reply('Please enter a valid transaction number or /cancel.');
      // persist deposit to backend so it's saved in DB for staff validation
      const amount = state.amount || null;
      const provider = state.provider || null;
      const method = state.method || (provider ? 'manual' : 'unknown');
      try {
        const res = await axios.post(`${BACKEND_URL}/deposit`, { chatId, amount, method, provider, transaction: tx });
        pendingDeposit.delete(chatId);
        const keyboard = Markup.inlineKeyboard([[Markup.button.callback('Contact Support', 'support')]]);
        const lines = [];
        lines.push('Thanks — the support will see and validate your deposit.');
        lines.push('If there is any issue, please contact support.');
        let replyText = `${lines.join('\n\n')}\n\nAmount: ${amount}\nProvider/Method: ${provider || method}\nTransaction: ${tx}`;
        if (res && res.data && res.data.balance != null) {
          replyText += `\nNew Balance: ${Number(res.data.balance).toFixed(2)} ETB`;
        }
        return ctx.reply(replyText, keyboard);
      } catch (err) {
        console.error('Failed to persist deposit', err?.response?.data || err.message || err);
        pendingDeposit.delete(chatId);
        const keyboard = Markup.inlineKeyboard([[Markup.button.callback('Contact Support', 'support')]]);
        return ctx.reply('Failed to record deposit with backend. Please try again or contact support.', keyboard);
      }
    }
  }
  if (pendingPlay.has(chatId)) {
    if (text === '/cancel') {
      pendingPlay.delete(chatId);
      return ctx.reply('Play cancelled.');
    }
    const amount = Number(text);
    if (!amount || amount <= 0) return ctx.reply('Please send a valid numeric amount or /cancel.');
    // perform play
    try {
      const res = await axios.post(`${BACKEND_URL}/game/play`, { chatId, stake: amount });
      pendingPlay.delete(chatId);
      if (res.data.win) return ctx.reply(`You won! New balance: ${res.data.balance}`);
      return ctx.reply(`You lost. New balance: ${res.data.balance}`);
    } catch (e) {
      pendingPlay.delete(chatId);
      const msg = e?.response?.data?.error || 'Game failed.';
      return ctx.reply(msg);
    }
  }
  return next();
});

bot.launch().then(() => console.log('Bot started')).catch((err) => console.error('Bot launch error', err));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
