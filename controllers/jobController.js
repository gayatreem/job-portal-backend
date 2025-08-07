const Job = require('../models/Job');
const Application = require('../models/Application');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Get all jobs
// @route   GET /api/jobs
// @access  Public
const getJobs = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const { search, location, jobType, experience, isRemote, salaryMin, salaryMax } = req.query;

  // Build search query
  const searchQuery = {
    isActive: true,
    applicationDeadline: { $gt: new Date() }
  };

  // Text search
  if (search) {
    searchQuery.$text = { $search: search };
  }

  // Apply filters
  if (location) {
    searchQuery.location = { $regex: location, $options: 'i' };
  }
  if (jobType) {
    searchQuery.jobType = jobType;
  }
  if (experience) {
    searchQuery.experience = experience;
  }
  if (isRemote !== undefined) {
    searchQuery.isRemote = isRemote === 'true';
  }
  if (salaryMin) {
    searchQuery['salary.min'] = { $gte: parseInt(salaryMin) };
  }
  if (salaryMax) {
    searchQuery['salary.max'] = { $lte: parseInt(salaryMax) };
  }

  // Execute query
  const jobs = await Job.find(searchQuery)
    .populate('postedBy', 'name company')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Job.countDocuments(searchQuery);

  res.json({
    success: true,
    data: jobs,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get single job
// @route   GET /api/jobs/:id
// @access  Public
const getJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id)
    .populate('postedBy', 'name company');

  if (!job) {
    res.status(404);
    throw new Error('Job not found');
  }

  // Increment views
  await job.incrementViews();

  // Check if user has applied (if authenticated)
  let hasApplied = false;
  if (req.user) {
    const application = await Application.findOne({
      job: job._id,
      user: req.user.id
    });
    hasApplied = !!application;
  }

  res.json({
    success: true,
    data: {
      ...job.toObject(),
      hasApplied
    }
  });
});

// @desc    Create new job
// @route   POST /api/jobs
// @access  Private (Employer/Admin)
const createJob = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    company,
    location,
    jobType,
    salary,
    requirements,
    benefits,
    skills,
    experience,
    education,
    isRemote,
    applicationDeadline
  } = req.body;

  const job = await Job.create({
    title,
    description,
    company,
    location,
    jobType,
    salary,
    requirements: Array.isArray(requirements) ? requirements : requirements.split('\n').filter(r => r.trim()),
    benefits: Array.isArray(benefits) ? benefits : benefits.split('\n').filter(b => b.trim()),
    skills: Array.isArray(skills) ? skills : skills.split(',').map(s => s.trim()),
    experience,
    education,
    isRemote: isRemote === 'true',
    applicationDeadline: applicationDeadline ? new Date(applicationDeadline) : undefined,
    postedBy: req.user.id
  });

  res.status(201).json({
    success: true,
    data: job
  });
});

// @desc    Update job
// @route   PUT /api/jobs/:id
// @access  Private (Owner/Admin)
const updateJob = asyncHandler(async (req, res) => {
  const {
    title,
    description,
    company,
    location,
    jobType,
    salary,
    requirements,
    benefits,
    skills,
    experience,
    education,
    isRemote,
    applicationDeadline,
    isActive
  } = req.body;

  const job = await Job.findById(req.params.id);

  if (!job) {
    res.status(404);
    throw new Error('Job not found');
  }

  // Check ownership
  if (job.postedBy.toString() !== req.user.id && req.user.role !== 'admin') {
    res.status(403);
    throw new Error('Not authorized to update this job');
  }

  // Update fields
  job.title = title || job.title;
  job.description = description || job.description;
  job.company = company || job.company;
  job.location = location || job.location;
  job.jobType = jobType || job.jobType;
  job.salary = salary || job.salary;
  job.requirements = Array.isArray(requirements) ? requirements : requirements?.split('\n').filter(r => r.trim()) || job.requirements;
  job.benefits = Array.isArray(benefits) ? benefits : benefits?.split('\n').filter(b => b.trim()) || job.benefits;
  job.skills = Array.isArray(skills) ? skills : skills?.split(',').map(s => s.trim()) || job.skills;
  job.experience = experience || job.experience;
  job.education = education || job.education;
  job.isRemote = isRemote !== undefined ? isRemote === 'true' : job.isRemote;
  job.applicationDeadline = applicationDeadline ? new Date(applicationDeadline) : job.applicationDeadline;
  job.isActive = isActive !== undefined ? isActive : job.isActive;

  const updatedJob = await job.save();

  res.json({
    success: true,
    data: updatedJob
  });
});

// @desc    Delete job
// @route   DELETE /api/jobs/:id
// @access  Private (Owner/Admin)
const deleteJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);

  if (!job) {
    res.status(404);
    throw new Error('Job not found');
  }

  // Check ownership
  if (job.postedBy.toString() !== req.user.id && req.user.role !== 'admin') {
    res.status(403);
    throw new Error('Not authorized to delete this job');
  }

  // Delete related applications
  await Application.deleteMany({ job: job._id });

  await job.remove();

  res.json({
    success: true,
    message: 'Job deleted successfully'
  });
});

// @desc    Get jobs by employer
// @route   GET /api/jobs/employer/:employerId
// @access  Public
const getJobsByEmployer = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const jobs = await Job.find({ postedBy: req.params.employerId, isActive: true })
    .populate('postedBy', 'name company')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Job.countDocuments({ postedBy: req.params.employerId, isActive: true });

  res.json({
    success: true,
    data: jobs,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get featured jobs
// @route   GET /api/jobs/featured
// @access  Public
const getFeaturedJobs = asyncHandler(async (req, res) => {
  const limit = parseInt(req.query.limit) || 6;

  const jobs = await Job.find({
    isActive: true,
    applicationDeadline: { $gt: new Date() }
  })
    .populate('postedBy', 'name company')
    .sort({ views: -1, applications: -1, createdAt: -1 })
    .limit(limit);

  res.json({
    success: true,
    data: jobs
  });
});

// @desc    Get job statistics
// @route   GET /api/jobs/stats
// @access  Private (Owner/Admin)
const getJobStats = asyncHandler(async (req, res) => {
  const jobId = req.params.id;
  const job = await Job.findById(jobId);

  if (!job) {
    res.status(404);
    throw new Error('Job not found');
  }

  // Check ownership
  if (job.postedBy.toString() !== req.user.id && req.user.role !== 'admin') {
    res.status(403);
    throw new Error('Not authorized to view job statistics');
  }

  const applications = await Application.find({ job: jobId });
  const applicationStats = await Application.aggregate([
    { $match: { job: job._id } },
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);

  res.json({
    success: true,
    data: {
      totalViews: job.views,
      totalApplications: job.applications,
      applicationStats,
      recentApplications: applications.slice(0, 5)
    }
  });
});

module.exports = {
  getJobs,
  getJob,
  createJob,
  updateJob,
  deleteJob,
  getJobsByEmployer,
  getFeaturedJobs,
  getJobStats
}; 