const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const {
  applyForJob,
  getMyApplications,
  getJobApplications,
  getApplication,
  updateApplicationStatus,
  addMessage,
  getApplicationStats,
  withdrawApplication
} = require('../controllers/applicationController');
const { protect, authorize, canManageJobApplications } = require('../middleware/auth');

// Validation middleware
const validateApplication = [
  body('jobId').isMongoId().withMessage('Invalid job ID'),
  body('coverLetter').optional().isLength({ max: 2000 }).withMessage('Cover letter cannot exceed 2000 characters'),
  body('expectedSalary').optional().isNumeric().withMessage('Expected salary must be a number'),
  body('availability').optional().isIn(['immediate', '2-weeks', '1-month', '3-months', 'negotiable']).withMessage('Invalid availability')
];

const validateStatusUpdate = [
  body('status').isIn(['pending', 'reviewing', 'shortlisted', 'accepted', 'rejected', 'withdrawn']).withMessage('Invalid status'),
  body('notes').optional().isLength({ max: 1000 }).withMessage('Notes cannot exceed 1000 characters'),
  body('rating').optional().isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('feedback').optional().isLength({ max: 500 }).withMessage('Feedback cannot exceed 500 characters')
];

const validateMessage = [
  body('message').trim().isLength({ min: 1, max: 1000 }).withMessage('Message must be between 1 and 1000 characters')
];

// All routes are protected
router.use(protect);

// Application routes
router.post('/', authorize('jobseeker'), validateApplication, applyForJob);
router.get('/my-applications', getMyApplications);
router.get('/stats', getApplicationStats);
router.get('/:id', getApplication);
router.put('/:id/withdraw', authorize('jobseeker'), withdrawApplication);

// Employer routes for managing applications
router.get('/job/:jobId', authorize('employer', 'admin'), canManageJobApplications, getJobApplications);
router.put('/:id/status', authorize('employer', 'admin'), validateStatusUpdate, updateApplicationStatus);

// Messaging routes
router.post('/:id/messages', validateMessage, addMessage);

module.exports = router; 