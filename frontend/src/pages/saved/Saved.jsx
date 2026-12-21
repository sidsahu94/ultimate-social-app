// frontend/src/pages/saved/Saved.jsx
import React, { useEffect, useState, useCallback, useRef } from 'react';
import API from '../../services/api';
import PostCard from '../../components/posts/PostCard';
import { useToast } from '../../components/ui/ToastProvider';
import { useSelector } from 'react-redux';
import Spinner from '../../components/common/Spinner';
import { PageSkeleton } from '../../components/common/Skeleton';
import useInfiniteScroll from '../../hooks/useInfiniteScroll';
import { FaBookmark, FaFolderPlus, FaFolder, FaTrash } from 'react-icons/fa';

export default function SavedPage() {
  const [posts, setPosts] = useState([]);
  const [collections, setCollections] = useState([]);
  const [activeCollectionId, setActiveCollectionId] = useState('all');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const { add: addToast } = useToast();
  const myId = useSelector((s) => s.auth?.user?._id || localStorage.getItem('meId'));

  const loadCollections = useCallback(async () => {
    if (!myId) return;
    try {
      const res = await API.get('/collections');
      setCollections(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (_) {}
  }, [myId]);

  const load = useCallback(async (isReset = false) => {
    if (!myId) return;
    if (loadingMore) return;

    const pageToLoad = isReset ? 0 : page;
    if (isReset) setLoading(true);
    else setLoadingMore(true);

    try {
      let newPosts = [];
      try {
        const r = await API.get(`/extra/save/${myId}?page=${pageToLoad}&limit=12`);
        const raw = r.data?.data || r.data;
        newPosts = Array.isArray(raw) ? raw : [];
      } catch (_) {
        const r2 = await API.get('/posts/bookmarks/me');
        const raw2 = r2.data?.data || r2.data;
        newPosts = Array.isArray(raw2) ? raw2 : [];
      }

      if (newPosts.length < 12) setHasMore(false);
      setPosts((prev) => (isReset ? newPosts : [...prev, ...newPosts]));
      setPage((p) => (isReset ? 1 : p + 1));
    } catch (err) {
      addToast('Failed to load saved posts', { type: 'error' });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [myId, page, loadingMore, addToast]);

  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    loadRef.current(true);
    loadCollections();
  }, [myId, loadCollections]);

  const loaderRef = useInfiniteScroll(() => {
    if (hasMore && activeCollectionId === 'all') load();
  });

  const handleCreateCollection = async (e) => {
    e.preventDefault();
    const clean = newCollectionName.trim();
    if (!clean) return;
    try {
      const res = await API.post('/collections', { name: clean });
      const created = res.data?.data;
      if (created) setCollections((prev) => [created, ...prev]);
      setNewCollectionName('');
      addToast('Collection folder created!', { type: 'success' });
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not create collection', { type: 'error' });
    }
  };

  const handleAssignToCollection = async (colId, postId) => {
    try {
      await API.post(`/collections/${colId}/posts/${postId}`);
      await loadCollections();
      addToast('Updated collection folder', { type: 'success' });
    } catch (err) {
      addToast('Failed to update folder', { type: 'error' });
    }
  };

  const handleDeleteCollection = async (colId) => {
    try {
      await API.delete(`/collections/${colId}`);
      setCollections((prev) => prev.filter((c) => c._id !== colId));
      if (activeCollectionId === colId) setActiveCollectionId('all');
      addToast('Collection removed', { type: 'info' });
    } catch (_) {}
  };

  if (!myId) return <div className="p-8 text-center text-[#CBD5E1]">Please login to view bookmarks.</div>;

  const activeCollection = collections.find((c) => c._id === activeCollectionId);
  const displayedPosts = activeCollectionId === 'all' ? posts : (activeCollection?.posts || []);

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 pb-24">
      <div className="mb-6 pb-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#D4AF37] mb-1">
            <FaBookmark /> Curated Collections
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-[#F7F7FC] tracking-tight font-display">
            Saved Editorial Artifacts<span className="text-[#2563EB]">.</span>
          </h1>
        </div>

        <form onSubmit={handleCreateCollection} className="flex items-center gap-2">
          <input
            type="text"
            value={newCollectionName}
            onChange={(e) => setNewCollectionName(e.target.value)}
            placeholder="New collection folder..."
            maxLength={60}
            className="rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white outline-none focus:border-[#2563EB]"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/40 px-3 py-2 text-xs font-bold text-[#2563EB] hover:bg-[#2563EB]/25 cursor-pointer"
          >
            <FaFolderPlus /> Create
          </button>
        </form>
      </div>

      {/* Collection Folder Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar mb-6 pb-1">
        <button
          type="button"
          onClick={() => setActiveCollectionId('all')}
          className={`px-4 py-1.5 rounded-full text-xs font-bold border transition whitespace-nowrap cursor-pointer ${
            activeCollectionId === 'all'
              ? 'bg-[#2563EB] text-white border-transparent'
              : 'border-white/15 bg-[#070B14] text-[#CBD5E1] hover:text-white'
          }`}
        >
          All Saved ({posts.length})
        </button>
        {collections.map((col) => (
          <div key={col._id} className="flex items-center gap-1 rounded-full border border-white/15 bg-[#070B14] pr-2">
            <button
              type="button"
              onClick={() => setActiveCollectionId(col._id)}
              className={`flex items-center gap-1.5 pl-3.5 pr-2 py-1.5 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                activeCollectionId === col._id ? 'text-[#2563EB]' : 'text-[#CBD5E1] hover:text-white'
              }`}
            >
              <FaFolder /> {col.name} ({col.posts?.length || 0})
            </button>
            <button
              type="button"
              aria-label={`Delete ${col.name}`}
              onClick={() => handleDeleteCollection(col._id)}
              className="text-[10px] text-rose-400/70 hover:text-[#B91C1C] p-1 cursor-pointer"
            >
              <FaTrash />
            </button>
          </div>
        ))}
      </div>

      {loading && <PageSkeleton count={3} />}

      {!loading && displayedPosts.length === 0 && (
        <div className="p-16 text-center text-[#CBD5E1] bg-[#070B14]/40 border border-dashed border-white/10 rounded-xl">
          <FaBookmark className="mx-auto text-4xl mb-3 text-[#A5A9BB] opacity-30" />
          <p className="font-semibold text-sm">
            {activeCollectionId === 'all' ? 'No saved posts yet.' : 'No posts inside this collection yet.'}
          </p>
        </div>
      )}

      <div className="space-y-6">
        {displayedPosts.map((p) => (
          <div key={p._id} className="space-y-2">
            <PostCard post={p} />
            {collections.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 px-2 text-[11px] text-[#A5A9BB]">
                <span>Folders:</span>
                {collections.map((col) => {
                  const inCol = (col.posts || []).some((cp) => String(cp._id || cp) === String(p._id));
                  return (
                    <button
                      key={col._id}
                      type="button"
                      onClick={() => handleAssignToCollection(col._id, p._id)}
                      className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold transition cursor-pointer ${
                        inCol
                          ? 'border-[#2563EB]/50 bg-[#2563EB]/15 text-[#2563EB]'
                          : 'border-white/10 bg-white/5 text-[#CBD5E1] hover:border-white/30'
                      }`}
                    >
                      {inCol ? `${col.name}` : `+ ${col.name}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {hasMore && !loading && activeCollectionId === 'all' && (
        <div ref={loaderRef} className="h-20 flex items-center justify-center">
          <Spinner />
        </div>
      )}
    </div>
  );
}
