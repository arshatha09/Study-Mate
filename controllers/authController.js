const bcrypt = require('bcrypt');
const { validationResult } = require('express-validator');
const { pool } = require('../config/db');

async function register(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const { name, email, password, college, department, year_of_study } = req.body;
    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (existing.length) return res.status(409).json({ message: 'An account already exists with this email.' });

    const password_hash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute(
      `INSERT INTO users (name, email, password_hash, college, department, year_of_study)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name.trim(), email.trim().toLowerCase(), password_hash, college || null, department || null, year_of_study || null]
    );
    req.session.user = { id: result.insertId, name: name.trim(), email: email.trim().toLowerCase() };
    res.status(201).json({ user: req.session.user });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Unable to create account.' });
  }
}

async function login(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    const [users] = await pool.execute(
      'SELECT id, name, email, password_hash FROM users WHERE email = ?',
      [req.body.email.trim().toLowerCase()]
    );
    if (!users.length) return res.status(401).json({ message: 'Invalid email or password.' });

    const user = users[0];
    const valid = await bcrypt.compare(req.body.password, user.password_hash);
    if (!valid) return res.status(401).json({ message: 'Invalid email or password.' });

    req.session.user = { id: user.id, name: user.name, email: user.email };
    res.json({ user: req.session.user });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Unable to log in.' });
  }
}

function logout(req, res) {
  req.session.destroy(() => res.json({ message: 'Logged out successfully.' }));
}

async function me(req, res) {
  const [rows] = await pool.execute(
    `SELECT id, name, email, college, department, year_of_study, preferred_study_hours,
            notifications_enabled, profile_photo, created_at
     FROM users WHERE id = ?`,
    [req.userId]
  );
  res.json({ user: rows[0] || null });
}

async function updateProfile(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  await pool.execute(
    `UPDATE users SET name=?, college=?, department=?, year_of_study=?,
     preferred_study_hours=?, notifications_enabled=? WHERE id=?`,
    [req.body.name, req.body.college || null, req.body.department || null,
     req.body.year_of_study || null, req.body.preferred_study_hours || 3,
     req.body.notifications_enabled !== false, req.userId]
  );
  req.session.user.name = req.body.name;
  res.json({ message: 'Profile updated.' });
}

async function changePassword(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [req.userId]);
  if (!rows.length || !(await bcrypt.compare(req.body.currentPassword, rows[0].password_hash))) {
    return res.status(400).json({ message: 'Current password is incorrect.' });
  }
  const hash = await bcrypt.hash(req.body.newPassword, 12);
  await pool.execute('UPDATE users SET password_hash=? WHERE id=?', [hash, req.userId]);
  res.json({ message: 'Password changed.' });
}

module.exports = { register, login, logout, me, updateProfile, changePassword };
