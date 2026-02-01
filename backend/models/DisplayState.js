const mongoose = require('mongoose');

const DisplayStateSchema = new mongoose.Schema({
  key: { type: String, default: 'main' },
  drawn: { type: [Number], default: [] },
  // pending selection published by a web client for display clients to render
  pending: {
    number: { type: Number },
    userId: { type: String },
    username: { type: String },
    first_name: { type: String },
    last_name: { type: String },
    gameNumber: { type: Number },
    stackTable: { type: String },
    createdAt: { type: Date }
  },
  updatedAt: { type: Date, default: Date.now }
}, { collection: 'display_state' });

module.exports = mongoose.model('DisplayState', DisplayStateSchema);
