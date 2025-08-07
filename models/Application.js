const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema({
  job: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'reviewing', 'shortlisted', 'accepted', 'rejected', 'withdrawn'],
    default: 'pending'
  },
  coverLetter: {
    type: String,
    maxlength: [2000, 'Cover letter cannot be more than 2000 characters']
  },
  resume: {
    filename: String,
    path: String,
    uploadedAt: Date
  },
  // Additional application details
  expectedSalary: {
    type: Number,
    min: [0, 'Expected salary cannot be negative']
  },
  availability: {
    type: String,
    enum: ['immediate', '2-weeks', '1-month', '3-months', 'negotiable'],
    default: 'negotiable'
  },
  // Application tracking
  appliedAt: {
    type: Date,
    default: Date.now
  },
  reviewedAt: {
    type: Date
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // Communication history
  messages: [{
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    message: {
      type: String,
      required: true,
      maxlength: [1000, 'Message cannot be more than 1000 characters']
    },
    sentAt: {
      type: Date,
      default: Date.now
    },
    isRead: {
      type: Boolean,
      default: false
    }
  }],
  // Interview details
  interview: {
    scheduled: {
      type: Boolean,
      default: false
    },
    date: Date,
    time: String,
    location: String,
    type: {
      type: String,
      enum: ['phone', 'video', 'in-person'],
      default: 'video'
    },
    notes: String
  },
  // Application notes (for employers)
  notes: {
    type: String,
    maxlength: [1000, 'Notes cannot be more than 1000 characters']
  },
  // Rating and feedback
  rating: {
    type: Number,
    min: [1, 'Rating must be at least 1'],
    max: [5, 'Rating cannot exceed 5']
  },
  feedback: {
    type: String,
    maxlength: [500, 'Feedback cannot be more than 500 characters']
  }
}, {
  timestamps: true
});

// Indexes for better query performance
applicationSchema.index({ job: 1, user: 1 }, { unique: true }); // Prevent duplicate applications
applicationSchema.index({ user: 1 });
applicationSchema.index({ job: 1 });
applicationSchema.index({ status: 1 });
applicationSchema.index({ appliedAt: -1 });
applicationSchema.index({ reviewedAt: -1 });

// Pre-save middleware to prevent duplicate applications
applicationSchema.pre('save', async function(next) {
  if (this.isNew) {
    const existingApplication = await this.constructor.findOne({
      job: this.job,
      user: this.user
    });
    
    if (existingApplication) {
      const error = new Error('You have already applied for this job');
      error.statusCode = 400;
      return next(error);
    }
  }
  next();
});

// Post-save middleware to increment job applications count
applicationSchema.post('save', async function() {
  if (this.isNew) {
    const Job = mongoose.model('Job');
    await Job.findByIdAndUpdate(this.job, { $inc: { applications: 1 } });
  }
});

// Method to update status
applicationSchema.methods.updateStatus = function(newStatus, reviewedBy = null) {
  this.status = newStatus;
  this.reviewedAt = new Date();
  if (reviewedBy) {
    this.reviewedBy = reviewedBy;
  }
  return this.save();
};

// Method to add message
applicationSchema.methods.addMessage = function(senderId, message) {
  this.messages.push({
    sender: senderId,
    message: message
  });
  return this.save();
};

// Method to mark messages as read
applicationSchema.methods.markMessagesAsRead = function(userId) {
  this.messages.forEach(message => {
    if (message.sender.toString() !== userId.toString()) {
      message.isRead = true;
    }
  });
  return this.save();
};

// Virtual for unread messages count
applicationSchema.virtual('unreadMessagesCount').get(function() {
  return this.messages.filter(message => !message.isRead).length;
});

// Static method to find applications by user
applicationSchema.statics.findByUser = function(userId, status = null) {
  const query = { user: userId };
  if (status) {
    query.status = status;
  }
  return this.find(query).populate('job', 'title company location jobType salary');
};

// Static method to find applications for a job
applicationSchema.statics.findByJob = function(jobId, status = null) {
  const query = { job: jobId };
  if (status) {
    query.status = status;
  }
  return this.find(query).populate('user', 'name email skills experience');
};

// Static method to get application statistics
applicationSchema.statics.getStats = function(userId, role) {
  const matchStage = role === 'employer' 
    ? { 'job.postedBy': userId }
    : { user: userId };

  return this.aggregate([
    {
      $lookup: {
        from: 'jobs',
        localField: 'job',
        foreignField: '_id',
        as: 'job'
      }
    },
    { $unwind: '$job' },
    { $match: matchStage },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);
};

// Ensure virtual fields are serialized
applicationSchema.set('toJSON', { virtuals: true });
applicationSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Application', applicationSchema); 