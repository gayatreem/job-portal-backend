const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Job title is required'],
    trim: true,
    maxlength: [100, 'Job title cannot be more than 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Job description is required'],
    maxlength: [2000, 'Job description cannot be more than 2000 characters']
  },
  company: {
    type: String,
    required: [true, 'Company name is required'],
    trim: true,
    maxlength: [100, 'Company name cannot be more than 100 characters']
  },
  location: {
    type: String,
    required: [true, 'Job location is required'],
    trim: true,
    maxlength: [100, 'Location cannot be more than 100 characters']
  },
  jobType: {
    type: String,
    enum: ['full-time', 'part-time', 'contract', 'internship', 'freelance'],
    required: [true, 'Job type is required']
  },
  salary: {
    min: {
      type: Number,
      required: [true, 'Minimum salary is required']
    },
    max: {
      type: Number,
      required: [true, 'Maximum salary is required']
    },
    currency: {
      type: String,
      default: 'USD',
      enum: ['USD', 'EUR', 'GBP', 'INR']
    }
  },
  requirements: [{
    type: String,
    trim: true,
    maxlength: [200, 'Requirement cannot be more than 200 characters']
  }],
  benefits: [{
    type: String,
    trim: true,
    maxlength: [200, 'Benefit cannot be more than 200 characters']
  }],
  skills: [{
    type: String,
    trim: true,
    maxlength: [50, 'Skill cannot be more than 50 characters']
  }],
  experience: {
    type: String,
    enum: ['entry', 'junior', 'mid', 'senior', 'lead'],
    default: 'entry'
  },
  education: {
    type: String,
    enum: ['high-school', 'bachelor', 'master', 'phd', 'any'],
    default: 'any'
  },
  postedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isRemote: {
    type: Boolean,
    default: false
  },
  applicationDeadline: {
    type: Date,
    default: function() {
      return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
    }
  },
  views: {
    type: Number,
    default: 0
  },
  applications: {
    type: Number,
    default: 0
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }]
}, {
  timestamps: true
});

// Indexes for better query performance
jobSchema.index({ title: 'text', description: 'text', company: 'text' });
jobSchema.index({ location: 1 });
jobSchema.index({ jobType: 1 });
jobSchema.index({ postedBy: 1 });
jobSchema.index({ isActive: 1 });
jobSchema.index({ createdAt: -1 });
jobSchema.index({ skills: 1 });

// Virtual for salary range
jobSchema.virtual('salaryRange').get(function() {
  return `${this.salary.currency} ${this.salary.min.toLocaleString()} - ${this.salary.max.toLocaleString()}`;
});

// Virtual for time since posted
jobSchema.virtual('timeSincePosted').get(function() {
  const now = new Date();
  const posted = this.createdAt;
  const diffInHours = Math.floor((now - posted) / (1000 * 60 * 60));
  
  if (diffInHours < 24) {
    return `${diffInHours} hours ago`;
  } else if (diffInHours < 168) { // 7 days
    return `${Math.floor(diffInHours / 24)} days ago`;
  } else {
    return `${Math.floor(diffInHours / 168)} weeks ago`;
  }
});

// Method to increment views
jobSchema.methods.incrementViews = function() {
  this.views += 1;
  return this.save();
};

// Method to increment applications count
jobSchema.methods.incrementApplications = function() {
  this.applications += 1;
  return this.save();
};

// Static method to find active jobs
jobSchema.statics.findActive = function() {
  return this.find({ 
    isActive: true, 
    applicationDeadline: { $gt: new Date() } 
  });
};

// Static method to search jobs
jobSchema.statics.searchJobs = function(query, filters = {}) {
  const searchQuery = {
    isActive: true,
    applicationDeadline: { $gt: new Date() }
  };

  // Text search
  if (query) {
    searchQuery.$text = { $search: query };
  }

  // Apply filters
  if (filters.location) {
    searchQuery.location = { $regex: filters.location, $options: 'i' };
  }
  if (filters.jobType) {
    searchQuery.jobType = filters.jobType;
  }
  if (filters.experience) {
    searchQuery.experience = filters.experience;
  }
  if (filters.isRemote !== undefined) {
    searchQuery.isRemote = filters.isRemote;
  }
  if (filters.salaryMin) {
    searchQuery['salary.min'] = { $gte: filters.salaryMin };
  }
  if (filters.salaryMax) {
    searchQuery['salary.max'] = { $lte: filters.salaryMax };
  }

  return this.find(searchQuery);
};

// Ensure virtual fields are serialized
jobSchema.set('toJSON', { virtuals: true });
jobSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Job', jobSchema); 