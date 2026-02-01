# Bot

Telegraf-based Telegram bot that calls the backend API.

Environment (.env):
- `BOT_TOKEN` - Telegram bot token
- `BACKEND_URL` - backend API base URL (default `http://localhost:3000/api`)
- `CONTACT` - contact info shown by /contact

Install and run:

```bash
cd bot
npm install
npm start
```

Commands implemented: `start, play, transfer, balance, deposit, transaction, game, instruction, contact`
