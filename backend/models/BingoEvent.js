const mongoose = require('mongoose');

const BingoEventSchema = new mongoose.Schema({
  userId: { type: String },
  gameNumber: { type: Number },
  boardHtml: { type: String },
  boardNumber: { type: Number },
  createdAt: { type: Date, default: Date.now }
}, { collection: 'bingo_events' });

module.exports = mongoose.model('BingoEvent', BingoEventSchema);
