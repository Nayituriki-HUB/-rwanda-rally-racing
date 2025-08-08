
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI, Type } from "@google/genai";
import { GameStatus, Choice, Scenario, View, GameMode } from './types';
import {
  INITIAL_PLAYER_HEALTH,
  INITIAL_OPPONENT_DISTANCE,
  RACE_DISTANCE_TO_WIN,
  RACE_DISTANCE_TO_LOSE,
  PLAYER_CAR_NAME,
  OPPONENT_CAR_NAME,
  OPPONENT_DRIVER_NAME,
  RACE_LOCATION,
} from './constants';
import { CarIcon, FlagIcon, HeartIcon, StarIcon } from './components/IconComponents';

const App = () => {
  const [view, setView] = useState<View>(View.PRICING);
  const [gameStatus, setGameStatus] = useState<GameStatus>(GameStatus.START);
  const [gameMode, setGameMode] = useState<GameMode>('single');
  const [playerHealth, setPlayerHealth] = useState(INITIAL_PLAYER_HEALTH);
  const [opponentProgress, setOpponentProgress] = useState(INITIAL_OPPONENT_DISTANCE);
  const [storyHistory, setStoryHistory] = useState<string[]>([]);
  const [currentChoices, setCurrentChoices] = useState<Choice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [trialEndDate, setTrialEndDate] = useState<number | null>(null);

  const storyEndRef = useRef<HTMLDivElement>(null);

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

  const scenarioSchema = {
    type: Type.OBJECT,
    properties: {
      description: {
        type: Type.STRING,
        description: `A vivid, exciting, and brief description of the current racing scenario in the ${RACE_LOCATION}. Maximum 2 sentences.`,
      },
      player_health_change: {
        type: Type.NUMBER,
        description: "The change in the player's car health. Negative for damage, positive for repairs. E.g., -10 or 5. Zero if no change.",
      },
      opponent_progress_change: {
        type: Type.NUMBER,
        description: `The change in the opponent's progress relative to the player. Positive means the opponent gets further ahead, negative means they fall behind. E.g., 15 or -10. Zero if no change.`,
      },
      choices: {
        type: Type.ARRAY,
        description: "Exactly two strategic choices for the player to make.",
        items: {
          type: Type.OBJECT,
          properties: {
            text: {
              type: Type.STRING,
              description: "A short, actionable choice for the player. E.g., 'Take the risky shortcut.' or 'Draft behind the truck.'",
            },
            outcome_prompt: {
              type: Type.STRING,
              description: "A prompt for the next AI generation, describing the player's action. E.g., 'I decide to take the risky shortcut through the tea plantation. What happens next?'",
            },
          },
          required: ["text", "outcome_prompt"],
          propertyOrdering: ["text", "outcome_prompt"],
        },
      },
    },
    required: ["description", "player_health_change", "opponent_progress_change", "choices"],
    propertyOrdering: ["description", "player_health_change", "opponent_progress_change", "choices"],
  };

  useEffect(() => {
    // Check for subscription status on load
    const savedSub = localStorage.getItem('racerSubscription');
    const savedDate = localStorage.getItem('racerTrialEndDate');
    if (savedSub && savedDate) {
      const endDate = parseInt(savedDate, 10);
      if (new Date().getTime() < endDate) {
        setIsSubscribed(true);
        setTrialEndDate(endDate);
        setView(View.MODE_SELECTION);
      } else {
        localStorage.removeItem('racerSubscription');
        localStorage.removeItem('racerTrialEndDate');
      }
    }
  }, []);


  useEffect(() => {
    if (storyEndRef.current) {
      storyEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [storyHistory]);

  useEffect(() => {
    if (gameStatus !== GameStatus.RACING) return;

    if (playerHealth <= 0) {
      setGameStatus(GameStatus.FINISHED);
      setWinner(OPPONENT_CAR_NAME);
    } else if (opponentProgress >= RACE_DISTANCE_TO_WIN) {
      setGameStatus(GameStatus.FINISHED);
      setWinner(gameMode === 'multiplayer' ? `${PLAYER_CAR_NAME} (3D PRO)` : PLAYER_CAR_NAME);
    } else if (opponentProgress <= RACE_DISTANCE_TO_LOSE) {
      setGameStatus(GameStatus.FINISHED);
      setWinner(OPPONENT_CAR_NAME);
    }
  }, [playerHealth, opponentProgress, gameStatus, gameMode]);

  const generateScenario = async (prompt: string) => {
    setLoading(true);
    setError(null);
    setCurrentChoices([]);
    setLastPrompt(prompt);

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: scenarioSchema,
        },
      });

      let scenarioText = response.text.trim();
      if (scenarioText.startsWith("```json")) {
        scenarioText = scenarioText.slice(7, -3).trim();
      } else if (scenarioText.startsWith("```")) {
        scenarioText = scenarioText.slice(3, -3).trim();
      }

      const scenario: Scenario = JSON.parse(scenarioText);

      setPlayerHealth(prev => Math.max(0, prev + scenario.player_health_change));
      setOpponentProgress(prev => prev + scenario.opponent_progress_change);
      setStoryHistory(prev => [...prev, scenario.description]);
      setCurrentChoices(scenario.choices);
    } catch (e) {
      console.error("Error generating content:", e);
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleStartTrial = () => {
    const sevenDaysFromNow = new Date().getTime() + 7 * 24 * 60 * 60 * 1000;
    localStorage.setItem('racerSubscription', 'true');
    localStorage.setItem('racerTrialEndDate', sevenDaysFromNow.toString());
    setIsSubscribed(true);
    setTrialEndDate(sevenDaysFromNow);
    setView(View.MODE_SELECTION);
  };

  const startGame = (mode: GameMode) => {
    resetGame(false);
    setGameMode(mode);
    setGameStatus(GameStatus.RACING);
    setView(View.GAME);

    const opponentName = mode === 'multiplayer' ? "Global Champion 'Phoenix'" : OPPONENT_DRIVER_NAME;
    const playerCar = mode === 'multiplayer' ? `${PLAYER_CAR_NAME} (3D PRO)` : PLAYER_CAR_NAME;
    const raceType = mode === 'multiplayer' ? 'Global Championship race' : 'Rally';

    const initialPrompt = `Start a new ${raceType} in the '${RACE_LOCATION}'. My car is '${playerCar}'. My opponent is '${opponentName}' in '${OPPONENT_CAR_NAME}'. Give me the opening scenario.`;
    generateScenario(initialPrompt);
  };

  const handleChoice = (choice: Choice) => {
    generateScenario(choice.outcome_prompt);
  };

  const handleRetry = () => {
    if (lastPrompt) {
      generateScenario(lastPrompt);
    }
  };

  const resetGame = (backToStartScreen = true) => {
    if (backToStartScreen) {
      setView(isSubscribed ? View.MODE_SELECTION : View.PRICING);
      setGameStatus(GameStatus.START);
    }
    setPlayerHealth(INITIAL_PLAYER_HEALTH);
    setOpponentProgress(INITIAL_OPPONENT_DISTANCE);
    setStoryHistory([]);
    setCurrentChoices([]);
    setWinner(null);
    setError(null);
    setLastPrompt(null);
  };

  const getPlayerCarName = () => gameMode === 'multiplayer' ? `${PLAYER_CAR_NAME} (3D PRO)` : PLAYER_CAR_NAME;

  const renderGame = () => {
    if (gameStatus === GameStatus.FINISHED) {
      return (
        <div className="text-center">
          <h2 className="text-4xl font-bold text-amber-300">
            {winner === getPlayerCarName() ? 'You Won!' : 'Race Over!'}
          </h2>
          <p className="mt-4 text-xl text-slate-200">
            {winner === getPlayerCarName()
              ? `Congratulations! You've claimed victory in the ${gameMode === 'multiplayer' ? 'Global Championship' : 'Thousand Hills Rally'}!`
              : `${OPPONENT_CAR_NAME} takes the win this time. Better luck next race!`}
          </p>
          <button
            onClick={() => {
                resetGame(false);
                setView(View.MODE_SELECTION);
            }}
            className="mt-8 px-8 py-4 bg-amber-500 text-slate-900 font-bold rounded-lg hover:bg-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-300 transition-transform transform hover:scale-105"
          >
            Play Again
          </button>
        </div>
      );
    }

    return (
      <>
        <div id="story" className="space-y-4 mb-6 max-h-48 overflow-y-auto pr-2">
          {storyHistory.map((text, index) => (
            <p key={index} className="text-slate-300 text-lg animate-fade-in">{text}</p>
          ))}
          <div ref={storyEndRef} />
        </div>
        <div id="actions" className="min-h-[120px] flex items-center justify-center">
          {loading && (
            <div className="flex flex-col items-center text-slate-400">
              <div className="w-8 h-8 border-4 border-t-amber-400 border-slate-600 rounded-full animate-spin"></div>
              <p className="mt-2">The race continues...</p>
            </div>
          )}
          {error && !loading && (
            <div className="text-center">
              <p className="text-red-400 mb-4">{error}</p>
              <button
                onClick={handleRetry}
                className="px-6 py-2 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 focus:outline-none focus:ring-4 focus:ring-red-400"
              >
                Try Again
              </button>
            </div>
          )}
          {!loading && !error && (
             <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
             {currentChoices.map((choice, index) => (
               <button
                 key={index}
                 onClick={() => handleChoice(choice)}
                 className="p-4 bg-slate-800 border border-slate-700 text-slate-200 font-semibold rounded-lg hover:bg-slate-700 hover:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400 transition-all text-left"
                 aria-label={`Choice ${index + 1}: ${choice.text}`}
               >
                 {choice.text}
               </button>
             ))}
           </div>
          )}
        </div>
      </>
    );
  };

  const renderModeSelection = () => (
    <div className="text-center">
        <h1 className="text-4xl sm:text-5xl font-bold text-amber-300 drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)]">Choose Your Race</h1>
        <p className="mt-4 text-lg text-slate-300">Select a game mode to begin.</p>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 bg-slate-800 border border-slate-700 rounded-lg text-left flex flex-col">
                <h2 className="text-2xl font-bold text-white">Single Player</h2>
                <p className="mt-2 text-slate-400 flex-grow">A classic rally race against a skilled local opponent. Free to play.</p>
                <button onClick={() => startGame('single')} className="mt-6 w-full px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-slate-500 focus:outline-none focus:ring-4 focus:ring-slate-400 transition-transform transform hover:scale-105">
                    Start Rally
                </button>
            </div>
            <div className="p-6 bg-gradient-to-br from-amber-500/10 to-slate-800 border border-amber-400 rounded-lg text-left flex flex-col relative">
                 <div className="absolute top-3 right-3 flex items-center gap-1 text-sm bg-amber-400 text-slate-900 font-bold px-2 py-1 rounded-full">
                    <StarIcon className="w-4 h-4" />
                    Premium
                 </div>
                <h2 className="text-2xl font-bold text-amber-300">Multiplayer</h2>
                <p className="mt-2 text-slate-400 flex-grow">Challenge global champions in a high-stakes tournament with exclusive 3D-style cars.</p>
                <button onClick={() => startGame('multiplayer')} className="mt-6 w-full px-6 py-3 bg-amber-500 text-slate-900 font-bold rounded-lg hover:bg-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-300 transition-transform transform hover:scale-105">
                    Start Championship
                </button>
            </div>
        </div>
    </div>
  );

  const renderPricing = () => (
    <div className="text-center">
        <h1 className="text-4xl sm:text-5xl font-bold text-amber-300 drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)]">Rwanda Rally Racer</h1>
        <p className="mt-4 text-lg text-slate-300 max-w-xl mx-auto">Experience the thrill of the race, now with new modes and exclusive content.</p>
        
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-8 text-left">
            {/* Free Tier */}
            <div className="p-6 bg-slate-800 border border-slate-700 rounded-lg flex flex-col">
                <h2 className="text-2xl font-bold text-white">Standard</h2>
                <p className="text-4xl font-extrabold my-4 text-white">Free</p>
                <ul className="space-y-3 text-slate-300 flex-grow">
                    <li className="flex items-center"><span className="text-green-400 mr-3">✔</span>Single Player Rally Mode</li>
                    <li className="flex items-center"><span className="text-green-400 mr-3">✔</span>Strategic Choice-Based Gameplay</li>
                    <li className="flex items-center text-slate-500"><span className="mr-3">✖</span>Multiplayer Championship</li>
                    <li className="flex items-center text-slate-500"><span className="mr-3">✖</span>Exclusive 3D PRO Cars</li>
                </ul>
                <button onClick={() => setView(View.MODE_SELECTION)} className="mt-6 w-full px-6 py-3 bg-slate-600 text-white font-bold rounded-lg hover:bg-slate-500 focus:outline-none focus:ring-4 focus:ring-slate-400 transition-transform transform hover:scale-105">
                    Play for Free
                </button>
            </div>

            {/* Premium Tier */}
            <div className="p-6 bg-slate-800 border border-amber-400 rounded-lg flex flex-col ring-2 ring-amber-400/50">
                <h2 className="text-2xl font-bold text-amber-300">Premium</h2>
                <p className="my-4">
                    <span className="text-4xl font-extrabold text-white">$50</span>
                    <span className="text-slate-400">/month</span>
                </p>
                <ul className="space-y-3 text-slate-300 flex-grow">
                     <li className="flex items-center"><span className="text-amber-400 mr-3">✔</span>Single Player Rally Mode</li>
                     <li className="flex items-center"><span className="text-amber-400 mr-3">✔</span>Strategic Choice-Based Gameplay</li>
                     <li className="flex items-center font-bold"><span className="text-amber-400 mr-3">✔</span>Multiplayer Championship</li>
                     <li className="flex items-center font-bold"><span className="text-amber-400 mr-3">✔</span>Exclusive 3D PRO Cars</li>
                </ul>
                 <button onClick={handleStartTrial} className="mt-6 w-full px-6 py-3 bg-amber-500 text-slate-900 font-bold rounded-lg hover:bg-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-300 transition-transform transform hover:scale-105">
                    Start 7-Day Free Trial
                </button>
            </div>
        </div>
    </div>
  );

  const opponentProgressPercentage = () => {
    const totalRange = RACE_DISTANCE_TO_WIN - RACE_DISTANCE_TO_LOSE;
    const currentPosition = opponentProgress - RACE_DISTANCE_TO_LOSE;
    return (currentPosition / totalRange) * 100;
  };

  const renderMainContent = () => {
    switch (view) {
        case View.PRICING:
            return renderPricing();
        case View.MODE_SELECTION:
            return renderModeSelection();
        case View.GAME:
            return renderGame();
        default:
            return renderPricing();
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 font-sans text-white bg-gradient-to-br from-slate-900 to-slate-800">
      <div className="w-full max-w-3xl mx-auto">
        {view === View.GAME && gameStatus !== GameStatus.START && (
          <div id="hud" className="mb-6 animate-fade-in" aria-label="Game Status HUD">
            {/* Health Bar */}
            <div className="mb-4">
              <span className="flex items-center text-lg font-bold text-amber-300 mb-1">
                <HeartIcon className="w-6 h-6 mr-2 text-red-500" />
                {getPlayerCarName()} Health
              </span>
              <div className="w-full bg-slate-700 rounded-full h-4" role="progressbar" aria-valuenow={playerHealth} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="bg-red-500 h-4 rounded-full transition-all duration-500"
                  style={{ width: `${playerHealth}%` }}
                ></div>
              </div>
            </div>

            {/* Race Progress */}
            <div>
              <div className="flex justify-between items-end mb-1 text-sm font-semibold">
                  <span className="flex items-center text-red-400"><CarIcon className="w-5 h-5 mr-1"/>{OPPONENT_CAR_NAME}</span>
                  <span className="font-mono text-xs text-slate-400">{gameMode === 'multiplayer' ? 'Global Championship' : 'Thousand Hills Rally'}</span>
                  <span className="flex items-center text-green-400">{getPlayerCarName()}<CarIcon className="w-5 h-5 ml-1"/></span>
              </div>
              <div className="relative w-full bg-slate-700 rounded-full h-5 flex items-center">
                 <div className="absolute w-1 h-full bg-slate-400/50" style={{ left: '50%' }}></div>
                <div
                    className="absolute -translate-x-1/2 -top-2 transition-all duration-500"
                    style={{ left: `${opponentProgressPercentage()}%` }}
                    title={opponentProgress > 0 ? `${getPlayerCarName()} is ahead` : (opponentProgress < 0 ? `${OPPONENT_CAR_NAME} is ahead` : 'Neck and neck')}
                    aria-label={`Race progress: ${opponentProgress > 0 ? `${getPlayerCarName()} is ahead` : (opponentProgress < 0 ? `${OPPONENT_CAR_NAME} is ahead` : 'Neck and neck')}`}
                >
                    <FlagIcon className="w-8 h-8 text-amber-300 drop-shadow-lg" />
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="bg-slate-900/50 backdrop-blur-sm border border-slate-700 rounded-xl p-6 sm:p-8 min-h-[400px] flex flex-col justify-center shadow-2xl shadow-slate-950/50">
          {renderMainContent()}
        </div>
        <footer className="text-center mt-6 text-slate-500 text-xs">
          <p>Powered by Gemini. Drive carefully.</p>
           {isSubscribed && trialEndDate && (
            <p className="text-amber-400/50 mt-1">Premium trial active until {new Date(trialEndDate).toLocaleDateString()}.</p>
           )}
        </footer>
      </div>
    </main>
  );
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<React.StrictMode><App /></React.StrictMode>);
}
