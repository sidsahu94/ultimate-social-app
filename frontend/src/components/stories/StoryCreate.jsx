// frontend/src/components/stories/StoryCreate.jsx
import React, { useEffect, useState } from 'react';
import API from '../../services/api';
import { useToast } from '../ui/ToastProvider';
import { FaStar, FaUserFriends } from 'react-icons/fa';

export default function StoryCreate({ onCreated }) {
  const [file, setFile] = useState(null);
  const [isCloseFriends, setIsCloseFriends] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showCirclePicker, setShowCirclePicker] = useState(false);
  const [circleQuery, setCircleQuery] = useState('');
  const [circleResults, setCircleResults] = useState([]);
  const [closeFriendIds, setCloseFriendIds] = useState([]);
  const { add } = useToast();

  useEffect(() => {
    if (!showCirclePicker) return undefined;
    const q = circleQuery.trim();
    if (q.length < 2) {
      setCircleResults([]);
      return undefined;
    }
    const t = setTimeout(async () => {
      try {
        const res = await API.get(`/users/search?q=${encodeURIComponent(q)}`);
        setCircleResults(res.data?.data?.users || res.data?.users || []);
      } catch (_) {
        setCircleResults([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [circleQuery, showCirclePicker]);

  const toggleCloseFriend = async (uid) => {
    const next = closeFriendIds.includes(uid)
      ? closeFriendIds.filter((id) => id !== uid)
      : [...closeFriendIds, uid];
    setCloseFriendIds(next);
    try {
      await API.put('/users/close-friends', { userIds: next });
      add('Close Friends circle updated', { type: 'success' });
    } catch (_) {}
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('media', file);
      fd.append('privacy', isCloseFriends ? 'close_friends' : 'public');
      
      await API.post('/stories', fd, { headers: { 'Content-Type':'multipart/form-data' } });
      add('Story posted', { type:'info' });
      setFile(null);
      setIsCloseFriends(false);
      onCreated && onCreated();
    } catch (err) {
      add(err.userMessage || 'Failed', { type:'error' });
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 p-4 border border-white/10 rounded-2xl bg-[#070B14] backdrop-blur-xl shadow-lg">
      
      {/* File Input */}
      <input 
        type="file" 
        accept="image/*,video/*" 
        onChange={e=>setFile(e.target.files[0])} 
        className="text-xs text-[#CBD5E1]/70 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border file:border-white/10 file:text-xs file:font-semibold file:bg-[#1D4ED8]/20 file:text-[#00F2FE] hover:file:bg-[#1D4ED8]/30 transition"
      />

      <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
        <div className="flex items-center gap-3">
          {/* Close Friends Checkbox */}
          <label className="flex items-center gap-2 cursor-pointer select-none">
              <input 
                  type="checkbox" 
                  checked={isCloseFriends} 
                  onChange={(e) => setIsCloseFriends(e.target.checked)}
                  className="w-4 h-4 accent-[#14B8A6] rounded"
              />
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${isCloseFriends ? 'text-[#14B8A6]' : 'text-[#CBD5E1]/70'}`}>
                  <FaStar size={12} className={isCloseFriends ? 'text-[#14B8A6]' : 'text-[#CBD5E1]/40'} />
                  Close Friends Only
              </div>
          </label>
          <button
            type="button"
            onClick={() => setShowCirclePicker((v) => !v)}
            className="flex items-center gap-1 text-[11px] font-semibold text-[#00F2FE] hover:underline cursor-pointer"
          >
            <FaUserFriends size={11} /> Edit Circle
          </button>
        </div>

        <button disabled={!file || busy} className="bg-gradient-to-r from-[#1D4ED8] to-[#0F766E] text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md hover:opacity-90 disabled:opacity-40 transition">
            {busy ? 'Posting...' : 'Add Story'}
        </button>
      </div>

      {showCirclePicker && (
        <div className="rounded-xl border border-[#14B8A6]/30 bg-[#04070D] p-2.5 space-y-2">
          <input
            value={circleQuery}
            onChange={(e) => setCircleQuery(e.target.value)}
            placeholder="Search friends to add/remove from Close Friends..."
            className="w-full rounded-lg border border-white/10 bg-[#0A111E] px-2.5 py-1.5 text-xs text-white outline-none"
          />
          {circleResults.length > 0 && (
            <div className="max-h-28 overflow-y-auto space-y-1">
              {circleResults.map((u) => {
                const selected = closeFriendIds.includes(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => toggleCloseFriend(u._id)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-xs text-white hover:bg-white/10"
                  >
                    <span>{u.name} (@{u.username || 'user'})</span>
                    <span className={selected ? 'text-[#10B981] font-bold' : 'text-[#CBD5E1]/60'}>
                      {selected ? '★ In Circle' : '+ Add'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </form>
  );
}
