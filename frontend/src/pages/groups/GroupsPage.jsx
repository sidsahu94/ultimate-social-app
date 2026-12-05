// frontend/src/pages/groups/GroupsPage.jsx
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  IoPeople, 
  IoAdd, 
  IoSearch, 
  IoCheckmark, 
  IoShieldCheckmark, 
  IoSparkles, 
  IoLockClosed, 
  IoGlobeOutline,
  IoChatbubblesOutline,
  IoShareSocialOutline
} from 'react-icons/io5';
import API from '../../services/api';
import { useToast } from '../../components/ui/ToastProvider';
import { useTheme } from '../../contexts/ThemeProvider';
import UserAvatar from '../../components/ui/UserAvatar';

const DEFAULT_GROUPS = [
  {
    _id: 'grp_ai_architects',
    name: 'AI Architects & Engineers',
    handle: 'ai-architects',
    description: 'Global community exploring frontier LLMs, neural networks, and agentic workflows.',
    privacy: 'public',
    membersCount: 1420,
    category: 'Tech & AI',
    gradient: 'from-[#00F2FE] via-[#1D4ED8] to-[#10B981]',
    banner: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80',
    joined: false,
  },
  {
    _id: 'grp_web3_freedom',
    name: 'Web3 & Financial Freedom',
    handle: 'web3-creators',
    description: 'Autonomous finance, tokenomics, DeFi, and digital creator economies.',
    privacy: 'public',
    membersCount: 890,
    category: 'Finance',
    gradient: 'from-[#F59E0B] via-[#EF4444] to-[#D4AF37]',
    banner: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=800&auto=format&fit=crop&q=80',
    joined: false,
  },
  {
    _id: 'grp_luxury_design',
    name: 'Luxury Design & Cinematic UI',
    handle: 'luxury-ui',
    description: 'Designers shaping OLED dark aesthetics, motion graphics, and luxury digital products.',
    privacy: 'public',
    membersCount: 1150,
    category: 'Design',
    gradient: 'from-[#FF6B8A] via-[#8B5CF6] to-[#00F2FE]',
    banner: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=800&auto=format&fit=crop&q=80',
    joined: false,
  },
  {
    _id: 'grp_founders_enclave',
    name: 'Founders & Visionaries Matrix',
    handle: 'founders-enclave',
    description: 'Builders, bootstrappers, and visionary entrepreneurs scaling disruptive tech.',
    privacy: 'public',
    membersCount: 2340,
    category: 'Founders',
    gradient: 'from-[#10B981] via-[#052E24] to-[#D4AF37]',
    banner: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=800&auto=format&fit=crop&q=80',
    joined: true,
  },
];

export default function GroupsPage() {
  const [groups, setGroups] = useState(DEFAULT_GROUPS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupHandle, setNewGroupHandle] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupPrivacy, setNewGroupPrivacy] = useState('public');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeGroup, setActiveGroup] = useState(null);
  const [groupPosts, setGroupPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [newPostContent, setNewPostContent] = useState('');
  const [postingToGroup, setPostingToGroup] = useState(false);
  const [showGroupAdmin, setShowGroupAdmin] = useState(false);
  const [editRules, setEditRules] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const { add: addToast } = useToast();
  const { currentTheme } = useTheme();
  const myId = localStorage.getItem('meId') || '';

  const openGroupEnclave = async (group) => {
    setActiveGroup(group);
    setShowGroupAdmin(false);
    setEditRules(Array.isArray(group.rules) ? group.rules.join('\n') : '');
    setEditDesc(group.description || '');
    setLoadingPosts(true);
    setGroupPosts([]);
    try {
      const res = await API.get(`/groups/${group._id}/posts`);
      const list = res.data?.data || res.data || [];
      setGroupPosts(Array.isArray(list) ? list : []);
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not load community feed', { type: 'error' });
    } finally {
      setLoadingPosts(false);
    }
  };

  const handleGroupPostSubmit = async (e) => {
    e.preventDefault();
    if (!activeGroup || !newPostContent.trim()) return;
    setPostingToGroup(true);
    try {
      const res = await API.post(`/groups/${activeGroup._id}/post`, { content: newPostContent.trim() });
      const created = res.data?.data || res.data;
      if (created) setGroupPosts((prev) => [created, ...prev]);
      setNewPostContent('');
      addToast('Published to community enclave!', { type: 'success' });
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to publish post', { type: 'error' });
    } finally {
      setPostingToGroup(false);
    }
  };

  const fetchGroups = async () => {
    try {
      const res = await API.get('/groups');
      const data = res.data?.data || res.data;
      if (Array.isArray(data) && data.length > 0) {
        setGroups(data);
      }
    } catch (_) {
      // Use standard default luxury groups if backend is newly initialized
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  const handleToggleJoin = async (group) => {
    const isJoined = group.joined;
    // Optimistic UI toggle
    setGroups((prev) =>
      prev.map((g) =>
        g._id === group._id
          ? {
              ...g,
              joined: !isJoined,
              membersCount: (g.membersCount || g.members?.length || 0) + (isJoined ? -1 : 1),
            }
          : g
      )
    );

    try {
      if (isJoined) {
        await API.post(`/groups/${group._id}/leave`);
        addToast(`Left ${group.name}`, { type: 'info' });
      } else {
        const res = await API.post(`/groups/${group._id}/join`);
        if (res.data?.requested) {
          addToast(`Join request sent to ${group.name} moderators.`, { type: 'info' });
          fetchGroups();
        } else {
          addToast(`Joined ${group.name}! Welcome to the collective.`, { type: 'success' });
        }
      }
    } catch (err) {
      addToast(err?.response?.data?.message || 'Operation failed', { type: 'error' });
      fetchGroups();
    }
  };

  const handleSaveGroupSettings = async () => {
    if (!activeGroup) return;
    try {
      const rulesArr = editRules.split('\n').map((s) => s.trim()).filter(Boolean);
      const res = await API.put(`/groups/${activeGroup._id}`, {
        description: editDesc,
        rules: rulesArr,
      });
      const updated = res.data?.group || { ...activeGroup, description: editDesc, rules: rulesArr };
      setActiveGroup(updated);
      setGroups((prev) => prev.map((g) => (g._id === activeGroup._id ? updated : g)));
      addToast('Community settings updated', { type: 'success' });
    } catch (err) {
      addToast(err?.response?.data?.message || 'Could not update group', { type: 'error' });
    }
  };

  const handleReviewJoinRequest = async (userId, action) => {
    if (!activeGroup) return;
    try {
      const res = await API.post(`/groups/${activeGroup._id}/requests/${userId}`, { action });
      if (res.data?.group) {
        setActiveGroup(res.data.group);
        setGroups((prev) => prev.map((g) => (g._id === activeGroup._id ? res.data.group : g)));
      }
      addToast(`Request ${action}d`, { type: 'success' });
    } catch (err) {
      addToast(err?.response?.data?.message || 'Action failed', { type: 'error' });
    }
  };

  const handleManageMember = async (userId, action) => {
    if (!activeGroup) return;
    try {
      const res = await API.put(`/groups/${activeGroup._id}/members`, { userId, action });
      if (res.data?.group) {
        setActiveGroup(res.data.group);
        setGroups((prev) => prev.map((g) => (g._id === activeGroup._id ? res.data.group : g)));
      }
      addToast(`Member updated (${action})`, { type: 'success' });
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to update member', { type: 'error' });
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim() || !newGroupHandle.trim()) {
      addToast('Please provide a group name and unique handle', { type: 'error' });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await API.post('/groups', {
        name: newGroupName.trim(),
        handle: newGroupHandle.trim().toLowerCase().replace(/[^a-z0-9_-]/g, ''),
        description: newGroupDesc.trim(),
        privacy: newGroupPrivacy,
      });

      const created = res.data?.data || res.data;
      setGroups((prev) => [created, ...prev]);
      addToast(`Community "${newGroupName}" established!`, { type: 'success' });
      setShowCreateModal(false);
      setNewGroupName('');
      setNewGroupHandle('');
      setNewGroupDesc('');
    } catch (err) {
      addToast(err?.response?.data?.message || 'Failed to create community', { type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredGroups = groups.filter((g) => {
    const matchesSearch =
      g.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.handle?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat =
      selectedCategory === 'All' ||
      g.category === selectedCategory ||
      (selectedCategory === 'Joined' && g.joined);
    return matchesSearch && matchesCat;
  });

  return (
    <div className="min-h-screen bg-[#04070D] text-[#F8FAFC] pb-24 pt-4 px-4 md:px-8 max-w-6xl mx-auto">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-[#070B14] via-[#091122] to-[#04070D] p-6 md:p-10 shadow-[0_20px_60px_rgba(0,0,0,0.7)] mb-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#00F2FE]/15 blur-[120px]" />
        <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-[#10B981]/15 blur-[120px]" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-[#00F2FE] mb-3">
              <IoPeople className="text-sm" />
              <span>COLLECTIVE ENCLAVES &bull; v5.1</span>
            </div>
            <h1 className="font-display text-2xl md:text-4xl font-black tracking-tight text-white">
              Communities &amp; Guilds
            </h1>
            <p className="mt-2 text-sm text-[#CBD5E1]/70 max-w-xl">
              Connect with fellow architects, tech founders, luxury creators, and innovators. Share private insights, build alliances, and co-create.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#1D4ED8] via-[#052E24] to-[#00F2FE] px-5 py-3.5 text-xs font-bold text-white shadow-xl hover:scale-105 active:scale-95 transition cursor-pointer shrink-0"
            style={{ boxShadow: `0 0 25px ${currentTheme.glow}` }}
          >
            <IoAdd size={18} />
            <span>Launch Community</span>
          </button>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="relative z-10 mt-8 flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <IoSearch className="absolute left-4 top-3.5 text-[#CBD5E1]/50 text-base" />
            <input
              type="text"
              placeholder="Search communities by name, topic, or handle..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-white/[0.04] py-3 pl-11 pr-4 text-xs font-medium text-white placeholder-[#CBD5E1]/40 focus:border-[#00F2FE] focus:outline-none focus:ring-1 focus:ring-[#00F2FE] transition"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full md:w-auto py-1">
            {['All', 'Joined', 'Tech & AI', 'Finance', 'Design', 'Founders'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-white text-black shadow-lg scale-105'
                    : 'bg-white/[0.05] border border-white/10 text-[#CBD5E1]/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Group Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredGroups.map((group) => {
          const isJoined = group.joined || group.members?.some((m) => String(m._id || m) === localStorage.getItem('meId'));
          const count = group.membersCount || group.members?.length || 1;

          return (
            <motion.div
              key={group._id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative overflow-hidden rounded-[24px] border border-white/10 bg-[#070B14]/80 p-5 shadow-xl backdrop-blur-xl transition hover:border-white/20 group flex flex-col justify-between"
            >
              {/* Top Banner Gradient Strip */}
              <div
                className={`absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r ${
                  group.gradient || 'from-[#00F2FE] via-[#1D4ED8] to-[#10B981]'
                }`}
              />

              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#1D4ED8] via-[#052E24] to-[#00F2FE] p-[1.5px] shadow-md">
                      <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-[#04070D]">
                        <IoPeople className="text-xl text-[#00F2FE]" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-display text-base font-bold text-white group-hover:text-[#00F2FE] transition">
                          {group.name}
                        </h3>
                        {group.privacy === 'private' ? (
                          <IoLockClosed size={12} className="text-[#F59E0B]" title="Private Guild" />
                        ) : (
                          <IoGlobeOutline size={12} className="text-[#10B981]" title="Public Collective" />
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-[#CBD5E1]/60">@{group.handle}</p>
                    </div>
                  </div>

                  <span className="rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-[10px] font-bold text-[#CBD5E1]/80">
                    {count.toLocaleString()} members
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#CBD5E1]/70 line-clamp-2">
                  {group.description}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="mt-5 pt-3 border-t border-white/5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openGroupEnclave(group)}
                  className="text-[11px] font-bold text-[#00F2FE] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <IoChatbubblesOutline size={13} /> Open Feed
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleJoin(group)}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer shadow-md ${
                    isJoined
                      ? 'bg-white/10 text-[#10B981] border border-[#10B981]/30 hover:bg-[#EF4444]/20 hover:text-[#EF4444] hover:border-[#EF4444]/40'
                      : 'bg-white text-black hover:bg-[#00F2FE] hover:text-black'
                  }`}
                >
                  {isJoined ? (
                    <>
                      <IoCheckmark size={14} /> Joined
                    </>
                  ) : (
                    <>
                      <IoAdd size={14} /> Join Guild
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>

      {filteredGroups.length === 0 && (
        <div className="text-center py-16 text-[#CBD5E1]/60">
          <IoPeople className="mx-auto text-4xl mb-3 text-white/20" />
          <p className="text-sm font-semibold">No communities found matching "{searchQuery}"</p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="mt-3 text-xs font-bold text-[#00F2FE] hover:underline"
          >
            Create the first one &rarr;
          </button>
        </div>
      )}

      {/* Create Community Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="relative w-full max-w-lg rounded-[28px] border border-white/15 bg-[#070B14] p-6 text-[#F8FAFC] shadow-2xl"
            >
              <h2 className="font-display text-xl font-bold mb-1">Establish New Collective</h2>
              <p className="text-xs text-[#CBD5E1]/60 mb-5">
                Launch a dedicated enclave for your niche, project, or creators.
              </p>

              <form onSubmit={handleCreateGroup} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1]/70 mb-1.5 uppercase tracking-wider">
                    Community Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Next-Gen Founders"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#04070D] px-3.5 py-2.5 text-xs text-white placeholder-[#CBD5E1]/40 focus:border-[#00F2FE] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1]/70 mb-1.5 uppercase tracking-wider">
                    Unique Handle
                  </label>
                  <div className="flex items-center rounded-xl border border-white/10 bg-[#04070D] px-3 py-2">
                    <span className="text-xs text-[#CBD5E1]/50 font-mono mr-1">@</span>
                    <input
                      type="text"
                      required
                      placeholder="nextgen-founders"
                      value={newGroupHandle}
                      onChange={(e) => setNewGroupHandle(e.target.value)}
                      className="w-full bg-transparent text-xs text-white font-mono placeholder-[#CBD5E1]/40 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1]/70 mb-1.5 uppercase tracking-wider">
                    Manifesto / Description
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Describe the mission, rules, and vibe of this enclave..."
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#04070D] p-3 text-xs text-white placeholder-[#CBD5E1]/40 focus:border-[#00F2FE] focus:outline-none resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#CBD5E1]/70 mb-1.5 uppercase tracking-wider">
                    Privacy Tier
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setNewGroupPrivacy('public')}
                      className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold border cursor-pointer transition ${
                        newGroupPrivacy === 'public'
                          ? 'bg-[#00F2FE]/15 border-[#00F2FE] text-[#00F2FE]'
                          : 'bg-white/5 border-white/10 text-[#CBD5E1]/60'
                      }`}
                    >
                      <IoGlobeOutline size={14} /> Public
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewGroupPrivacy('private')}
                      className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold border cursor-pointer transition ${
                        newGroupPrivacy === 'private'
                          ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#F59E0B]'
                          : 'bg-white/5 border-white/10 text-[#CBD5E1]/60'
                      }`}
                    >
                      <IoLockClosed size={14} /> Private Enclave
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="flex-1 rounded-xl bg-white/5 py-2.5 text-xs font-bold text-[#CBD5E1] hover:bg-white/10 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] py-2.5 text-xs font-bold text-white shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Launching...' : 'Create Community'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Community Enclave Feed & Post Composer Modal */}
      <AnimatePresence>
        {activeGroup && (
          <div className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-2xl max-h-[85vh] flex flex-col rounded-[28px] border border-white/15 bg-[#070B14] p-6 text-[#F8FAFC] shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4 mb-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">{activeGroup.name}</h2>
                  <p className="text-xs text-[#CBD5E1]/70 font-mono">@{activeGroup.handle}</p>
                  {activeGroup.description && (
                    <p className="mt-1 text-xs text-[#CBD5E1]/80">{activeGroup.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {(String(activeGroup.owner?._id || activeGroup.owner || '') === String(myId) ||
                    (activeGroup.moderators || []).some((m) => String(m._id || m) === String(myId))) && (
                    <button
                      type="button"
                      onClick={() => setShowGroupAdmin((v) => !v)}
                      className="rounded-xl bg-[#00F2FE]/15 border border-[#00F2FE]/40 px-3 py-1.5 text-xs font-bold text-[#00F2FE] hover:bg-[#00F2FE]/25"
                    >
                      {showGroupAdmin ? 'Feed' : 'Manage'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveGroup(null)}
                    className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                  >
                    Close
                  </button>
                </div>
              </div>

              {showGroupAdmin && (
                <div className="mb-4 space-y-3 rounded-2xl border border-white/10 bg-[#04070D] p-4 max-h-60 overflow-y-auto">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#CBD5E1]/60 mb-1">Description</label>
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#CBD5E1]/60 mb-1">Community Rules (one per line)</label>
                    <textarea
                      rows={2}
                      value={editRules}
                      onChange={(e) => setEditRules(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white resize-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveGroupSettings}
                    className="rounded-xl bg-[#00F2FE] px-3 py-1.5 text-xs font-bold text-black"
                  >
                    Save Rules & Details
                  </button>

                  {Array.isArray(activeGroup.joinRequests) && activeGroup.joinRequests.length > 0 && (
                    <div className="pt-2 border-t border-white/10">
                      <p className="text-[10px] font-bold uppercase text-amber-400 mb-1.5">Pending Join Requests ({activeGroup.joinRequests.length})</p>
                      <div className="space-y-1.5">
                        {activeGroup.joinRequests.map((reqUser) => {
                          const uid = String(reqUser._id || reqUser);
                          return (
                            <div key={uid} className="flex items-center justify-between text-xs bg-white/5 rounded-xl px-2.5 py-1.5">
                              <span>{reqUser.name || reqUser.username || uid}</span>
                              <div className="flex gap-1.5">
                                <button type="button" onClick={() => handleReviewJoinRequest(uid, 'approve')} className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">Approve</button>
                                <button type="button" onClick={() => handleReviewJoinRequest(uid, 'reject')} className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[11px] font-bold">Reject</button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {Array.isArray(activeGroup.members) && activeGroup.members.length > 0 && (
                    <div className="pt-2 border-t border-white/10">
                      <p className="text-[10px] font-bold uppercase text-[#CBD5E1]/60 mb-1.5">Members ({activeGroup.members.length})</p>
                      <div className="space-y-1.5">
                        {activeGroup.members.slice(0, 12).map((mem) => {
                          const uid = String(mem._id || mem);
                          if (uid === String(activeGroup.owner?._id || activeGroup.owner)) return null;
                          const isMod = (activeGroup.moderators || []).some((m) => String(m._id || m) === uid);
                          return (
                            <div key={uid} className="flex items-center justify-between text-xs bg-white/5 rounded-xl px-2.5 py-1.5">
                              <span>{mem.name || mem.username || uid} {isMod ? '(Mod)' : ''}</span>
                              <div className="flex gap-1.5">
                                <button type="button" onClick={() => handleManageMember(uid, isMod ? 'demote_mod' : 'promote_mod')} className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[11px] font-bold">{isMod ? 'Demote' : 'Make Mod'}</button>
                                <button type="button" onClick={() => handleManageMember(uid, 'kick')} className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[11px] font-bold">Kick</button>
                                <button type="button" onClick={() => handleManageMember(uid, 'ban')} className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[11px] font-bold">Ban</button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleGroupPostSubmit} className="flex gap-2 mb-4">
                <input
                  type="text"
                  value={newPostContent}
                  onChange={(e) => setNewPostContent(e.target.value)}
                  placeholder={`Share an update in ${activeGroup.name}...`}
                  className="flex-1 rounded-xl border border-white/10 bg-[#04070D] px-3.5 py-2.5 text-xs text-white placeholder-[#CBD5E1]/40 focus:border-[#00F2FE] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={postingToGroup || !newPostContent.trim()}
                  className="rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {postingToGroup ? 'Posting...' : 'Post'}
                </button>
              </form>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {loadingPosts ? (
                  <p className="text-xs text-[#CBD5E1]/60 py-8 text-center">Loading community feed...</p>
                ) : groupPosts.length === 0 ? (
                  <p className="text-xs text-[#CBD5E1]/60 py-8 text-center">
                    No posts in this enclave yet. Join the guild and start the discussion!
                  </p>
                ) : (
                  groupPosts.map((p) => (
                    <div key={p._id} className="rounded-2xl border border-white/10 bg-[#04070D]/90 p-4">
                      <div className="flex items-center gap-2.5 mb-2">
                        <UserAvatar src={p.user?.avatar} name={p.user?.name} className="w-8 h-8" />
                        <div>
                          <div className="text-xs font-bold text-white">{p.user?.name || 'Member'}</div>
                          <div className="text-[10px] text-[#94A3B8]">
                            {p.createdAt ? new Date(p.createdAt).toLocaleString() : ''}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-[#E2E8F0] whitespace-pre-wrap">{p.content}</p>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
