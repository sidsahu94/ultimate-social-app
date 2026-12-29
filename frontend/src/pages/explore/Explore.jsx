// frontend/src/pages/explore/Explore.jsx
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  IoSearchOutline,
  IoScanOutline,
  IoCopyOutline,
  IoPlay,
  IoMenuOutline,
  IoClose,
  IoHeart,
  IoChatbubble,
  IoLocationOutline,
  IoFlame,
  IoPeopleOutline,
  IoCreateOutline,
  IoTimeOutline,
} from "react-icons/io5";

import API from "../../services/api";
import Spinner from "../../components/common/Spinner";
import { PageSkeleton } from "../../components/common/Skeleton";
import UserAvatar from "../../components/ui/UserAvatar";
import { getImageUrl } from "../../utils/imageUtils";
import { playSound } from "../../utils/soundEffects";
import { useTheme } from "../../contexts/ThemeProvider";

// Curated Staggered Mosaic Pieces (Matching Screen 2 of the reference design)
const CURATED_EXPLORE_PIECES = [
  {
    _id: "exp-1",
    aspect: "tall", // Portrait aspect
    image: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=700&auto=format&fit=crop&q=80",
    caption: "Frozen peaks reaching into the infinite sky ",
    isCarousel: true,
    user: { name: "Elena Vance", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200" },
    likes: "18.4K",
    comments: "342",
  },
  {
    _id: "exp-2",
    aspect: "square",
    image: "https://images.unsplash.com/photo-1514565131-fce0801e5785?w=700&auto=format&fit=crop&q=80",
    caption: "City cadence and neon reflections in the midnight rain ",
    isCarousel: false,
    user: { name: "Marcus Thorne", avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200" },
    likes: "22.1K",
    comments: "419",
  },
  {
    _id: "exp-3",
    aspect: "square",
    image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=700&auto=format&fit=crop&q=80",
    caption: "Turquoise shorelines and calm Pacific breeze ",
    isCarousel: false,
    user: { name: "Kai Sterling", avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200" },
    likes: "14.9K",
    comments: "215",
  },
  {
    _id: "exp-4",
    aspect: "tall",
    image: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=700&auto=format&fit=crop&q=80",
    caption: "Pristine macro morning dew drops on emerald foliage ",
    isCarousel: true,
    user: { name: "Aria Chen", avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200" },
    likes: "31.2K",
    comments: "580",
  },
  {
    _id: "exp-5",
    aspect: "tall",
    isVideo: true,
    viewCount: "1.2M",
    image: "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=700&auto=format&fit=crop&q=80",
    caption: "Sunset hiker atop the clouds watching golden horizons ",
    isCarousel: true,
    user: { name: "Sidhanta Sahu", avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200" },
    likes: "45.7K",
    comments: "912",
  },
  {
    _id: "exp-6",
    aspect: "square",
    image: "https://images.unsplash.com/photo-1548013146-72479768bada?w=700&auto=format&fit=crop&q=80",
    caption: "Ancient heritage sandstone temple bathed in dusk light ",
    isCarousel: false,
    user: { name: "Neha Sharma", avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200" },
    likes: "19.3K",
    comments: "288",
  },
  {
    _id: "exp-7",
    aspect: "square",
    isVideo: true,
    viewCount: "432K",
    image: "https://images.unsplash.com/photo-1534188753412-3e26d0d618d6?w=700&auto=format&fit=crop&q=80",
    caption: "Serengeti king in deep golden gaze ",
    isCarousel: true,
    user: { name: "Vikram Mehta", avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200" },
    likes: "38.6K",
    comments: "640",
  },
  {
    _id: "exp-8",
    aspect: "tall",
    image: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=700&auto=format&fit=crop&q=80",
    caption: "Secret turquoise cove surrounded by lush alpine pines ",
    isCarousel: false,
    user: { name: "Ishita Roy", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200" },
    likes: "27.4K",
    comments: "430",
  },
];

const TRENDING_PLACES = [
  { name: "Mumbai, India", count: "142K posts", img: "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=400" },
  { name: "Swiss Alps", count: "98K posts", img: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400" },
  { name: "Bali, Indonesia", count: "86K posts", img: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400" },
  { name: "Kyoto, Japan", count: "64K posts", img: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=400" },
];

export default function Explore() {
  const navigate = useNavigate();
  const { currentTheme } = useTheme();

  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("For You"); // 'For You' | 'Trending' | 'People' | 'Places'
  const [results, setResults] = useState({ users: [], posts: [], hashtags: [] });
  const [suggestions, setSuggestions] = useState({ users: [], trendingHashtags: [] });
  const [autocomplete, setAutocomplete] = useState({ users: [], hashtags: [] });
  const [searchHistory, setSearchHistory] = useState([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [categoryPosts, setCategoryPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  // Load Suggestions
  useEffect(() => {
    const fetchSuggestions = async () => {
      try {
        const r = await API.get("/extra/suggestions");
        const payload = r.data.data || r.data || {};
        setSuggestions({
          users: Array.isArray(payload.users) ? payload.users : [],
          trendingHashtags: Array.isArray(payload.trendingHashtags) ? payload.trendingHashtags : [],
        });
      } catch (e) {
        // Fallback demo users
      }
    };
    fetchSuggestions();
    API.get("/search/history")
      .then((r) => {
        const list = r.data?.data || r.data?.history;
        setSearchHistory(Array.isArray(list) ? list.map((x) => x?.query || x).filter(Boolean) : []);
      })
      .catch(() => {});
  }, []);

  // Fetch Feed for current category
  useEffect(() => {
    const fetchPosts = async () => {
      setLoadingPosts(true);
      try {
        let res;
        if (activeCategory === "For You" || activeCategory === "Trending") {
          res = await API.get("/posts/trending");
        } else if (activeCategory === "Places") {
          res = await API.get("/search/global?q=places");
        } else {
          res = await API.get(`/search/global?q=${encodeURIComponent(activeCategory)}`);
        }
        const raw = res.data?.data || res.data;
        const postsList = Array.isArray(raw) ? raw : raw?.posts || [];
        setCategoryPosts(postsList);
      } catch (e) {
        setCategoryPosts([]);
      } finally {
        setLoadingPosts(false);
      }
    };
    fetchPosts();
  }, [activeCategory]);

  // Handle Search & Autocomplete
  useEffect(() => {
    if (!query.trim()) {
      setResults({ users: [], posts: [], hashtags: [] });
      setAutocomplete({ users: [], hashtags: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const [r, ac] = await Promise.all([
          API.get(`/search/global?q=${encodeURIComponent(query)}&save=true`),
          API.get(`/search/autocomplete?q=${encodeURIComponent(query)}`).catch(() => ({ data: {} })),
        ]);
        setResults(r.data.data || r.data || { users: [], posts: [], hashtags: [] });
        const acPayload = ac.data?.data || ac.data || {};
        setAutocomplete({
          users: Array.isArray(acPayload.users) ? acPayload.users : [],
          hashtags: Array.isArray(acPayload.hashtags)
            ? acPayload.hashtags.map((h) => (typeof h === "string" ? h : h?.tag)).filter(Boolean)
            : [],
        });
        setSearchHistory((prev) => [query.trim(), ...prev.filter((h) => h !== query.trim())].slice(0, 12));
      } catch (e) {
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const handleClearSearchHistory = async () => {
    try {
      await API.delete("/search/history");
      setSearchHistory([]);
    } catch (_) {}
  };

  // Show real database posts only (never fabricate engagement counts in production)
  const mosaicPieces = categoryPosts;

  return (
    <div className="w-full pb-28 text-[#F2EBE2]">
      {/* Editorial Discovery Header */}
      <div className="sticky top-0 z-30 bg-[#0C090B]/88 backdrop-blur-md border-b border-[#F2EBE2]/10 px-4 pt-3 pb-3">
        <div className="flex items-end justify-between mb-3 gap-3">
          <div>
            <div className="text-[11px] font-mono text-[#C9957A] leading-none mb-0.5">
              Discover
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#F2EBE2] tracking-[-0.015em] leading-none">
              Explore
            </h1>
          </div>

          <span className="text-[11px] font-mono px-3 py-1 rounded-full border border-[#C9957A]/35 bg-[#181316] text-[#DFB197]">
            Live Index
          </span>
        </div>

        {/* Search Bar with QR Scanner Icon (Screen 2) */}
        <div className="relative mb-3">
          <IoSearchOutline className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50 text-lg" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            placeholder="Search posts, people, tags..."
            className="w-full pl-10 pr-11 py-2.5 rounded bg-[#0D0A0C]/85 border border-white/15 outline-none focus:border-white/40 transition-all text-white placeholder-white/40 text-sm "
          />
          {searchFocused && ((!query.trim() && searchHistory.length > 0) || (query.trim() && (autocomplete.users.length > 0 || autocomplete.hashtags.length > 0))) && (
            <div className="absolute left-0 right-0 top-full mt-2 z-40 rounded bg-[#141013]/95 border border-white/15 p-3 space-y-2">
              {!query.trim() && searchHistory.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5 px-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">Recent Searches</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleClearSearchHistory}
                      className="text-[10px] font-semibold text-rose-400 hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {searchHistory.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setQuery(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFE7DC]/5 border border-white/10 text-xs text-white/80 hover:bg-[#EFE7DC]/10"
                      >
                        <IoTimeOutline className="text-[#C9957A]" />
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {query.trim() && (autocomplete.users.length > 0 || autocomplete.hashtags.length > 0) && (
                <div className="space-y-1.5">
                  {autocomplete.hashtags.slice(0, 4).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => navigate(`/tags/${encodeURIComponent(String(tag).replace(/^#/, ""))}`)}
                      className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#EFE7DC]/5 text-xs text-[#C9957A] font-semibold flex items-center gap-2"
                    >
                      <IoCreateOutline size={12} /> #{String(tag).replace(/^#/, "")}
                    </button>
                  ))}
                  {autocomplete.users.slice(0, 4).map((u) => (
                    <button
                      key={u._id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => navigate(`/profile/${u._id}`)}
                      className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#EFE7DC]/5 text-xs text-white flex items-center gap-2"
                    >
                      <UserAvatar user={u} size="w-6 h-6" />
                      <span className="font-semibold">{u.name}</span>
                      <span className="text-white/40">@{u.username}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white p-1"
            >
              <IoClose size={18} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-[#EFE7DC]/10 transition"
              title="Scan QR"
            >
              <IoScanOutline size={20} />
            </button>
          )}
        </div>

        {/* CATEGORY FILTER PILLS */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-1">
          {[
            { id: "For You", label: "For You", icon: null },
            { id: "Trending", label: "Trending", icon: <IoFlame className="text-[#C9957A]" /> },
            { id: "People", label: "People", icon: <IoPeopleOutline className="text-[#C9957A]" /> },
            { id: "Places", label: "Places", icon: <IoLocationOutline className="text-[#C9957A]" /> },
          ].map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  playSound("pop");
                  setActiveCategory(cat.id);
                }}
                className={`flex items-center gap-1 whitespace-nowrap px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 border cursor-pointer shrink-0 ${
                  isActive
                    ? "text-[#F2EBE2]"
                    : "bg-[#120E11] border-[#F2EBE2]/10 text-[#A69D93] hover:text-[#F2EBE2] hover:border-[#F2EBE2]/20"
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: `${currentTheme.color}38`,
                        borderColor: currentTheme.accent,
                      }
                    : {}
                }
              >
                {cat.icon}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-4 pt-4">
        {/* =====================================================================
            SEARCH RESULTS VIEW (When query is active)
            ===================================================================== */}
        {query ? (
          <div className="space-y-6">
            {loading && <PageSkeleton count={3} />}

            {!loading && results.users?.length === 0 && results.posts?.length === 0 && (
              <div className="text-center text-white/60 py-14 rounded border border-dashed border-white/15 bg-[var(--bg-surface)]/[0.02]">
                No direct results found for "{query}". Try browsing the curated feed.
              </div>
            )}

            {/* Users */}
            {results.users?.length > 0 && (
              <div className="rounded border border-white/15 bg-[#141013]/85 p-4">
                <h3 className="font-bold mb-3 text-white/70 text-xs uppercase tracking-wider">
                  Creators
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.users.map((u) => (
                    <Link
                      key={u._id}
                      to={`/profile/${u._id}`}
                      className="flex items-center gap-3 p-2.5 rounded hover:bg-[var(--bg-surface)]/[0.05] transition border border-transparent hover:border-white/10"
                    >
                      <UserAvatar src={u.avatar} name={u.name} className="w-10 h-10" />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm text-white truncate">{u.name}</div>
                        <div className="text-xs text-white/50 truncate">
                          @{u.username || "creator"}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Posts Grid */}
            {results.posts?.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {results.posts.map((post) => (
                  <div
                    key={post._id}
                    onClick={() => navigate(`/post/${post._id}`)}
                    className="relative aspect-square rounded overflow-hidden bg-black/40 border border-white/10 cursor-pointer group"
                  >
                    <img
                      src={getImageUrl(post.image || post.images?.[0] || post.mediaUrl, "feed")}
                      alt="Result"
                      className="w-full h-full object-cover  duration-500 group-"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeCategory === "People" ? (
          /* ===================================================================
              PEOPLE VIEW (When " People" tab is selected)
              =================================================================== */
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[#CEC7BE]">
              Suggested Creators
            </h2>
            {suggestions.users.length === 0 ? (
              <div className="rounded-2xl border border-[#F2EBE2]/10 bg-[#181316]/80 p-8 text-center">
                <p className="font-serif text-2xl text-[#F2EBE2]">No suggestions loaded</p>
                <p className="text-xs text-[#A69D93] mt-1">Sign in or search above to discover real creators.</p>
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {suggestions.users.map((u) => (
                <div
                  key={u._id}
                  className="flex items-center justify-between p-3.5 rounded border border-white/15 bg-[#141013]/85"
                >
                  <Link
                    to={`/profile/${u._id}`}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <UserAvatar src={u.avatar} name={u.name} className="w-12 h-12" />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">{u.name}</div>
                      <div className="text-xs text-white/50 truncate">
                        @{u.username || "creator"}
                      </div>
                      <div className="text-[11px] font-semibold text-[#C9957A] mt-0.5">
                        {u.followersCount || `${u.followers?.length || 12} followers`}
                      </div>
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      playSound("pop");
                      navigate(`/profile/${u._id}`);
                    }}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold text-[#F2EBE2] cursor-pointer"
                    style={{
                      backgroundColor: currentTheme.color,
                    }}
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
            )}
          </div>
        ) : activeCategory === "Places" ? (
          /* ===================================================================
              PLACES VIEW (When "Places" tab is selected)
              =================================================================== */
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[#CEC7BE]">
              Locations
            </h2>
            {categoryPosts.length === 0 ? (
              <div className="rounded-2xl border border-[#F2EBE2]/10 bg-[#181316]/85 p-10 text-center space-y-2">
                <p className="font-serif text-2xl text-[#F2EBE2]">No tagged locations yet</p>
                <p className="text-xs text-[#A69D93]">Add a location when publishing a post to surface places here.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {categoryPosts.slice(0, 8).map((p, idx) => (
                  <button
                    key={p._id || idx}
                    type="button"
                    onClick={() => navigate(`/post/${p._id}`)}
                    className="group relative h-40 rounded-xl overflow-hidden border border-[#F2EBE2]/12 cursor-pointer text-left"
                  >
                    <img
                      src={getImageUrl(p.image || p.images?.[0] || p.mediaUrl, "feed")}
                      alt={p.location || "Location post"}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0C090B]/90 via-[#0C090B]/25 to-transparent flex flex-col justify-end p-3.5">
                      <span className="font-semibold text-[#F2EBE2] text-sm truncate">
                        {p.location || p.user?.name || "Featured Location"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ===================================================================
              MOSAIC MASONRY GRID (Screen 2: For You / Trending)
              Staggered 2-column on mobile, 3-4 column on desktop
              =================================================================== */
          <div className="space-y-4">
            {activeCategory === "Trending" && suggestions.trendingHashtags.length > 0 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {suggestions.trendingHashtags.slice(0, 6).map((item, idx) => {
                  const tagLabel = typeof item === "string" ? item : item?.tag;
                  if (!tagLabel) return null;
                  const cleanTag = `#${String(tagLabel).replace(/^#/, "")}`;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setQuery(cleanTag)}
                      className="flex items-center gap-2 whitespace-nowrap px-3.5 py-2 rounded-full bg-[#181316] border border-[#F2EBE2]/10 hover:border-[#C9957A]/45 text-xs text-[#DFB197] transition-colors cursor-pointer shrink-0"
                    >
                      <span className="font-medium">{cleanTag}</span>
                    </button>
                  );
                })}
              </div>
            )}

          {loadingPosts ? (
            <PageSkeleton count={3} />
          ) : mosaicPieces.length === 0 ? (
            <div className="rounded-2xl border border-[#F2EBE2]/10 bg-[#181316]/85 px-6 py-14 text-center space-y-4">
              <h2 className="font-serif text-3xl sm:text-4xl text-[#F2EBE2] leading-tight">
                {activeCategory === "Trending" ? "No trending posts yet" : "The gallery is open"}
              </h2>
              <p className="max-w-md mx-auto text-xs sm:text-sm text-[#A69D93] leading-relaxed">
                Live posts, photography essays, and reels from the community appear here once published.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent("openCreatePost"))}
                  className="rounded-lg bg-[#C9957A] hover:bg-[#DFB197] px-5 py-2.5 text-xs font-semibold text-[#140F12] transition-colors cursor-pointer"
                >
                  Publish a Post
                </button>
                <Link
                  to="/welcome"
                  className="rounded-lg border border-[#F2EBE2]/15 bg-[#120E11] hover:border-[#C9957A]/50 px-5 py-2.5 text-xs font-medium text-[#F2EBE2] transition-colors"
                >
                  Tour SocialVerse
                </Link>
              </div>
            </div>
          ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
            {mosaicPieces.map((piece, idx) => {
              const img = piece.image || piece.images?.[0] || piece.mediaUrl;
              const isVideo = piece.isVideo;
              const viewCount = piece.viewCount;
              const isCarousel = piece.isCarousel;
              const isTall = piece.aspect === "tall" || idx % 3 === 0;

              return (
                <div
                  key={piece._id || idx}
                  onClick={() => {
                    if (piece._id?.startsWith("exp")) {
                      if (isVideo) {
                        navigate("/reels");
                      }
                    } else {
                      navigate(`/post/${piece._id}`);
                    }
                  }}
                  className={`group relative rounded overflow-hidden bg-[#141013] border border-white/10 cursor-pointer  hover:border-white/30 transition-all duration-300 ${
                    isTall ? "row-span-2 aspect-[4/5] sm:aspect-[3/4]" : "aspect-square"
                  }`}
                >
                  <img
                    src={getImageUrl(img, "feed")}
                    alt="Explore piece"
                    className="w-full h-full object-cover  duration-700 group-"
                    loading="lazy"
                  />

                  {/* Stacked Carousel Icon (Top Right, Screen 2) */}
                  {isCarousel && (
                    <div className="absolute top-2.5 right-2.5 p-1 rounded-md bg-black/60 text-white/90 ">
                      <IoCopyOutline size={14} />
                    </div>
                  )}

                  {/* Video Play Badge (Bottom Left, Screen 2: ▷ 1.2M / ▷ 432K) */}
                  {isVideo && viewCount && (
                    <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 border border-white/20 text-white font-bold text-[11px]">
                      <IoPlay size={11} className="text-white" />
                      <span>{viewCount}</span>
                    </div>
                  )}

                  {/* Hover Overlay with Creator & Reactions */}
                  <div className="absolute inset-0 bg-[#1E181B] from-black/85 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-end p-3.5">
                    {piece.user && (
                      <div className="flex items-center gap-2 mb-1.5">
                        <UserAvatar
                          src={piece.user.avatar}
                          name={piece.user.name}
                          className="w-6 h-6 border border-white/30"
                        />
                        <span className="text-white text-xs font-semibold truncate">
                          {piece.user.name}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-white text-xs font-bold">
                      <span className="flex items-center gap-1 text-[#B8914B]">
                        <IoHeart size={12} /> {piece.likes || piece.likesCount || 0}
                      </span>
                      <span className="flex items-center gap-1 text-[#C9957A]">
                        <IoChatbubble size={11} /> {piece.comments || piece.commentsCount || 0}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
          </div>
        )}
      </div>
    </div>
  );
}
