const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const api = require('./routes/api');
app.use('/api', api);

const PORT = process.env.PORT || 3000;
// Allow a development default when MONGO_URI is not provided to simplify local testing.
let MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.warn('MONGO_URI not set in .env — falling back to mongodb://127.0.0.1:27017/nextgames for local dev');
  MONGO_URI = 'mongodb://127.0.0.1:27017/nextgames';
}

mongoose
  .connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => {
    console.log('Connected to MongoDB');
    // Ensure required stack collections exist
    const requiredCollections = [
      'stack10a','stack10b',
      'stack20a','stack20b',
      'stack30a','stack30b',
      'stack50a','stack50b',
      'stack100a','stack100b',
      'stack200a','stack200b'
    ];
    const db = mongoose.connection.db;
    db.listCollections().toArray().then(existing => {
      const names = existing.map(c => c.name);
      const creations = requiredCollections.map(name => {
        if (!names.includes(name)) {
          console.log(`Creating missing collection: ${name}`);
          return db.createCollection(name).catch(err => console.error('createCollection error', name, err.message || err));
        }
        return Promise.resolve();
      });
      return Promise.all(creations);
    }).then(() => {
      app.listen(PORT, () => console.log(`Backend listening on ${PORT}`));
    }).catch(err => {
      console.error('Error ensuring collections', err.message || err);
      app.listen(PORT, () => console.log(`Backend listening on ${PORT}`));
    });
  })
  .catch((err) => {
    console.error('Mongo connection error', err);
    process.exit(1);
  });
