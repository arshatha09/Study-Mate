const express = require('express');
const { body, param } = require('express-validator');
const requireAuth = require('../middleware/authMiddleware');
const c = require('../controllers/appController');

const router = express.Router();
router.use(requireAuth);

router.get('/dashboard', c.dashboard);
router.get('/analytics', c.analytics);
router.get('/recommendations', c.recommendations);

router.get('/subjects', c.subjects);
router.post('/subjects', [body('name').trim().isLength({ min: 1, max: 100 })], c.createSubject);
router.put('/subjects/:id', [param('id').isInt({ min: 1 }), body('name').trim().isLength({ min: 1, max: 100 })], c.updateSubject);
router.delete('/subjects/:id', [param('id').isInt({ min: 1 })], c.deleteSubject);

router.get('/study', c.listStudy);
router.post('/study', [
  body('topic').trim().isLength({ min: 1, max: 200 }),
  body('session_date').isISO8601(),
  body('start_time').matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('end_time').matches(/^([01]\d|2[0-3]):[0-5]\d$/)
], c.saveStudy);
router.put('/study/:id', [
  param('id').isInt({ min: 1 }),
  body('topic').trim().isLength({ min: 1, max: 200 }),
  body('session_date').isISO8601()
], c.saveStudy);
router.delete('/study/:id', [param('id').isInt({ min: 1 })], c.deleteStudy);

router.get('/tasks', c.listTasks);
router.post('/tasks', [body('title').trim().isLength({ min: 1, max: 200 })], c.saveTask);
router.put('/tasks/:id', [param('id').isInt({ min: 1 }), body('title').trim().isLength({ min: 1, max: 200 })], c.saveTask);
router.delete('/tasks/:id', [param('id').isInt({ min: 1 })], c.deleteTask);

router.all('/reminders', c.reminders);
router.all('/reminders/:id', c.reminders);
router.all('/examinations', c.examinations);
router.all('/examinations/:id', c.examinations);
router.all('/revisions', c.revisions);
router.all('/revisions/:id', c.revisions);
router.all('/goals', c.goals);
router.all('/goals/:id', c.goals);

router.get('/marks', c.marks);
router.post('/marks', [body('subject_id').isInt({ min: 1 })], c.marks);
router.put('/marks/:id', [param('id').isInt({ min: 1 }), body('subject_id').isInt({ min: 1 })], c.marks);
router.delete('/marks/:id', [param('id').isInt({ min: 1 })], c.marks);

router.all('/brain', c.brain);

module.exports = router;
