const Application = require('../models/Application');
const Job = require('../models/Job');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Apply for a job
// @route   POST /api/applications
// @access  Private (Jobseeker)
const applyForJob = asyncHandler(async (req, res) => {
  const { jobId, coverLetter, expectedSalary, availability } = req.body;

  // Check if user is a jobseeker
  if (req.user.role !== 'jobseeker') {
    res.status(403);
    throw new Error('Only jobseekers can apply for jobs');
  }

  // Check if job exists and is active
  const job = await Job.findById(jobId);
  if (!job) {
    res.status(404);
    throw new Error('Job not found');
  }

  if (!job.isActive) {
    res.status(400);
    throw new Error('This job is no longer active');
  }

  if (job.applicationDeadline < new Date()) {
    res.status(400);
    throw new Error('Application deadline has passed');
  }

  // Check if user has already applied
  const existingApplication = await Application.findOne({
    job: jobId,
    user: req.user.id
  });

  if (existingApplication) {
    res.status(400);
    throw new Error('You have already applied for this job');
  }

  // Check if user is trying to apply for their own job
  if (job.postedBy.toString() === req.user.id) {
    res.status(400);
    throw new Error('You cannot apply for your own job posting');
  }

  // Create application
  const application = await Application.create({
    job: jobId,
    user: req.user.id,
    coverLetter,
    expectedSalary: expectedSalary ? parseInt(expectedSalary) : undefined,
    availability
  });

  // Increment job applications count
  await job.incrementApplications();

  // Populate job and user details
  await application.populate('job', 'title company location');
  await application.populate('user', 'name email skills experience');

  res.status(201).json({
    success: true,
    data: application
  });
});

// @desc    Get user's applications
// @route   GET /api/applications/my-applications
// @access  Private
const getMyApplications = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const { status } = req.query;

  const query = { user: req.user.id };
  if (status) {
    query.status = status;
  }

  const applications = await Application.find(query)
    .populate('job', 'title company location jobType salary')
    .sort({ appliedAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Application.countDocuments(query);

  res.json({
    success: true,
    data: applications,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get applications for a job (employer only)
// @route   GET /api/applications/job/:jobId
// @access  Private (Employer/Admin)
const getJobApplications = asyncHandler(async (req, res) => {
  const { jobId } = req.params;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const { status } = req.query;

  // Check if job exists and user owns it
  const job = await Job.findById(jobId);
  if (!job) {
    res.status(404);
    throw new Error('Job not found');
  }

  if (job.postedBy.toString() !== req.user.id && req.user.role !== 'admin') {
    res.status(403);
    throw new Error('Not authorized to view applications for this job');
  }

  const query = { job: jobId };
  if (status) {
    query.status = status;
  }

  const applications = await Application.find(query)
    .populate('user', 'name email skills experience resume')
    .sort({ appliedAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Application.countDocuments(query);

  res.json({
    success: true,
    data: applications,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get single application
// @route   GET /api/applications/:id
// @access  Private
const getApplication = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id)
    .populate('job', 'title company location jobType salary postedBy')
    .populate('user', 'name email skills experience resume')
    .populate('reviewedBy', 'name');

  if (!application) {
    res.status(404);
    throw new Error('Application not found');
  }

  // Check if user can view this application
  const canView = 
    application.user._id.toString() === req.user.id || // Applicant
    application.job.postedBy.toString() === req.user.id || // Job poster
    req.user.role === 'admin'; // Admin

  if (!canView) {
    res.status(403);
    throw new Error('Not authorized to view this application');
  }

  res.json({
    success: true,
    data: application
  });
});

// @desc    Update application status
// @route   PUT /api/applications/:id/status
// @access  Private (Employer/Admin)
const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { status, notes, rating, feedback } = req.body;

  const application = await Application.findById(req.params.id)
    .populate('job', 'postedBy');

  if (!application) {
    res.status(404);
    throw new Error('Application not found');
  }

  // Check if user can update this application
  if (application.job.postedBy.toString() !== req.user.id && req.user.role !== 'admin') {
    res.status(403);
    throw new Error('Not authorized to update this application');
  }

  // Update application
  application.status = status;
  application.notes = notes || application.notes;
  application.rating = rating || application.rating;
  application.feedback = feedback || application.feedback;
  application.reviewedAt = new Date();
  application.reviewedBy = req.user.id;

  const updatedApplication = await application.save();

  await updatedApplication.populate('user', 'name email');
  await updatedApplication.populate('job', 'title company');

  res.json({
    success: true,
    data: updatedApplication
  });
});

// @desc    Add message to application
// @route   POST /api/applications/:id/messages
// @access  Private
const addMessage = asyncHandler(async (req, res) => {
  const { message } = req.body;

  const application = await Application.findById(req.params.id)
    .populate('job', 'postedBy');

  if (!application) {
    res.status(404);
    throw new Error('Application not found');
  }

  // Check if user can add messages
  const canMessage = 
    application.user.toString() === req.user.id || // Applicant
    application.job.postedBy.toString() === req.user.id || // Job poster
    req.user.role === 'admin'; // Admin

  if (!canMessage) {
    res.status(403);
    throw new Error('Not authorized to add messages to this application');
  }

  // Add message
  await application.addMessage(req.user.id, message);

  // Mark messages as read for the other party
  await application.markMessagesAsRead(req.user.id);

  await application.populate('messages.sender', 'name');

  res.json({
    success: true,
    data: application.messages
  });
});

// @desc    Get application statistics
// @route   GET /api/applications/stats
// @access  Private
const getApplicationStats = asyncHandler(async (req, res) => {
  let stats;

  if (req.user.role === 'employer') {
    // Get stats for employer's jobs
    const Job = require('../models/Job');
    const employerJobs = await Job.find({ postedBy: req.user.id });
    const jobIds = employerJobs.map(job => job._id);

    stats = await Application.aggregate([
      { $match: { job: { $in: jobIds } } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
  } else {
    // Get stats for jobseeker's applications
    stats = await Application.aggregate([
      { $match: { user: req.user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
  }

  res.json({
    success: true,
    data: stats
  });
});

// @desc    Withdraw application
// @route   PUT /api/applications/:id/withdraw
// @access  Private (Applicant)
const withdrawApplication = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id);

  if (!application) {
    res.status(404);
    throw new Error('Application not found');
  }

  // Check if user is the applicant
  if (application.user.toString() !== req.user.id) {
    res.status(403);
    throw new Error('Not authorized to withdraw this application');
  }

  // Check if application can be withdrawn
  if (application.status !== 'pending' && application.status !== 'reviewing') {
    res.status(400);
    throw new Error('Application cannot be withdrawn in its current status');
  }

  application.status = 'withdrawn';
  const updatedApplication = await application.save();

  res.json({
    success: true,
    data: updatedApplication
  });
});

module.exports = {
  applyForJob,
  getMyApplications,
  getJobApplications,
  getApplication,
  updateApplicationStatus,
  addMessage,
  getApplicationStats,
  withdrawApplication
}; 