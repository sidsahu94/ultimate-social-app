// frontend/src/components/stories/Stories.jsx
import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import { IoAdd, IoChevronForward } from 'react-icons/io5';
import API from '../../services/api';
import { getImageUrl } from '../../utils/imageUtils';
import { useTheme } from '../../contexts/ThemeProvider';

const StoryEditor = React.lazy(() => import('./StoryEditor'));
const StoryViewer = React.lazy(() => import('./StoryViewer'));

export default function Stories() {
  const [stories, setStories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewedStoryIds, setViewedStoryIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('socialverse_viewed_stories') || '[]'));
    } catch (_) {
      return new Set();
    }
  });
  const [editorFile, setEditorFile] = useState(null);
  const [viewIndex, setViewIndex] = useState(null);
  const user = useSelector((s) => s.auth?.user);
  const { currentTheme } = useTheme();

  const load = async () => {
    try {
      const res = await API.get('/stories');
      const loaded = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setStories(loaded);
    } catch (_) {
      setStories([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const handleStoryViewed = (e) => {
      const id = e.detail?.id;
      if (id) {
        setViewedStoryIds((prev) => {
          const next = new Set(prev);
          next.add(id);
          return next;
        });
      }
    };
    window.addEventListener('story:viewed', handleStoryViewed);
    return () => window.removeEventListener('story:viewed', handleStoryViewed);
  }, []);

  const sortedStories = useMemo(() => {
    const unviewed = [];
    const viewed = [];
    stories.forEach((story) => {
      const isAlreadyViewed = Boolean(story.isViewed || viewedStoryIds.has(story._id));
      if (isAlreadyViewed) {
        viewed.push({ ...story, isViewed: true });
      } else {
        unviewed.push({ ...story, isViewed: false });
      }
    });
    return [...unviewed, ...viewed];
  }, [stories, viewedStoryIds]);

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      setEditorFile(e.target.files[0]);
    }
  };

  const userAvatar = user?.avatar;
  const userInitial = (user?.name || 'Y').trim().charAt(0).toUpperCase();

  return (
    <>
      <section
        aria-label="Stories"
        className="mb-5 py-3 px-1 border-b border-[#F2EBE2]/10"
      >
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar py-1">
          {/* Your Story Bubble */}
          <label className="flex flex-col items-center gap-1.5 min-w-[68px] md:min-w-[74px] cursor-pointer group shrink-0">
            <div className="relative h-[64px] w-[64px] md:h-[70px] md:w-[70px] rounded-full p-[2px] border border-dashed border-[#C9957A]/55 transition-colors group-hover:border-[#DFB197]">
              <div className="relative h-full w-full rounded-full bg-[#181316] overflow-hidden flex items-center justify-center">
                {userAvatar ? (
                  <img
                    src={getImageUrl(userAvatar)}
                    alt="Your story"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-serif text-2xl text-[#DFB197]">{userInitial}</span>
                )}
              </div>

              <span
                className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#0C090B] text-[#140F12]"
                style={{ backgroundColor: currentTheme.accent || '#C9957A' }}
              >
                <IoAdd className="text-xs font-bold" />
              </span>

              <input
                type="file"
                accept="image/*,video/*"
                className="sr-only"
                onClick={(e) => {
                  e.target.value = null;
                }}
                onChange={handleFileSelect}
                title="Add to Your Story"
              />
            </div>

            <span className="text-[11px] font-medium text-[#F2EBE2] tracking-tight truncate w-16 text-center">
              Your Story
            </span>
          </label>

          {/* Loading skeletons */}
          {loading &&
            [0, 1, 2, 3].map((idx) => (
              <div key={idx} className="flex flex-col items-center gap-1.5 min-w-[68px] shrink-0">
                <div className="h-[64px] w-[64px] md:h-[70px] md:w-[70px] rounded-full bg-[#181316] border border-[#F2EBE2]/10 animate-pulse" />
                <div className="h-2.5 w-11 rounded bg-[#181316] animate-pulse" />
              </div>
            ))}

          {/* Honest empty state when no live stories exist */}
          {!loading && sortedStories.length === 0 && (
            <div className="flex-1 min-w-[200px] flex items-center justify-between gap-4 rounded-xl border border-[#F2EBE2]/10 bg-[#181316]/65 px-4 py-3">
              <div>
                <p className="font-serif text-lg text-[#F2EBE2] leading-tight">
                  Quiet reel today
                </p>
                <p className="text-xs text-[#A69D93] mt-0.5">
                  Share a 24-hour moment from your camera roll to open today&apos;s strip.
                </p>
              </div>
              <Link
                to="/stories"
                className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#C9957A]/35 px-3 py-1.5 text-xs font-medium text-[#DFB197] hover:bg-[#C9957A]/10 transition-colors shrink-0"
              >
                Open Stories <IoChevronForward size={12} />
              </Link>
            </div>
          )}

          {/* Real Backend Stories */}
          {!loading &&
            sortedStories.map((story, i) => {
              const avatarUrl = getImageUrl(story.user?.avatar);
              const firstName = story.user?.name ? story.user.name.split(' ')[0] : 'Story';
              const isViewed = story.isViewed;
              const isCloseFriends = story.privacy === 'close_friends';

              return (
                <motion.button
                  key={story._id || i}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.04, 0.24), duration: 0.25 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setViewIndex(i)}
                  className="flex flex-col items-center gap-1.5 min-w-[68px] md:min-w-[74px] cursor-pointer group relative shrink-0"
                >
                  <div
                    className={`relative h-[64px] w-[64px] md:h-[70px] md:w-[70px] rounded-full p-[2.5px] transition-transform duration-200 group-hover:-translate-y-0.5 ${
                      isViewed
                        ? 'bg-[#F2EBE2]/15'
                        : isCloseFriends
                        ? 'bg-gradient-to-tr from-[#1A5E57] via-[#2E7D73] to-[#C9957A]'
                        : 'bg-gradient-to-tr from-[#8B1E2B] via-[#C9957A] to-[#DFB197]'
                    }`}
                  >
                    <div className="relative h-full w-full rounded-full bg-[#0C090B] p-[2px] overflow-hidden">
                      <img
                        src={avatarUrl}
                        alt={firstName}
                        className={`h-full w-full rounded-full object-cover transition-opacity ${
                          isViewed ? 'opacity-65 group-hover:opacity-95' : 'opacity-100'
                        }`}
                      />
                    </div>
                  </div>

                  <span
                    className={`text-[11px] truncate w-16 text-center transition-colors ${
                      isViewed
                        ? 'font-normal text-[#A69D93] group-hover:text-[#F2EBE2]'
                        : 'font-semibold text-[#F2EBE2]'
                    }`}
                  >
                    {firstName}
                  </span>
                </motion.button>
              );
            })}

          {!loading && sortedStories.length > 0 && (
            <Link
              to="/stories"
              className="flex flex-col items-center gap-1.5 min-w-[68px] md:min-w-[74px] cursor-pointer group shrink-0"
            >
              <div className="h-[64px] w-[64px] md:h-[70px] md:w-[70px] rounded-full border border-[#F2EBE2]/15 bg-[#181316] flex items-center justify-center transition-colors group-hover:border-[#C9957A]/50">
                <IoChevronForward className="text-lg text-[#CEC7BE] group-hover:text-[#F2EBE2]" />
              </div>
              <span className="text-[11px] font-medium text-[#A69D93] group-hover:text-[#F2EBE2]">
                All Stories
              </span>
            </Link>
          )}
        </div>
      </section>

      <React.Suspense fallback={null}>
        {editorFile && (
          <StoryEditor
            file={editorFile}
            onClose={() => setEditorFile(null)}
            onPosted={() => {
              setEditorFile(null);
              load();
            }}
          />
        )}

        <AnimatePresence>
          {viewIndex !== null && sortedStories.length > 0 && (
            <StoryViewer
              stories={sortedStories}
              initialIndex={viewIndex}
              onClose={() => setViewIndex(null)}
            />
          )}
        </AnimatePresence>
      </React.Suspense>
    </>
  );
}
