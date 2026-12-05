// frontend/src/components/posts/PostCard.jsx
import React, { useState, useEffect, useRef, forwardRef } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { formatDistanceToNow } from "date-fns";
import { 
  IoHeart, 
  IoHeartOutline, 
  IoChatbubbleOutline, 
  IoShareSocialOutline, 
  IoBookmarkOutline, 
  IoBookmark, 
  IoEllipsisHorizontal, 
  IoPlay, 
  IoVolumeMute, 
  IoVolumeHigh,
  IoEyeOutline,
  IoChevronBack,
  IoChevronForward,
  IoLanguageOutline
} from "react-icons/io5";
import { motion, AnimatePresence } from "framer-motion";
import API from "../../services/api";
import { useSocket } from "../../contexts/SocketContext";

import { useToast } from "../ui/ToastProvider";
import UserAvatar from "../ui/UserAvatar";
import { FaGem, FaLock, FaCoins } from "react-icons/fa";
import TipModal from "../wallet/TipModal";
import Lightbox from "../ui/Lightbox";
import LinkPreviewCard from "../ui/LinkPreviewCard";
import PostActionSheet from "./PostActionSheet";
import ShareModal from "./ShareModal";
import { getImageUrl } from "../../utils/imageUtils";
import { playCyberClick, playHeartPop, playSuccessChord } from "../../utils/soundEffects";
import { trackPostView } from "../../utils/viewTracker";

// Global session registry to prevent redundant network view calls on scrolls & re-renders
const viewedPostsSession = new Set();

const hasUserId = (list, uid) =>
  Boolean(uid) && Array.isArray(list) && list.some((entry) => String(entry?._id || entry) === String(uid));

const formatCountdown = (targetIso, nowMs) => {
  if (!targetIso) return null;
  const diffSec = Math.max(0, Math.floor((new Date(targetIso).getTime() - nowMs) / 1000));
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d)}D : ${pad(h)}H : ${pad(m)}M : ${pad(s)}S`;
};

const PostCard = forwardRef(({ post }, ref) => {
  const { user } = useSelector((s) => s.auth);
  const { socket } = useSocket();
  const { add: toast } = useToast();

  // Local State
  const [localPost, setLocalPost] = useState(post);
  const [isLiked, setIsLiked] = useState(() => hasUserId(post.likes, user?._id));
  const [reactionEmoji, setReactionEmoji] = useState(null);
  const [isTranslated, setIsTranslated] = useState(false);
  const [translatedText, setTranslatedText] = useState(null);
  const [showReactions, setShowReactions] = useState(false);
  const [likeCount, setLikeCount] = useState(post.likesCount ?? post.likes?.length ?? 0);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount ?? post.comments?.length ?? 0);
  const [isSaved, setIsSaved] = useState(Boolean(post.isSaved || post.saved)); 
  const [showHeartOverlay, setShowHeartOverlay] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [lightboxImg, setLightboxImg] = useState(null);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Video State
  const videoRef = useRef(null);
  const internalCardRef = useRef(null);
  const heartTimerRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [showTipModal, setShowTipModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isReminded, setIsReminded] = useState(() => Boolean(post.isReminded || hasUserId(post.remindedBy, user?._id)));
  const [touchStartX, setTouchStartX] = useState(null);
  const [showCommunityNotes, setShowCommunityNotes] = useState(false);
  const [communityNotes, setCommunityNotes] = useState([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [newNoteText, setNewNoteText] = useState("");
  const [noteCount, setNoteCount] = useState(Number(post.communityNoteCount || 0));

  const toggleCommunityNotes = async () => {
    const next = !showCommunityNotes;
    setShowCommunityNotes(next);
    if (next && communityNotes.length === 0 && cleanPostId && !String(cleanPostId).startsWith("showcase_")) {
      setLoadingNotes(true);
      try {
        const res = await API.get(`/posts/${cleanPostId}/community-notes`);
        const list = Array.isArray(res.data?.notes) ? res.data.notes : [];
        setCommunityNotes(list);
        setNoteCount(list.length);
      } catch (_) {}
      finally {
        setLoadingNotes(false);
      }
    }
  };

  const handleAddCommunityNote = async (e) => {
    e.preventDefault();
    if (!newNoteText.trim() || String(cleanPostId).startsWith("showcase_")) return;
    try {
      const res = await API.post(`/posts/${cleanPostId}/community-notes`, { text: newNoteText.trim() });
      const created = res.data?.note;
      if (created) {
        setCommunityNotes((prev) => [created, ...prev]);
        setNoteCount((c) => c + 1);
      }
      setNewNoteText("");
      toast("Community context note added", { type: "success" });
    } catch (err) {
      toast(err?.response?.data?.message || "Could not add community note", { type: "error" });
    }
  };

  const handleVoteNote = async (noteId, vote) => {
    try {
      const res = await API.post(`/posts/community-notes/${noteId}/vote`, { vote });
      const updated = res.data?.note;
      if (updated) {
        setCommunityNotes((prev) => prev.map((n) => (n._id === noteId ? updated : n)));
      }
    } catch (err) {
      toast(err?.response?.data?.message || "Vote failed", { type: "error" });
    }
  };

  const cleanPostId = post?._id ? String(post._id).split('_loop_')[0] : post?._id;
  const isMine = Boolean(post.user?._id && user?._id && String(post.user._id) === String(user._id));
  const isPaywalledLocked =
    Boolean(localPost.isPaywalled) &&
    !isMine &&
    !hasUserId(localPost.unlockedBy, user?._id);
  const isDropLocked =
    Boolean(localPost.isDropLocked || (localPost.isDrop && localPost.scheduledAt && new Date(localPost.scheduledAt) > new Date(nowMs))) &&
    !isMine;

  const handleUnlockPost = async (e) => {
    e?.stopPropagation();
    try {
      setIsUnlocking(true);
      playCyberClick();
      const res = await API.post('/posts/' + cleanPostId + '/unlock');
      playSuccessChord();
      toast('VIP Content unlocked!', { type: 'success' });
      const unlockedData = res.data?.post || res.data?.data;
      setLocalPost((prev) => ({
        ...prev,
        ...(unlockedData || {}),
        isPaywalled: false,
        unlockedBy: [...(prev.unlockedBy || []), user?._id]
      }));
    } catch (err) {
      toast(err.response?.data?.message || 'Insufficient coin balance to unlock', { type: 'error' });
    } finally {
      setIsUnlocking(false);
    }
  };

  // Poll Calculation (supports both votes array & pre-aggregated server count)
  const totalVotes = localPost.poll?.options?.reduce(
    (sum, opt) => sum + Math.max(opt.count || 0, opt.votes?.length || 0),
    0
  ) || 0;

  // Sync props & external post:updated / post:commentCountDelta / socket post:published events
  useEffect(() => {
    setLocalPost(post);
    setActiveImgIdx(0);
    setIsLiked(hasUserId(post.likes, user?._id));
    setLikeCount(post.likesCount ?? post.likes?.length ?? 0);
    setCommentsCount(post.commentsCount ?? post.comments?.length ?? 0);
    setIsSaved(Boolean(post.isSaved || post.saved));
    setIsReminded(Boolean(post.isReminded || hasUserId(post.remindedBy, user?._id)));
  }, [post, user?._id]);

  useEffect(() => {
    if (!localPost.isDropLocked && !(localPost.isDrop && localPost.scheduledAt && new Date(localPost.scheduledAt) > new Date())) {
      return undefined;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [localPost.isDropLocked, localPost.isDrop, localPost.scheduledAt]);

  useEffect(() => {
    const onUpdated = (e) => {
      const updated = e.detail;
      if (updated && String(updated._id) === String(cleanPostId)) {
        setLocalPost((prev) => ({ ...prev, ...updated }));
      }
    };
    const onCommentDelta = (e) => {
      const detail = e.detail;
      if (!detail || String(detail.postId) !== String(cleanPostId)) return;
      setCommentsCount((prev) => Math.max(0, prev + Number(detail.delta || 0)));
    };
    const onDropPublished = (publishedPost) => {
      if (publishedPost && String(publishedPost._id) === String(cleanPostId)) {
        setLocalPost((prev) => ({ ...prev, ...publishedPost, isDropLocked: false, status: 'published' }));
      }
    };
    window.addEventListener('post:updated', onUpdated);
    window.addEventListener('post:commentCountDelta', onCommentDelta);
    socket?.on?.('post:published', onDropPublished);
    return () => {
      window.removeEventListener('post:updated', onUpdated);
      window.removeEventListener('post:commentCountDelta', onCommentDelta);
      socket?.off?.('post:published', onDropPublished);
      if (heartTimerRef.current) clearTimeout(heartTimerRef.current);
    };
  }, [cleanPostId, socket]);

  // Global video playback coordination so only one feed video plays at a time
  useEffect(() => {
    const onOtherVideoPlay = (e) => {
      if (e.detail !== cleanPostId && videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener('post:video-play', onOtherVideoPlay);
    return () => window.removeEventListener('post:video-play', onOtherVideoPlay);
  }, [cleanPostId]);

  // View Counter Effect (Deduplicated strictly by cleanPostId per session & skipped for non-ObjectIds)
  useEffect(() => {
    const isRealId = Boolean(cleanPostId && /^[a-f0-9]{24}$/i.test(String(cleanPostId)));
    if (!isRealId || viewedPostsSession.has(cleanPostId)) return undefined;
    const el = internalCardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;

    let timer = null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !viewedPostsSession.has(cleanPostId)) {
          timer = setTimeout(() => {
            if (!viewedPostsSession.has(cleanPostId)) {
              viewedPostsSession.add(cleanPostId);
              trackPostView(cleanPostId);
            }
          }, 800);
        } else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: 0.5 }
    );

    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [cleanPostId]);



  // Auto-pause video when scrolling away
  useEffect(() => {
    if (!videoRef.current) return;

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && !videoRef.current.paused) {
          videoRef.current.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.6 }
    );
    obs.observe(videoRef.current);
    return () => obs.disconnect();
  }, []);

  // --- HANDLERS ---

  const handleToggleTranslate = async () => {
    if (isTranslated) {
      setIsTranslated(false);
      return;
    }
    if (translatedText) {
      setIsTranslated(true);
      return;
    }
    try {
      const browserLang = (navigator.language || 'en').split('-')[0].toLowerCase();
      const targetLang = browserLang === 'en' ? 'en' : browserLang;
      const res = await API.post('/translate', { text: localPost.content, to: targetLang, targetLang });
      const translated = res.data?.translatedText || res.data?.text || res.data?.translation || localPost.content;
      setTranslatedText(translated);
      setIsTranslated(true);
    } catch (_) {
      setTranslatedText(localPost.content);
      setIsTranslated(true);
    }
  };
  const handleLike = async () => {
    playCyberClick();
    const prev = isLiked;
    setIsLiked(!prev);
    setLikeCount((c) => (prev ? c - 1 : c + 1));
    
    if (!prev) {
      if (window.navigator?.vibrate) window.navigator.vibrate(50);
    }

    if (!/^[a-f0-9]{24}$/i.test(String(cleanPostId || ''))) return;

    try {
      await API.put(`/posts/like/${cleanPostId}`);
    } catch {
      setIsLiked(prev);
      setLikeCount((c) => (prev ? c + 1 : c - 1));
    }
  };

  const handleDoubleTap = () => {
    window.getSelection?.()?.removeAllRanges?.();
    playHeartPop();
    if (!isLiked) handleLike();
    setShowHeartOverlay(true);
    if (heartTimerRef.current) clearTimeout(heartTimerRef.current);
    heartTimerRef.current = setTimeout(() => {
      setShowHeartOverlay(false);
    }, 850);
  };

  const handleSave = async () => {
    playCyberClick();
    const prev = isSaved;
    setIsSaved(!prev);
    if (!/^[a-f0-9]{24}$/i.test(String(cleanPostId || ''))) return;

    try {
      const res = await API.post(`/posts/${cleanPostId}/bookmark`);
      const savedState = res.data?.saved ?? !prev;
      setIsSaved(savedState);
      toast(savedState ? "Saved" : "Removed from saved", { type: "success" });
    } catch {
      setIsSaved(prev);
    }
  };

  const handleShare = () => {
    setShowShareModal(true);
  };

  const handleRemindDrop = async (e) => {
    e?.stopPropagation();
    if (!/^[a-f0-9]{24}$/i.test(String(cleanPostId || ''))) return;
    try {
      const res = await API.post(`/posts/${cleanPostId}/remind`);
      const reminded = Boolean(res.data?.reminded ?? !isReminded);
      setIsReminded(reminded);
      toast(reminded ? "Drop reminder enabled!" : "Drop reminder removed", { type: "success" });
    } catch (_) {
      toast("Could not toggle drop reminder", { type: "error" });
    }
  };

  const handleVote = async (index) => {
    try {
      playSuccessChord();
      const uid = user?._id || "guest_user";
      setLocalPost((prev) => {
        if (!prev?.poll?.options) return prev;
        const newOptions = prev.poll.options.map((opt, i) => {
          const prevVotes = Array.isArray(opt.votes) ? opt.votes : [];
          const hadVote = prevVotes.some((v) => String(v) === String(uid));
          const filteredVotes = prevVotes.filter((v) => String(v) !== String(uid));
          let nextCount = typeof opt.count === "number" ? opt.count : prevVotes.length;
          if (hadVote) nextCount = Math.max(0, nextCount - 1);
          if (i === index) {
            filteredVotes.push(uid);
            nextCount += 1;
          }
          return { ...opt, votes: filteredVotes, count: nextCount };
        });
        return {
          ...prev,
          poll: { ...prev.poll, options: newOptions }
        };
      });
      toast("Vote recorded!", { type: "success" });
      if (post._id && !String(post._id).startsWith("showcase")) {
        await API.post(`/polls/${cleanPostId}/vote/${index}`);
      }
    } catch (_) {}
  };

  // Helper to render hashtags and mentions (handles wrapping punctuation safely)
  const renderContent = (txt) => {
    if (!txt) return null;
    return txt.split(/(\s+)/).map((p, i) => {
      const tagMatch = p.match(/^([^#a-zA-Z0-9_]*)#([a-zA-Z0-9_]{1,50})([^a-zA-Z0-9_]*)$/);
      if (tagMatch) {
        const [, lead, cleanTag, trail] = tagMatch;
        return (
          <React.Fragment key={i}>
            {lead}
            <Link
              to={`/tags/${cleanTag}`}
              className="text-primary font-bold hover:underline decoration-primary/50"
            >
              #{cleanTag}
            </Link>
            {trail}
          </React.Fragment>
        );
      }
      const mentionMatch = p.match(/^([^@a-zA-Z0-9_.]*)@([a-zA-Z0-9_.]{1,50})([^a-zA-Z0-9_.]*)$/);
      if (mentionMatch) {
        const [, lead, cleanHandle, trail] = mentionMatch;
        return (
          <React.Fragment key={i}>
            {lead}
            <Link
              to={`/profile/${cleanHandle}`}
              className="text-secondary font-bold hover:underline decoration-secondary/50"
            >
              @{cleanHandle}
            </Link>
            {trail}
          </React.Fragment>
        );
      }
      return p;
    });
  };

  return (
    <>
      <motion.div 
        ref={(node) => {
          internalCardRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        initial={{ opacity: 0, y: 16 }} 
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -16 }}
        transition={{ duration: 0.3 }}
        className="relative group overflow-hidden rounded-[26px] border border-[rgba(226,232,240,0.15)] bg-[#0A111E]/85 backdrop-blur-2xl shadow-[0_16px_48px_rgba(0,0,0,0.55)] p-5 md:p-6 mb-6 transition-all duration-240 hover:-translate-y-1 hover:border-[rgba(226,232,240,0.32)] hover:shadow-[0_20px_50px_rgba(0,0,0,0.7),0_0_25px_rgba(29,78,216,0.18)] group/card"
      >
        {/* === HEADER === */}
        <div className="flex justify-between items-center pb-4 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={post.user?._id ? `/profile/${post.user._id}` : "#"} className="flex items-center gap-3 group/user min-w-0">
              <div className="relative flex-shrink-0">
                {/* Masterpiece Signature Avatar Ring on Hover */}
                <div className="absolute -inset-0.5 bg-gradient-to-tr from-[#1D4ED8] via-[#052E24] to-[#D4AF37] rounded-full blur-[2px] opacity-0 group-hover/user:opacity-100 transition-opacity duration-300"/>
                <UserAvatar 
                  src={post.user?.avatar} 
                  name={post.user?.name || "Deleted User"} 
                  userId={post.user?._id}
                  disableLink
                  className="relative w-10 h-10 border border-[rgba(226,232,240,0.2)]" 
                />
              </div>
              <div className="leading-tight min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-display font-semibold text-[15px] text-[#F8FAFC] group-hover/user:text-[#00F2FE] transition-colors truncate">
                    {post.user?.name || "Deleted User"}
                  </p>
                  {localPost.metadata?.mood && (
                    <span className="inline-flex items-center rounded-full border border-[#00F2FE]/30 bg-[#00F2FE]/10 px-2 py-0.5 text-[10px] font-semibold text-[#00F2FE]">
                      feeling {localPost.metadata.mood}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-[#CBD5E1]/75 font-medium mt-0.5">
                  <span>{formatDistanceToNow(new Date(post.createdAt || Date.now()), { addSuffix: true })}</span>
                  {post.views > 0 && isMine && (
                    <span className="flex items-center gap-1 bg-[#070B14] border border-[rgba(226,232,240,0.12)] px-1.5 py-0.5 rounded-md text-[#CBD5E1]">
                      <IoEyeOutline /> {post.views}
                    </span>
                  )}
                </div>
              </div>
            </Link>

            {Array.isArray(localPost.collaborators) && localPost.collaborators.length > 0 && (
              <div className="hidden sm:flex items-center -space-x-2 pl-2 border-l border-white/10" title="Collaborators">
                {localPost.collaborators.slice(0, 3).map((collab) => (
                  <Link key={collab._id || collab} to={collab._id ? `/profile/${collab._id}` : "#"}>
                    <UserAvatar
                      src={collab.avatar}
                      name={collab.name || "Collaborator"}
                      disableLink
                      className="w-6 h-6 border border-[#00F2FE]/60"
                    />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <button 
            onClick={() => setShowActions(true)} 
            className="p-2 rounded-full text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#070B14] border border-transparent hover:border-[rgba(226,232,240,0.14)] transition-all cursor-pointer"
          >
            <IoEllipsisHorizontal size={20} />
          </button>
        </div>

        {/* === CONTENT TEXT === */}
        {post.content && (
          <div className="pb-2 text-[15px] leading-relaxed text-[#F8FAFC]/95 whitespace-pre-wrap relative z-10 selection:bg-[#1D4ED8]/40">
            {renderContent(isTranslated && translatedText ? translatedText : post.content)}
          </div>
        )}

        {post.content && post.content.trim().length > 3 && (
          <div className="pb-3 relative z-10 flex items-center">
            <button
              type="button"
              onClick={handleToggleTranslate}
              className="text-[11px] font-semibold text-[#00F2FE]/80 hover:text-[#00F2FE] flex items-center gap-1.5 transition cursor-pointer hover:underline"
            >
              <IoLanguageOutline size={14} />
              <span>{isTranslated ? 'Show Original' : 'Translate'}</span>
            </button>
          </div>
        )}
        
        {localPost.location && (
          <div className="pb-2 relative z-10 text-[11px] font-medium text-[#00F2FE]/80">
            📍 {localPost.location}
          </div>
        )}

        {!(localPost.images?.some(Boolean) || localPost.videos?.some(Boolean) || localPost.mediaUrl || localPost.image) && (
          <div className="pb-4 relative z-10">
            <LinkPreviewCard text={post.content} />
          </div>
        )}

        {/* === PREMIUM MEDIA SECTION === */}
        {((localPost.images && localPost.images.some(Boolean)) || localPost.mediaUrl || localPost.image || (localPost.videos && localPost.videos.some(Boolean)) || isDropLocked) && (
          <div
            className={`relative overflow-hidden rounded-[20px] border border-[rgba(226,232,240,0.15)] my-4 bg-black/40 z-10 cursor-pointer group/media select-none ${
              localPost.metadata?.aspectRatio === '4:5'
                ? 'aspect-[4/5] max-h-[540px]'
                : localPost.metadata?.aspectRatio === '1:1'
                ? 'aspect-square max-h-[540px]'
                : 'aspect-video'
            }`}
            onDoubleClick={handleDoubleTap}
            onTouchStart={(e) => setTouchStartX(e.touches?.[0]?.clientX ?? null)}
            onTouchEnd={(e) => {
              if (touchStartX === null) return;
              const endX = e.changedTouches?.[0]?.clientX ?? touchStartX;
              const dx = endX - touchStartX;
              const imgList = (localPost.images && localPost.images.length > 0) ? localPost.images.filter(Boolean) : [];
              if (imgList.length > 1 && Math.abs(dx) > 40) {
                setActiveImgIdx((prev) => dx < 0 ? (prev + 1) % imgList.length : (prev - 1 + imgList.length) % imgList.length);
              }
              setTouchStartX(null);
            }}
          >
            {/* Dark Red Heart Explosion Overlay */}
            <AnimatePresence>
              {showHeartOverlay && (
                <motion.div 
                  initial={{ scale: 0, opacity: 0, rotate: -25 }}
                  animate={{ scale: [0, 1.4, 1], opacity: [0, 1, 0.95], rotate: 0 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ type: "spring", damping: 14, stiffness: 220, duration: 0.7 }}
                  onAnimationComplete={() => setShowHeartOverlay(false)}
                  className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none"
                >
                  <IoHeart className="text-[#EF4444] drop-shadow-[0_0_45px_rgba(239,68,68,0.95)] text-9xl filter" />
                </motion.div>
              )}
            </AnimatePresence>

            {/* --- IMAGE RENDER (CAROUSEL) --- */}
            {((localPost.images && localPost.images.some(Boolean)) || localPost.image || localPost.mediaUrl) && (() => {
              const imgList = (localPost.images && localPost.images.some(Boolean))
                ? localPost.images.filter(Boolean)
                : [localPost.mediaUrl || localPost.image].filter(Boolean);
              const currentImg = imgList[activeImgIdx] || imgList[0];
              return (
                <div className="relative w-full h-full">
                  <img
                    src={getImageUrl(currentImg, "feed")}
                    alt={localPost.mediaAlt?.[activeImgIdx] || localPost.mediaAlt?.[0] || "Post media content"}
                    style={{ filter: localPost.metadata?.filter || undefined }}
                    onContextMenu={(e) => {
                      if (localPost.allowDownload === false) e.preventDefault();
                    }}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover/media:scale-[1.01]"
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1080&auto=format&fit=crop&q=85";
                    }}
                    onClick={() => setLightboxImg(currentImg)}
                  />

                  {imgList.length > 1 && (
                    <>
                      {/* Counter Badge */}
                      <div className="absolute top-3 right-3 z-20 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                        {activeImgIdx + 1}/{imgList.length}
                      </div>

                      {/* Prev Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveImgIdx((prev) => (prev === 0 ? imgList.length - 1 : prev - 1));
                        }}
                        className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-all hover:bg-black/80 hover:scale-110 active:scale-95"
                      >
                        <IoChevronBack size={18} />
                      </button>

                      {/* Next Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveImgIdx((prev) => (prev === imgList.length - 1 ? 0 : prev + 1));
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-all hover:bg-black/80 hover:scale-110 active:scale-95"
                      >
                        <IoChevronForward size={18} />
                      </button>

                      {/* Dots */}
                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-black/40 px-2 py-1 backdrop-blur-sm">
                        {imgList.map((_, dotIdx) => (
                          <div
                            key={dotIdx}
                            className={`h-1.5 rounded-full transition-all duration-300 ${
                              dotIdx === activeImgIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/50'
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {/* VIP Frosted Glass Paywall Overlay */}
            {isPaywalledLocked && (
              <div 
                onClick={(e) => e.stopPropagation()} 
                className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#04070D]/85 backdrop-blur-2xl p-6 text-center select-none"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F4D49A] shadow-[0_0_30px_rgba(212,140,123,0.3)] mb-3">
                  <FaLock size={22} className="animate-pulse" />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#D4AF37]">
                  VIP EXCLUSIVE CONTENT
                </span>
                <h4 className="text-base font-bold text-[#F7F7FC] mt-1 mb-1.5 font-display">
                  Curated Creator Paywall
                </h4>
                <p className="text-xs text-[#CBD5E1]/70 max-w-xs mb-4">
                  Unlock this exclusive media directly and support @{post.user?.username || 'creator'}.
                </p>
                <button
                  type="button"
                  onClick={handleUnlockPost}
                  disabled={isUnlocking}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FEF3C7] via-[#D4AF37] to-[#10B981] px-5 py-2.5 text-xs font-black text-[#04070D] shadow-lg shadow-[#D4AF37]/25 hover:scale-105 active:scale-95 transition cursor-pointer disabled:opacity-50"
                >
                  <FaCoins className="text-[#F4D49A]" />
                  <span>{isUnlocking ? 'Decrypting Access...' : 'Unlock for ' + (localPost.unlockPrice || 10) + ' Coins'}</span>
                </button>
              </div>
            )}

            {/* Creator Countdown Drop Teaser Overlay */}
            {isDropLocked && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#04070D]/85 backdrop-blur-2xl p-6 text-center select-none"
              >
                <span className="text-[10px] font-black uppercase tracking-widest text-[#00F2FE] mb-1">
                  SCHEDULED CREATOR DROP
                </span>
                <h4 className="text-base font-bold text-[#F7F7FC] font-display mb-2">
                  {localPost.teaserText || "Upcoming Exclusive Release"}
                </h4>
                {localPost.scheduledAt && (
                  <div className="mb-3 rounded-xl border border-[#00F2FE]/30 bg-[#070B14]/90 px-4 py-1.5 font-mono text-sm font-black tracking-wider text-[#00F2FE] shadow-[0_0_18px_rgba(0,242,254,0.2)]">
                    {formatCountdown(localPost.scheduledAt, nowMs)}
                  </div>
                )}
                <p className="text-[11px] text-[#CBD5E1]/75 mb-4">
                  Unlocks {localPost.scheduledAt ? new Date(localPost.scheduledAt).toLocaleString() : 'Soon'}
                </p>
                <button
                  type="button"
                  onClick={handleRemindDrop}
                  className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black transition cursor-pointer ${
                    isReminded
                      ? "bg-[#10B981]/25 border border-[#10B981]/50 text-[#10B981]"
                      : "bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] text-white shadow-lg shadow-[#00F2FE]/25 hover:scale-105"
                  }`}
                >
                  <span>{isReminded ? "✓ Reminder Active" : "🔔 Notify Me on Drop"}</span>
                </button>
              </div>
            )}

            {/* --- VIDEO RENDER --- */}
            {localPost.videos?.[0] && (
              <div className="relative w-full h-full bg-black">
                <video
                  ref={videoRef}
                  src={getImageUrl(localPost.videos[0])}
                  preload="metadata"
                  className="w-full h-full object-cover"
                  loop 
                  muted={muted} 
                  playsInline
                  onClick={() => {
                     if (videoRef.current.paused) {
                       window.dispatchEvent(new CustomEvent('post:video-play', { detail: cleanPostId }));
                       videoRef.current.play();
                       setIsPlaying(true);
                     } else {
                       videoRef.current.pause();
                       setIsPlaying(false);
                     }
                  }}
                  onPlay={() => {
                    window.dispatchEvent(new CustomEvent('post:video-play', { detail: cleanPostId }));
                    setIsPlaying(true);
                  }}
                  onPause={() => setIsPlaying(false)}
                />
                
                {/* Play Button Overlay (Only when paused) */}
                {!isPlaying && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-[1px] pointer-events-none transition-opacity duration-300">
                    <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/30 shadow-glow-lg group-hover/media:scale-110 transition-transform">
                      <IoPlay className="text-white ml-1 text-3xl" />
                    </div>
                  </div>
                )}

                {/* Mute Toggle */}
                <button 
                  onClick={(e) => { e.stopPropagation(); setMuted(!muted); }}
                  className="absolute bottom-4 right-4 p-2.5 rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-black/70 transition-colors z-20"
                >
                  {muted ? <IoVolumeMute size={20} /> : <IoVolumeHigh size={20} />}
                </button>
              </div>
            )}
          </div>
        )}

        {/* === POLL SECTION === */}
        {Boolean(localPost.poll?.question?.trim() && localPost.poll?.options?.some(o => o?.text?.trim())) && (
          <div className="pt-2 pb-2 relative z-10">
            <div className="p-4 bg-[#070B14] rounded-[20px] border border-[rgba(226,232,240,0.14)]">
              <p className="font-display font-semibold text-[#F8FAFC] mb-3 text-sm">
                {localPost.poll.question}
              </p>

              <div className="space-y-2.5">
                {localPost.poll.options.map((opt, i) => {
                  const votes = Math.max(opt.count || 0, opt.votes?.length || 0);
                  const percent = totalVotes === 0 ? 0 : Math.round((votes / totalVotes) * 100);
                  const hasVoted = opt.votes?.includes(user?._id);
                  const isClosed = localPost.poll.expiresAt ? (new Date(localPost.poll.expiresAt) < new Date()) : false;

                  return (
                    <button
                      key={i}
                      disabled={hasVoted || isClosed}
                      onClick={() => handleVote(i)}
                      className="relative w-full h-11 rounded-[14px] overflow-hidden group/poll focus:outline-none focus:ring-1 focus:ring-[#1D4ED8] transition-all cursor-pointer"
                    >
                      <div className="absolute inset-0 bg-[#0A111E] border border-[rgba(226,232,240,0.1)] rounded-[14px]" />
                      
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${percent}%` }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className={`absolute inset-y-0 left-0 ${
                          hasVoted 
                            ? "bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] shadow-[0_0_15px_rgba(29,78,216,0.4)]" 
                            : "bg-[#0F1A2C] group-hover/poll:bg-[#16233B]"
                        }`}
                      />

                      <div className="absolute inset-0 flex items-center justify-between px-4 z-10 text-xs font-semibold text-[#F8FAFC]">
                          <span className="drop-shadow-sm">{opt.text}</span>
                          <span className="opacity-90 font-mono text-[#CBD5E1]">{percent}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 text-right text-[10px] text-[#CBD5E1]/70 font-semibold uppercase tracking-wider">
                {totalVotes} votes • {localPost.poll.expiresAt && new Date(localPost.poll.expiresAt) < new Date() ? "Ended" : "Live"}
              </div>
            </div>
          </div>
        )}

        {/* === REACTIONS SUMMARY ROW (Matching Images 1, 2, 3) === */}
        <div className="flex items-center justify-between text-xs text-[#CBD5E1]/70 font-medium pb-2.5 pt-2 px-1 relative z-10 border-t border-[rgba(226,232,240,0.08)]">
          <div className="flex items-center gap-2 cursor-pointer hover:opacity-90">
            <div className="flex items-center -space-x-1">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#EF4444] text-[11px] text-white shadow ring-2 ring-[#070B14]">❤️</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1D4ED8] text-[11px] text-white shadow ring-2 ring-[#070B14]">👍</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F59E0B] text-[11px] text-white shadow ring-2 ring-[#070B14]">😮</span>
            </div>
            <span className="font-bold text-white/90 font-display">
              {likeCount > 0 ? (likeCount >= 1000 ? (likeCount / 1000).toFixed(1) + 'K' : likeCount) : 0}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[#CBD5E1]/70 text-[11px] font-medium">
            <span>{commentsCount} Comments</span>
            <span>•</span>
            <span>{post.sharesCount || 0} Shares</span>
            <span>•</span>
            <button
              type="button"
              onClick={toggleCommunityNotes}
              className="text-[#00F2FE]/80 hover:text-[#00F2FE] hover:underline cursor-pointer"
            >
              {noteCount} Community Notes
            </button>
          </div>
        </div>

        {showCommunityNotes && (
          <div className="mb-3 rounded-2xl border border-[#00F2FE]/20 bg-[#04070D]/90 p-3 space-y-2.5 text-xs relative z-10">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#00F2FE]">Readers added context (Community Notes)</span>
              <button type="button" onClick={() => setShowCommunityNotes(false)} className="text-white/50 hover:text-white">Hide</button>
            </div>
            {loadingNotes ? (
              <p className="text-white/50">Loading community notes...</p>
            ) : communityNotes.length === 0 ? (
              <p className="text-white/50">No notes yet. Add verified context if helpful.</p>
            ) : (
              <div className="space-y-2">
                {communityNotes.map((n) => (
                  <div key={n._id} className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1.5">
                    <p className="text-white/90 leading-relaxed">{n.text}</p>
                    <div className="flex items-center justify-between text-[11px] text-white/50">
                      <span>By {n.author?.name || 'Member'} • {n.status}</span>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => handleVoteNote(n._id, 'helpful')} className="hover:text-emerald-300">
                          Helpful ({n.helpfulVotes?.length || 0})
                        </button>
                        <button type="button" onClick={() => handleVoteNote(n._id, 'not_helpful')} className="hover:text-rose-300">
                          Not Helpful ({n.notHelpfulVotes?.length || 0})
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleAddCommunityNote} className="flex gap-2 pt-1">
              <input
                type="text"
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Write a helpful context note..."
                className="flex-1 rounded-xl bg-black/60 border border-white/15 px-3 py-1.5 text-xs text-white"
              />
              <button type="submit" className="px-3 py-1.5 rounded-xl bg-[#00F2FE] text-black font-bold">Submit</button>
            </form>
          </div>
        )}

        {/* === ACTION FOOTER === */}
        <div className="pt-3.5 pb-1 flex items-center justify-between border-t border-[rgba(226,232,240,0.12)] text-[#CBD5E1] relative z-10">
          <div className="flex items-center gap-1.5">
            {/* Dark Red Heart Button */}
            <div 
              className="relative"
              onMouseEnter={() => setShowReactions(true)}
              onMouseLeave={() => setShowReactions(false)}
            >
              <button 
                onClick={handleLike} 
                className="flex items-center gap-2 px-3 py-1.5 rounded-full transition-all duration-200 hover:bg-[#052E24]/15 hover:text-[#EF4444] group/btn active:scale-95 cursor-pointer"
              >
                <div className={`text-2xl transition-all duration-200 group-hover/btn:scale-110 ${isLiked ? "text-[#EF4444] drop-shadow-[0_0_12px_rgba(239,68,68,0.8)]" : "text-[#CBD5E1] group-hover/btn:text-[#EF4444]"}`}>
                  {reactionEmoji ? (
                    <span className="text-xl animate-bounce">{reactionEmoji}</span>
                  ) : isLiked ? (
                    <IoHeart />
                  ) : (
                    <IoHeartOutline />
                  )}
                </div>
                {likeCount > 0 && (
                  <span className={`text-sm font-mono font-bold ${isLiked ? "text-[#F8FAFC]" : "text-[#CBD5E1]"}`}>
                    {likeCount}
                  </span>
                )}
              </button>

              {/* Floating Multi-Reaction Tray */}
              <AnimatePresence>
                {showReactions && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.9 }}
                    animate={{ opacity: 1, y: -45, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.9 }}
                    transition={{ duration: 0.18 }}
                    className="absolute bottom-full left-0 z-50 flex items-center gap-1.5 rounded-full border border-white/20 bg-[#070B14]/95 px-3 py-1.5 shadow-[0_12px_35px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
                  >
                    {[
                      { emoji: '❤️', label: 'Love' },
                      { emoji: '🔥', label: 'Fire' },
                      { emoji: '👏', label: 'Bravo' },
                      { emoji: '🚀', label: 'Cosmic' },
                      { emoji: '💡', label: 'Insight' },
                      { emoji: '😂', label: 'Joy' },
                    ].map((rx) => (
                      <button
                        key={rx.label}
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          playHeartPop();
                          setReactionEmoji(rx.emoji);
                          if (!isLiked) {
                            setIsLiked(true);
                            setLikeCount((c) => c + 1);
                          }
                          setShowReactions(false);
                          try {
                            await API.post(`/posts/${cleanPostId}/react`, { emoji: rx.emoji });
                          } catch (_) {}
                        }}
                        className="text-lg transition-transform hover:scale-135 active:scale-95 cursor-pointer p-0.5"
                        title={rx.label}
                      >
                        {rx.emoji}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Sapphire Elite Comment Button */}
            <button 
              onClick={() => window.dispatchEvent(new CustomEvent("openComments", { detail: cleanPostId }))}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full transition-all duration-200 hover:bg-[#1D4ED8]/15 hover:text-[#3B82F6] group/btn active:scale-95 cursor-pointer"
            >
              <div className="transition-all duration-200 group-hover/btn:scale-110">
                <IoChatbubbleOutline className="text-2xl text-[#CBD5E1] group-hover/btn:text-[#3B82F6] transition-colors" />
              </div>
              {commentsCount > 0 && (
                <span className="text-sm font-mono font-bold text-[#CBD5E1] group-hover/btn:text-[#F8FAFC]">
                  {commentsCount}
                </span>
              )}
            </button>

            {/* Ocean Mist Share Button */}
            <button 
              onClick={handleShare}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full transition-all duration-200 hover:bg-[#00F2FE]/15 hover:text-[#00F2FE] group/btn active:scale-95 text-[#CBD5E1] cursor-pointer"
            >
              <div className="transition-all duration-200 group-hover/btn:scale-110">
                <IoShareSocialOutline size={22} className="group-hover/btn:text-[#00F2FE] transition-colors" />
              </div>
            </button>

            {/* Rose Gold Creator Tip Button */}
            {post.user?._id && String(post.user?._id) !== String(user?._id) && (
              <button 
                onClick={() => setShowTipModal(true)}
                title="Tip Creator in Rose Gold Coins"
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full transition-all duration-200 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] hover:text-[#F4D49A] border border-[#D4AF37]/25 hover:border-[#D4AF37]/50 group/btn active:scale-95 shadow-[0_0_12px_rgba(212,140,123,0.18)] cursor-pointer"
              >
                <div className="transition-all duration-200 group-hover/btn:scale-110">
                  <FaGem size={14} />
                </div>
                <span className="text-xs font-bold font-display hidden sm:inline">Tip</span>
              </button>
            )}
          </div>

          {/* Sand Beige / Rose Gold Bookmark Button */}
          <button 
            onClick={handleSave} 
            className="p-2.5 rounded-full transition-all active:scale-95 hover:bg-[#D4AF37]/10 cursor-pointer"
          >
            <div className={`text-2xl transition-colors ${isSaved ? "text-[#D4AF37] drop-shadow-[0_0_10px_rgba(212,140,123,0.5)]" : "text-[#CBD5E1] hover:text-[#D4AF37]"}`}>
              {isSaved ? <IoBookmark /> : <IoBookmarkOutline />}
            </div>
          </button>
        </div>
      </motion.div>

      {/* Tip Creator Modal */}
      {showTipModal && (
        <TipModal
          isOpen={showTipModal}
          recipient={post.user}
          onClose={() => setShowTipModal(false)}
        />
      )}

      {/* Lightbox for Fullscreen Images */}
      <Lightbox 
        open={!!lightboxImg} 
        images={(localPost.images && localPost.images.some(Boolean)) ? localPost.images.filter(Boolean) : [localPost.mediaUrl || localPost.image].filter(Boolean)} 
        index={activeImgIdx} 
        onClose={() => setLightboxImg(null)} 
      />
      
      {/* Bottom Action Sheet (Edit/Delete/Report) */}
      <AnimatePresence>
        {showActions && (
          <PostActionSheet 
            post={localPost} 
            isMine={isMine} 
            onClose={() => setShowActions(false)} 
          />
        )}
      </AnimatePresence>

      {/* In-App Share Modal */}
      {showShareModal && (
        <ShareModal
          isOpen={showShareModal}
          post={localPost}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </>
  );
});

PostCard.displayName = 'PostCard';
export default React.memo(PostCard);