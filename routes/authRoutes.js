const express = require('express');
const { body } = require('express-validator');
const auth = require('../controllers/authController');
const requireAuth = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', [
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).matches(/[A-Za-z]/).matches(/\d/)
], auth.register);

router.post('/login', [
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isLength({ min: 1 })
], auth.login);

router.post('/logout', requireAuth, auth.logout);
router.get('/me', requireAuth, auth.me);
router.put('/profile', requireAuth, [
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('preferred_study_hours').optional().isFloat({ min: 0, max: 24 })
], auth.updateProfile);
router.put('/password', requireAuth, [
  body('currentPassword').isLength({ min: 1 }),
  body('newPassword').isLength({ min: 8 }).matches(/[A-Za-z]/).matches(/\d/)
], auth.changePassword);

module.exports = router;
