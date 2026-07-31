const express = require('express');
const axios = require('axios');
const { body, validationResult } = require('express-validator');
const { auth } = require('../middleware/auth');

const router = express.Router();

// Language ID mapping for Judge0 API
const languageMap = {
  'javascript': 63,
  'python': 71,
  'java': 62,
  'cpp': 54,
  'csharp': 51,
  'php': 68,
  'ruby': 72,
  'go': 60,
  'rust': 73,
  'swift': 83
};

// @route   POST /api/code-execution/run
// @desc    Execute code using external API
// @access  Private
router.post('/run', auth, [
  body('code').notEmpty().withMessage('Code is required'),
  body('language').isIn(Object.keys(languageMap)).withMessage('Unsupported language'),
  body('input').optional().isString().withMessage('Input must be a string')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { code, language, input = '' } = req.body;
    const languageId = languageMap[language];

    // Create submission
    const submissionResponse = await axios.post(
      `${process.env.CODE_EXECUTION_API_URL}/submissions`,
      {
        source_code: code,
        language_id: languageId,
        stdin: input
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'X-RapidAPI-Key': process.env.CODE_EXECUTION_API_KEY,
          'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com'
        }
      }
    );

    const token = submissionResponse.data.token;

    // Poll for results
    let result;
    let attempts = 0;
    const maxAttempts = 30;

    while (attempts < maxAttempts) {
      const resultResponse = await axios.get(
        `${process.env.CODE_EXECUTION_API_URL}/submissions/${token}`,
        {
          headers: {
            'X-RapidAPI-Key': process.env.CODE_EXECUTION_API_KEY,
            'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com'
          }
        }
      );

      result = resultResponse.data;

      if (result.status.id > 2) {
        break;
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
      attempts++;
    }

    const response = {
      output: result.stdout || '',
      error: result.stderr || '',
      executionTime: result.time || 0,
      memory: result.memory || 0,
      status: result.status.description,
      success: result.status.id === 3
    };

    res.json(response);

  } catch (error) {
    console.error('Code execution error:', error);
    res.status(500).json({
      success: false,
      error: 'Server error during code execution'
    });
  }
});

// @route   GET /api/code-execution/languages
// @desc    Get supported programming languages
// @access  Public
router.get('/languages', (req, res) => {
  const languages = Object.keys(languageMap).map(key => ({
    name: key,
    id: languageMap[key],
    displayName: key.charAt(0).toUpperCase() + key.slice(1)
  }));

  res.json({ languages });
});

module.exports = router;
