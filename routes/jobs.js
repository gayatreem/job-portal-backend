const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const {
  getJobs,
  getJob,
  createJob,
  updateJob,
  deleteJob,
  getJobsByEmployer,
  getFeaturedJobs,
  getJobStats
} = require('../controllers/jobController');
const { protect, authorize, checkOwnership } = require('../middleware/auth');
const Job = require('../models/Job');

// Validation middleware
const validateJob = [
  body('title').trim().isLength({ min: 5, max: 100 }).withMessage('Job title must be between 5 and 100 characters'),
  body('description').isLength({ min: 20, max: 2000 }).withMessage('Job description must be between 20 and 2000 characters'),
  body('company').trim().isLength({ min: 2, max: 100 }).withMessage('Company name must be between 2 and 100 characters'),
  body('location').trim().isLength({ min: 2, max: 100 }).withMessage('Location must be between 2 and 100 characters'),
  body('jobType').isIn(['full-time', 'part-time', 'contract', 'internship', 'freelance']).withMessage('Invalid job type'),
  body('salary.min').isNumeric().withMessage('Minimum salary must be a number'),
  body('salary.max').isNumeric().withMessage('Maximum salary must be a number'),
  body('salary.currency').optional().isIn(['USD', 'EUR', 'GBP', 'INR']).withMessage('Invalid currency'),
  body('requirements').optional().isString().withMessage('Requirements must be a string'),
  body('benefits').optional().isString().withMessage('Benefits must be a string'),
  body('skills').optional().isString().withMessage('Skills must be a string'),
  body('experience').optional().isIn(['entry', 'junior', 'mid', 'senior', 'lead']).withMessage('Invalid experience level'),
  body('education').optional().isIn(['high-school', 'bachelor', 'master', 'phd', 'any']).withMessage('Invalid education level'),
  body('isRemote').optional().isBoolean().withMessage('isRemote must be a boolean'),
  body('applicationDeadline').optional().isISO8601().withMessage('Invalid date format')
];

// Public routes
router.get('/', getJobs);
router.get('/featured', getFeaturedJobs);
router.get('/employer/:employerId', getJobsByEmployer);
router.get('/:id', getJob);

// Protected routes
router.use(protect);

// Employer/Admin only routes
router.post('/', authorize('employer', 'admin'), validateJob, createJob);
router.put('/:id', authorize('employer', 'admin'), checkOwnership(Job), validateJob, updateJob);
router.delete('/:id', authorize('employer', 'admin'), checkOwnership(Job), deleteJob);
router.get('/:id/stats', authorize('employer', 'admin'), checkOwnership(Job), getJobStats);

module.exports = router; 