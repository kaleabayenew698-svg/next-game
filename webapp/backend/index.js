const express = require('express');
const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:3000/api';
const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI;

// Optional MongoDB connection if MONGO_URI provided
if (MONGO_URI) {
  const mongoose = require('mongoose');
  mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
    .then(() => console.log('Webapp backend connected to MongoDB'))
    .catch(err => console.error('Webapp backend Mongo connection error', err.message || err));
} else {
  console.warn('MONGO_URI not provided for webapp backend — skipping Mongo connection');
}

app.post('/confirm', async (req, res) => {
  const { chatId, stake, externalId } = req.body;
  if (!chatId || !stake) return res.status(400).json({ error: 'chatId and stake required' });
  try {
    // forward to main backend's /game/confirm endpoint
    const resp = await axios.post(`${BACKEND_URL}/game/confirm`, { chatId, stake, externalId });
    return res.json(resp.data);
  } catch (err) {
    console.error('webapp backend forward error', err?.response?.data || err.message || err);
    const code = err?.response?.status || 500;
    const data = err?.response?.data || { error: 'failed to confirm stake' };
    return res.status(code).json(data);
  }
});

app.listen(PORT, () => console.log(`Webapp backend listening on ${PORT} and serving frontend`));
