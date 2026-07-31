const express = require('express');
const { body, validationResult } = require('express-validator');
const Interview = require('../models/Interview');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

// @route   POST /api/interviews
// @desc    Schedule a new interview
// @access  Private (Interviewers only)
router.post('/', auth, authorize('interviewer', 'admin'), [
  body('title').trim().isLength({ min: 3 }).withMessage('Title must be at least 3 characters long'),
  body('candidateId').isMongoId().withMessage('Valid candidate ID is required'),
  body('scheduledAt').isISO8601().withMessage('Valid scheduled date is required'),
  body('duration').optional().isInt({ min: 15, max: 480 }).withMessage('Duration must be between 15 and 480 minutes'),
  body('type').optional().isIn(['technical', 'behavioral', 'coding', 'system-design', 'general']).withMessage('Invalid interview type'),
  body('description').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { title, candidateId, scheduledAt, duration, type, description, questions, codingChallenges } = req.body;

    // Check if candidate exists
    const candidate = await User.findById(candidateId);
    if (!candidate) {
      return res.status(404).json({ message: 'Candidate not found' });
    }

    // Check if candidate is actually a candidate
    if (candidate.role !== 'candidate') {
      return res.status(400).json({ message: 'Selected user is not a candidate' });
    }

    // Check for scheduling conflicts
    const conflictingInterview = await Interview.findOne({
      $or: [
        { interviewer: req.user.userId, scheduledAt: { $gte: new Date(scheduledAt), $lt: new Date(new Date(scheduledAt).getTime() + (duration || 60) * 60000) } },
        { candidate: candidateId, scheduledAt: { $gte: new Date(scheduledAt), $lt: new Date(new Date(scheduledAt).getTime() + (duration || 60) * 60000) } }
      ],
      status: { $in: ['scheduled', 'in-progress'] }
    });

    if (conflictingInterview) {
      return res.status(400).json({ message: 'Scheduling conflict detected' });
    }

    // Create interview
    const interview = new Interview({
      title,
      interviewer: req.user.userId,
      candidate: candidateId,
      scheduledAt: new Date(scheduledAt),
      duration: duration || 60,
      type: type || 'general',
      description,
      questions: questions || [],
      codingChallenges: codingChallenges || []
    });

    await interview.save();

    // Populate user details
    await interview.populate('interviewer', 'name email');
    await interview.populate('candidate', 'name email');

    res.status(201).json({
      message: 'Interview scheduled successfully',
      interview
    });

  } catch (error) {
    console.error('Schedule interview error:', error);
    res.status(500).json({ message: 'Server error during interview scheduling' });
  }
});

// @route   GET /api/interviews
// @desc    Get all interviews for the user
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    let query = {
      $or: [
        { interviewer: req.user.userId },
        { candidate: req.user.userId }
      ]
    };

    if (status) {
      query.status = status;
    }

    const interviews = await Interview.find(query)
      .populate('interviewer', 'name email')
      .populate('candidate', 'name email')
      .sort({ scheduledAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Interview.countDocuments(query);

    res.json({
      interviews,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total
      }
    });

  } catch (error) {
    console.error('Get interviews error:', error);
    res.status(500).json({ message: 'Server error while fetching interviews' });
  }
});

// @route   GET /api/interviews/:id
// @desc    Get specific interview details
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id)
      .populate('interviewer', 'name email profile')
      .populate('candidate', 'name email profile');

    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }

    // Check if user is authorized to view this interview
    if (interview.interviewer._id.toString() !== req.user.userId && 
        interview.candidate._id.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json({ interview });

  } catch (error) {
    console.error('Get interview error:', error);
    res.status(500).json({ message: 'Server error while fetching interview' });
  }
});

// @route   PUT /api/interviews/:id
// @desc    Update interview details
// @access  Private (Interviewer only)
router.put('/:id', auth, authorize('interviewer', 'admin'), [
  body('title').optional().trim().isLength({ min: 3 }).withMessage('Title must be at least 3 characters long'),
  body('scheduledAt').optional().isISO8601().withMessage('Valid scheduled date is required'),
  body('duration').optional().isInt({ min: 15, max: 480 }).withMessage('Duration must be between 15 and 480 minutes'),
  body('status').optional().isIn(['scheduled', 'in-progress', 'completed', 'cancelled', 'no-show']).withMessage('Invalid status')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }

    // Check if user is the interviewer
    if (interview.interviewer.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Update allowed fields
    const allowedUpdates = ['title', 'description', 'scheduledAt', 'duration', 'status', 'questions', 'codingChallenges'];
    allowedUpdates.forEach(field => {
      if (req.body[field] !== undefined) {
        interview[field] = req.body[field];
      }
    });

    await interview.save();

    await interview.populate('interviewer', 'name email');
    await interview.populate('candidate', 'name email');

    res.json({
      message: 'Interview updated successfully',
      interview
    });

  } catch (error) {
    console.error('Update interview error:', error);
    res.status(500).json({ message: 'Server error during interview update' });
  }
});

// @route   POST /api/interviews/:id/start
// @desc    Start an interview
// @access  Private
router.post('/:id/start', auth, async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }

    // Check if user is authorized
    if (interview.interviewer.toString() !== req.user.userId && 
        interview.candidate.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check if interview is scheduled
    if (interview.status !== 'scheduled') {
      return res.status(400).json({ message: 'Interview is not in scheduled status' });
    }

    // Update status and start time
    interview.status = 'in-progress';
    interview.startedAt = new Date();

    await interview.save();

    res.json({
      message: 'Interview started successfully',
      interview
    });

  } catch (error) {
    console.error('Start interview error:', error);
    res.status(500).json({ message: 'Server error while starting interview' });
  }
});

// @route   POST /api/interviews/:id/end
// @desc    End an interview
// @access  Private
router.post('/:id/end', auth, async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }

    // Check if user is authorized
    if (interview.interviewer.toString() !== req.user.userId && 
        interview.candidate.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check if interview is in progress
    if (interview.status !== 'in-progress') {
      return res.status(400).json({ message: 'Interview is not in progress' });
    }

    // Update status and end time
    interview.status = 'completed';
    interview.endedAt = new Date();

    await interview.save();

    res.json({
      message: 'Interview ended successfully',
      interview
    });

  } catch (error) {
    console.error('End interview error:', error);
    res.status(500).json({ message: 'Server error while ending interview' });
  }
});

// @route   POST /api/interviews/:id/feedback
// @desc    Submit interview feedback
// @access  Private (Interviewer only)
router.post('/:id/feedback', auth, authorize('interviewer', 'admin'), [
  body('technicalSkills').optional().isInt({ min: 1, max: 5 }).withMessage('Technical skills rating must be between 1 and 5'),
  body('communicationSkills').optional().isInt({ min: 1, max: 5 }).withMessage('Communication skills rating must be between 1 and 5'),
  body('problemSolving').optional().isInt({ min: 1, max: 5 }).withMessage('Problem solving rating must be between 1 and 5'),
  body('overallRating').optional().isInt({ min: 1, max: 5 }).withMessage('Overall rating must be between 1 and 5'),
  body('recommendation').optional().isIn(['strong-hire', 'hire', 'weak-hire', 'no-hire', 'strong-no-hire']).withMessage('Invalid recommendation'),
  body('comments').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }

    // Check if user is the interviewer
    if (interview.interviewer.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Update feedback
    interview.feedback = {
      ...interview.feedback,
      ...req.body
    };

    await interview.save();

    res.json({
      message: 'Feedback submitted successfully',
      interview
    });

  } catch (error) {
    console.error('Submit feedback error:', error);
    res.status(500).json({ message: 'Server error while submitting feedback' });
  }
});

// @route   DELETE /api/interviews/:id
// @desc    Cancel an interview
// @access  Private (Interviewer only)
router.delete('/:id', auth, authorize('interviewer', 'admin'), async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ message: 'Interview not found' });
    }

    // Check if user is the interviewer
    if (interview.interviewer.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Access denied' });
    }

    // Check if interview can be cancelled
    if (interview.status === 'completed') {
      return res.status(400).json({ message: 'Cannot cancel completed interview' });
    }

    interview.status = 'cancelled';
    await interview.save();

    res.json({ message: 'Interview cancelled successfully' });

  } catch (error) {
    console.error('Cancel interview error:', error);
    res.status(500).json({ message: 'Server error while cancelling interview' });
  }
});

module.exports = router;
