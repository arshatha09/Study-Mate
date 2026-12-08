require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const MySQLStoreFactory = require('express-mysql-session');
const { testDatabaseConnection } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const appRoutes = require('./routes/appRoutes');

const app = express();
const port = Number(process.env.PORT || 5000);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

let sessionStore;
if (process.env.NODE_ENV === 'production') {
  const MySQLStore = MySQLStoreFactory(session);
  sessionStore = new MySQLStore({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });
}

app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-development-secret',
  resave: false,
  saveUninitialized: false,
  store: sessionStore,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

app.use('/api/auth', authRoutes);
app.use('/api', appRoutes);
app.use(express.static(path.join(__dirname, 'public')));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((req, res) => res.status(404).json({ message: 'Endpoint not found.' }));

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ message: 'An unexpected server error occurred.' });
});

async function start() {
  try {
    await testDatabaseConnection();
    console.log('Database connection successful.');
  } catch (error) {
    console.warn('Database connection failed:', error.message);
    console.warn('Create the database from database/studymate.sql and configure .env.');
  }
  app.listen(port, () => console.log(`StudyMate running at http://localhost:${port}`));
}

start();
