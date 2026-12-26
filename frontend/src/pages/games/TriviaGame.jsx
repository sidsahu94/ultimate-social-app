// frontend/src/pages/games/TriviaGame.jsx
import React, { useState } from 'react';
import API from '../../services/api';
import { FaCheck, FaTimes } from 'react-icons/fa';

const QUESTIONS = [
  { q: "What is the capital of France?", a: ["London", "Berlin", "Paris", "Madrid"], c: 2 },
  { q: "Who wrote Harry Potter?", a: ["Tolkien", "JK Rowling", "GRR Martin", "King"], c: 1 },
  { q: "What is 5 + 7?", a: ["10", "11", "12", "13"], c: 2 },
];

export default function TriviaGame({ onClose }) {
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const answer = (i) => {
    if(i === QUESTIONS[idx].c) setScore(s => s + 100);
    
    if(idx + 1 < QUESTIONS.length) {
      setIdx(i => i + 1);
    } else {
      setFinished(true);
      API.post('/apps/games/score', { gameId: 'quiz', score: score + (i === QUESTIONS[idx].c ? 100 : 0) });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0A0C]/90 p-4">
      <div className="bg-[#1A1518] border border-[#C9957A]/30 rounded p-8 max-w-md w-full text-center text-[#EFE7DC]">
        {!finished ? (
          <>
            <h2 className="text-[#C9957A] font-mono text-xs font-bold mb-4 uppercase tracking-widest">Question {idx + 1}</h2>
            <h3 className="text-2xl font-black mb-8 text-[#EFE7DC]">{QUESTIONS[idx].q}</h3>
            <div className="space-y-3">
              {QUESTIONS[idx].a.map((opt, i) => (
                <button
                  key={i}
                  onClick={() => answer(i)}
                  className="w-full py-4 rounded border border-[#C9CED6]/20 bg-[#141013] hover:border-[#C9957A] hover:bg-[#231C20] font-bold transition-colors text-lg text-[#EFE7DC]"
                >
                  {opt}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="py-10">
            <h2 className="text-4xl font-black text-[#C9957A] mb-4">Quiz Complete</h2>
            <p className="text-2xl font-bold text-[#EFE7DC] mb-8 tabular-nums">Score: {score}</p>
            <button onClick={onClose} className="btn-primary w-full py-3">Close</button>
          </div>
        )}
      </div>
    </div>
  );
}