// frontend/src/components/layouts/RightSidebar.jsx
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { IoFlame, IoCalendarOutline, IoPeopleOutline, IoCheckmark } from 'react-icons/io5';
import SocialAiWidget from '../home/SocialAiWidget';
import CreateWithAiCard from '../home/CreateWithAiCard';
import { useTheme } from '../../contexts/ThemeProvider';
import { useToast } from '../ui/ToastProvider';
import API from '../../services/api';

export default function RightSidebar() {
  const { currentTheme } = useTheme();
  const { add: addToast } = useToast();

  const [joinedEvent, setJoinedEvent] = useState(false);
  const [upcomingEvent, setUpcomingEvent] = useState(null);
  const [followingMap, setFollowingMap] = useState({});
  const [trendingTopics, setTrendingTopics] = useState([]);
  const [suggestedUsers, setSuggestedUsers] = useState([]);

  useEffect(() => {
    API.get('/posts/trending')
      .then((res) => {
        const posts = res.data?.data || res.data || [];
        if (Array.isArray(posts) && posts.length > 0) {
          const tagMap = {};
          const tagImg = {};
          posts.forEach((p) => {
            (p.hashtags || []).forEach((tag) => {
              const clean = '#' + String(tag).replace(/^#/, '');
              tagMap[clean] = (tagMap[clean] || 0) + 1;
              if (!tagImg[clean] && (p.images?.[0] || p.mediaUrl)) {
                tagImg[clean] = p.images?.[0] || p.mediaUrl;
              }
            });
          });
          const sorted = Object.entries(tagMap)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([tag, count]) => ({
              tag,
              count: `${count} ${count === 1 ? 'post' : 'posts'}`,
              img: tagImg[tag] || null,
            }));
          setTrendingTopics(sorted);
        }
      })
      .catch(() => {});

    const token = localStorage.getItem('token');
    if (token) {
      API.get('/follow-suggest/suggest')
        .then((res) => {
          const users = res.data?.data || res.data || [];
          if (Array.isArray(users) && users.length > 0) {
            setSuggestedUsers(
              users.slice(0, 3).map((u) => ({
                id: u._id,
                name: u.name,
                handle: u.username ? `@${u.username}` : 'Creator',
                avatar: u.avatar || null,
              }))
            );
          }
        })
        .catch(() => {});
    }

    API.get('/apps/events')
      .then((res) => {
        const list = res.data?.data || res.data || [];
        if (Array.isArray(list) && list.length > 0) {
          const ev = list[0];
          const meId = localStorage.getItem('meId');
          setUpcomingEvent({
            _id: ev._id,
            title: ev.title,
            dateLabel: ev.date
              ? new Date(ev.date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
              : 'Upcoming',
            location: ev.location || 'Virtual',
            image: ev.image || null,
          });
          if (meId && Array.isArray(ev.attendees) && ev.attendees.map(String).includes(String(meId))) {
            setJoinedEvent(true);
          }
        }
      })
      .catch(() => {});
  }, []);

  const toggleFollow = async (userId) => {
    const willFollow = !followingMap[userId];
    setFollowingMap((prev) => ({ ...prev, [userId]: willFollow }));
    try {
      await API.post(`/users/${userId}/follow`);
      addToast(willFollow ? 'Followed creator' : 'Unfollowed creator', { type: 'info' });
    } catch {
      setFollowingMap((prev) => ({ ...prev, [userId]: !willFollow }));
    }
  };

  return (
    <aside className="flex flex-col gap-5 w-full max-w-[340px] pb-10">
      <SocialAiWidget />

      {/* Trending Now — real database hashtags only */}
      <section className="rounded-xl border border-[#F2EBE2]/10 bg-[#181316]/90 p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="font-display font-semibold text-sm text-[#F2EBE2] flex items-center gap-2">
            <IoFlame className="text-[#C9957A] text-base" />
            <span>Trending Tags</span>
          </h3>
          <Link to="/explore" className="text-[11px] font-medium text-[#A69D93] hover:text-[#F2EBE2] transition-colors">
            Explore
          </Link>
        </div>

        {trendingTopics.length === 0 ? (
          <p className="text-xs text-[#A69D93] leading-relaxed">
            No live hashtags yet. Tag your next post to surface topics here.
          </p>
        ) : (
          <div className="divide-y divide-[#F2EBE2]/[0.06]">
            {trendingTopics.map((topic) => (
              <Link
                key={topic.tag}
                to={`/tags/${encodeURIComponent(topic.tag.replace('#', ''))}`}
                className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-[#DFB197]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {topic.img && (
                    <img
                      src={topic.img}
                      alt={topic.tag}
                      className="h-9 w-11 rounded-md object-cover border border-[#F2EBE2]/10 shrink-0"
                    />
                  )}
                  <div className="min-w-0 leading-tight">
                    <span className="font-medium text-xs text-[#F2EBE2] block truncate">{topic.tag}</span>
                    <span className="text-[11px] text-[#A69D93] font-mono block mt-0.5 tabular-nums">
                      {topic.count}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Events — real DB record only */}
      <section className="rounded-xl border border-[#F2EBE2]/10 bg-[#181316]/90 p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="font-display font-semibold text-sm text-[#F2EBE2] flex items-center gap-2">
            <IoCalendarOutline className="text-[#C9957A] text-base" />
            <span>Upcoming Events</span>
          </h3>
          <Link to="/events" className="text-[11px] font-medium text-[#A69D93] hover:text-[#F2EBE2] transition-colors">
            See All
          </Link>
        </div>

        {!upcomingEvent ? (
          <div className="text-xs text-[#A69D93] space-y-2.5">
            <p className="leading-relaxed">No upcoming salons scheduled right now.</p>
            <Link
              to="/events"
              className="inline-block rounded-lg border border-[#C9957A]/35 px-3 py-1.5 text-[11px] font-medium text-[#DFB197] hover:bg-[#C9957A]/10 transition-colors"
            >
              Browse or Host an Event
            </Link>
          </div>
        ) : (
          <div className="rounded-lg border border-[#F2EBE2]/10 overflow-hidden bg-[#120E11]">
            {upcomingEvent.image && (
              <img src={upcomingEvent.image} alt={upcomingEvent.title} className="h-24 w-full object-cover" />
            )}
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F2EBE2] truncate">{upcomingEvent.title}</div>
                <div className="text-[11px] text-[#A69D93] mt-0.5 truncate">
                  {upcomingEvent.dateLabel} &bull; {upcomingEvent.location}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await API.post(`/apps/events/${upcomingEvent._id}/join`);
                    setJoinedEvent((prev) => !prev);
                    addToast(!joinedEvent ? 'RSVP confirmed' : 'RSVP removed', { type: 'success' });
                  } catch {
                    addToast('Sign in to RSVP for events', { type: 'info' });
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#140F12] transition-colors cursor-pointer shrink-0"
                style={{
                  backgroundColor: joinedEvent ? 'rgba(242,235,226,0.12)' : currentTheme.accent,
                  color: joinedEvent ? '#F2EBE2' : '#140F12',
                }}
              >
                {joinedEvent ? (
                  <span className="flex items-center gap-1 text-[#7FC4BC]">
                    <IoCheckmark /> Joined
                  </span>
                ) : (
                  'RSVP'
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Suggested Creators — real DB users only */}
      <section className="rounded-xl border border-[#F2EBE2]/10 bg-[#181316]/90 p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="font-display font-semibold text-sm text-[#F2EBE2] flex items-center gap-2">
            <IoPeopleOutline className="text-[#C9957A] text-base" />
            <span>People You May Know</span>
          </h3>
          <Link
            to="/discovery/follow-suggestions"
            className="text-[11px] font-medium text-[#A69D93] hover:text-[#F2EBE2] transition-colors"
          >
            Discover
          </Link>
        </div>

        {suggestedUsers.length === 0 ? (
          <p className="text-xs text-[#A69D93] leading-relaxed">
            No suggestions available yet. Visit Discover People to connect with creators.
          </p>
        ) : (
          <div className="space-y-3">
            {suggestedUsers.map((su) => {
              const isFollowed = Boolean(followingMap[su.id]);
              return (
                <div key={su.id} className="flex items-center justify-between gap-3">
                  <Link to={`/profile/${su.id}`} className="flex items-center gap-2.5 min-w-0 group">
                    {su.avatar ? (
                      <img
                        src={su.avatar}
                        alt={su.name}
                        className="h-9 w-9 rounded-full object-cover border border-[#F2EBE2]/15 shrink-0"
                      />
                    ) : (
                      <div className="h-9 w-9 rounded-full border border-[#C9957A]/35 bg-[#211A1E] flex items-center justify-center font-serif text-base text-[#DFB197] shrink-0">
                        {su.name?.charAt(0)?.toUpperCase() || 'U'}
                      </div>
                    )}
                    <div className="min-w-0 leading-tight">
                      <span className="font-medium text-xs text-[#F2EBE2] group-hover:text-[#DFB197] block truncate transition-colors">
                        {su.name}
                      </span>
                      <span className="text-[11px] text-[#A69D93] font-mono block truncate">
                        {su.handle}
                      </span>
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={() => toggleFollow(su.id)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 border"
                    style={
                      isFollowed
                        ? { backgroundColor: 'transparent', borderColor: 'rgba(242,235,226,0.16)', color: '#CEC7BE' }
                        : { backgroundColor: currentTheme.accent, borderColor: 'transparent', color: '#140F12' }
                    }
                  >
                    {isFollowed ? 'Following' : 'Follow'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <CreateWithAiCard />

      <div className="text-[11px] text-center text-[#A69D93] space-y-1">
        <p className="font-medium">SocialVerse &bull; Beyond Social</p>
        <div className="flex items-center justify-center gap-3 text-[11px]">
          <Link to="/terms" className="hover:text-[#F2EBE2]">Terms</Link>
          <Link to="/privacy" className="hover:text-[#F2EBE2]">Privacy</Link>
          <Link to="/grievance" className="hover:text-[#F2EBE2]">Grievance</Link>
        </div>
      </div>
    </aside>
  );
}
