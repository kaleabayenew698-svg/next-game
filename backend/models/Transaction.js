const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema({
  from: { type: String },
  to: { type: String },
  amount: { type: Number, required: true },
  type: { type: String, enum: ['deposit','transfer','refund','game-win','game-loss','other'], default: 'other' },
  meta: { type: Object },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Transaction', TransactionSchema);
