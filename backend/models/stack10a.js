const mongoose = require('mongoose');

const Stack10ASchema = new mongoose.Schema({
  id: { type: String },
  game: { type: Number, required: true },
  stack: { type: String },
  selected: { type: Number },
  total: { type: Number, default: 0 },
  derash: { type: Number, default: 0 },
  date: { type: Date, default: Date.now }
}, { collection: 'stack10a' });

module.exports = mongoose.model('Stack10a', Stack10ASchema);
