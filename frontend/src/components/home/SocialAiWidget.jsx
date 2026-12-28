// frontend/src/components/home/SocialAiWidget.jsx
import React, { useState } from 'react';
import { IoCreateOutline, IoPaperPlane, IoCopyOutline, IoCheckmark, IoClose, IoDocumentTextOutline, IoVideocamOutline, IoBulbOutline, IoTrendingUpOutline } from 'react-icons/io5';
import { useTheme } from '../../contexts/ThemeProvider';
import { useToast } from '../ui/ToastProvider';
import API from '../../services/api';

const PROMPT_CHIPS = [
  { id: 'write', label: 'Write a post', icon: <IoDocumentTextOutline size={14} />, query: 'Write a concise post about architecture and focused work' },
  { id: 'reel', label: 'Reel script', icon: <IoVideocamOutline size={14} />, query: 'Give me a 30-second short video script with hook and caption' },
  { id: 'ideas', label: 'Post ideas', icon: <IoBulbOutline size={14} />, query: 'List 5 focused content topics for creators this week' },
  { id: 'tips', label: 'Audience reach', icon: <IoTrendingUpOutline size={14} />, query: 'How to improve audience retention on SocialVerse' },
];

export default function SocialAiWidget({ onUseContent }) {
  const { currentTheme } = useTheme();
  const { add: addToast } = useToast();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [responseSource, setResponseSource] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleSendPrompt = async (queryText) => {
    const textToSend = queryText || input;
    if (!textToSend.trim() || loading) return;

    setLoading(true);
    setInput('');
    setResponse(null);
    setResponseSource(null);

    try {
      const tone = textToSend.toLowerCase().includes('reel') ? 'viral' : 'visionary';
      const res = await API.post('/posts/ai/compose', { prompt: textToSend, tone });
      if (res.data?.caption) {
        setResponse(res.data.caption);
        setResponseSource(res.data?.provider === 'gemini' ? 'Gemini AI' : 'Template Draft');
        setLoading(false);
        return;
      }
    } catch (_) {
      // Honest offline template fallback labeled clearly
    }

    setTimeout(() => {
      let resultText = '';
      const q = textToSend.toLowerCase();

      if (q.includes('reel') || q.includes('video')) {
        resultText = 'REEL SCRIPT:\n1. Hook (0-3s): Start with one concrete problem your audience faces.\n2. Body (4-20s): Walk through two practical steps on screen.\n3. Close (21-30s): Ask a direct question in the comments.';
      } else if (q.includes('reach') || q.includes('tips')) {
        resultText = 'AUDIENCE RETENTION CHECKLIST:\n1. Publish consistently during your core timezone window.\n2. Reply to early comments within 15 minutes.\n3. Use specific descriptive alt text and focused hashtags.';
      } else if (q.includes('ideas')) {
        resultText = 'SUGGESTED TOPICS:\n1. Desk and workflow breakdown\n2. Lessons learned shipping this week\n3. Behind-the-scenes process walkthrough\n4. Tooling trade-offs comparison\n5. Community Q&A poll';
      } else {
        resultText = 'Draft post:\nConsistent daily craftsmanship compounds faster than occasional intensity. Focus on shipping clear work and documenting what changed.\n\n#WorkInProgress #DesignNotes #SocialVerse';
      }

      setResponse(resultText);
      setResponseSource('Offline Template');
      setLoading(false);
    }, 250);
  };

  const handleCopy = async () => {
    if (!response) return;
    try {
      await navigator.clipboard.writeText(response);
      setCopied(true);
      addToast('Copied to clipboard', { type: 'success' });
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      addToast('Copy failed', { type: 'error' });
    }
  };

  const handleUseInPost = () => {
    if (onUseContent && response) {
      onUseContent(response);
    } else {
      window.dispatchEvent(new CustomEvent('openCreatePost', { detail: { content: response } }));
    }
  };

  return (
    <div className="rounded border border-white/[0.08] bg-[#1A1518] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#F8FAFC]"
            style={{ backgroundColor: currentTheme.color }}
          >
            <IoCreateOutline size={16} />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-[#ECEDF0]">Writing Assistant</h3>
            <p className="text-[11px] text-[#6E7482]">Draft posts and short scripts</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {PROMPT_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => handleSendPrompt(chip.query)}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#231C20] px-2.5 py-2 text-xs font-medium text-[#A1A7B3] transition-colors hover:border-white/20 hover:text-[#ECEDF0] cursor-pointer disabled:opacity-50"
          >
            <span className="text-[#6E7482]">{chip.icon}</span>
            <span className="truncate">{chip.label}</span>
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendPrompt();
        }}
        className="relative flex items-center"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask for a draft or outline"
          disabled={loading}
          className="w-full rounded-lg border border-white/10 bg-[#0D0A0C] py-2 pl-3 pr-10 text-xs text-[#ECEDF0] placeholder-[#6E7482] outline-none focus:border-white/30 disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Send prompt"
          className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-md text-[#F8FAFC] transition-colors disabled:opacity-40 cursor-pointer"
          style={{ backgroundColor: currentTheme.color }}
        >
          {loading ? (
            <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/80 border-t-transparent" />
          ) : (
            <IoPaperPlane size={12} />
          )}
        </button>
      </form>

      {response && (
        <div className="rounded-lg border border-white/10 bg-[#0D0A0C] p-3 text-xs text-[#ECEDF0]">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
            <span className="font-semibold text-[11px] text-[#C9957A]">
              {responseSource ? `Draft · ${responseSource}` : 'Draft Suggestion'}
            </span>
            <button
              type="button"
              onClick={() => setResponse(null)}
              aria-label="Dismiss draft"
              className="text-[#A1A7B3] hover:text-[#ECEDF0] p-0.5"
            >
              <IoClose size={14} />
            </button>
          </div>

          <div className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap text-[12px] leading-relaxed text-[#A1A7B3] pr-1">
            {response}
          </div>

          <div className="mt-3 flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium text-[#A1A7B3] hover:text-[#ECEDF0] hover:bg-[#EFE7DC]/5 cursor-pointer"
            >
              {copied ? <IoCheckmark className="text-[#15803D]" /> : <IoCopyOutline />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={handleUseInPost}
              className="rounded-md px-3 py-1 text-[11px] font-semibold text-[#F8FAFC] cursor-pointer"
              style={{ backgroundColor: currentTheme.color }}
            >
              Use in Post
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
