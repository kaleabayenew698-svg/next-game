const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  chatId: { type: String, required: true, unique: true },
  telegramId: { type: String, unique: true, sparse: true },
  username: { type: String },
  phone: { type: String },
  balance: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', UserSchema);
