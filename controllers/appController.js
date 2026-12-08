const { validationResult } = require('express-validator');
const { pool } = require('../config/db');

function validationErrors(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ errors: errors.array() });
    return true;
  }
  return false;
}

async function subjects(req, res) {
  const [rows] = await pool.execute('SELECT * FROM subjects WHERE user_id=? ORDER BY name', [req.userId]);
  res.json({ subjects: rows });
}

async function createSubject(req, res) {
  if (validationErrors(req, res)) return;
  const [result] = await pool.execute(
    'INSERT INTO subjects (user_id, name, color) VALUES (?, ?, ?)',
    [req.userId, req.body.name.trim(), req.body.color || '#6c63ff']
  );
  res.status(201).json({ id: result.insertId });
}

async function updateSubject(req, res) {
  if (validationErrors(req, res)) return;
  await pool.execute('UPDATE subjects SET name=?, color=? WHERE id=? AND user_id=?',
    [req.body.name.trim(), req.body.color || '#6c63ff', req.params.id, req.userId]);
  res.json({ message: 'Subject updated.' });
}

async function deleteSubject(req, res) {
  await pool.execute('DELETE FROM subjects WHERE id=? AND user_id=?', [req.params.id, req.userId]);
  res.json({ message: 'Subject deleted.' });
}

async function listStudy(req, res) {
  const [rows] = await pool.execute(
    `SELECT ss.*, s.name AS subject_name FROM study_sessions ss
     LEFT JOIN subjects s ON s.id=ss.subject_id
     WHERE ss.user_id=? ORDER BY ss.session_date, ss.start_time`,
    [req.userId]
  );
  res.json({ sessions: rows });
}

async function saveStudy(req, res) {
  if (validationErrors(req, res)) return;
  const b = req.body;
  if (b.start_time >= b.end_time) return res.status(400).json({ message: 'End time must be after start time.' });
  const [overlap] = await pool.execute(
    `SELECT id FROM study_sessions WHERE user_id=? AND session_date=? AND id<>COALESCE(?,0)
     AND start_time < ? AND end_time > ? LIMIT 1`,
    [req.userId, b.session_date, b.id || 0, b.end_time, b.start_time]
  );
  if (overlap.length) return res.status(409).json({ message: 'This study session overlaps another session.' });

  if (b.id) {
    await pool.execute(
      `UPDATE study_sessions SET subject_id=?, topic=?, description=?, session_date=?,
       start_time=?, end_time=?, priority=?, completed=? WHERE id=? AND user_id=?`,
      [b.subject_id || null, b.topic, b.description || null, b.session_date, b.start_time,
       b.end_time, b.priority || 'medium', b.completed ? 1 : 0, b.id, req.userId]
    );
  } else {
    const [result] = await pool.execute(
      `INSERT INTO study_sessions (user_id,subject_id,topic,description,session_date,start_time,end_time,priority)
       VALUES (?,?,?,?,?,?,?,?)`,
      [req.userId, b.subject_id || null, b.topic, b.description || null, b.session_date,
       b.start_time, b.end_time, b.priority || 'medium']
    );
    b.id = result.insertId;
  }
  res.json({ id: b.id, message: 'Study session saved.' });
}

async function deleteStudy(req, res) {
  await pool.execute('DELETE FROM study_sessions WHERE id=? AND user_id=?', [req.params.id, req.userId]);
  res.json({ message: 'Study session deleted.' });
}

async function listTasks(req, res) {
  const { subject_id, priority, status } = req.query;
  let sql = `SELECT t.*, s.name AS subject_name FROM tasks t
             LEFT JOIN subjects s ON s.id=t.subject_id WHERE t.user_id=?`;
  const params = [req.userId];
  if (subject_id) { sql += ' AND t.subject_id=?'; params.push(subject_id); }
  if (priority) { sql += ' AND t.priority=?'; params.push(priority); }
  if (status === 'completed') sql += ' AND t.completed=TRUE';
  if (status === 'pending') sql += ' AND t.completed=FALSE';
  sql += ' ORDER BY t.completed, t.due_date, t.due_time';
  const [rows] = await pool.execute(sql, params);
  res.json({ tasks: rows });
}

async function saveTask(req, res) {
  if (validationErrors(req, res)) return;
  const b = req.body;
  if (b.id) {
    await pool.execute(
      `UPDATE tasks SET subject_id=?,title=?,description=?,task_type=?,priority=?,due_date=?,due_time=?,completed=? 
       WHERE id=? AND user_id=?`,
      [b.subject_id || null, b.title, b.description || null, b.task_type || 'task',
       b.priority || 'medium', b.due_date || null, b.due_time || null, b.completed ? 1 : 0, b.id, req.userId]
    );
  } else {
    const [result] = await pool.execute(
      `INSERT INTO tasks (user_id,subject_id,title,description,task_type,priority,due_date,due_time)
       VALUES (?,?,?,?,?,?,?,?)`,
      [req.userId, b.subject_id || null, b.title, b.description || null, b.task_type || 'task',
       b.priority || 'medium', b.due_date || null, b.due_time || null]
    );
    b.id = result.insertId;
  }
  res.json({ id: b.id, message: 'Task saved.' });
}

async function deleteTask(req, res) {
  await pool.execute('DELETE FROM tasks WHERE id=? AND user_id=?', [req.params.id, req.userId]);
  res.json({ message: 'Task deleted.' });
}

async function crud(req, res, table, allowedFields) {
  const id = req.params.id;
  if (req.method === 'GET') {
    const [rows] = await pool.execute(`SELECT * FROM ${table} WHERE user_id=? ORDER BY id DESC`, [req.userId]);
    return res.json({ [table]: rows });
  }
  if (req.method === 'DELETE') {
    await pool.execute(`DELETE FROM ${table} WHERE id=? AND user_id=?`, [id, req.userId]);
    return res.json({ message: 'Record deleted.' });
  }
  const fields = allowedFields.filter((field) => Object.prototype.hasOwnProperty.call(req.body, field));
  const sets = fields.map((field) => `${field}=?`).join(', ');
  const values = fields.map((field) => req.body[field] ?? null);
  if (req.method === 'PUT' && id) {
    await pool.execute(`UPDATE ${table} SET ${sets} WHERE id=? AND user_id=?`, [...values, id, req.userId]);
    return res.json({ message: 'Record updated.' });
  }
  if (req.method === 'POST') {
    const insertFields = ['user_id', ...fields];
    const placeholders = insertFields.map(() => '?').join(',');
    const [result] = await pool.execute(
      `INSERT INTO ${table} (${insertFields.join(',')}) VALUES (${placeholders})`,
      [req.userId, ...values]
    );
    return res.status(201).json({ id: result.insertId, message: 'Record created.' });
  }
  res.status(405).json({ message: 'Method not allowed.' });
}

const reminders = (req, res) => crud(req, res, 'reminders',
  ['title','reminder_type','reminder_at','notes','delivered']);
const examinations = (req, res) => crud(req, res, 'examinations',
  ['subject_id','name','exam_date','syllabus','important_topics','preparation_status','preparation_percent','completed']);
const revisions = (req, res) => crud(req, res, 'revision_records',
  ['subject_id','topic','revision_date','interval_days','confidence','completed']);
const goals = (req, res) => crud(req, res, 'daily_goals',
  ['title','goal_date','target_value','current_value','unit','completed']);

async function marks(req, res) {
  if (req.method === 'GET') {
    const [rows] = await pool.execute(
      `SELECT am.*, s.name AS subject_name FROM academic_marks am
       JOIN subjects s ON s.id=am.subject_id WHERE am.user_id=? ORDER BY am.record_date DESC`,
      [req.userId]
    );
    return res.json({ marks: rows });
  }
  if (req.method === 'DELETE') {
    await pool.execute('DELETE FROM academic_marks WHERE id=? AND user_id=?', [req.params.id, req.userId]);
    return res.json({ message: 'Mark deleted.' });
  }
  if (validationErrors(req, res)) return;
  const b = req.body;
  const total = Number(b.internal_marks || 0) + Number(b.assignment_marks || 0) +
    Number(b.test_marks || 0) + Number(b.examination_marks || 0);
  if (req.method === 'PUT') {
    await pool.execute(
      `UPDATE academic_marks SET subject_id=?,internal_marks=?,assignment_marks=?,test_marks=?,
       examination_marks=?,total_marks=?,target_marks=?,target_grade=?,record_date=? WHERE id=? AND user_id=?`,
      [b.subject_id,b.internal_marks||0,b.assignment_marks||0,b.test_marks||0,b.examination_marks||0,
       total,b.target_marks||100,b.target_grade||null,b.record_date||new Date().toISOString().slice(0,10),
       req.params.id,req.userId]
    );
  } else {
    const [result] = await pool.execute(
      `INSERT INTO academic_marks (user_id,subject_id,internal_marks,assignment_marks,test_marks,
       examination_marks,total_marks,target_marks,target_grade,record_date)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [req.userId,b.subject_id,b.internal_marks||0,b.assignment_marks||0,b.test_marks||0,
       b.examination_marks||0,total,b.target_marks||100,b.target_grade||null,
       b.record_date||new Date().toISOString().slice(0,10)]
    );
    req.params.id = result.insertId;
  }
  res.json({ id: req.params.id, total_marks: total });
}

async function brain(req, res) {
  if (req.method === 'GET') {
    const [exercises] = await pool.execute('SELECT * FROM brain_exercises ORDER BY category,name');
    const [attempts] = await pool.execute(
      `SELECT ea.*, be.name AS exercise_name, be.category FROM exercise_attempts ea
       JOIN brain_exercises be ON be.id=ea.exercise_id WHERE ea.user_id=? ORDER BY ea.attempted_at DESC LIMIT 100`,
      [req.userId]
    );
    return res.json({ exercises, attempts });
  }
  if (validationErrors(req, res)) return;
  const b = req.body;
  const [result] = await pool.execute(
    `INSERT INTO exercise_attempts (user_id,exercise_id,difficulty,score,correct_answers,total_questions,duration_seconds)
     VALUES (?,?,?,?,?,?,?)`,
    [req.userId,b.exercise_id,b.difficulty||'easy',b.score||0,b.correct_answers||0,b.total_questions||0,b.duration_seconds||0]
  );
  res.status(201).json({ id: result.insertId });
}

async function dashboard(req, res) {
  const userId = req.userId;
  const [[summary]] = await pool.execute(
    `SELECT
      (SELECT COALESCE(SUM(TIME_TO_SEC(TIMEDIFF(end_time,start_time))/3600,0) FROM study_sessions WHERE user_id=? AND completed=TRUE) AS study_hours,
      (SELECT COUNT(*) FROM tasks WHERE user_id=? AND completed=TRUE) AS completed_tasks,
      (SELECT COUNT(*) FROM tasks WHERE user_id=? AND completed=FALSE) AS pending_tasks,
      (SELECT COUNT(*) FROM examinations WHERE user_id=? AND completed=FALSE AND exam_date>=NOW()) AS upcoming_exams,
      (SELECT COALESCE(AVG(total_marks),0) FROM academic_marks WHERE user_id=? ) AS average_marks`,
    [userId,userId,userId,userId,userId]
  );
  const [weeklyStudy] = await pool.execute(
    `SELECT DATE(session_date) AS date, ROUND(SUM(TIME_TO_SEC(TIMEDIFF(end_time,start_time))/3600),2) AS hours
     FROM study_sessions WHERE user_id=? AND session_date>=DATE_SUB(CURDATE(),INTERVAL 6 DAY)
     GROUP BY session_date ORDER BY session_date`,
    [userId]
  );
  const [subjectMarks] = await pool.execute(
    `SELECT s.name, ROUND(AVG(am.total_marks),2) AS marks
     FROM academic_marks am JOIN subjects s ON s.id=am.subject_id WHERE am.user_id=? GROUP BY s.id,s.name`,
    [userId]
  );
  const [todayTasks] = await pool.execute(
    `SELECT * FROM tasks WHERE user_id=? AND due_date=CURDATE() ORDER BY due_time`,
    [userId]
  );
  res.json({ summary, weeklyStudy, subjectMarks, todayTasks });
}

async function analytics(req, res) {
  const { from, to } = req.query;
  const start = from || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const end = to || new Date().toISOString().slice(0, 10);
  const [study] = await pool.execute(
    `SELECT session_date AS date, ROUND(SUM(TIME_TO_SEC(TIMEDIFF(end_time,start_time))/3600),2) AS hours
     FROM study_sessions WHERE user_id=? AND session_date BETWEEN ? AND ? GROUP BY session_date ORDER BY session_date`,
    [req.userId,start,end]
  );
  const [subjects] = await pool.execute(
    `SELECT s.name, ROUND(SUM(TIME_TO_SEC(TIMEDIFF(ss.end_time,ss.start_time))/3600),2) AS hours
     FROM study_sessions ss JOIN subjects s ON s.id=ss.subject_id
     WHERE ss.user_id=? AND ss.session_date BETWEEN ? AND ? GROUP BY s.id,s.name`,
    [req.userId,start,end]
  );
  const [tasks] = await pool.execute(
    `SELECT SUM(completed) AS completed, SUM(NOT completed) AS pending
     FROM tasks WHERE user_id=?`,
    [req.userId]
  );
  res.json({ study, subjects, tasks: tasks[0] || { completed:0,pending:0 } });
}

function recommendations(req, res) {
  pool.execute(
    `SELECT s.name, ROUND(AVG(am.total_marks),2) AS percentage
     FROM academic_marks am JOIN subjects s ON s.id=am.subject_id
     WHERE am.user_id=? GROUP BY s.id,s.name ORDER BY percentage`,
    [req.userId]
  ).then(([marks]) => {
    const suggestions = marks.map((m) => {
      if (m.percentage < 50) return `${m.name}: Add daily basic-concept revision and practice five foundational problems.`;
      if (m.percentage < 70) return `${m.name}: Solve previous-year questions and hold weekly mock tests.`;
      return `${m.name}: Maintain your strong performance with advanced practice and regular spaced revision.`;
    });
    if (!suggestions.length) suggestions.push('Add academic marks to receive a personalized improvement plan.');
    res.json({ suggestions });
  }).catch(() => res.status(500).json({ message: 'Unable to generate recommendations.' }));
}

module.exports = {
  subjects, createSubject, updateSubject, deleteSubject,
  listStudy, saveStudy, deleteStudy, listTasks, saveTask, deleteTask,
  reminders, examinations, revisions, goals, marks, brain, dashboard, analytics, recommendations
};
