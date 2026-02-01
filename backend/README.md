# Backend

Simple Express + Mongoose backend for accounts and transactions.

Environment (.env):
- `MONGO_URI` - MongoDB connection string
- `PORT` - server port (optional)

Install and run:

```bash
cd backend
npm install
npm start
```

APIs (prefix `/api`):
- `POST /users` { chatId, username }
- `GET /balance/:chatId`
- `POST /deposit` { chatId, amount }
- `POST /transfer` { fromChatId, toChatId, amount }
- `GET /transactions/:chatId`
- `POST /game/play` { chatId, stake }
