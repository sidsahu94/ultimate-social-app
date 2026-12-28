// frontend/src/pages/home/Feed.jsx
import React, { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import API from "../../services/api";
import socket from "../../services/socket";
import PostCard from "../../components/posts/PostCard";
import SkeletonPost from "../../components/ui/SkeletonPost";
import { AnimatePresence, motion } from "framer-motion";
import Stories from "../../components/stories/Stories";
import HeroGreetingCard from "../../components/home/HeroGreetingCard";
import CreatePostInline from "../../components/posts/CreatePostInline";
import useInfiniteScroll from "../../hooks/useInfiniteScroll";
import CreatePostModal from "../../components/posts/CreatePostModal";
import { useToast } from "../../components/ui/ToastProvider";
import { FaArrowUp } from "react-icons/fa";
import useScrollRestoration from "../../hooks/useScrollRestoration"; 
import { getScrollContainer, getScrollPosition, scrollToTop as smoothScrollToTop } from "../../utils/scrollUtils"; 

// Curated Showcase Feed Posts to ensure the feed is rich & never blank (Matching Images 1, 2, 3)
const SHOWCASE_POSTS = [
  {
    _id: "showcase_post_mumbai",
    user: {
      _id: "demo_u_sidhanta",
      name: "Sidhanta Manoj Sahu",
      username: "sidhanta",
      avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80",
      isVerified: true
    },
    content: "City lights, calm mind, and endless possibilities \n#Mumbai #NightVibes #Cityscape #Photography",
    mediaUrl: "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=1200&q=80",
    likes: ["demo1", "demo2", "demo3", "demo4"],
    comments: [
      { _id: "c1", text: "Incredible shot of the Sea Link!", user: { name: "Riya" } },
      { _id: "c2", text: "The dusk colors are mesmerizing.", user: { name: "Aman" } }
    ],
    sharesCount: 76,
    views: 2400,
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    _id: "showcase_post_mountains",
    user: {
      _id: "demo_u_aman",
      name: "Aman Verma",
      username: "aman",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
      isVerified: true
    },
    content: "Nature heals everything Sunrise expedition in the high ranges.\n#Wanderlust #Mountains #Explore #Adventure",
    mediaUrl: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80",
    likes: ["demo1", "demo2"],
    comments: [],
    sharesCount: 32,
    views: 1820,
    createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  },
  {
    _id: "showcase_post_thought_1",
    user: {
      _id: "demo_u_elena",
      name: "Elena Vance",
      username: "elenavance",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
      isVerified: true
    },
    content: "The architecture of stillness\n\nSustained focus comes from giving full attention to work that creates lasting meaning. Better systems emerge when teams protect quiet time.\n\n#DeepWork #Architecture #DesignNotes #SocialVerse",
    mediaUrl: "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1200&q=80",
    likes: ["demo1", "demo2", "demo3"],
    comments: [
      { _id: "c3", text: "This resonates deeply with our studio practice.", user: { name: "Marcus" } }
    ],
    sharesCount: 54,
    views: 3100,
    createdAt: new Date(Date.now() - 9 * 3600 * 1000).toISOString(),
  },
  {
    _id: "showcase_post_poll_1",
    user: {
      _id: "demo_u_aria",
      name: "Aria Chen",
      username: "ariachen",
      avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=300&q=80",
      isVerified: true
    },
    content: "Quick pulse check for product designers and creators: which visual paradigm defines the next 5 years of editorial software?",
    poll: {
      question: "Which UI paradigm leads the next generation?",
      options: [
        { text: "Tactile Editorial Typography & Grids", votes: ["u1", "u2", "u3", "u4", "u5"] },
        { text: "High-Contrast Minimalist Workspaces", votes: ["u6", "u7", "u8"] },
        { text: "Spatial Audio & Collaborative Canvases", votes: ["u9", "u10"] },
        { text: "Adaptive Context-Aware Interfaces", votes: ["u11", "u12", "u13", "u14", "u15", "u16"] },
      ]
    },
    likes: ["demo1", "demo2", "demo3", "demo4", "demo5"],
    comments: [
      { _id: "c4", text: "Restrained interfaces with strong typography age best over time.", user: { name: "Elena" } }
    ],
    sharesCount: 88,
    views: 4500,
    createdAt: new Date(Date.now() - 14 * 3600 * 1000).toISOString(),
  },
  {
    _id: "showcase_post_macro",
    user: {
      _id: "demo_u_ishita",
      name: "Ishita Roy",
      username: "ishitaroy",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=300&q=80",
      isVerified: true
    },
    content: "Macro morning dew drops catching early sunlight Nature is the greatest graphic designer in the universe.\n\n#MacroPhotography #NatureArt #Emerald #MorningVibes",
    mediaUrl: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=1200&q=80",
    likes: ["demo1", "demo2", "demo3"],
    comments: [],
    sharesCount: 41,
    views: 2950,
    createdAt: new Date(Date.now() - 20 * 3600 * 1000).toISOString(),
  },
  {
    _id: "showcase_post_tech",
    user: {
      _id: "demo_u_marcus",
      name: "Marcus Sterling",
      username: "marcus",
      avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80",
      isVerified: true
    },
    content: "Midnight in Tokyo. Street reflections after a long architecture sprint shipping the next release of our community tools.\n\n#TokyoNights #Architecture #Developer #BuildInPublic",
    mediaUrl: "https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1200&q=80",
    likes: ["demo1", "demo2", "demo3", "demo4"],
    comments: [
      { _id: "c5", text: "That contrast is pure perfection.", user: { name: "Sidhanta" } }
    ],
    sharesCount: 92,
    views: 5200,
    createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
  },
  {
    _id: "showcase_post_cove",
    user: {
      _id: "demo_u_kai",
      name: "Kai Sterling",
      username: "kaisterling",
      avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=300&q=80",
      isVerified: false
    },
    content: "Turquoise lagoon secret cove surrounded by lush alpine pines Disconnecting to reconnect with the physical world.\n\n#Coastlines #Alpine #TravelMoments #Serenity",
    mediaUrl: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
    likes: ["demo1", "demo2"],
    comments: [],
    sharesCount: 29,
    views: 2100,
    createdAt: new Date(Date.now() - 32 * 3600 * 1000).toISOString(),
  },
  {
    _id: "showcase_post_founder_thought",
    user: {
      _id: "demo_u_julian",
      name: "Julian Hayes",
      username: "julianhayes",
      avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=300&q=80",
      isVerified: true
    },
    content: "Building in public teaches you humility faster than any business school ever could \n\n1. Launch before you feel 100% ready.\n2. Treat customer feedback as gold ore.\n3. Consistent small improvements compound exponentially.\n\nWhat are you shipping this week?\n\n#FounderJourney #Startups #BuildInPublic #Creators",
    likes: ["demo1", "demo2", "demo3", "demo4", "demo5", "demo6"],
    comments: [
      { _id: "c6", text: "Shipping our spatial audio engine!", user: { name: "Aria" } },
      { _id: "c7", text: "Consistency > perfection every time.", user: { name: "Aman" } }
    ],
    sharesCount: 114,
    views: 6800,
    createdAt: new Date(Date.now() - 40 * 3600 * 1000).toISOString(),
  }
];

export default function Feed() {
  useScrollRestoration('feed_scroll_pos');
  
  const { user: currentUser } = useSelector((state) => state.auth);

  const [posts, setPosts] = useState([]);
  const [feedType, setFeedType] = useState('forYou');
  const [cursorDate, setCursorDate] = useState(null); 
  const [cursorId, setCursorId] = useState(null);     
  const [initialLoading, setInitialLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [feedError, setFeedError] = useState('');
  const [openCreate, setOpenCreate] = useState(false);
  const [createInitialTab, setCreateInitialTab] = useState('post');
  const [hasMore, setHasMore] = useState(true);
  
  const [showTopBtn, setShowTopBtn] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [newUpdatesCount, setNewUpdatesCount] = useState(0);
  const loopCountRef = useRef(0);
  const startYRef = useRef(0);
  const requestSeqRef = useRef(0);

  const { add: addToast } = useToast();
  const isLoadingRef = useRef(false);

  // --- DATA LOADING WITH TRUE INFINITE SCROLL ---
  const load = useCallback(async (reset = false, customFeedType = null) => {
    if (!reset && isLoadingRef.current) return;
    isLoadingRef.current = true;
    const seq = ++requestSeqRef.current;
    if (reset) {
      setFeedError('');
      setInitialLoading(true);
    } else {
      setIsFetchingMore(true);
    }
    
    try {
      let queryCursor = '';
      if (!reset) {
        if (cursorDate) queryCursor += `&cursorDate=${encodeURIComponent(cursorDate)}`;
        if (cursorId) queryCursor += `&cursorId=${encodeURIComponent(cursorId)}`;
      }

      const activeType = customFeedType !== null ? customFeedType : feedType;
      const scopeParam =
        activeType === 'following'
          ? '&following=true'
          : activeType === 'favorites'
          ? '&favorites=true'
          : '';
      const res = await API.get(`/posts/feed?limit=10${scopeParam}${queryCursor}`);
      if (seq !== requestSeqRef.current) return;
      
      const raw = res.data;
      const backendPosts = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : (raw?.posts || []));
      const nextDate = raw?.nextCursorDate;
      const nextId = raw?.nextCursorId;
      
      if (reset) {
        const seen = new Set();
        const combined = [];
        for (const p of backendPosts) {
          const id = p._id || p.id;
          if (id && !seen.has(id)) {
            seen.add(id);
            combined.push(p);
          }
        }
        setPosts(combined);
        setHasMore(combined.length > 0);
        if (nextDate && nextId) {
          setCursorDate(nextDate);
          setCursorId(nextId);
        } else if (combined.length > 0) {
          const last = combined[combined.length - 1];
          setCursorDate(last?.createdAt || null);
          setCursorId(last?._id || null);
        } else {
          setCursorDate(null);
          setCursorId(null);
        }
      } else {
        if (backendPosts.length > 0) {
          setPosts((prev) => {
            const existingBaseIds = new Set(prev.map(p => String(p._id).split('_loop_')[0]));
            const uniqueNew = backendPosts.filter((p) => !existingBaseIds.has(String(p._id).split('_loop_')[0]));
            if (uniqueNew.length > 0) {
              return [...prev, ...uniqueNew];
            }
            const loopIdx = (loopCountRef.current = (loopCountRef.current || 0) + 1);
            return [
              ...prev,
              ...backendPosts.map((p, idx) => ({
                ...p,
                _id: `${String(p._id).split('_loop_')[0]}_loop_${loopIdx}_${idx}`,
              })),
            ];
          });
          if (nextDate && nextId) {
            setCursorDate(nextDate);
            setCursorId(nextId);
          } else {
            setCursorDate(null);
            setCursorId(null);
          }
          setHasMore(true);
        } else {
          setHasMore(false);
        }
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const msg = err?.response?.data?.message || 'Unable to load feed posts. Please check server connectivity.';
      if (reset) {
        setFeedError(msg);
      }
      setHasMore(false);
    } finally {
      if (seq === requestSeqRef.current) {
        setInitialLoading(false);
        setIsFetchingMore(false);
        isLoadingRef.current = false;
      }
    }
  }, [cursorDate, cursorId, feedType]);

  const initialLoadRef = useRef(load);
  initialLoadRef.current = load;

  useEffect(() => {
    initialLoadRef.current(true);
  }, [feedType]);

  // --- REAL-TIME POST SOCKET & LOCAL EVENT LISTENER ---
  useEffect(() => {
    const handleNewPost = (post) => {
      if (!post || !post._id) return;
      const cleanNewId = String(post._id).split('_loop_')[0];
      setPosts((prev) => {
        const exists = prev.some((p) => String(p._id).split('_loop_')[0] === cleanNewId);
        if (exists) return prev;
        return [post, ...prev];
      });
      setNewUpdatesCount(0);
      if (getScrollPosition() < 400) {
        smoothScrollToTop(true);
      }
    };

    const handleCustomPostCreated = (e) => {
      if (e.detail) {
        handleNewPost(e.detail);
      }
    };

    window.addEventListener('post:created', handleCustomPostCreated);
    if (socket) socket.on('post:created', handleNewPost);

    return () => {
      window.removeEventListener('post:created', handleCustomPostCreated);
      if (socket) socket.off('post:created', handleNewPost);
    };
  }, []);

  // --- PERIODIC BACKGROUND CHECK FOR FRESH UPDATES (ID-MATCHED) ---
  useEffect(() => {
    const checkUpdates = async () => {
      if (document.visibilityState !== 'visible' || posts.length === 0) return;
      try {
        const res = await API.get('/posts/feed?limit=3');
        const latest = Array.isArray(res.data?.data) ? res.data.data : [];
        if (latest.length > 0) {
          const existingIds = new Set(posts.map((p) => String(p._id).split('_loop_')[0]));
          const trulyNew = latest.filter((p) => !existingIds.has(String(p._id)));
          if (trulyNew.length > 0) {
            setNewUpdatesCount(trulyNew.length);
          } else {
            setNewUpdatesCount(0);
          }
        }
      } catch (_) {}
    };

    const interval = setInterval(checkUpdates, 45000);
    return () => clearInterval(interval);
  }, [posts]);

  // --- SCROLL TO TOP LISTENER (Throttled via requestAnimationFrame) ---
  useEffect(() => {
    const container = getScrollContainer();
    let ticking = false;

    const checkScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const isScrolled = getScrollPosition() > 400;
          setShowTopBtn((prev) => (prev !== isScrolled ? isScrolled : prev));
          ticking = false;
        });
        ticking = true;
      }
    };

    container.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('scroll', checkScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', checkScroll);
      window.removeEventListener('scroll', checkScroll);
    };
  }, []);

  const handleScrollToTop = () => smoothScrollToTop(true);

  // --- PULL TO REFRESH (Hardware Accelerated & Zero Redundant Re-renders) ---
  const loadRef = useRef(load);
  const refreshingRef = useRef(refreshing);
  useEffect(() => {
    loadRef.current = load;
    refreshingRef.current = refreshing;
  }, [load, refreshing]);

  useEffect(() => {
    const onTouchStart = (e) => {
      if (getScrollPosition() <= 0) startYRef.current = e.touches[0].clientY;
    };

    const onTouchMove = (e) => {
      const y = e.touches[0].clientY;
      if (getScrollPosition() <= 0 && y - startYRef.current > 70 && !refreshingRef.current) {
        setRefreshing(true);
        if (navigator.vibrate) navigator.vibrate(50);
        if (loadRef.current) {
          loadRef.current(true).finally(() => {
            setTimeout(() => setRefreshing(false), 600);
          });
        }
      }
    };

    document.body.addEventListener('touchstart', onTouchStart, { passive: true });
    document.body.addEventListener('touchmove', onTouchMove, { passive: true });
    return () => {
      document.body.removeEventListener('touchstart', onTouchStart);
      document.body.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  const loaderRef = useInfiniteScroll(() => {
    if (hasMore && !isLoadingRef.current) load(false);
  });

  const handleFeedTypeChange = (type) => {
    setFeedType(type);
    setCursorDate(null);
    setCursorId(null);
    load(true, type);
  };

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <div className="w-full"> 
        {/* Pull to Refresh Indicator */}
        <div className={`w-full flex justify-center items-center overflow-hidden transition-all duration-300 ${refreshing ? 'h-16 py-2' : 'h-0'}`}>
          <div className="relative flex items-center justify-center">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }}
              className="relative flex items-center justify-center p-2 rounded border border-[var(--border-strong)] bg-[#141013]"
            >
              <svg width="22" height="22" viewBox="0 0 100 100" fill="none">
                <path
                  d="M30 50 C15 35, 15 65, 30 50 C45 35, 55 65, 70 50 C85 35, 85 65, 70 50 C55 35, 45 65, 30 50 Z"
                  stroke="#C9957A"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
              </svg>
            </motion.div>
          </div>
        </div>

        <HeroGreetingCard />
        <Stories />
        <CreatePostInline 
          onOpenModal={() => setOpenCreate(true)} 
          onSelectTab={(tab) => setCreateInitialTab(tab)}
        />

        {/* Feed Scope Selector */}
        <div className="flex items-center justify-between gap-3 mb-5 mt-2 px-1">
          <div className="flex items-center gap-1 border-b border-[#F2EBE2]/10 w-full">
            {[
              { id: 'forYou', label: 'For You' },
              { id: 'following', label: 'Following' },
              { id: 'favorites', label: 'Favorites' },
            ].map((tab) => {
              const active = feedType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleFeedTypeChange(tab.id)}
                  className={`relative px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    active ? 'text-[#F2EBE2]' : 'text-[#A69D93] hover:text-[#CEC7BE]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <motion.span
                      layoutId="feedScopeUnderline"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute bottom-[-1px] left-2 right-2 h-[2px] rounded-full bg-[#C9957A]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Floating "New Updates Available" Interactive Banner */}
        <AnimatePresence>
          {newUpdatesCount > 0 && (
            <motion.button
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              onClick={() => {
                smoothScrollToTop(true);
                setNewUpdatesCount(0);
                load(true);
              }}
              className="fixed top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-4 py-2 rounded bg-[#C9957A] text-[#140F12] text-xs font-semibold border border-[#EFE7DC]/30 cursor-pointer"
            >
              <span className="inline-block h-2 w-2 rounded-full bg-[#140F12]" />
              <span>{newUpdatesCount} new {newUpdatesCount === 1 ? 'post' : 'posts'} available</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* 4. Feed Stream */}
        {feedError && posts.length === 0 && (
          <div className="mb-6 rounded border border-rose-500/30 bg-[#141013]/90 p-6 text-center">
            <p className="text-sm font-semibold text-[#B91C1C]">{feedError}</p>
            <button
              type="button"
              onClick={() => load(true)}
              className="mt-3 rounded bg-[#EFE7DC]/10 px-4 py-2 text-xs font-bold text-white hover:bg-[#EFE7DC]/20 transition cursor-pointer"
            >
              Retry Loading Feed
            </button>
          </div>
        )}

        {!initialLoading && !feedError && posts.length === 0 && (
          <div className="mb-6 rounded-2xl border border-[#F2EBE2]/10 bg-[#181316]/85 p-10 text-center space-y-3">
            <h3 className="font-serif text-3xl text-[#F2EBE2]">
              {feedType === 'following'
                ? 'Your following desk is quiet'
                : feedType === 'favorites'
                ? 'No favorite dispatches yet'
                : 'Start the first page of today\u2019s feed'}
            </h3>
            <p className="max-w-md mx-auto text-xs sm:text-sm text-[#A69D93] leading-relaxed">
              {feedType === 'following'
                ? 'Switch to For You or follow creators to see their latest posts here.'
                : feedType === 'favorites'
                ? 'Mark creators as Favorites on their profile to curate a quiet reading list.'
                : 'Publish a photo essay, thought, poll, or reel above to begin the conversation.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setOpenCreate(true)}
                className="rounded-lg bg-[#C9957A] hover:bg-[#DFB197] px-5 py-2 text-xs font-semibold text-[#140F12] transition-colors cursor-pointer"
              >
                Write a Post
              </button>
              {import.meta.env.DEV && (
                <button
                  type="button"
                  onClick={() => setPosts(SHOWCASE_POSTS)}
                  className="rounded-lg border border-[#C9957A]/35 bg-[#C9957A]/10 px-4 py-2 text-xs font-medium text-[#DFB197] hover:bg-[#C9957A]/20 transition-colors cursor-pointer"
                >
                  Load Dev Showcase Posts
                </button>
              )}
            </div>
          </div>
        )}

        <div className="space-y-6">
          {posts.map((p) => (
            <div key={p._id || p.id}>
              <PostCard post={p} />
            </div>
          ))}
        </div>

        {initialLoading && posts.length === 0 && (
          <div className="mt-6 space-y-6">
            <SkeletonPost />
            <SkeletonPost />
          </div>
        )}

        {/* Real Infinite Scroll Sentinel */}
        <div 
          ref={loaderRef} 
          className="py-6 flex items-center justify-center min-h-[50px] select-none"
        >
          {isFetchingMore ? (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
              className="w-5 h-5 border-2 border-[#C9957A] border-t-transparent rounded-full"
            />
          ) : (
            <div className="h-4" />
          )}
        </div>

        {/* Create Post Modal */}
        <CreatePostModal 
          isOpen={openCreate} 
          onClose={() => setOpenCreate(false)} 
          initialTab={createInitialTab}
          onPosted={(createdPost) => {
            setOpenCreate(false);
            if (createdPost && createdPost._id) {
              setPosts((prev) => [createdPost, ...prev.filter((p) => String(p._id) !== String(createdPost._id))]);
              smoothScrollToTop(true);
            } else {
              load(true);
            }
          }} 
        />

        {/* Scroll To Top Floating Pill */}
        <AnimatePresence>
          {showTopBtn && (
            <button
              onClick={handleScrollToTop}
              aria-label="Scroll to top"
              className="fixed bottom-24 right-6 md:bottom-6 md:left-[288px] md:right-auto z-40 bg-[#1A1518] border border-[var(--border-strong)] text-[#C9957A] p-3 rounded hover:bg-[#231C20] transition-colors cursor-pointer"
            >
              <FaArrowUp />
            </button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
