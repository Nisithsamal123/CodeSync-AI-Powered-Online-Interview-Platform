const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Interview title is required'],
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  interviewer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Interviewer is required']
  },
  candidate: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Candidate is required']
  },
  scheduledAt: {
    type: Date,
    required: [true, 'Interview schedule is required']
  },
  duration: {
    type: Number, // in minutes
    default: 60,
    min: 15,
    max: 480 // 8 hours max
  },
  status: {
    type: String,
    enum: ['scheduled', 'in-progress', 'completed', 'cancelled', 'no-show'],
    default: 'scheduled'
  },
  type: {
    type: String,
    enum: ['technical', 'behavioral', 'coding', 'system-design', 'general'],
    default: 'general'
  },
  meetingLink: {
    type: String
  },
  roomId: {
    type: String,
    unique: true
  },
  questions: [{
    question: {
      type: String,
      required: true
    },
    type: {
      type: String,
      enum: ['coding', 'behavioral', 'technical', 'system-design'],
      default: 'technical'
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium'
    },
    timeLimit: {
      type: Number, // in minutes
      default: 30
    }
  }],
  codingChallenges: [{
    title: {
      type: String,
      required: true
    },
    description: {
      type: String,
      required: true
    },
    starterCode: {
      type: String,
      default: ''
    },
    language: {
      type: String,
      enum: ['javascript', 'python', 'java', 'cpp', 'csharp', 'php', 'ruby', 'go', 'rust', 'swift'],
      default: 'javascript'
    },
    testCases: [{
      input: String,
      expectedOutput: String,
      isHidden: {
        type: Boolean,
        default: false
      }
    }],
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium'
    }
  }],
  notes: {
    interviewer: {
      type: String
    },
    candidate: {
      type: String
    }
  },
  feedback: {
    technicalSkills: {
      type: Number,
      min: 1,
      max: 5
    },
    communicationSkills: {
      type: Number,
      min: 1,
      max: 5
    },
    problemSolving: {
      type: Number,
      min: 1,
      max: 5
    },
    overallRating: {
      type: Number,
      min: 1,
      max: 5
    },
    comments: {
      type: String
    },
    recommendation: {
      type: String,
      enum: ['strong-hire', 'hire', 'weak-hire', 'no-hire', 'strong-no-hire']
    }
  },
  recordings: [{
    url: String,
    type: {
      type: String,
      enum: ['video', 'audio', 'screen-share']
    },
    duration: Number,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  chatHistory: [{
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    message: {
      type: String,
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  }],
  startedAt: Date,
  endedAt: Date,
  timezone: {
    type: String,
    default: 'UTC'
  },
  reminderSent: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Generate room ID before saving
interviewSchema.pre('save', function(next) {
  if (!this.roomId) {
    this.roomId = `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  next();
});

// Index for efficient queries
interviewSchema.index({ interviewer: 1, scheduledAt: 1 });
interviewSchema.index({ candidate: 1, scheduledAt: 1 });
interviewSchema.index({ status: 1, scheduledAt: 1 });
interviewSchema.index({ roomId: 1 });

module.exports = mongoose.model('Interview', interviewSchema);
