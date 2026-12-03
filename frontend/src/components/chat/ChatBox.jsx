import React, { useEffect, useMemo, useRef, useState } from 'react';
import API from '../../services/api';
import socket from '../../services/socket';
import { useSelector } from 'react-redux';
import {
  FaPaperPlane,
  FaArrowLeft,
  FaImage,
  FaTimes,
  FaVideo,
  FaSearch,
  FaChevronUp,
  FaChevronDown,
  FaThumbtack,
  FaLock,
  FaLockOpen,
  FaHourglassHalf,
  FaShieldAlt,
  FaFilm,
  FaPalette,
  FaChartBar,
} from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import Spinner from '../common/Spinner';
import UserAvatar from '../ui/UserAvatar';
import MessageBubble from './MessageBubble';
import AudioRecorder from './AudioRecorder';
import ForwardModal from './ForwardModal';
import PinnedMessage from './PinnedMessage';
import ConfirmModal from '../common/ConfirmModal';
import Whiteboard from './Whiteboard';
import WatchPartyDrawer from './WatchPartyDrawer';
import { useToast } from '../ui/ToastProvider';
import { decryptMessage, encryptMessage } from '../../utils/security';
import { motion, AnimatePresence } from 'framer-motion';

const DEMO_CHAT_MESSAGES = {
  demo_chat_ai: {
    other: { _id: 'system_social_ai', name: 'Social AI Assistant', avatar: '/socialverse-logo.jpg', isVerified: true },
    messages: [
      { _id: 'm1', content: 'Welcome to SocialVerse AI Studio! 🚀 I have analyzed trending creator hashtags across your network.', sender: { _id: 'system_social_ai', name: 'Social AI Assistant' }, createdAt: new Date(Date.now() - 3600000).toISOString() },
      { _id: 'm2', content: "I've drafted 3 viral hooks for your upcoming reel. Want me to apply them?", sender: { _id: 'system_social_ai', name: 'Social AI Assistant' }, createdAt: new Date(Date.now() - 300000).toISOString() }
    ]
  },
  demo_chat_elena: {
    other: { _id: 'demo_u_elena', name: 'Elena Vance', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200', isVerified: true },
    messages: [
      { _id: 'm1', content: 'Hey Sidhanta! Loved your latest architectural photography of the Bandra Sea Link ✨', sender: { _id: 'demo_u_elena', name: 'Elena Vance' }, createdAt: new Date(Date.now() - 7200000).toISOString() },
      { _id: 'm2', content: 'Are you planning to present your WebRTC and spatial audio work at the Zurich summit?', sender: { _id: 'demo_u_elena', name: 'Elena Vance' }, createdAt: new Date(Date.now() - 2700000).toISOString() }
    ]
  },
  demo_chat_aarav: {
    other: { _id: 'sugg_aarav', name: 'Aarav Deshmukh', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200', isVerified: true },
    messages: [
      { _id: 'm1', content: 'Hey brother! That WebRTC setup you shared is buttery smooth.', sender: { _id: 'sugg_aarav', name: 'Aarav Deshmukh' }, createdAt: new Date(Date.now() - 14400000).toISOString() },
      { _id: 'm2', content: "Can't wait to test the minigames on the new Royal Aether theme.", sender: { _id: 'sugg_aarav', name: 'Aarav Deshmukh' }, createdAt: new Date(Date.now() - 7200000).toISOString() }
    ]
  },
  demo_chat_aman: {
    other: { _id: 'demo_u_aman', name: 'Aman Verma', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200', isVerified: true },
    messages: [
      { _id: 'm1', content: "Let me know when you're free for the weekend sunset shoot!", sender: { _id: 'demo_u_aman', name: 'Aman Verma' }, createdAt: new Date(Date.now() - 21600000).toISOString() }
    ]
  },
  demo_chat_neha: {
    other: { _id: 'demo_u_neha', name: 'Neha Sharma', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200', isVerified: true },
    messages: [
      { _id: 'm1', content: 'The new Royal Aether theme looks breathtaking on mobile!', sender: { _id: 'demo_u_neha', name: 'Neha Sharma' }, createdAt: new Date(Date.now() - 43200000).toISOString() }
    ]
  }
};

export default function ChatBox({ chatId, onBack }) {
  const { add: addToast } = useToast();
  const currentUser = useSelector((s) => s.auth.user);
  const myId = currentUser?._id;
  const navigate = useNavigate();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [chatData, setChatData] = useState(null);
  const [otherUser, setOtherUser] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [typingUserName, setTypingUserName] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const [showPollComposer, setShowPollComposer] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  const [isSecretMode, setIsSecretMode] = useState(false);
  const [ephemeralTimer, setEphemeralTimer] = useState(0); // 0, 10, 60, 3600, 86400
  const [isWindowBlurred, setIsWindowBlurred] = useState(false);
  const [slowModeLeft, setSlowModeLeft] = useState(0);
  const [mentionQuery, setMentionQuery] = useState(null);

  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [pinnedIds, setPinnedIds] = useState([]);
  const [forwardMsg, setForwardMsg] = useState(null);

  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchIndex, setSearchIndex] = useState(0);

  const [showNewMsgBtn, setShowNewMsgBtn] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(true);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState(null);
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const [showWatchParty, setShowWatchParty] = useState(false);

  const listRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const lastTypingEmitRef = useRef(0);
  const fileInputRef = useRef(null);
  const atBottomRef = useRef(true);
  const mountedRef = useRef(false);

  const scrollToBottom = (behavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior, block: 'end' });
    setShowNewMsgBtn(false);
  };

  const loadData = async () => {
    if (!chatId) return;
    setLoading(true);

    if (chatId.startsWith('demo_chat_') || DEMO_CHAT_MESSAGES[chatId]) {
      const demo = DEMO_CHAT_MESSAGES[chatId] || DEMO_CHAT_MESSAGES.demo_chat_ai;
      setChatData(null);
      setMessages(demo.messages.slice());
      setOtherUser(demo.other);
      setLoading(false);
      requestAnimationFrame(() => scrollToBottom('auto'));
      return;
    }

    try {
      const { data } = await API.get(`/chat/${chatId}`);
      const chat = data?.data || data;
      setChatData(chat);

      setMessages((chat.messages || []).slice());
      setHasMoreMessages((chat.messages || []).length >= 20);
      setPinnedIds(chat.pinnedMessages || []);
      setSlowModeLeft(Number(chat.slowModeRemainingSeconds || 0));

      if (typeof chat.isSecret === 'boolean') setIsSecretMode(chat.isSecret);
      if (typeof chat.ephemeralDuration === 'number') setEphemeralTimer(chat.ephemeralDuration);

      const other = chat.participants?.find((p) => String(p._id) !== String(myId)) || chat.participants?.[0] || null;
      setOtherUser(other);

      API.post(`/chat/${chatId}/read`)
        .then(() => {
          window.dispatchEvent(new CustomEvent('chat:read', { detail: { chatId } }));
        })
        .catch(() => {});
      requestAnimationFrame(() => scrollToBottom('auto'));
    } catch (err) {
      if (DEMO_CHAT_MESSAGES[chatId]) {
        const demo = DEMO_CHAT_MESSAGES[chatId];
        setMessages(demo.messages.slice());
        setOtherUser(demo.other);
      } else {
        onBack?.();
      }
    } finally {
      setLoading(false);
    }
  };

  const getTimerLabel = (secs) => {
    if (!secs) return 'Off';
    if (secs < 60) return `${secs}s`;
    if (secs < 3600) return `${Math.floor(secs / 60)}m`;
    if (secs < 86400) return `${Math.floor(secs / 3600)}h`;
    return `${Math.floor(secs / 86400)}d`;
  };

  const amIAdmin = useMemo(() => {
    if (!chatData || !myId) return false;
    return (chatData.admins || []).some((a) => String(a?._id || a) === String(myId));
  }, [chatData, myId]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null || !(chatData?.isGroup || chatData?.isGroupChat)) return [];
    const q = mentionQuery.toLowerCase();
    return (chatData.participants || [])
      .filter((p) => String(p._id) !== String(myId))
      .filter((p) => !q || p.name?.toLowerCase().includes(q) || p.username?.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, chatData, myId]);

  useEffect(() => {
    if (slowModeLeft <= 0) return undefined;
    const t = setInterval(() => {
      setSlowModeLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [slowModeLeft]);

  useEffect(() => {
    if (!isSecretMode && ephemeralTimer <= 0) {
      setIsWindowBlurred(false);
      return undefined;
    }
    const onBlur = () => setIsWindowBlurred(true);
    const onFocus = () => setIsWindowBlurred(false);
    const onVis = () => setIsWindowBlurred(document.visibilityState === 'hidden');
    const onCaptureKey = (e) => {
      if (e.key === 'PrintScreen') {
        addToast('Privacy notice: Screenshots in Secret/Ephemeral chat may alert peers.', { type: 'warning' });
      }
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('keyup', onCaptureKey);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keyup', onCaptureKey);
    };
  }, [isSecretMode, ephemeralTimer, addToast]);

  const toggleSecretMode = async () => {
    const nextState = !isSecretMode;
    setIsSecretMode(nextState);
    addToast(nextState ? '🔒 End-to-End Encryption enabled' : '🔓 Secret Mode disabled', { type: 'info' });
    try {
      await API.put(`/chat/${chatId}/ephemeral`, { isSecret: nextState });
    } catch (_) {}
  };

  const cycleEphemeralTimer = async () => {
    const timers = [0, 10, 60, 3600, 86400];
    const currentIndex = timers.indexOf(ephemeralTimer);
    const nextIndex = (currentIndex + 1) % timers.length;
    const nextTimer = timers[nextIndex];
    setEphemeralTimer(nextTimer);
    addToast(nextTimer ? `⏱️ Messages will disappear after ${getTimerLabel(nextTimer)}` : '⏱️ Disappearing messages turned off', { type: 'info' });
    try {
      await API.put(`/chat/${chatId}/ephemeral`, { ephemeralDuration: nextTimer });
    } catch (_) {}
  };

  useEffect(() => {
    mountedRef.current = true;
    if (!chatId) return undefined;

    setMessages([]);
    setReplyingTo(null);
    setEditingMsg(null);
    setPinnedIds([]);
    setText('');
    setMentionQuery(null);
    setSlowModeLeft(0);
    setShowSearch(false);
    setSearchResults([]);
    setShowNewMsgBtn(false);

    loadData();

    return () => {
      mountedRef.current = false;
    };
  }, [chatId, myId]);

  useEffect(() => {
    if (!chatId) return undefined;

    if (!socket.connected) socket.connect();
    socket.emit('joinRoom', { room: chatId });

    const handleMsg = (payload) => {
      if (payload.chatId !== chatId) return;
      setMessages((prev) => {
        if (prev.some((m) => m._id === payload.message._id)) return prev;
        return [...prev, payload.message];
      });
      setIsTyping(false);

      if (atBottomRef.current) {
        requestAnimationFrame(() => {
          scrollToBottom('smooth');
        });
        API.post(`/chat/${chatId}/read`)
        .then(() => {
          window.dispatchEvent(new CustomEvent('chat:read', { detail: { chatId } }));
        })
        .catch(() => {});
      } else {
        setShowNewMsgBtn(true);
      }
    };

    const handleUpdate = (payload) => {
      if (payload.chatId !== chatId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m._id === payload.messageId
            ? {
                ...m,
                content: payload.newContent ?? m.content,
                pollOptions: payload.pollOptions ?? m.pollOptions,
                editedAt: payload.editedAt ?? m.editedAt,
              }
            : m
        )
      );
    };

    const handleDelete = (payload) => {
      if (payload.chatId !== chatId) return;
      setEditingMsg((prev) => (prev && String(prev._id) === String(payload.messageId) ? null : prev));
      setReplyingTo((prev) => (prev && String(prev._id) === String(payload.messageId) ? null : prev));
      setPinnedIds((prev) => prev.filter((id) => String(id) !== String(payload.messageId)));
      setMessages((prev) =>
        prev.map((m) =>
          m._id === payload.messageId
            ? { ...m, content: '[deleted]', deletedAt: new Date().toISOString(), media: null, audio: null, isPinned: false }
            : m
        )
      );
    };

    const handlePin = ({ chatId: pinnedChatId, pinnedMessages }) => {
      if (pinnedChatId !== chatId) return;
      const nextPinned = pinnedMessages || [];
      setPinnedIds(nextPinned);
      setMessages((prev) =>
        prev.map((m) => ({
          ...m,
          isPinned: nextPinned.some((id) => String(id) === String(m._id)),
        }))
      );
    };

    const handleReacted = ({ chatId: reactChatId, messageId, reactions }) => {
      if (reactChatId !== chatId) return;
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === String(messageId) ? { ...m, reactions: reactions || [] } : m))
      );
    };

    const onTyping = (data) => {
      if (data.chatId === chatId && data.userId !== myId) {
        setIsTyping(true);
        if (data.userName || data.name) setTypingUserName(data.userName || data.name);
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = window.setTimeout(() => {
          setIsTyping(false);
          setTypingUserName('');
        }, 2500);
      }
    };

    const onMessagesRead = ({ chatId: readChatId, userId }) => {
      if (String(readChatId) !== String(chatId) || String(userId) === String(myId)) return;
      setMessages((prev) =>
        prev.map((m) =>
          String(m.sender?._id || m.sender) === String(myId)
            ? {
                ...m,
                isRead: true,
                readBy: Array.isArray(m.readBy)
                  ? m.readBy.map(String).includes(String(userId))
                    ? m.readBy
                    : [...m.readBy, userId]
                  : [userId],
              }
            : m
        )
      );
    };

    socket.on('receiveMessage', handleMsg);
    socket.on('message:updated', handleUpdate);
    socket.on('message:deleted', handleDelete);
    socket.on('chat:pinned', handlePin);
    socket.on('message:reacted', handleReacted);
    socket.on('typing', onTyping);
    socket.on('messages:read', onMessagesRead);

    return () => {
      socket.emit('leaveRoom', { room: chatId });
      socket.off('receiveMessage', handleMsg);
      socket.off('message:updated', handleUpdate);
      socket.off('message:deleted', handleDelete);
      socket.off('chat:pinned', handlePin);
      socket.off('message:reacted', handleReacted);
      socket.off('typing', onTyping);
      socket.off('messages:read', onMessagesRead);
      window.clearTimeout(typingTimeoutRef.current);
    };
  }, [chatId, myId]);

  const loadOlderMessages = async () => {
    if (!chatId || messages.length === 0 || loadingMore || !hasMoreMessages) return 0;
    setLoadingMore(true);
    try {
      const oldestMsg = messages[0];
      const res = await API.get(`/chat/${chatId}/messages?before=${encodeURIComponent(oldestMsg.createdAt)}`);
      const older = Array.isArray(res.data) ? res.data : res.data?.data || [];
      if (older.length < 20) setHasMoreMessages(false);
      if (older.length > 0) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => String(m._id)));
          const mergedOlder = [...older].reverse().filter((m) => !seen.has(String(m._id)));
          return [...mergedOlder, ...prev];
        });
        return older.length;
      }
    } catch (e) {
      console.error('History load error', e);
    } finally {
      setLoadingMore(false);
    }
    return 0;
  };

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (atBottomRef.current && showNewMsgBtn) setShowNewMsgBtn(false);
    if (!loadingMore && hasMoreMessages && el.scrollTop < 60 && messages.length >= 20) {
      const prevScrollHeight = el.scrollHeight;
      loadOlderMessages().then((count) => {
        if (count > 0 && listRef.current) {
          listRef.current.scrollTop = listRef.current.scrollHeight - prevScrollHeight;
        }
      });
    }
  };

  const handleTyping = (e) => {
    const val = e.target.value;
    setText(val);

    if (chatData?.isGroup || chatData?.isGroupChat) {
      const m = val.match(/(?:^|\s)@([a-zA-Z0-9_.]*)$/);
      setMentionQuery(m ? m[1] : null);
    } else if (mentionQuery !== null) {
      setMentionQuery(null);
    }

    const now = Date.now();
    if (now - lastTypingEmitRef.current > 2000) {
      lastTypingEmitRef.current = now;
      socket.emit('typing', { chatId });
    }
  };

  const insertMention = (member) => {
    const handle = member.username || member.name?.replace(/\s+/g, '') || 'user';
    setText((prev) => prev.replace(/(^|\s)@([a-zA-Z0-9_.]*)$/, `$1@${handle} `));
    setMentionQuery(null);
    document.getElementById('chat-input')?.focus();
  };

  const jumpToResult = (idx, listOverride = null) => {
    const list = listOverride || searchResults;
    if (list.length === 0) return;
    const bounded = ((idx % list.length) + list.length) % list.length;
    setSearchIndex(bounded);
    const targetId = list[bounded]?._id;
    if (!targetId) return;
    const el = document.getElementById(`msg-${targetId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else addToast('Match is in earlier history — scroll up to load', { type: 'info' });
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const res = await API.get(`/chat/${chatId}/search?q=${encodeURIComponent(searchQuery)}`);
      const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
      setSearchResults(list);
      setSearchIndex(0);
      if (list.length === 0) addToast('No results found', { type: 'info' });
      else setTimeout(() => jumpToResult(0, list), 50);
    } catch (e2) {
      addToast('Search failed', { type: 'error' });
    }
  };

  const handleReply = (msg) => {
    setReplyingTo(msg);
    setEditingMsg(null);
    document.getElementById('chat-input')?.focus();
  };

  const handleEdit = async (msg) => {
    setEditingMsg(msg);
    setReplyingTo(null);
    let initialText = msg.content || '';
    if (msg.isEncrypted && msg.content) {
      try {
        initialText = await decryptMessage(msg.content, chatId);
      } catch (_) {}
    }
    setText(initialText);
    document.getElementById('chat-input')?.focus();
  };

  const handleForward = (msg) => setForwardMsg(msg);

  const confirmDeleteMessage = async () => {
    const msgId = confirmDeleteMsgId;
    setConfirmDeleteMsgId(null);
    if (!msgId) return;
    try {
      await API.delete(`/chat/${chatId}/message/${msgId}`);
      setEditingMsg((prev) => (prev && String(prev._id) === String(msgId) ? null : prev));
      setReplyingTo((prev) => (prev && String(prev._id) === String(msgId) ? null : prev));
      setPinnedIds((prev) => prev.filter((id) => String(id) !== String(msgId)));
      setMessages((prev) =>
        prev.map((m) =>
          m._id === msgId
            ? { ...m, content: '[deleted]', deletedAt: new Date().toISOString(), media: null, audio: null, isPinned: false }
            : m
        )
      );
    } catch (e) {
      addToast(e.response?.data?.message || 'Delete failed', { type: 'error' });
    }
  };

  const handlePinAction = async (msgId) => {
    try {
      await API.put(`/chat/${chatId}/pin/${msgId}`);
    } catch (e) {
      console.error(e);
    }
  };

  const handleReactAction = async (messageId, emoji) => {
    try {
      const res = await API.post(`/chat/${chatId}/message/${messageId}/react`, { emoji });
      const reactions = res.data?.reactions;
      if (Array.isArray(reactions)) {
        setMessages((prev) =>
          prev.map((m) => (String(m._id) === String(messageId) ? { ...m, reactions } : m))
        );
      }
    } catch (_) {}
  };

  const handleStartCall = async () => {
    if (!otherUser?._id) {
      addToast('Cannot call this user', { type: 'error' });
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      addToast('Camera/microphone unavailable in this browser context', { type: 'error' });
      return;
    }
    let activeRoomId = `call_${chatId}_${Date.now()}`;
    window.dispatchEvent(new CustomEvent('lounge:force_leave'));
    try {
      const res = await API.post('/calls/create', { targetUserId: otherUser._id, roomId: activeRoomId });
      if (res.data?.roomId) activeRoomId = res.data.roomId;
    } catch (_) {
      // Fallback to generated room id
    }
    socket.emit('call:start', {
      toUserId: otherUser._id,
      roomId: activeRoomId,
      callerName: currentUser?.name || 'Friend',
      callerAvatar: currentUser?.avatar || null,
    });
    navigate(`/chat/call/${activeRoomId}`);
  };

  const cancelAction = () => {
    setReplyingTo(null);
    setEditingMsg(null);
    setMentionQuery(null);
    setText('');
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSendPoll = async (e) => {
    e?.preventDefault();
    const cleanQ = pollQuestion.trim();
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2) {
      addToast('Poll requires a question and at least 2 options', { type: 'info' });
      return;
    }
    if (isSending) return;
    setIsSending(true);
    try {
      const res = await API.post(`/chat/${chatId}/message`, {
        type: 'poll',
        content: cleanQ,
        pollOptions: cleanOpts,
      });
      const sent = res.data?.data || res.data;
      if (sent?._id) setMessages((prev) => [...prev, sent]);
      setShowPollComposer(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } catch (err) {
      addToast(err.response?.data?.message || 'Failed to create poll', { type: 'error' });
    } finally {
      setIsSending(false);
    }
  };

  const sendMessage = async (e) => {
    e?.preventDefault();
    if (editingMsg && !text.trim()) {
      addToast('Edited message cannot be empty', { type: 'info' });
      return;
    }
    if ((!text.trim() && !file) || isSending) return;
    setIsSending(true);

    if (editingMsg) {
      try {
        const shouldEncrypt = Boolean(editingMsg.isEncrypted || isSecretMode);
        const nextContent = shouldEncrypt ? await encryptMessage(text, chatId) : text;
        const res = await API.put(`/chat/${chatId}/message/${editingMsg._id}`, { newContent: nextContent });
        const updated = res.data?.data || res.data;
        setMessages((prev) => prev.map((m) => (m._id === editingMsg._id ? { ...m, ...updated } : m)));
        cancelAction();
      } catch (e2) {
        addToast('Edit failed', { type: 'error' });
      } finally {
        setIsSending(false);
      }
      return;
    }

    try {
      let mediaUrl = null;
      if (file) {
        setIsUploading(true);
        const fd = new FormData();
        fd.append('media', file);
        const res = await API.post('/extra/upload', fd, {
          onUploadProgress: (p) => setUploadProgress(Math.round((p.loaded * 100) / p.total)),
        });
        mediaUrl = res.data?.url || res.data?.data?.url || null;
        setIsUploading(false);
        setUploadProgress(0);
      }

      const processedContent = isSecretMode ? await encryptMessage(text, chatId) : text;
      const payload = {
        content: processedContent,
        media: mediaUrl,
        isEncrypted: isSecretMode,
        isEphemeral: ephemeralTimer > 0,
        ephemeralDuration: ephemeralTimer,
      };

      if (replyingTo) payload.replyTo = replyingTo._id;

      if (chatId.startsWith('demo_chat_')) {
        const userText = text;
        const myMsg = {
          _id: 'msg_' + Date.now(),
          content: userText,
          sender: { _id: myId || 'me', name: currentUser?.name || 'You' },
          createdAt: new Date().toISOString()
        };
        setMessages((prev) => [...prev, myMsg]);
        cancelAction();
        requestAnimationFrame(() => scrollToBottom('smooth'));

        if (chatId === 'demo_chat_ai') {
          setIsTyping(true);
          try {
            const aiRes = await API.post('/posts/ai/compose', { prompt: userText, tone: 'visionary' });
            const replyText = aiRes.data?.caption || 'Social AI request processed.';
            setMessages((prev) => [
              ...prev,
              {
                _id: 'reply_' + Date.now(),
                content: replyText,
                sender: otherUser || { _id: 'system_social_ai', name: 'Social AI Assistant' },
                createdAt: new Date().toISOString(),
              },
            ]);
          } catch (_) {
            addToast('AI service unavailable right now', { type: 'info' });
          } finally {
            setIsTyping(false);
            requestAnimationFrame(() => scrollToBottom('smooth'));
          }
        }
        return;
      }

      const res = await API.post(`/chat/${chatId}/message`, payload);
      const sent = res.data?.data || res.data;
      if (sent?._id) setMessages((prev) => [...prev, sent]);
      if ((chatData?.isGroup || chatData?.isGroupChat) && chatData?.slowModeSeconds > 0 && !amIAdmin) {
        setSlowModeLeft(Number(chatData.slowModeSeconds));
      }
      cancelAction();
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } catch (err) {
      console.error('Send failed', err);
      setIsUploading(false);
      if (err.response?.status === 429 && err.response?.data?.retryAfter) {
        setSlowModeLeft(Number(err.response.data.retryAfter));
      }
      addToast(err.response?.data?.message || 'Send failed', { type: 'error' });
    } finally {
      setIsSending(false);
    }
  };

  const pinnedMessages = useMemo(
    () => messages.filter((m) => pinnedIds.includes(m._id) && !m.deletedAt && m.content !== '[deleted]'),
    [messages, pinnedIds]
  );

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#04070D]">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#04070D]">
      <div className="flex h-[75px] flex-shrink-0 items-center justify-between border-b border-[rgba(226,232,240,0.1)] px-4 backdrop-blur-2xl bg-[#070B14]/90 shadow-sm">
        <div className="flex items-center gap-3">
          {onBack && (
            <button onClick={onBack} className="rounded-full p-2 text-[#CBD5E1] hover:bg-white/[0.08] md:hidden">
              <FaArrowLeft />
            </button>
          )}
          <UserAvatar
            src={(chatData?.isGroup || chatData?.isGroupChat) ? chatData.avatar : otherUser?.avatar}
            name={(chatData?.isGroup || chatData?.isGroupChat) ? (chatData.name || chatData.chatName || 'Group') : otherUser?.name}
            userId={(chatData?.isGroup || chatData?.isGroupChat) ? undefined : otherUser?._id}
            className="h-9 w-9"
          />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-black text-[#F8FAFC]">
              {(chatData?.isGroup || chatData?.isGroupChat) ? (chatData.name || chatData.chatName || 'Group Chat') : (otherUser?.name || 'Chat')}
            </h3>
            <div className="h-4">
              {isTyping ? (
                <span className="text-[10px] font-bold text-[#00F2FE] animate-pulse">
                  {(chatData?.isGroup || chatData?.isGroupChat) && typingUserName
                    ? `${typingUserName} is typing…`
                    : 'Typing…'}
                </span>
              ) : (
                <span className="text-[10px] text-[#CBD5E1]/60">
                  {(chatData?.isGroup || chatData?.isGroupChat)
                    ? `${chatData.participants?.length || 0} members`
                    : (otherUser?.isVerified ? 'Verified' : otherUser?.userStatus || '')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* E2EE Secret Chat Toggle */}
          <button
            onClick={toggleSecretMode}
            title={isSecretMode ? 'End-to-End Encryption (AES-GCM): ON' : 'Turn on End-to-End Encryption'}
            className={`rounded-full p-2 text-xs transition-all ${
              isSecretMode
                ? 'bg-[#0F766E]/20 text-[#00F2FE] ring-1 ring-[#00F2FE]/50 shadow-[0_0_12px_rgba(100,223,223,0.3)]'
                : 'text-[#CBD5E1]/50 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            {isSecretMode ? <FaLock size={14} /> : <FaLockOpen size={14} />}
          </button>

          {/* Ephemeral Disappearing Messages Timer */}
          <button
            onClick={cycleEphemeralTimer}
            title={ephemeralTimer > 0 ? `Disappearing Messages: ${getTimerLabel(ephemeralTimer)}` : 'Disappearing Messages: OFF'}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-all ${
              ephemeralTimer > 0
                ? 'bg-[#D4AF37]/20 text-[#D4AF37] ring-1 ring-[#D4AF37]/50 shadow-[0_0_10px_rgba(212,140,123,0.3)]'
                : 'text-[#CBD5E1]/50 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <FaHourglassHalf size={12} className={ephemeralTimer > 0 ? 'animate-pulse' : ''} />
            {ephemeralTimer > 0 && <span>{getTimerLabel(ephemeralTimer)}</span>}
          </button>

          <button
            onClick={() => setShowWatchParty(true)}
            title="Watch Party Together"
            className="rounded-full p-2 text-[#CBD5E1]/60 transition-colors hover:text-[#00F2FE] hover:bg-white/[0.06]"
          >
            <FaFilm size={15} />
          </button>

          <button
            onClick={() => setShowWhiteboard(true)}
            title="Collaborative Whiteboard"
            className="rounded-full p-2 text-[#CBD5E1]/60 transition-colors hover:text-[#D4AF37] hover:bg-white/[0.06]"
          >
            <FaPalette size={15} />
          </button>

          <button
            onClick={handleStartCall}
            title="Start Video Call"
            className="rounded-full p-2 text-[#CBD5E1]/60 transition-colors hover:text-[#00F2FE] hover:bg-white/[0.06]"
          >
            <FaVideo size={15} />
          </button>

          <button
            onClick={() => setShowSearch((v) => !v)}
            title="Search in chat"
            className="rounded-full p-2 text-[#CBD5E1]/60 transition-colors hover:text-white hover:bg-white/[0.06]"
          >
            <FaSearch size={14} />
          </button>
        </div>
      </div>

      {/* Ambient Security & Privacy Status Bar */}
      {(isSecretMode || ephemeralTimer > 0) && (
        <div className="flex items-center justify-center gap-3 bg-[#070B14] border-b border-[rgba(226,232,240,0.08)] px-4 py-1.5 text-[11px] font-medium select-none">
          {isSecretMode && (
            <span className="flex items-center gap-1.5 text-[#0F766E] font-semibold">
              <FaShieldAlt className="text-[10px] text-[#00F2FE]" /> Secret Mode (Client-Obfuscated AES-GCM)
            </span>
          )}
          {isSecretMode && ephemeralTimer > 0 && <span className="text-white/20">•</span>}
          {ephemeralTimer > 0 && (
            <span className="flex items-center gap-1.5 text-[#D4AF37]">
              <FaHourglassHalf className="text-[10px] animate-pulse" /> Self-destructing after {getTimerLabel(ephemeralTimer)}
            </span>
          )}
        </div>
      )}

      {showSearch && (
        <div className="flex items-center gap-2 border-b border-[rgba(226,232,240,0.1)] bg-[#070B14] px-3 py-2">
          <form onSubmit={handleSearch} className="flex flex-1 items-center gap-2">
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find in chat..."
              className="flex-1 rounded-2xl border border-[rgba(226,232,240,0.12)] bg-[#04070D] px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#CBD5E1]/40 outline-none focus:ring-1 focus:ring-[#00F2FE]"
            />
            <button type="submit" className="rounded-2xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] px-3 py-2 text-sm font-bold text-white shadow-sm">
              Find
            </button>
          </form>
          {searchResults.length > 0 && (
            <div className="flex items-center gap-1 text-xs text-[#CBD5E1]/60 font-mono">
              <span>
                {searchIndex + 1}/{searchResults.length}
              </span>
              <button type="button" onClick={() => jumpToResult(searchIndex + 1)} className="rounded-full p-2 hover:bg-white/[0.08] text-[#CBD5E1]">
                <FaChevronDown />
              </button>
              <button type="button" onClick={() => jumpToResult(searchIndex - 1)} className="rounded-full p-2 hover:bg-white/[0.08] text-[#CBD5E1]">
                <FaChevronUp />
              </button>
            </div>
          )}
          <button
            onClick={() => {
              setShowSearch(false);
              setSearchResults([]);
              setSearchQuery('');
            }}
            className="rounded-full p-2 text-[#CBD5E1]/60 hover:text-[#10B981]"
          >
            <FaTimes />
          </button>
        </div>
      )}

      <div className="z-20">
        <PinnedMessage messages={pinnedMessages} onUnpin={handlePinAction} />
      </div>

      <div
        ref={listRef}
        onScroll={handleScroll}
        className={`flex-1 overflow-y-auto px-3 py-4 transition-all duration-200 ${isWindowBlurred ? 'blur-lg select-none pointer-events-none' : ''}`}
      >
        <div className="mx-auto max-w-4xl space-y-2">
          {hasMoreMessages && messages.length >= 20 && (
            <div className="text-center py-2">
              <button
                type="button"
                onClick={loadOlderMessages}
                disabled={loadingMore}
                className="text-xs text-[#00F2FE]/80 hover:text-[#00F2FE] px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition cursor-pointer disabled:opacity-40"
              >
                {loadingMore ? 'Loading earlier messages...' : 'Load Earlier Messages'}
              </button>
            </div>
          )}
          {messages.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#CBD5E1]/50">
              No messages yet. Say hello.
            </div>
          ) : (
            messages.map((m) => (
              <div id={`msg-${m._id}`} key={m._id}>
                <MessageBubble
                  message={m}
                  isMe={String(m.sender?._id || m.sender) === String(myId)}
                  myId={myId}
                  searchQuery={searchQuery}
                  onJumpToMessage={(targetId) => {
                    const el = document.getElementById(`msg-${targetId}`);
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    else addToast('Original message is in earlier history — scroll up to load', { type: 'info' });
                  }}
                  onReply={handleReply}
                  onDelete={(id) => setConfirmDeleteMsgId(id)}
                  onEdit={handleEdit}
                  onForward={handleForward}
                  onPin={handlePinAction}
                  onReact={handleReactAction}
                  onMediaLoad={() => {
                    if (atBottomRef.current) scrollToBottom('auto');
                  }}
                />
              </div>
            ))
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {showNewMsgBtn && (
        <div className="absolute bottom-28 left-1/2 z-20 -translate-x-1/2">
          <button onClick={() => scrollToBottom('smooth')} className="rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] px-4 py-2 text-xs font-bold text-white shadow-sapphireGlow">
            New messages
          </button>
        </div>
      )}

      <AnimatePresence>
        {replyingTo && (
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} className="border-t border-[rgba(226,232,240,0.1)] bg-[#070B14] px-4 py-2 text-xs text-[#CBD5E1]">
            Replying to: <span className="font-semibold text-[#F8FAFC]">{replyingTo.content || 'Attachment'}</span>
            <button onClick={() => setReplyingTo(null)} className="ml-2 text-[#10B981] hover:text-red-400">
              <FaTimes />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {showPollComposer && !chatId.startsWith('demo_chat_') && (
        <form onSubmit={handleSendPoll} className="border-t border-[rgba(226,232,240,0.1)] bg-[#070B14] px-4 py-3">
          <div className="mx-auto max-w-4xl space-y-2 rounded-2xl border border-[#D4AF37]/30 bg-[#04070D] p-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#D4AF37]">
              <span>Create In-Chat Poll</span>
              <button type="button" onClick={() => setShowPollComposer(false)} className="text-white/60 hover:text-white">
                <FaTimes />
              </button>
            </div>
            <input
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask a question..."
              className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white outline-none focus:border-[#00F2FE]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  value={opt}
                  onChange={(e) => setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                  placeholder={`Option ${idx + 1}`}
                  className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs text-white outline-none focus:border-[#00F2FE]"
                />
              ))}
            </div>
            <div className="flex items-center justify-between pt-1">
              {pollOptions.length < 4 ? (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="text-[11px] font-semibold text-[#00F2FE] hover:underline"
                >
                  + Add Option
                </button>
              ) : <span />}
              <button
                type="submit"
                disabled={isSending}
                className="rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F59E0B] px-4 py-1.5 text-xs font-bold text-black disabled:opacity-50"
              >
                Send Poll
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="relative border-t border-[rgba(226,232,240,0.1)] bg-[#070B14]/95 p-3.5 backdrop-blur-xl">
        {mentionCandidates.length > 0 && (
          <div className="mx-auto mb-2 max-w-4xl rounded-2xl border border-white/15 bg-[#070B14] p-1.5 shadow-2xl flex flex-wrap gap-1.5">
            {mentionCandidates.map((m) => (
              <button
                key={m._id}
                type="button"
                onClick={() => insertMention(m)}
                className="flex items-center gap-2 rounded-xl px-2.5 py-1 text-xs text-white hover:bg-white/10 transition"
              >
                <UserAvatar src={m.avatar} name={m.name} className="w-5 h-5" />
                <span className="font-semibold">{m.name}</span>
                {m.username && <span className="text-[#00F2FE]">@{m.username}</span>}
              </button>
            ))}
          </div>
        )}

        {(chatData?.isGroup || chatData?.isGroupChat) && chatData?.announcementsOnly && !amIAdmin && (
          <div className="mx-auto mb-2 max-w-4xl rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-center text-xs text-amber-300">
            Admin-Only Announcements: Only group admins can send messages here.
          </div>
        )}

        {slowModeLeft > 0 && (
          <div className="mx-auto mb-2 max-w-4xl rounded-xl border border-[#00F2FE]/30 bg-[#00F2FE]/10 px-3 py-1.5 text-center text-xs text-[#00F2FE]">
            Slow mode active — you can send another message in {slowModeLeft}s.
          </div>
        )}

        {isUploading && (
          <div className="mb-2 h-2 overflow-hidden rounded-full bg-[#04070D]">
            <div className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#052E24] to-[#00F2FE]" style={{ width: `${uploadProgress}%` }} />
          </div>
        )}

        <form onSubmit={sendMessage} className="mx-auto flex max-w-4xl items-center gap-2.5">
          <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-[rgba(226,232,240,0.14)] bg-[#04070D] px-3 py-2.5 text-xs text-[#CBD5E1] hover:border-[#00F2FE]/50 transition-colors">
            <FaImage className="text-[#00F2FE]" />
            <span className="hidden md:inline font-semibold">Attach</span>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept="image/*,video/*"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                if (picked && picked.size > 25 * 1024 * 1024) {
                  addToast('Attachment must be 25MB or smaller', { type: 'error' });
                  e.target.value = '';
                  return;
                }
                setFile(picked);
                e.target.value = '';
              }}
            />
          </label>

          {!chatId.startsWith('demo_chat_') && (
            <button
              type="button"
              onClick={() => setShowPollComposer((v) => !v)}
              title="Create Poll"
              className={`rounded-2xl border px-3 py-2.5 text-xs transition-colors ${
                showPollComposer
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                  : 'border-[rgba(226,232,240,0.14)] bg-[#04070D] text-[#D4AF37]/80 hover:border-[#D4AF37]/50'
              }`}
            >
              <FaChartBar />
            </button>
          )}

          <div className="flex-1">
            {file && (
              <div className="mb-2 flex items-center gap-2 rounded-2xl border border-[rgba(226,232,240,0.14)] bg-[#04070D] px-3 py-2 text-xs">
                <span className="truncate text-[#F8FAFC]">
                  {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="ml-auto text-[#10B981] hover:text-red-400"
                >
                  <FaTimes />
                </button>
              </div>
            )}

            <input
              id="chat-input"
              value={text}
              onChange={handleTyping}
              disabled={slowModeLeft > 0 || ((chatData?.isGroup || chatData?.isGroupChat) && chatData?.announcementsOnly && !amIAdmin)}
              placeholder={
                (chatData?.isGroup || chatData?.isGroupChat) && chatData?.announcementsOnly && !amIAdmin
                  ? 'Admin-only mode active…'
                  : slowModeLeft > 0
                  ? `Slow mode (${slowModeLeft}s)…`
                  : 'Write a message…'
              }
              className="w-full rounded-2xl border border-[rgba(226,232,240,0.14)] bg-[#04070D] px-4 py-3 text-sm text-[#F8FAFC] outline-none placeholder:text-[#CBD5E1]/40 focus:ring-1 focus:ring-[#00F2FE] transition-all disabled:opacity-50"
            />
          </div>

          <AudioRecorder
            chatId={chatId}
            isEncrypted={isSecretMode}
            ephemeralDuration={ephemeralTimer}
            onSent={(msg) => {
              if (msg?._id) setMessages((prev) => [...prev, msg]);
              requestAnimationFrame(() => scrollToBottom('smooth'));
            }}
          />

          <button
            type="submit"
            disabled={isSending || slowModeLeft > 0 || ((chatData?.isGroup || chatData?.isGroupChat) && chatData?.announcementsOnly && !amIAdmin)}
            className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#00F2FE] text-white transition shadow-sapphireGlow hover:scale-[1.04] active:scale-95 disabled:opacity-45"
          >
            <FaPaperPlane />
          </button>
        </form>
      </div>

      <ForwardModal isOpen={!!forwardMsg} onClose={() => setForwardMsg(null)} message={forwardMsg} />

      {showWhiteboard && (
        <Whiteboard roomId={chatId} onClose={() => setShowWhiteboard(false)} />
      )}

      <WatchPartyDrawer
        isOpen={showWatchParty}
        onClose={() => setShowWatchParty(false)}
        roomId={chatId}
        myName={currentUser?.name || 'Creator'}
      />

      <ConfirmModal
        open={Boolean(confirmDeleteMsgId)}
        title="Delete Message"
        message="This message will be permanently removed for everyone in the conversation."
        confirmText="Delete"
        danger
        onConfirm={confirmDeleteMessage}
        onCancel={() => setConfirmDeleteMsgId(null)}
      />
    </div>
  );
}
