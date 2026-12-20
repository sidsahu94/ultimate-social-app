// frontend/src/pages/games/GamesPage.jsx
import React, { useState, useEffect } from 'react';
import { FaGamepad, FaTrophy, FaPlay, FaThLarge, FaQuestionCircle } from 'react-icons/fa';
import API from '../../services/api';
import SnakeGame from './SnakeGame';
import Game2048 from './Game2048';
import TriviaGame from './TriviaGame';

const GAMES = [
  { id: 'snake', name: 'Snake Arena', desc: 'Grid survival and reflex challenge', icon: <FaGamepad size={22} /> },
  { id: '2048', name: '2048 Tiles', desc: 'Number merging strategy puzzle', icon: <FaThLarge size={22} /> },
  { id: 'quiz', name: 'Trivia Match', desc: 'Timed knowledge rounds', icon: <FaQuestionCircle size={22} /> },
];

export default function GamesPage() {
  const [activeGame, setActiveGame] = useState('snake');
  const [leaderboard, setLeaderboard] = useState([]);
  const [playingGame, setPlayingGame] = useState(null);

  useEffect(() => {
    loadLeaderboard('snake');
  }, []);

  const loadLeaderboard = async (gameId) => {
    setActiveGame(gameId);
    setLeaderboard([]);
    try {
      const res = await API.get(`/apps/games/${gameId}/leaderboard`);
      const data = Array.isArray(res.data) ? res.data : (res.data.data || []);
      setLeaderboard(data);
    } catch (e) {
      setLeaderboard([]);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 min-h-screen pb-24">
      <div className="mb-6 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB] mb-1">
          <FaGamepad /> Arcade
        </div>
        <h1 className="text-2xl md:text-3xl font-semibold text-[#ECEDF0] font-display">
          Mini Games &amp; Leaderboards
        </h1>
        <p className="mt-1 text-sm text-[#A1A7B3]">
          Play casual games and track top community scores.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          {GAMES.map((g) => (
            <div
              key={g.id}
              onClick={() => loadLeaderboard(g.id)}
              className={`rounded-xl p-4 cursor-pointer border transition-colors flex items-center justify-between gap-4 ${
                activeGame === g.id
                  ? 'border-[#2563EB] bg-[#181C26]'
                  : 'border-white/[0.08] bg-[#12151C] hover:border-white/20'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#0B0D11] border border-white/[0.08] text-[#A1A7B3]">
                  {g.icon}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#ECEDF0]">{g.name}</h3>
                  <p className="text-xs text-[#6E7482]">{g.desc}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setPlayingGame(g.id); }}
                className="bg-[#2563EB] hover:bg-[#1D4ED8] text-[#F8FAFC] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <FaPlay size={10} /> Play
              </button>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 bg-[#12151C] border border-white/[0.08] rounded-xl p-5">
          <h3 className="text-base font-semibold text-[#ECEDF0] mb-4 flex items-center gap-2">
            <FaTrophy className="text-[#B8914B]" /> Leaderboard: {GAMES.find((g) => g.id === activeGame)?.name}
          </h3>
          <div className="space-y-2">
            {leaderboard.length === 0 ? (
              <div className="text-[#6E7482] text-center py-8 text-xs">No scores recorded yet.</div>
            ) : (
              leaderboard.map((score, i) => (
                <div key={i} className="flex items-center justify-between p-3 bg-[#0B0D11] border border-white/[0.06] rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className={`font-semibold w-6 text-center tabular-nums ${i < 3 ? 'text-[#B8914B]' : 'text-[#6E7482]'} text-xs`}>#{i + 1}</span>
                    <img src={score.user?.avatar || '/default-avatar.png'} className="w-8 h-8 rounded-full object-cover border border-white/10" alt={score.user?.name || 'Player'} />
                    <span className="font-medium text-xs text-[#ECEDF0]">{score.user?.name}</span>
                  </div>
                  <span className="font-mono font-semibold text-xs text-[#ECEDF0] tabular-nums">{score.score} pts</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {playingGame === 'snake' && <SnakeGame onClose={() => { setPlayingGame(null); loadLeaderboard('snake'); }} />}
      {playingGame === '2048' && <Game2048 onClose={() => { setPlayingGame(null); loadLeaderboard('2048'); }} />}
      {playingGame === 'quiz' && <TriviaGame onClose={() => { setPlayingGame(null); loadLeaderboard('quiz'); }} />}
    </div>
  );
}
