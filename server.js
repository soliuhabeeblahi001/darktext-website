const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const Database = require('better-sqlite3');

const app = express();
const db = new Database(path.join(__dirname, 'messages.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "https://fonts.googleapis.com"],
      fontSrc: ["https://fonts.gstatic.com"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:']
    }
  }
}));
app.use(express.json({ limit: '8kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const messageLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many messages. Please try again later.' }
});

const insertMessage = db.prepare(`
  INSERT INTO messages (id, content) VALUES (?, ?)
`);
const getMessages = db.prepare(`
  SELECT id, content, created_at FROM messages
  ORDER BY created_at DESC, rowid DESC
  LIMIT 50
`);

app.get('/api/messages', (req, res) => {
  const messages = getMessages.all().map((message) => ({
    id: message.id,
    content: message.content,
    createdAt: message.created_at
  }));
  res.json({ messages });
});

app.post('/api/messages', messageLimit, (req, res) => {
  const content = typeof req.body?.content === 'string'
    ? req.body.content.trim()
    : '';

  if (content.length < 2) {
    return res.status(400).json({ error: 'Please write at least 2 characters.' });
  }

  if (content.length > 500) {
    return res.status(400).json({ error: 'Messages must be 500 characters or fewer.' });
  }

  const message = {
    id: crypto.randomUUID(),
    content,
    createdAt: new Date().toISOString()
  };

  insertMessage.run(message.id, message.content);
  res.status(201).json({ message });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong.' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Anonymous messages is running at http://localhost:${port}`);
});
