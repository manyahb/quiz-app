import React, { useState, useEffect } from 'react';
import axios from 'axios';
// Make sure you have created App.css in the same src/ folder
import './App.css'; 

// The base URL for our Node.js backend server
// ALL our API calls will go to this server now.
const API_BASE_URL = 'http://localhost:3001';

// The main component of our application
function App() {
  // --- React State ---
  const [topic, setTopic] = useState('');
  const [quizData, setQuizData] = useState(null);
  const [userAnswers, setUserAnswers] = useState(null);
  const [results, setResults] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  
  // --- NEW: State for past scores, loaded from our backend ---
  const [pastScores, setPastScores] = useState([]);
  const [loadingScores, setLoadingScores] = useState(true);

  // --- Effect: Load Past Scores from our own backend ---
  // This runs once on app load to get all scores from db.json
  useEffect(() => {
    const fetchScores = async () => {
      try {
        setLoadingScores(true);
        const response = await axios.get(`${API_BASE_URL}/api/get-scores`);
        // Sort scores by date, newest first
        const sortedScores = response.data.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setPastScores(sortedScores);
        console.log('Past scores loaded from backend:', sortedScores);
      } catch (err) {
        console.error('Error loading scores:', err);
        setError('Could not load past scores from server.');
      } finally {
        setLoadingScores(false);
      }
    };

    fetchScores(); // Call the function
  }, []); // Empty dependency array means this runs once

  // --- Core App Functions ---

  /**
   * Handles the "Generate Quiz" button click.
   * Calls the Node.js backend to get AI-generated questions.
   */
  const handleGenerateQuiz = async () => {
    if (!topic.trim()) {
      setError('Please enter a topic.');
      return;
    }
    
    setIsLoading(true);
    setError('');
    setQuizData(null);
    setResults(null);
    
    try {
      const response = await axios.post(`${API_BASE_URL}/api/generate-quiz`, { topic });
      
      const quizArray = response.data.questions;

      if (quizArray && quizArray.length > 0) {
        setQuizData(quizArray); 
        setUserAnswers(new Array(quizArray.length).fill(null)); 
      } else {
        setError('Failed to generate quiz. The data format was incorrect.');
      }
      
    } catch (err) {
      console.error('Error generating quiz:', err);
      if (err.response && err.response.data && err.response.data.error) {
        setError(err.response.data.error);
      } else {
        setError('An error occurred while generating the quiz. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Handles the "Submit Quiz" button click.
   * Scores the quiz locally, then sends the result to our backend to be saved.
   */
  const handleSubmitQuiz = async () => {
    if (userAnswers.some(answer => answer === null)) {
      setError('Please answer all questions before submitting.');
      return;
    }
    
    setIsLoading(true);
    setError('');
    
    // --- 1. Scoring Logic (Runs Locally) ---
    let score = 0;
    const feedback = [];
    
    quizData.forEach((question, index) => {
      const isCorrect = (question.correctIndex === userAnswers[index]);
      if (isCorrect) {
        score++;
      }
      feedback.push({
        question: question.question,
        userAnswer: question.options[userAnswers[index]],
        correctAnswer: question.options[question.correctIndex],
        isCorrect: isCorrect,
        explanation: question.explanation,
      });
    });
    
    const finalResults = {
      score: score,
      total: quizData.length,
      feedback: feedback,
    };
    
    setResults(finalResults); // Show results on screen
    
    // --- 2. Save to Database (via our Node.js backend) ---
    const newScoreData = {
      topic: topic,
      score: score,
      total: quizData.length,
      timestamp: new Date().toISOString(), // Use a standard ISO string
    };

    try {
      // Call our new /api/save-score endpoint
      await axios.post(`${API_BASE_URL}/api/save-score`, newScoreData);
      console.log('Score saved successfully via backend!');
      // Add the new score to the top of our local list
      setPastScores(prevScores => [newScoreData, ...prevScores]);
    } catch (dbError) {
      console.error('Failed to save score:', dbError);
      setError('Your score was calculated, but failed to save to the database.');
    }
    
    setQuizData(null); // Clear quiz data to show results screen
    setIsLoading(false);
  };
  
  const handleAnswerSelect = (questionIndex, optionIndex) => {
    const newAnswers = [...userAnswers];
    newAnswers[questionIndex] = optionIndex;
    setUserAnswers(newAnswers);
  };

  const resetApp = () => {
    setTopic('');
    setQuizData(null);
    setUserAnswers(null);
    setResults(null);
    setError('');
    setIsLoading(false);
  };

  // ===================================================================
  // RENDER FUNCTIONS (Conditional UI)
  // ===================================================================

  const renderInputScreen = () => (
    <>
      <div className="input-container">
        <h1>Smart Quiz Generator</h1>
        <p>Enter any topic to generate a 10-question multiple-choice quiz!</p>
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g., Photosynthesis"
          disabled={isLoading}
        />
        <button onClick={handleGenerateQuiz} disabled={isLoading}>
          {isLoading ? 'Generating...' : 'Generate 10-Question Quiz'}
        </button>
        {error && <p className="error-message">{error}</p>}
      </div>
      
      <hr className="divider" />
      {renderPastScores()}
    </>
  );

  const renderQuizScreen = () => (
    <div className="quiz-container">
      <h2>Quiz on: {topic}</h2>
      {quizData.map((question, qIndex) => (
        <div key={qIndex} className="question-card">
          <h3>{qIndex + 1}. {question.question}</h3>
          <div className="options-container">
            {question.options.map((option, oIndex) => (
              <label 
                key={oIndex} 
                className={`option-label ${userAnswers[qIndex] === oIndex ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name={`question-${qIndex}`}
                  checked={userAnswers[qIndex] === oIndex}
                  onChange={() => handleAnswerSelect(qIndex, oIndex)}
                />
                {option}
              </label>
            ))}
          </div>
        </div>
      ))}
      <button onClick={handleSubmitQuiz} disabled={isLoading}>
        {isLoading ? 'Submitting...' : 'Submit Quiz'}
      </button>
      {error && <p className="error-message">{error}</p>}
    </div>
  );

  const renderResultsScreen = () => (
    <div className="results-container">
      <h2>Quiz Results</h2>
      <h3 className="score">Your Score: {results.score} / {results.total}</h3>
      <div className="feedback-list">
        {results.feedback.map((item, index) => (
          <div key={index} className={`feedback-card ${item.isCorrect ? 'correct' : 'incorrect'}`}>
            <h4>{index + 1}. {item.question}</h4>
            <p>Your answer: {item.userAnswer}</p>
            {!item.isCorrect && (
              <p className="correct-answer">Correct answer: {item.correctAnswer}</p>
            )}
            <p className="explanation"><strong>Explanation:</strong> {item.explanation}</p>
          </div>
        ))}
      </div>
      <button onClick={resetApp}>
        Generate Another Quiz
      </button>
    </div>
  );
  
  const renderPastScores = () => (
    <div className="past-scores-container">
      <h2>Past Quiz Scores</h2>
      {loadingScores && (
        <p>Connecting to database to load scores...</p>
      )}
      {!loadingScores && pastScores.length === 0 && (
        <p>You haven't completed any quizzes yet!</p>
      )}
      <ul className="scores-list">
        {pastScores.map((score, index) => (
          <li key={index} className="score-item">
            <div>
              <span className="score-topic">{score.topic}</span>
              <span className="score-date">
                {new Date(score.timestamp).toLocaleDateString()}
              </span>
            </div>
            <span className="score-value">
              {score.score} / {score.total}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );

  // Main render logic for the App component
  return (
    <div className="App">
      <div className="app-container">
        {/* Conditionally render screens based on state */}
        {isLoading && !results && (
          <div className="loading-container">
            <h2>Generating quiz for "{topic}"...</h2>
            <p>(This may take a moment)</p>
          </div>
        )}

        {!isLoading && results && renderResultsScreen()}
        
        {!isLoading && !results && quizData && renderQuizScreen()}
        
        {!isLoading && !results && !quizData && renderInputScreen()}
      </div>
    </div>
  );
}

export default App;