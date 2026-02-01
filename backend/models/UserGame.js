const mongoose = require('mongoose');

const UserGameSchema = new mongoose.Schema({
  gameNumber: { type: Number, required: true },
  userId: { type: String, required: true },
  selected: { type: Number, required: true },
  stake: { type: Number, default: 0 },
  // reference to the stack collection document (optional) to allow precise deletion on cancel
  stackEntryId: { type: String, default: null },
  status: { type: String, enum: ['placed','settled','cancelled'], default: 'placed' },
  createdAt: { type: Date, default: Date.now }
});

// Ensure a user can only have one entry per gameNumber
UserGameSchema.index({ userId: 1, gameNumber: 1 }, { unique: true });

module.exports = mongoose.model('UserGame', UserGameSchema);
