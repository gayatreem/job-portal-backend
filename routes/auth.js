const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
  logout,
  deleteAccount
} = require('../controllers/authController');
const { protect, authorize } = require('../middleware/auth');
const { uploadResume } = require('../middleware/upload');

// Validation middleware
const validateRegister = [
  body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').isIn(['jobseeker', 'employer']).withMessage('Role must be jobseeker or employer'),
  body('company').if(body('role').equals('employer')).notEmpty().withMessage('Company name is required for employers')
];

const validateLogin = [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required')
];

const validateProfileUpdate = [
  body('name').optional().trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  body('email').optional().isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('skills').optional().isString().withMessage('Skills must be a string'),
  body('experience').optional().isLength({ max: 1000 }).withMessage('Experience cannot exceed 1000 characters'),
  body('company').optional().isLength({ max: 100 }).withMessage('Company name cannot exceed 100 characters')
];

const validatePasswordChange = [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
];

// Routes
router.post('/register', validateRegister, register);
router.post('/login', validateLogin, login);
router.get('/me', protect, getMe);
router.put('/profile', protect, uploadResume, validateProfileUpdate, updateProfile);
router.put('/password', protect, validatePasswordChange, changePassword);
router.post('/logout', protect, logout);
router.delete('/account', protect, deleteAccount);

module.exports = router; 