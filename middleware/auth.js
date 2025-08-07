const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Middleware to protect routes
const protect = async (req, res, next) => {
  let token;

  // Check for token in headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from token
      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user) {
        return res.status(401).json({ error: 'User not found' });
      }

      if (!req.user.isActive) {
        return res.status(401).json({ error: 'User account is deactivated' });
      }

      next();
    } catch (error) {
      console.error('Token verification error:', error);
      return res.status(401).json({ error: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    return res.status(401).json({ error: 'Not authorized, no token' });
  }
};

// Middleware to authorize specific roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authorized' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: `User role '${req.user.role}' is not authorized to access this route` 
      });
    }

    next();
  };
};

// Middleware to check if user owns the resource
const checkOwnership = (model, paramName = 'id') => {
  return async (req, res, next) => {
    try {
      const resourceId = req.params[paramName];
      const resource = await model.findById(resourceId);

      if (!resource) {
        return res.status(404).json({ error: 'Resource not found' });
      }

      // Check if user owns the resource or is admin
      if (resource.postedBy && resource.postedBy.toString() !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Not authorized to access this resource' });
      }

      // For applications, check if user is the applicant or job poster
      if (resource.user && resource.user.toString() !== req.user.id && req.user.role !== 'admin') {
        // Check if user posted the job
        const Job = require('../models/Job');
        const job = await Job.findById(resource.job);
        if (!job || job.postedBy.toString() !== req.user.id) {
          return res.status(403).json({ error: 'Not authorized to access this resource' });
        }
      }

      req.resource = resource;
      next();
    } catch (error) {
      console.error('Ownership check error:', error);
      return res.status(500).json({ error: 'Server error' });
    }
  };
};

// Middleware to check if user can apply for a job
const canApplyForJob = async (req, res, next) => {
  try {
    const jobId = req.params.id || req.body.jobId;
    const Job = require('../models/Job');
    const Application = require('../models/Application');

    // Check if job exists and is active
    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (!job.isActive) {
      return res.status(400).json({ error: 'This job is no longer active' });
    }

    if (job.applicationDeadline < new Date()) {
      return res.status(400).json({ error: 'Application deadline has passed' });
    }

    // Check if user has already applied
    const existingApplication = await Application.findOne({
      job: jobId,
      user: req.user.id
    });

    if (existingApplication) {
      return res.status(400).json({ error: 'You have already applied for this job' });
    }

    // Check if user is trying to apply for their own job
    if (job.postedBy.toString() === req.user.id) {
      return res.status(400).json({ error: 'You cannot apply for your own job posting' });
    }

    req.job = job;
    next();
  } catch (error) {
    console.error('Job application check error:', error);
    return res.status(500).json({ error: 'Server error' });
  }
};

// Middleware to check if user can manage applications for a job
const canManageJobApplications = async (req, res, next) => {
  try {
    const jobId = req.params.jobId || req.params.id;
    const Job = require('../models/Job');

    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    // Check if user posted the job or is admin
    if (job.postedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to manage applications for this job' });
    }

    req.job = job;
    next();
  } catch (error) {
    console.error('Job applications management check error:', error);
    return res.status(500).json({ error: 'Server error' });
  }
};

module.exports = {
  protect,
  authorize,
  checkOwnership,
  canApplyForJob,
  canManageJobApplications
}; 