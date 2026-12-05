// frontend/src/components/posts/CreatePostModal.jsx
import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import API from '../../services/api';
import { motion } from 'framer-motion';
import { FaImage, FaVideo, FaPoll, FaSmile, FaGlobeAmericas, FaTimes, FaMagic } from 'react-icons/fa';
import { useToast } from '../ui/ToastProvider';
import UserAvatar from '../ui/UserAvatar';
import { generateCaption, generateSmartTags, AI_TONES } from '../../utils/aiGenerator';
import { compressImage } from '../../utils/compressor'; 

// Dynamic Content Safety Check loaded on demand only


const FILTERS = [
  { name: 'Normal', val: '' },
  { name: 'Vintage', val: 'sepia(0.5) contrast(1.2)' },
  { name: 'B&W', val: 'grayscale(1)' },
  { name: 'Vivid', val: 'saturate(2)' },
  { name: 'Cool', val: 'hue-rotate(30deg)' },
  { name: 'Warm', val: 'sepia(0.3) saturate(1.4)' },
];

export default function CreatePostModal({ 
  isOpen: propIsOpen, 
  open, 
  onClose, 
  onPosted, 
  onPostCreated, 
  initialData, 
  initialTab 
}) {
  const isOpen = propIsOpen !== undefined ? propIsOpen : Boolean(open);
  const notifyPosted = onPosted || onPostCreated;
  const [activeTab, setActiveTab] = useState('post'); 
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  
  // Draft State
  const [draftId, setDraftId] = useState(null);
  
  // Poll State
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '']);

  // Filter State
  const [filter, setFilter] = useState('');

  // Hashtag Autocomplete
  const [tagSuggestions, setTagSuggestions] = useState([]);
  const [isPaywalled, setIsPaywalled] = useState(false);
  const [unlockPrice, setUnlockPrice] = useState(10);

  // AI Creator Studio State
  const [selectedTone, setSelectedTone] = useState('obsidian');
  const [showAiStudio, setShowAiStudio] = useState(false);
  const [previousText, setPreviousText] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false); // '1:1' | '4:5' | '16:9'

  // Mood & Collaborators State
  const [showMoodBar, setShowMoodBar] = useState(false);
  const [mood, setMood] = useState('');
  const [collabQuery, setCollabQuery] = useState('');
  const [collabResults, setCollabResults] = useState([]);
  const [collaborators, setCollaborators] = useState([]);
  const [locationTag, setLocationTag] = useState('');
  const [altText, setAltText] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);

  const { add } = useToast();
  const currentUser = useSelector((s) => s.auth?.user);
  const draftKey = currentUser?._id ? `socialverse_draft_post_${currentUser._id}` : 'socialverse_draft_post';
  const previewObjectUrlRef = useRef(null);
  const tagDebounceRef = useRef(null);
  const emojiWrapRef = useRef(null);
  const imagePickerRef = useRef(null);
  const videoPickerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
        previewObjectUrlRef.current = null;
      }
      if (tagDebounceRef.current) clearTimeout(tagDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showEmojiPicker) return;
    const onOutside = (e) => {
      if (emojiWrapRef.current && !emojiWrapRef.current.contains(e.target)) {
        setShowEmojiPicker(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setShowEmojiPicker(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [showEmojiPicker]);

  // Auto-restore saved draft & Escape key listener
  useEffect(() => {
    if (!initialData && isOpen && !text) {
      const savedDraft = localStorage.getItem(draftKey);
      if (savedDraft) setText(savedDraft);
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && isOpen && !loading) {
        handleSubmit(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, draftKey]);

  // Auto-save draft
  useEffect(() => {
    if (text) {
      localStorage.setItem(draftKey, text);
    }
  }, [text, draftKey]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab === 'poll') setActiveTab('poll');
    else if (initialTab === 'reel') setActiveTab('reel');
    else if (initialTab === 'ai') {
      setActiveTab('post');
      setShowAiStudio(true);
    } else if (initialTab === 'photo') {
      setActiveTab('post');
      setTimeout(() => imagePickerRef.current?.click(), 120);
    } else if (initialTab === 'video') {
      setActiveTab('post');
      setTimeout(() => videoPickerRef.current?.click(), 120);
    } else if (initialTab === 'feeling') {
      setActiveTab('post');
      setShowMoodBar(true);
    } else if (initialTab) {
      setActiveTab('post');
    }
  }, [initialTab, isOpen]);

  // Debounced collaborator lookup
  useEffect(() => {
    if (!collabQuery.trim()) {
      setCollabResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await API.get(`/users/search?q=${encodeURIComponent(collabQuery.trim())}`);
        const list = Array.isArray(res.data) ? res.data : (res.data?.users || []);
        setCollabResults(
          list.filter((u) => String(u._id) !== String(currentUser?._id) && !collaborators.some((c) => String(c._id) === String(u._id)))
        );
      } catch (_) {
        setCollabResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [collabQuery, collaborators, currentUser?._id]);

  // 🔥 EFFECT: Load Initial Data (Drafts/Reposts/AI Prompt)
  useEffect(() => {
    if (initialData) {
        setText(initialData.content || (typeof initialData === 'string' ? initialData : ''));
        if (initialData.openAiStudio) setShowAiStudio(true);
        if (initialData.isDraft) setDraftId(initialData._id); // Track draft ID
    } else if (!isOpen) {
        // Reset on close
        setText(''); 
        setFiles([]); 
        setPreviewUrl(null);
        setPollQ(''); 
        setPollOpts(['','']); 
        setFilter(''); 
        setTagSuggestions([]); 
        setDraftId(null);
        setShowAiStudio(false);
        setPreviousText('');
        setShowMoodBar(false);
        setMood('');
        setCollaborators([]);
        setCollabQuery('');
        setCollabResults([]);
        setIsPaywalled(false);
    }
  }, [isOpen, initialData]);

  // 🔥 Handle File Selection with Reliable Instant Preview
  const handleFileSelect = (e, type) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;

    const oversized = selectedFiles.find((f) => f.size > 50 * 1024 * 1024);
    if (oversized) {
      add('File size must be 50MB or less.', { type: 'error' });
      e.target.value = '';
      return;
    }

    const file = selectedFiles[0];
    setFiles(selectedFiles);

    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }

    // Instant zero-copy object URL preview with immediate FileReader base64 fallback
    try {
      const instantUrl = URL.createObjectURL(file);
      previewObjectUrlRef.current = instantUrl;
      setPreviewUrl(instantUrl);
    } catch (_) {}

    // Concurrently generate persistent Base64 Data URL for 100% mobile WebView compatibility
    if (file && typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) setPreviewUrl(ev.target.result);
      };
      reader.readAsDataURL(file);
    }

    // Background safety check without locking submit
    if (type === 'image') {
      import('../../utils/contentSafety').then(({ checkImageSafety }) => {
        const img = new Image();
        const safetyUrl = URL.createObjectURL(file);
        img.onload = async () => {
          try {
            const isUnsafe = await checkImageSafety(img);
            if (isUnsafe) {
              add("Warning: Image flagged by content safety filter.", { type: 'warning' });
            }
          } catch (_) {}
          URL.revokeObjectURL(safetyUrl);
        };
        img.onerror = () => URL.revokeObjectURL(safetyUrl);
        img.src = safetyUrl;
      }).catch(() => {});
    }
  };

  // Handle Hashtag Detection (debounced)
  const handleTextChange = (e) => {
    const val = e.target.value;
    setText(val);

    if (tagDebounceRef.current) clearTimeout(tagDebounceRef.current);

    const words = val.split(/[\s\n]+/);
    const lastWord = words[words.length - 1];

    if (lastWord.startsWith('#') && lastWord.length > 1) {
      const query = lastWord.slice(1);
      tagDebounceRef.current = setTimeout(async () => {
        try {
          const res = await API.get(`/tags/search?q=${encodeURIComponent(query)}`);
          setTagSuggestions(res.data || []);
        } catch (_) { /* silent fail */ }
      }, 250);
    } else {
      setTagSuggestions([]);
    }
  };

  const insertTag = (tag) => {
    const words = text.split(/[\s\n]+/);
    words.pop(); 
    const newText = words.join(' ') + ' #' + tag + ' ';
    setText(newText);
    setTagSuggestions([]);
  };

  const handleMagicWrite = async (customTone = selectedTone) => {
    setAiLoading(true);
    try {
      setPreviousText(text);
      const caption = await generateCaption(text, customTone); 
      setText(caption);
      add(`AI composed in ${customTone} tone!`, { type: 'success' });
    } catch(e) {
      add("AI unavailable", { type: 'error' });
    } finally {
      setAiLoading(false);
    }
  };

  const handleAppendSmartTags = () => {
    const tags = generateSmartTags(text);
    const tagStr = tags.map(t => `#${t}`).join(' ');
    setText(prev => (prev ? `${prev.trim()}\n\n${tagStr}` : tagStr));
    add("Smart hashtags appended!", { type: 'info' });
  };

  const handleSubmit = async (isSaveDraft = false) => {
    if (text.length > 2200) {
      add('Post text exceeds 2,200 characters.', { type: 'error' });
      return;
    }
    setLoading(true);
    try {
      const fd = new FormData();

      let createdItem = null;

      if (activeTab === 'poll') {
        const cleanQ = pollQ.trim();
        const cleanedOpts = Array.from(new Set(pollOpts.map((o) => o.trim()).filter(Boolean)));
        if (!cleanQ || cleanedOpts.length < 2) {
          throw new Error("Poll needs a question and at least 2 distinct choices");
        }
        const res = await API.post('/polls', { question: cleanQ, options: cleanedOpts });
        createdItem = res.data?.data || res.data;
        if (createdItem && createdItem._id) {
          window.dispatchEvent(new CustomEvent('post:created', { detail: createdItem }));
        }
      } 
      else if (activeTab === 'reel') {
         if (files.length === 0) throw new Error("Video required for Reel");
         fd.append('video', files[0]);
         fd.append('caption', text);
         const res = await API.post('/reels/upload', fd);
         createdItem = res.data?.data || res.data;
      } 
      else {
         fd.append('content', text);
         fd.append('isDraft', isSaveDraft);
         fd.append('isPaywalled', isPaywalled);
         fd.append('unlockPrice', unlockPrice);
         if (filter) fd.append('filter', filter);
         if (aspectRatio) fd.append('aspectRatio', aspectRatio);
         if (mood) fd.append('mood', mood);
         if (locationTag.trim()) fd.append('location', locationTag.trim());
         if (altText.trim()) fd.append('mediaAlt', JSON.stringify([altText.trim()]));
         fd.append('allowDownload', String(allowDownload));
         if (collaborators.length > 0) {
           fd.append('collaborators', JSON.stringify(collaborators.map((c) => c._id)));
         }
         
         for (const f of files) {
             let processed = f;
             const isVid = f.type?.startsWith('video/');
             const isAnimated = f.type === 'image/gif' || f.type === 'image/webp';
             if (!isVid && !isAnimated) {
               try { processed = await compressImage(f); } catch (_) { processed = f; }
             }
             const fallbackName = isVid ? 'video.mp4' : 'image.jpg';
             fd.append('media', processed, f.name || fallbackName);
         }

         const res = draftId
           ? await API.put(`/posts/${draftId}`, fd)
           : await API.post('/posts', fd);
         createdItem = res.data?.data || res.data;
         if (createdItem && createdItem._id) {
           window.dispatchEvent(new CustomEvent(draftId ? 'post:updated' : 'post:created', { detail: createdItem }));
         }
      }

      if (!isSaveDraft) {
        localStorage.removeItem(draftKey);
      }
      if (notifyPosted) notifyPosted(createdItem);
      setText('');
      setFiles([]);
      setPreviewUrl(null);
      setFilter('');
      setIsPaywalled(false);
      setMood('');
      setShowMoodBar(false);
      setCollaborators([]);
      setCollabQuery('');
      setCollabResults([]);
      setLocationTag('');
      setAltText('');
      setAllowDownload(true);
      setPollQ('');
      setPollOpts(['', '']);
      onClose();
      add(isSaveDraft ? 'Draft saved!' : 'Posted successfully!', { type: 'success' });
    } catch(err) {
      console.error(err);
      add(err.response?.data?.message || err.message || "Failed to post", { type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div 
        initial={{ scale: 0.95, opacity: 0 }} 
        animate={{ scale: 1, opacity: 1 }} 
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-[#070B14] border border-[rgba(226,232,240,0.16)] rounded-[24px] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden max-h-[90vh] overflow-y-auto custom-scrollbar text-[#F8FAFC]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[rgba(226,232,240,0.1)] flex justify-between items-center bg-[#04070D] sticky top-0 z-10">
          <h3 className="font-display font-bold text-lg text-center w-full text-[#F8FAFC]">Create Content</h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-white/[0.08] text-[#CBD5E1]/60 hover:text-white absolute right-4 transition-colors"><FaTimes /></button>
        </div>

        <div className="p-5">
          {/* Tabs */}
          <div className="flex gap-2 mb-4 bg-[#04070D] p-1.5 rounded-[14px] border border-[rgba(226,232,240,0.1)]">
            {['post', 'reel', 'poll'].map(tab => (
              <button 
                key={tab}
                onClick={() => {
                  if (tab !== activeTab) {
                    if (previewObjectUrlRef.current) {
                      URL.revokeObjectURL(previewObjectUrlRef.current);
                      previewObjectUrlRef.current = null;
                    }
                    setFiles([]);
                    setPreviewUrl(null);
                    setActiveTab(tab);
                  }
                }}
                className={`flex-1 py-2 rounded-[10px] text-sm font-semibold capitalize transition-all ${
                  activeTab === tab 
                    ? 'bg-gradient-to-r from-[#1D4ED8]/25 to-[#00F2FE]/20 border border-[rgba(226,232,240,0.15)] text-[#00F2FE] font-bold shadow-sm' 
                    : 'text-[#CBD5E1]/60 hover:text-[#F8FAFC]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* User Info */}
          <div className="flex items-center gap-3 mb-4">
            <UserAvatar src={currentUser?.avatar} name={currentUser?.name} className="w-10 h-10 border border-[rgba(226,232,240,0.15)]" />
            <div>
              <div className="font-bold text-sm text-[#F8FAFC]">{currentUser?.name || 'You'}</div>
              <div className="flex items-center gap-1 text-xs text-[#CBD5E1]/70 bg-[#04070D] border border-[rgba(226,232,240,0.1)] px-2 py-0.5 rounded cursor-pointer mt-0.5">
                <FaGlobeAmericas /> Public
              </div>
            </div>
          </div>

          {/* --- POLL UI --- */}
          {activeTab === 'poll' ? (
            <div className="space-y-3">
              <input 
                className="w-full p-3 rounded-[14px] border border-[rgba(226,232,240,0.14)] bg-[#04070D] text-[#F8FAFC] placeholder-[#CBD5E1]/40 outline-none focus:ring-1 focus:ring-[#00F2FE] transition-all" 
                placeholder="Ask a question..." 
                value={pollQ} 
                onChange={e=>setPollQ(e.target.value)} 
              />
              {pollOpts.map((o,i)=>(
                <input 
                  key={i} 
                  className="w-full p-2.5 rounded-[12px] border border-[rgba(226,232,240,0.14)] bg-[#04070D] text-[#F8FAFC] placeholder-[#CBD5E1]/40 outline-none focus:ring-1 focus:ring-[#00F2FE] transition-all" 
                  placeholder={`Option ${i+1}`} 
                  value={o} 
                  onChange={e=>{ const newOpts=[...pollOpts]; newOpts[i]=e.target.value; setPollOpts(newOpts); }} 
                />
              ))}
              <button type="button" onClick={()=>setPollOpts([...pollOpts,''])} className="text-sm text-[#00F2FE] font-bold hover:underline">+ Add Option</button>
            </div>
          ) : (
            /* --- POST / REEL UI --- */
            <>
              <div className="relative">
                <div className="relative">
                  <textarea 
                    value={text}
                    onChange={handleTextChange}
                    maxLength={2200}
                    placeholder={activeTab === 'reel' ? "Describe your reel..." : "What's on your mind? (Try typing #)"}
                    className="w-full h-24 bg-transparent text-lg resize-none outline-none placeholder-[#CBD5E1]/40 text-[#F8FAFC]"
                  />
                  <div className={`text-right text-[11px] font-mono ${text.length > 2100 ? 'text-amber-400' : 'text-[#CBD5E1]/50'}`}>
                    {text.length} / 2200
                  </div>
                </div>
                
                {/* Autocomplete Dropdown */}
                {tagSuggestions.length > 0 && (
                    <div className="absolute z-10 bg-[#070B14] border border-[rgba(226,232,240,0.14)] shadow-2xl rounded-xl p-2 mt-1 left-0 w-64 max-h-40 overflow-y-auto">
                        {tagSuggestions.map(tag => (
                            <button key={tag} onClick={() => insertTag(tag)} className="block w-full text-left px-3 py-2 hover:bg-white/[0.06] rounded text-sm text-[#00F2FE] font-medium transition">
                                #{tag}
                            </button>
                        ))}
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeTab === 'post' && (
                      <button
                        type="button"
                        onClick={() => setShowMoodBar((prev) => !prev)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                          showMoodBar || mood
                            ? 'bg-[#00F2FE]/15 text-[#00F2FE] border-[#00F2FE]/40'
                            : 'border-[rgba(226,232,240,0.14)] text-[#CBD5E1]/70 hover:text-white'
                        }`}
                      >
                        {mood ? `Mood: ${mood}` : '+ Mood'}
                      </button>
                    )}
                    {collaborators.map((c) => (
                      <span
                        key={c._id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#1D4ED8]/20 text-[#00F2FE] border border-[#00F2FE]/30"
                      >
                        @{c.username || c.name}
                        <button
                          type="button"
                          onClick={() => setCollaborators((prev) => prev.filter((item) => String(item._id) !== String(c._id)))}
                          className="hover:text-white ml-0.5"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    {previousText && previousText !== text && (
                      <button
                        type="button"
                        onClick={() => {
                          setText(previousText);
                          setPreviousText('');
                        }}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-white/15 text-[#CBD5E1] hover:text-white transition"
                      >
                        Undo AI Rewrite
                      </button>
                    )}
                    <button 
                      type="button"
                      onClick={() => setShowAiStudio(prev => !prev)}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition border ${
                        showAiStudio 
                          ? 'bg-[#D4AF37]/20 text-[#D4AF37] border-[#D4AF37]/50 shadow-[0_0_12px_rgba(212,140,123,0.3)]' 
                          : 'border-[rgba(226,232,240,0.14)] text-[#CBD5E1]/70 hover:text-[#D4AF37]'
                      }`}
                    >
                      <FaMagic className={aiLoading ? "animate-spin text-[#D4AF37]" : "text-[#D4AF37]"} />
                      <span>AI Studio</span>
                    </button>
                  </div>
                </div>

                {(showMoodBar || activeTab === 'post') && showMoodBar && (
                  <div className="mb-3 p-3 rounded-2xl bg-[#04070D] border border-[rgba(226,232,240,0.12)] space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {['✨ Inspired', '🚀 Building', '🎧 Vibing', '☕ Chilling', '🔥 Focused', '✈️ Traveling'].map((mOpt) => (
                        <button
                          key={mOpt}
                          type="button"
                          onClick={() => setMood((prev) => (prev === mOpt ? '' : mOpt))}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                            mood === mOpt
                              ? 'bg-[#00F2FE]/20 border-[#00F2FE] text-[#00F2FE]'
                              : 'border-white/10 bg-[#070B14] text-[#CBD5E1] hover:border-white/30'
                          }`}
                        >
                          {mOpt}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={collabQuery}
                        onChange={(e) => setCollabQuery(e.target.value)}
                        placeholder="Invite collaborator by @username or name..."
                        className="w-full rounded-xl border border-white/10 bg-[#070B14] px-3 py-1.5 text-xs text-white placeholder-[#CBD5E1]/40 outline-none focus:border-[#00F2FE]"
                      />
                      {collabResults.length > 0 && (
                        <div className="mt-1 max-h-32 overflow-y-auto rounded-xl border border-white/15 bg-[#070B14] p-1">
                          {collabResults.slice(0, 5).map((u) => (
                            <button
                              key={u._id}
                              type="button"
                              onClick={() => {
                                setCollaborators((prev) => [...prev, u]);
                                setCollabQuery('');
                                setCollabResults([]);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-white/[0.06]"
                            >
                              <UserAvatar src={u.avatar} name={u.name} className="w-6 h-6" />
                              <span className="font-semibold text-white">{u.name}</span>
                              <span className="text-[#CBD5E1]/60">@{u.username || 'creator'}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Expanded AI Creator Studio Panel */}
                {showAiStudio && (
                  <motion.div 
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-3 p-3.5 rounded-2xl bg-[#04070D] border border-[rgba(226,232,240,0.12)] space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1]/70">
                        AI Tone & Voice
                      </span>
                      <span className="text-[10px] text-[#0F766E] font-medium flex items-center gap-1">
                        🛡️ 99.4% Safety Cleared
                      </span>
                    </div>

                    {/* Tone Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {AI_TONES.map(tone => (
                        <button
                          key={tone.id}
                          type="button"
                          onClick={() => {
                            setSelectedTone(tone.id);
                            handleMagicWrite(tone.id);
                          }}
                          disabled={aiLoading}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-medium transition ${
                            selectedTone === tone.id
                              ? 'bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] text-white font-bold shadow-sm'
                              : 'bg-[#070B14] text-[#CBD5E1] border border-[rgba(226,232,240,0.12)] hover:border-[#00F2FE]/40'
                          }`}
                        >
                          <span>{tone.icon}</span>
                          <span>{tone.label}</span>
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <button
                        type="button"
                        onClick={handleAppendSmartTags}
                        className="text-[#D4AF37] hover:underline font-semibold flex items-center gap-1"
                      >
                        🏷️ Append Smart Hashtags
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMagicWrite(selectedTone)}
                        disabled={aiLoading}
                        className="text-[#00F2FE] hover:underline font-bold"
                      >
                        {aiLoading ? 'Crafting...' : '✨ Rewrite Draft'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Media Preview */}
              {files.length > 0 && (
                <div className="mb-4">
                  {/* Aspect Ratio Toggle Bar */}
                  <div className="flex items-center justify-between pb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1]/60">
                      Framing Ratio
                    </span>
                    <div className="flex gap-1.5 bg-[#04070D] p-1 rounded-lg border border-white/10 text-xs">
                      {['1:1', '4:5', '16:9'].map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setAspectRatio(ratio)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                            aspectRatio === ratio
                              ? 'bg-[#00F2FE]/20 text-[#00F2FE] border border-[#00F2FE]/40'
                              : 'text-white/60 hover:text-white'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`relative w-full rounded-xl overflow-hidden border border-[rgba(226,232,240,0.14)] bg-black group ${
                    aspectRatio === '1:1' ? 'h-64 sm:h-72' : aspectRatio === '4:5' ? 'h-80 sm:h-96' : 'h-48 sm:h-56'
                  }`}>
                    <button onClick={() => { setFiles([]); setPreviewUrl(null); }} className="absolute top-2 right-2 bg-black/60 text-white p-1.5 rounded-full z-20 hover:bg-black/90 transition cursor-pointer"><FaTimes /></button>
                    {files[0]?.type?.includes('video') ? (
                      previewUrl ? (
                        <video src={previewUrl} className="h-full w-full object-cover" controls />
                      ) : (
                        <div className="flex items-center justify-center h-full w-full"><div className="w-8 h-8 border-2 border-[#00F2FE] border-t-transparent rounded-full animate-spin" /></div>
                      )
                    ) : (
                      previewUrl ? (
                        <img 
                          src={previewUrl} 
                          className={`h-full w-full ${aspectRatio === '1:1' ? 'object-cover' : 'object-contain'} transition-all duration-300`}
                          style={{ filter: filter }}
                          alt=""
                          onError={(e) => {
                            if (files[0] && !e.currentTarget.dataset.retried) {
                              e.currentTarget.dataset.retried = 'true';
                              try {
                                const reader = new FileReader();
                                reader.onload = (ev) => {
                                  if (ev.target?.result) {
                                    e.currentTarget.src = ev.target.result;
                                    setPreviewUrl(ev.target.result);
                                  }
                                };
                                reader.readAsDataURL(files[0]);
                              } catch (_) {}
                            }
                          }}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center h-full w-full gap-2 text-white/50">
                          <div className="w-8 h-8 border-2 border-[#00F2FE] border-t-transparent rounded-full animate-spin" />
                          <span className="text-xs">Loading preview...</span>
                        </div>
                      )
                    )}
                  </div>
                  {/* Filters */}
                  {!files[0].type.includes('video') && (
                    <div className="flex gap-3 overflow-x-auto py-3 no-scrollbar">
                      {FILTERS.map(f => (
                        <button key={f.name} onClick={() => setFilter(f.val)} className={`px-4 py-1 rounded-full text-xs font-bold border transition whitespace-nowrap ${filter === f.val ? 'bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] text-white border-transparent' : 'border-[rgba(226,232,240,0.14)] text-[#CBD5E1]/60 hover:border-[#00F2FE]'}`}>
                          {f.name}
                        </button>
                      ))}
                    </div>
                  )}

                  {!files[0].type.includes('video') && (
                    <input
                      type="text"
                      value={altText}
                      onChange={(e) => setAltText(e.target.value)}
                      maxLength={300}
                      placeholder="Accessibility Alt Text (describe this image for screen readers)"
                      className="w-full rounded-xl border border-white/10 bg-[#04070D] px-3 py-2 text-xs text-white placeholder-[#CBD5E1]/40 outline-none focus:border-[#00F2FE]"
                    />
                  )}
                </div>
              )}

              {activeTab === 'post' && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={locationTag}
                    onChange={(e) => setLocationTag(e.target.value)}
                    maxLength={120}
                    placeholder="Add location tag (e.g. Mumbai, India)"
                    className="rounded-xl border border-white/10 bg-[#04070D] px-3 py-2 text-xs text-white placeholder-[#CBD5E1]/40 outline-none focus:border-[#00F2FE]"
                  />
                  <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#04070D] px-3 py-2 text-xs text-[#CBD5E1] cursor-pointer">
                    <span>Allow Media Download</span>
                    <input
                      type="checkbox"
                      checked={allowDownload}
                      onChange={(e) => setAllowDownload(e.target.checked)}
                      className="h-4 w-4 accent-[#00F2FE]"
                    />
                  </label>
                </div>
              )}

              {/* Tools Bar */}
              <div className="flex justify-between items-center border p-3 rounded-xl border-[rgba(226,232,240,0.14)] bg-[#04070D] mt-2">
                <span className="text-sm font-medium text-[#CBD5E1]/70">
                    {loading ? 'Checking...' : 'Add to your post'}
                </span>
                <div className="flex gap-3 text-xl">
                  {/* Image Upload Input */}
                  <label className={`cursor-pointer text-[#00F2FE] hover:bg-white/[0.06] p-2 rounded-full transition ${loading ? 'opacity-50 pointer-events-none' : ''}`}>
                    <FaImage />
                    <input 
                        ref={imagePickerRef}
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        multiple={activeTab!=='reel'} 
                        onChange={e => handleFileSelect(e, 'image')}
                    />
                  </label>
                  
                  {/* Video Upload Input */}
                  <label className={`cursor-pointer text-[#10B981] hover:bg-white/[0.06] p-2 rounded-full transition ${loading ? 'opacity-50 pointer-events-none' : ''}`}>
                    <FaVideo />
                    <input 
                        ref={videoPickerRef}
                        type="file" 
                        accept="video/*" 
                        className="hidden" 
                        onChange={e => handleFileSelect(e, 'video')}
                    />
                  </label>
                  
                  {activeTab !== 'reel' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPaywalled(!isPaywalled)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        isPaywalled 
                          ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F4D49A]' 
                          : 'border-white/10 bg-white/5 text-[#CBD5E1]/60 hover:text-white'
                      }`}
                    >
                      <FaMagic size={11} className={isPaywalled ? "text-[#F4D49A]" : ""} />
                      <span>{isPaywalled ? `${unlockPrice} Coins Paywall` : 'VIP Paywall'}</span>
                    </button>
                    {isPaywalled && (
                      <input
                        type="number"
                        min="1"
                        max="1000"
                        value={unlockPrice}
                        onChange={(e) => setUnlockPrice(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        className="w-16 rounded-xl border border-white/15 bg-[#04070D] px-2 py-1 text-center text-xs font-bold text-[#F4D49A] outline-none"
                      />
                    )}
                  </div>
                  )}
                  <div className="relative" ref={emojiWrapRef}>
                    {showEmojiPicker && (
                      <div className="absolute bottom-10 right-0 z-30 flex flex-wrap gap-1.5 p-2 bg-[#04070D] border border-white/10 rounded-xl shadow-2xl w-[min(18rem,calc(100vw-3rem))]">
                        {['🔥', '✨', '💎', '🚀', '👑', '💯', '❤️', '🙌', '💡', '⚡', '😍', '👏'].map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => setText((prev) => (prev ? prev + ' ' + emoji : emoji))}
                            className="text-lg hover:scale-125 transition-transform p-1 cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                    <button 
                      type="button"
                      onClick={() => setActiveTab('poll')}
                      title="Create Poll"
                      className="text-[#D4AF37] hover:bg-white/[0.06] p-2 rounded-full transition cursor-pointer"
                    >
                      <FaPoll />
                    </button>
                    <button 
                      type="button"
                      onClick={() => setShowEmojiPicker((prev) => !prev)}
                      title="Insert Emoji"
                      className="text-[#CBD5E1] hover:bg-white/[0.06] p-2 rounded-full transition cursor-pointer"
                    >
                      <FaSmile />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="flex gap-3 mt-6">
            {/* Draft Button (Only for posts) */}
            {activeTab === 'post' && (
                <button 
                    disabled={loading || !text}
                    onClick={() => handleSubmit(true)} 
                    className="flex-1 py-3 rounded-xl border border-[rgba(226,232,240,0.14)] bg-white/[0.06] text-[#CBD5E1] font-bold hover:bg-white/[0.1] transition-colors"
                >
                    Save Draft
                </button>
            )}
            
            {/* Post Button */}
            <button 
                disabled={loading || text.length > 2200 || (activeTab==='poll' ? !pollQ : (!text && files.length === 0))}
                onClick={() => handleSubmit(false)}
                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#00F2FE] hover:opacity-95 text-white font-bold disabled:opacity-50 transition shadow-sapphireGlow"
            >
                {loading ? 'Processing...' : 'Post'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
