const express = require('express');
const cors = require('cors');
require('dotenv').config();
const axios = require('axios');
const fs = require('fs'); // --- NEW: Import File System module ---
const path = require('path'); // --- NEW: Import Path module ---

const app = express();
const PORT = 3001;

// --- NEW: Define path to our simple JSON database ---
const dbPath = path.join(__dirname, 'db.json');

// Middleware
app.use(cors()); 
app.use(express.json()); 

// --- Helper Functions for Reading/Writing to db.json ---

// Reads all scores from the db.json file
const readScores = () => {
  try {
    const data = fs.readFileSync(dbPath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading database file:', error);
    return { scores: [] }; // Return empty if error
  }
};

// Writes new scores to the db.json file
const writeScores = (data) => {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error writing to database file:', error);
  }
};

// === API ROUTES ===

/**
 * [POST] /api/generate-quiz
 * This route is UNCHANGED. It still calls the Gemini API.
 */
app.post('/api/generate-quiz', async (req, res) => {
  const { topic } = req.body;
  const apiKey = process.env.GEMINI_API_KEY; 
  
  if (!apiKey || apiKey === 'paste_your_long_api_key_here' || apiKey.includes('!!!')) {
    console.error('Error: GEMINI_API_KEY is not set in the .env file.');
    return res.status(500).json({ error: 'Server configuration error: API key is missing or not set.' });
  }

  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;

  console.log(`Received quiz request for topic: ${topic}`);

  const systemPrompt = `You are a helpful quiz generation assistant.
  Your task is to generate a 10-question multiple-choice quiz on a given topic.
  You must return the response as a valid JSON object only, with no other text, markdown, or " \`\`\`json " tags.
  
  The JSON object must have a single key "questions", which is an array of 10 question objects.
  Each question object must have the following keys:
  - "question": A string (the question text)
  - "options": An array of 4 strings (the options)
  - "correctIndex": A number (0-3) representing the index of the correct option
  - "explanation": A string (a brief explanation of the correct answer)`;

  const userQuery = `Generate the 10-question quiz on the topic: "${topic}"`;

  try {
    const geminiResponse = await axios.post(apiUrl, 
      {
        contents: [{ parts: [{ text: userQuery }] }],
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        generationConfig: {
          responseMimeType: "application/json",
        }
      },
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    const jsonString = geminiResponse.data.candidates[0].content.parts[0].text;
    const quizJson = JSON.parse(jsonString);

    console.log('Successfully generated quiz from API.');
    res.json(quizJson);

  } catch (error) {
    console.error('Error calling Gemini API:', error.response ? error.response.data : error.message);
    res.status(500).json({ error: 'Failed to generate quiz. An error occurred on the server.' });
  }
});

/**
 * --- NEW ROUTE ---
 * [GET] /api/get-scores
 * Reads all scores from db.json and sends them to the frontend.
 */
app.get('/api/get-scores', (req, res) => {
  console.log('Received request for scores.');
  const data = readScores();
  res.json(data.scores);
});

/**
 * --- NEW ROUTE ---
 * [POST] /api/save-score
 * Receives a new score from the frontend and saves it to db.json.
 */
app.post('/api/save-score', (req, res) => {
  const newScore = req.body; // Expects { topic, score, total, timestamp }
  console.log('Received new score to save:', newScore);
  
  const dbData = readScores();
  dbData.scores.push(newScore);
  writeScores(dbData);
  
  res.status(201).json({ message: 'Score saved successfully.' });
});


/**
 * [POST] /api/evaluate-quiz
 * This route is NO LONGER NEEDED.
 */
// (The /api/evaluate-quiz route has been deleted)


// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});