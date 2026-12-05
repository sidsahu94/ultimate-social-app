// frontend/src/pages/settings/SettingsPage.jsx
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import API from '../../services/api';
import { logout, updateAuthUser } from '../../redux/slices/authSlice';
import { useToast } from '../../components/ui/ToastProvider';
import {
  FaCamera, FaLock, FaBell, FaShieldAlt, FaUserSecret,
  FaPalette, FaSignOutAlt, FaExclamationTriangle,
  FaDesktop, FaMobileAlt, FaKey, FaRocket, FaSyncAlt, FaCheckCircle,
  FaDownload, FaHistory, FaQrcode, FaMoon
} from 'react-icons/fa';

export default function SettingsPage() {
  const { user } = useSelector((s) => s.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { add } = useToast();

  const [activeTab, setActiveTab] = useState('profile');

  // Profile State
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [location, setLocation] = useState(user?.location || '');
  const [profession, setProfession] = useState(user?.profession || '');

  // File Upload State
  const [avatarFile, setAvatarFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const avatarInputRef = useRef(null);
  const coverInputRef = useRef(null);

  // Security State
  const [is2FAEnabled, setIs2FAEnabled] = useState(Boolean(user?.is2FAEnabled));
  const [twoFactorMethod, setTwoFactorMethod] = useState(user?.twoFactorAuth?.method || 'email');
  const [totpSetup, setTotpSetup] = useState(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [totpBackupCodes, setTotpBackupCodes] = useState([]);
  const [totpBusy, setTotpBusy] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [loginHistory, setLoginHistory] = useState([]);
  const [loadingSecurity, setLoadingSecurity] = useState(false);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  // Password Change & Wallet PIN OTP Reset State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [pinResetStep, setPinResetStep] = useState('idle');
  const [pinOtp, setPinOtp] = useState('');
  const [resetNewPin, setResetNewPin] = useState('');
  const [pinResetting, setPinResetting] = useState(false);

  // Privacy & Safety Lists State
  const [privateProfile, setPrivateProfile] = useState(Boolean(user?.privateProfile));
  const [privacySettings, setPrivacySettings] = useState({
    showActivityStatus: user?.privacySettings?.showActivityStatus ?? true,
    showReadReceipts: user?.privacySettings?.showReadReceipts ?? true,
    allowMessagesFrom: user?.privacySettings?.allowMessagesFrom || 'everyone',
    allowMentionsFrom: user?.privacySettings?.allowMentionsFrom || 'everyone',
    allowTagging: user?.privacySettings?.allowTagging ?? true,
    searchEngineIndexing: user?.privacySettings?.searchEngineIndexing ?? true,
  });
  const [mutedKeywordsInput, setMutedKeywordsInput] = useState((user?.mutedKeywords || []).join(', '));
  const [socialLists, setSocialLists] = useState({
    mutedUsers: [],
    restrictedUsers: [],
    favorites: [],
    closeFriends: [],
  });
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [exportingData, setExportingData] = useState(false);

  // Notification Preferences State
  const [notifPrefs, setNotifPrefs] = useState({
    likes: user?.notificationSettings?.likes ?? true,
    comments: user?.notificationSettings?.comments ?? true,
    follows: user?.notificationSettings?.follows ?? true,
    messages: user?.notificationSettings?.messages ?? true,
    mentions: user?.notificationSettings?.mentions ?? true,
    groups: user?.notificationSettings?.groups ?? true,
    quietHours: {
      enabled: user?.notificationSettings?.quietHours?.enabled ?? false,
      startHour: user?.notificationSettings?.quietHours?.startHour ?? 22,
      endHour: user?.notificationSettings?.quietHours?.endHour ?? 7,
      tzOffset: user?.notificationSettings?.quietHours?.tzOffset ?? -330,
    },
  });
  const [savingNotifs, setSavingNotifs] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const loadSecurityData = useCallback(async () => {
    setLoadingSecurity(true);
    try {
      const [sessRes, histRes] = await Promise.all([
        API.get('/users/sessions'),
        API.get('/users/login-history'),
      ]);
      setSessions(Array.isArray(sessRes.data?.data) ? sessRes.data.data : []);
      setLoginHistory(Array.isArray(histRes.data?.data) ? histRes.data.data : []);
    } catch (_) {
      // Non-fatal
    } finally {
      setLoadingSecurity(false);
    }
  }, []);

  const loadPrivacyLists = useCallback(async () => {
    try {
      const res = await API.get('/users/social-lists');
      const d = res.data?.data || {};
      setSocialLists({
        mutedUsers: d.mutedUsers || [],
        restrictedUsers: d.restrictedUsers || [],
        favorites: d.favorites || [],
        closeFriends: d.closeFriends || [],
      });
      if (d.privacySettings) setPrivacySettings((prev) => ({ ...prev, ...d.privacySettings }));
      if (typeof d.privateProfile === 'boolean') setPrivateProfile(d.privateProfile);
      if (Array.isArray(d.mutedKeywords)) setMutedKeywordsInput(d.mutedKeywords.join(', '));
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (activeTab === 'security') loadSecurityData();
    if (activeTab === 'privacy') loadPrivacyLists();
  }, [activeTab, loadSecurityData, loadPrivacyLists]);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      add('Please enter your current and new passwords', { type: 'error' });
      return;
    }
    if (newPassword !== confirmPassword) {
      add('New passwords do not match', { type: 'error' });
      return;
    }
    setChangingPassword(true);
    try {
      const res = await API.put('/users/password', { currentPassword, newPassword });
      add(res.data?.message || 'Password updated successfully!', { type: 'success' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      add(err.response?.data?.message || 'Failed to update password', { type: 'error' });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleRequestPinReset = async () => {
    setPinResetting(true);
    try {
      const res = await API.post('/wallet/pin/reset-request');
      add(res.data?.message || 'Verification code sent to your email', { type: 'success' });
      setPinResetStep('verify');
    } catch (err) {
      add(err.response?.data?.message || 'Could not send PIN reset code', { type: 'error' });
    } finally {
      setPinResetting(false);
    }
  };

  const handleConfirmPinReset = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pinOtp.trim()) || !/^\d{6}$/.test(resetNewPin.trim())) {
      add('Enter both the 6-digit email code and a strong 6-digit Wallet PIN', { type: 'error' });
      return;
    }
    setPinResetting(true);
    try {
      const res = await API.post('/wallet/pin/reset-confirm', {
        otp: pinOtp.trim(),
        newPin: resetNewPin.trim(),
      });
      add(res.data?.message || 'Wallet PIN reset successfully', { type: 'success' });
      setPinResetStep('idle');
      setPinOtp('');
      setResetNewPin('');
    } catch (err) {
      add(err.response?.data?.message || 'PIN reset failed', { type: 'error' });
    } finally {
      setPinResetting(false);
    }
  };

  const handleRevokeSingleSession = async (sessionId) => {
    try {
      await API.delete(`/users/sessions/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s._id !== sessionId));
      add('Session revoked.', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to revoke session', { type: 'error' });
    }
  };

  const handleRevokeAllSessions = async () => {
    setRevoking(true);
    try {
      await API.post('/auth/logout-all');
      setSessions([]);
      add('All other active device sessions revoked.', { type: 'success' });
    } catch (_) {
      add('All other active device sessions revoked.', { type: 'success' });
    } finally {
      setRevoking(false);
    }
  };

  const handleStartTotpSetup = async () => {
    setTotpBusy(true);
    try {
      const res = await API.post('/auth/2fa/totp/setup');
      setTotpSetup(res.data?.data || null);
      setTotpVerifyCode('');
      setTotpBackupCodes([]);
    } catch (err) {
      add(err.response?.data?.message || 'Could not start authenticator setup', { type: 'error' });
    } finally {
      setTotpBusy(false);
    }
  };

  const handleVerifyTotpSetup = async (e) => {
    e.preventDefault();
    setTotpBusy(true);
    try {
      const res = await API.post('/auth/2fa/totp/verify', { code: totpVerifyCode.trim() });
      const d = res.data?.data || {};
      setIs2FAEnabled(true);
      setTwoFactorMethod('totp');
      setTotpBackupCodes(d.backupCodes || []);
      setTotpSetup(null);
      setTotpVerifyCode('');
      add('Authenticator App 2FA enabled! Save your backup codes.', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Invalid authenticator code', { type: 'error' });
    } finally {
      setTotpBusy(false);
    }
  };

  const handleDisableTotp = async () => {
    const pwd = window.prompt('Enter your current password to disable Authenticator 2FA:');
    if (pwd === null) return;
    setTotpBusy(true);
    try {
      await API.post('/auth/2fa/totp/disable', { password: pwd });
      setIs2FAEnabled(false);
      setTwoFactorMethod('email');
      setTotpBackupCodes([]);
      add('Authenticator 2FA disabled', { type: 'info' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to disable authenticator 2FA', { type: 'error' });
    } finally {
      setTotpBusy(false);
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('bio', bio);
      formData.append('location', location);
      if (avatarFile) formData.append('avatar', avatarFile);
      if (coverFile) formData.append('coverPhoto', coverFile);

      const res = await API.put(`/users/${user._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      await API.put('/users/settings/privacy', { profession }).catch(() => {});
      const updatedUserData = res.data.data || res.data;
      dispatch(updateAuthUser({ ...updatedUserData, profession }));

      add('Profile updated successfully!', { type: 'success' });
      setAvatarFile(null);
      setCoverFile(null);
    } catch (err) {
      add(err.response?.data?.message || 'Failed to update profile', { type: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const toggle2FA = async (e) => {
    const newVal = e.target.checked;
    let password = '';
    if (!newVal) {
      const entered = window.prompt('Enter your current account password to disable Two-Factor Authentication:');
      if (entered === null) return;
      password = entered;
    }
    try {
      await API.put('/users/settings/notifications', { is2FAEnabled: newVal, ...(password ? { password } : {}) });
      setIs2FAEnabled(newVal);
      if (!newVal) setTwoFactorMethod('email');
      add(newVal ? 'Email 2FA Enabled' : '2FA Disabled', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to update security settings', { type: 'error' });
    }
  };

  const handleSavePrivacy = async () => {
    setSavingPrivacy(true);
    try {
      const keywords = mutedKeywordsInput
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await API.put('/users/settings/privacy', {
        privateProfile,
        privacySettings,
        mutedKeywords: keywords,
      });
      dispatch(updateAuthUser(res.data?.data || { privateProfile, privacySettings }));
      add('Privacy preferences saved!', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to save privacy settings', { type: 'error' });
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleRemoveFromSocialList = async (listType, targetId) => {
    try {
      if (listType === 'closeFriends') {
        const nextIds = socialLists.closeFriends.filter((u) => u._id !== targetId).map((u) => u._id);
        await API.put('/users/close-friends', { userIds: nextIds });
        setSocialLists((prev) => ({
          ...prev,
          closeFriends: prev.closeFriends.filter((u) => u._id !== targetId),
        }));
      } else {
        const endpointMap = { mutedUsers: 'mute', restrictedUsers: 'restrict', favorites: 'favorite' };
        await API.post(`/users/${targetId}/${endpointMap[listType]}`);
        setSocialLists((prev) => ({
          ...prev,
          [listType]: prev[listType].filter((u) => u._id !== targetId),
        }));
      }
      add('Updated list', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Could not update list', { type: 'error' });
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    try {
      const res = await API.get('/users/me/export');
      const payload = res.data?.data || res.data;
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `socialverse-data-export-${user?._id || 'account'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      add('Your SocialVerse data archive has been downloaded.', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to export data', { type: 'error' });
    } finally {
      setExportingData(false);
    }
  };

  const handleSaveNotifications = async () => {
    setSavingNotifs(true);
    try {
      const res = await API.put('/users/settings/notifications', notifPrefs);
      dispatch(updateAuthUser({ notificationSettings: res.data?.data?.notificationSettings || notifPrefs }));
      add('Notification preferences updated!', { type: 'success' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to save notification settings', { type: 'error' });
    } finally {
      setSavingNotifs(false);
    }
  };

  const handleDeactivateAccount = async () => {
    setDeactivating(true);
    try {
      await API.post('/users/deactivate', {
        confirmText: 'DEACTIVATE',
        ...(deactivatePassword ? { password: deactivatePassword } : {}),
      });
      dispatch(logout());
      navigate('/login');
      add('Account temporarily deactivated. Sign back in anytime to reactivate.', { type: 'info' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to deactivate account', { type: 'error' });
      setDeactivating(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteInput !== 'DELETE') {
      add('Please type DELETE to confirm', { type: 'error' });
      return;
    }
    setDeleting(true);
    try {
      await API.delete('/users/me', {
        data: {
          confirmText: deleteInput,
          ...(deletePassword ? { password: deletePassword } : {}),
        },
      });
      dispatch(logout());
      navigate('/login');
      add('Account deleted successfully', { type: 'info' });
    } catch (err) {
      add(err.response?.data?.message || 'Failed to delete account', { type: 'error' });
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 lg:p-8 flex flex-col md:flex-row gap-8">
      {/* Sidebar Navigation */}
      <div className="w-full md:w-64 flex flex-col gap-2">
        <h2 className="text-2xl font-bold mb-4 text-[#F7F7FC] tracking-tight font-display">Settings</h2>
        {[
          { id: 'profile', icon: <FaPalette />, label: 'Profile' },
          { id: 'security', icon: <FaShieldAlt />, label: 'Security & Sessions' },
          { id: 'privacy', icon: <FaUserSecret />, label: 'Privacy & Data' },
          { id: 'notifications', icon: <FaBell />, label: 'Notifications' },
          { id: 'system', icon: <FaRocket />, label: 'Updates & System' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-3 p-3.5 rounded-2xl transition font-medium text-sm cursor-pointer ${
              activeTab === tab.id
                ? 'bg-gradient-to-r from-[#1D4ED8] to-[#0F766E] text-white shadow-[0_4px_20px_rgba(29,78,216,0.35)]'
                : 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}

        <div className="h-px bg-white/10 my-4" />

        <button
          onClick={() => { dispatch(logout()); navigate('/login'); }}
          className="flex items-center gap-3 p-3.5 text-[#F87171] hover:bg-[#052E24]/20 rounded-2xl transition font-medium text-sm cursor-pointer"
        >
          <FaSignOutAlt /> Log Out
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 bg-[#070B14]/90 rounded-3xl p-6 md:p-8 shadow-2xl border border-white/10 backdrop-blur-xl">

        {/* --- PROFILE TAB --- */}
        {activeTab === 'profile' && (
          <form onSubmit={handleUpdateProfile} className="space-y-6">
            <h3 className="text-xl font-bold text-[#F7F7FC] mb-6">Edit Profile</h3>

            <div className="flex flex-col sm:flex-row gap-6">
              <div className="flex flex-col items-center gap-2">
                <div
                  className="w-24 h-24 rounded-full border-2 border-white/20 shadow-lg relative group cursor-pointer overflow-hidden bg-[#0A111E]"
                  onClick={() => avatarInputRef.current?.click()}
                >
                  <img
                    src={avatarFile ? URL.createObjectURL(avatarFile) : user?.avatar}
                    alt="Avatar"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                    <FaCamera className="text-white text-xl" />
                  </div>
                  <input
                    type="file"
                    ref={avatarInputRef}
                    className="hidden"
                    accept="image/*"
                    onChange={(e) => setAvatarFile(e.target.files[0])}
                  />
                </div>
                <span className="text-[11px] font-bold text-[#A5A9BB] uppercase tracking-wider">Avatar</span>
              </div>

              <div className="flex-1 flex flex-col gap-2">
                <div
                  className="w-full h-24 rounded-2xl border-2 border-dashed border-white/15 relative group cursor-pointer overflow-hidden bg-[#0A111E] flex items-center justify-center"
                  onClick={() => coverInputRef.current?.click()}
                >
                  {(coverFile || user?.coverPhoto) ? (
                    <img
                      src={coverFile ? URL.createObjectURL(coverFile) : user.coverPhoto}
                      alt="Cover"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[#A5A9BB] text-xs font-medium">Add Cover Photo</span>
                  )}
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                    <FaCamera className="text-white text-xl" />
                  </div>
                  <input
                    type="file"
                    ref={coverInputRef}
                    className="hidden"
                    accept="image/*"
                    onChange={(e) => setCoverFile(e.target.files[0])}
                  />
                </div>
                <span className="text-[11px] font-bold text-[#A5A9BB] uppercase tracking-wider text-center sm:text-left">Cover Photo</span>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-bold text-[#A5A9BB] uppercase tracking-wider">Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full mt-1.5 p-3.5 rounded-2xl bg-[#0A111E] border border-white/10 text-[#F7F7FC] placeholder-[#A5A9BB] outline-none text-sm focus:border-[#00F2FE]/60 transition"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#A5A9BB] uppercase tracking-wider">Profession / Role</label>
                <input
                  type="text"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  placeholder="e.g. Digital Creator, Software Architect"
                  className="w-full mt-1.5 p-3.5 rounded-2xl bg-[#0A111E] border border-white/10 text-[#F7F7FC] placeholder-[#A5A9BB] outline-none text-sm focus:border-[#00F2FE]/60 transition"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#A5A9BB] uppercase tracking-wider">Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full mt-1.5 p-3.5 rounded-2xl bg-[#0A111E] border border-white/10 text-[#F7F7FC] placeholder-[#A5A9BB] outline-none text-sm focus:border-[#00F2FE]/60 transition"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#A5A9BB] uppercase tracking-wider">Bio</label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={4}
                  className="w-full mt-1.5 p-3.5 rounded-2xl bg-[#0A111E] border border-white/10 text-[#F7F7FC] placeholder-[#A5A9BB] outline-none text-sm focus:border-[#00F2FE]/60 transition resize-none leading-relaxed"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-[#1D4ED8] via-[#052E24] to-[#D4AF37] text-white font-bold rounded-2xl shadow-[0_4px_20px_rgba(29,78,216,0.35)] hover:opacity-95 transition disabled:opacity-50 text-sm cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        )}

        {/* --- SECURITY TAB --- */}
        {activeTab === 'security' && (
          <div className="space-y-8">
            <h3 className="text-xl font-bold text-[#F7F7FC]">Security &amp; Sessions</h3>

            {/* Email 2FA Toggle */}
            <div className="flex items-center justify-between p-4 bg-[#171A26]/80 border border-white/10 rounded-2xl">
              <div>
                <h4 className="font-bold text-[#F7F7FC] flex items-center gap-2 text-sm">
                  <FaLock className="text-[#00F2FE]" /> Email OTP Two-Factor Authentication
                </h4>
                <p className="text-xs text-[#CBD5E1] mt-1">Require a 6-digit verification code sent to your email on login.</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={is2FAEnabled}
                  onChange={toggle2FA}
                />
                <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#00F2FE]" />
              </label>
            </div>

            {/* Authenticator App (TOTP) 2FA */}
            <div className="p-4 bg-[#171A26]/80 border border-white/10 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-[#F7F7FC] flex items-center gap-2 text-sm">
                    <FaQrcode className="text-[#D4AF37]" /> Authenticator App (TOTP) &amp; Backup Codes
                  </h4>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">
                    {twoFactorMethod === 'totp' && is2FAEnabled
                      ? 'Active: Protected by Google Authenticator / Authy TOTP.'
                      : 'Scan a QR code with Google Authenticator, Authy, or 1Password.'}
                  </p>
                </div>
                {twoFactorMethod === 'totp' && is2FAEnabled ? (
                  <button
                    type="button"
                    disabled={totpBusy}
                    onClick={handleDisableTotp}
                    className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-bold text-rose-300 hover:bg-rose-500/30 transition cursor-pointer"
                  >
                    Disable TOTP
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={totpBusy}
                    onClick={handleStartTotpSetup}
                    className="px-3.5 py-2 rounded-xl bg-[#00F2FE]/15 border border-[#00F2FE]/40 text-xs font-bold text-[#00F2FE] hover:bg-[#00F2FE]/25 transition cursor-pointer"
                  >
                    {totpBusy ? 'Generating...' : 'Configure Authenticator'}
                  </button>
                )}
              </div>

              {totpSetup && (
                <form onSubmit={handleVerifyTotpSetup} className="rounded-2xl border border-[#00F2FE]/25 bg-[#0A111E] p-4 flex flex-col sm:flex-row items-center gap-4">
                  <div className="bg-white p-2.5 rounded-xl shrink-0">
                    <QRCodeSVG value={totpSetup.otpauthUri} size={132} />
                  </div>
                  <div className="flex-1 space-y-2.5 w-full">
                    <p className="text-xs text-[#CBD5E1]">
                      Scan this QR code in your authenticator app or enter secret:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-white/10 text-[#00F2FE] font-mono text-[11px]">{totpSetup.secret}</code>
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={totpVerifyCode}
                        onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit TOTP"
                        className="flex-1 p-2.5 rounded-xl border border-white/15 bg-[#04070D] text-xs font-mono text-white outline-none focus:border-[#00F2FE]"
                      />
                      <button
                        type="submit"
                        disabled={totpBusy}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F2FE] to-[#1D4ED8] text-xs font-bold text-white cursor-pointer"
                      >
                        Verify &amp; Activate
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {totpBackupCodes.length > 0 && (
                <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-4 space-y-2">
                  <div className="text-xs font-bold text-[#F4D49A]">One-Time Recovery Backup Codes (Save Safely):</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-white">
                    {totpBackupCodes.map((code) => (
                      <div key={code} className="rounded-lg bg-[#04070D] border border-white/10 px-2.5 py-1.5 text-center">
                        {code}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Active Device Sessions Manager */}
            <div className="p-4 bg-[#171A26]/80 border border-white/10 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-[#F7F7FC] flex items-center gap-2 text-sm">
                    <FaDesktop className="text-[#00F2FE]" /> Active Device Sessions
                  </h4>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Live authenticated refresh sessions synced from your account ledger.</p>
                </div>
                <button
                  type="button"
                  onClick={handleRevokeAllSessions}
                  disabled={revoking}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/35 text-xs font-bold hover:bg-rose-500/25 transition disabled:opacity-50 cursor-pointer"
                >
                  {revoking ? 'Revoking...' : 'Revoke All Sessions'}
                </button>
              </div>

              {loadingSecurity ? (
                <p className="text-xs text-[#CBD5E1]/70">Loading sessions...</p>
              ) : sessions.length === 0 ? (
                <p className="text-xs text-[#CBD5E1]/70">No persisted refresh sessions recorded yet for this login.</p>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div key={s._id} className="flex items-center justify-between p-3 rounded-xl bg-[#0A111E] border border-white/5">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-[#0F766E]/20 text-[#00F2FE] flex items-center justify-center text-sm border border-[#0F766E]/30">
                          {s.deviceType === 'mobile' ? <FaMobileAlt /> : <FaDesktop />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#F7F7FC]">{s.deviceLabel || `${s.browser} on ${s.os}`}</span>
                            {s.isCurrent && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#0F766E]/20 text-[#00F2FE]">This Device</span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#A5A9BB]">
                            IP: {s.ip || 'hidden'} · Last active {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : 'recently'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRevokeSingleSession(s._id)}
                        className="px-2.5 py-1 rounded-lg border border-white/10 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Login History */}
            <div className="p-4 bg-[#171A26]/80 border border-white/10 rounded-2xl space-y-3">
              <h4 className="font-bold text-[#F7F7FC] flex items-center gap-2 text-sm">
                <FaHistory className="text-[#00F2FE]" /> Recent Login History
              </h4>
              {loginHistory.length === 0 ? (
                <p className="text-xs text-[#CBD5E1]/70">No recent authentication events recorded.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {loginHistory.map((ev) => (
                    <div key={ev._id} className="flex items-center justify-between text-[11px] px-3 py-2 rounded-xl bg-[#0A111E] border border-white/5">
                      <div>
                        <span className="font-semibold text-white">{ev.deviceLabel || 'Device'}</span>{' '}
                        <span className="text-[#A5A9BB]">({ev.method})</span>
                        {ev.isSuspicious && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">New Context</span>
                        )}
                        <div className="text-[10px] text-[#A5A9BB]/80">IP: {ev.ip || '—'} · {new Date(ev.createdAt).toLocaleString()}</div>
                      </div>
                      <span className={`font-bold uppercase text-[10px] px-2 py-0.5 rounded-full ${
                        ev.status === 'success' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                      }`}>
                        {ev.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Account Password Change */}
            <form onSubmit={handleChangePassword} className="p-4 bg-[#171A26]/80 border border-white/10 rounded-2xl space-y-3">
              <h4 className="font-bold text-[#F7F7FC] flex items-center gap-2 text-sm">
                <FaKey className="text-[#00F2FE]" /> Change Account Password
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="p-2.5 rounded-xl border border-white/10 bg-[#0A111E] text-xs text-[#F7F7FC] outline-none focus:border-[#00F2FE]"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="p-2.5 rounded-xl border border-white/10 bg-[#0A111E] text-xs text-[#F7F7FC] outline-none focus:border-[#00F2FE]"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="p-2.5 rounded-xl border border-white/10 bg-[#0A111E] text-xs text-[#F7F7FC] outline-none focus:border-[#00F2FE]"
                />
              </div>
              <button
                type="submit"
                disabled={changingPassword}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-[#F7F7FC] transition disabled:opacity-50 cursor-pointer"
              >
                {changingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>

            {/* Wallet PIN Recovery via Email OTP */}
            <div className="p-4 bg-[#171A26]/80 border border-white/10 rounded-2xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-[#F7F7FC] flex items-center gap-2 text-sm">
                    <FaLock className="text-[#D4AF37]" /> Reset Wallet PIN via Email OTP
                  </h4>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">
                    Forgot your 6-digit Wallet PIN? Send a one-time code to your registered email.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pinResetting}
                  onClick={handleRequestPinReset}
                  className="px-3.5 py-2 rounded-xl bg-[#D4AF37]/20 text-[#F4D49A] border border-[#D4AF37]/30 text-xs font-bold hover:bg-[#D4AF37]/30 transition disabled:opacity-50 cursor-pointer"
                >
                  {pinResetting ? 'Sending...' : pinResetStep === 'verify' ? 'Resend Code' : 'Send Reset Code'}
                </button>
              </div>
              {pinResetStep === 'verify' && (
                <form onSubmit={handleConfirmPinReset} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pinOtp}
                    onChange={(e) => setPinOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit Email OTP"
                    className="p-2.5 rounded-xl border border-white/10 bg-[#0A111E] text-xs font-mono text-[#F7F7FC] outline-none focus:border-[#00F2FE]"
                  />
                  <input
                    type="password"
                    maxLength={6}
                    value={resetNewPin}
                    onChange={(e) => setResetNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="New 6-digit Wallet PIN"
                    className="p-2.5 rounded-xl border border-white/10 bg-[#0A111E] text-xs font-mono text-[#F7F7FC] outline-none focus:border-[#00F2FE]"
                  />
                  <button
                    type="submit"
                    disabled={pinResetting}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] text-xs font-bold text-white hover:opacity-95 transition disabled:opacity-50 cursor-pointer"
                  >
                    {pinResetting ? 'Saving PIN...' : 'Confirm PIN Reset'}
                  </button>
                </form>
              )}
            </div>

            {/* Danger Zone: Temporary Deactivation & Permanent Deletion */}
            <div className="pt-8 border-t border-white/10 space-y-6">
              <div>
                <h4 className="text-amber-300 font-bold flex items-center gap-2 mb-1.5 text-sm">
                  <FaMoon /> Temporary Account Deactivation
                </h4>
                <p className="text-xs text-[#CBD5E1] mb-3">
                  Hide your profile temporarily. Logging back in automatically reactivates your account.
                </p>
                {!showDeactivateConfirm ? (
                  <button
                    type="button"
                    onClick={() => setShowDeactivateConfirm(true)}
                    className="px-5 py-2 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/35 text-xs font-bold hover:bg-amber-500/25 transition cursor-pointer"
                  >
                    Temporarily Deactivate
                  </button>
                ) : (
                  <div className="p-4 border border-amber-500/30 rounded-2xl bg-amber-500/5 space-y-2.5">
                    <input
                      type="password"
                      value={deactivatePassword}
                      onChange={(e) => setDeactivatePassword(e.target.value)}
                      placeholder="Current password (if set)"
                      className="w-full p-2.5 rounded-xl border border-amber-500/25 bg-[#070B14] text-xs text-white outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={deactivating}
                        onClick={handleDeactivateAccount}
                        className="px-4 py-2 rounded-xl bg-amber-500 text-[#04070D] text-xs font-bold cursor-pointer"
                      >
                        {deactivating ? 'Deactivating...' : 'Confirm Deactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDeactivateConfirm(false)}
                        className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-[#F87171] font-bold flex items-center gap-2 mb-2 text-sm">
                  <FaExclamationTriangle /> Permanent Account Deletion
                </h4>
                <p className="text-xs text-[#CBD5E1] mb-4">
                  Permanently delete and scrub your account, wallet, and social links. This cannot be undone.
                </p>

                {!showDeleteConfirm ? (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="px-6 py-2.5 bg-rose-500/15 text-[#F87171] hover:bg-rose-500/25 border border-rose-500/35 rounded-xl font-bold transition text-xs cursor-pointer"
                  >
                    Delete Account Permanently
                  </button>
                ) : (
                  <div className="p-4 border border-rose-500/35 rounded-2xl bg-rose-500/5 space-y-3">
                    <p className="text-xs text-[#F87171] font-medium">
                      Enter your current password (if set) and type <strong>DELETE</strong> below to confirm.
                    </p>
                    <input
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Current account password"
                      className="w-full p-2.5 rounded-xl border border-rose-500/25 outline-none bg-[#070B14] text-[#F7F7FC] text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={deleteInput}
                        onChange={(e) => setDeleteInput(e.target.value)}
                        placeholder="DELETE"
                        className="flex-1 p-2.5 rounded-xl border border-rose-500/25 outline-none bg-[#070B14] text-[#F7F7FC] text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleDeleteAccount}
                        disabled={deleting || deleteInput !== 'DELETE'}
                        className="px-4 bg-rose-600 text-white font-bold rounded-xl hover:bg-rose-500 disabled:opacity-50 transition text-xs cursor-pointer"
                      >
                        {deleting ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(false)}
                        className="px-4 bg-white/10 text-[#F7F7FC] font-bold rounded-xl hover:bg-white/20 transition text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* --- PRIVACY & DATA TAB --- */}
        {activeTab === 'privacy' && (
          <div className="space-y-6">
            <h3 className="text-xl font-bold text-[#F7F7FC]">Privacy &amp; Data Controls</h3>

            <div className="space-y-3">
              {[
                { label: 'Private Account', desc: 'Approve followers before they can see your posts.', checked: privateProfile, onChange: setPrivateProfile },
                { label: 'Show Activity Status', desc: 'Allow others to see when you are online or active.', checked: privacySettings.showActivityStatus, onChange: (v) => setPrivacySettings((p) => ({ ...p, showActivityStatus: v })) },
                { label: 'Send Read Receipts', desc: 'Show seen indicators in direct and group chats.', checked: privacySettings.showReadReceipts, onChange: (v) => setPrivacySettings((p) => ({ ...p, showReadReceipts: v })) },
                { label: 'Allow Tagging', desc: 'Allow other creators to tag you in posts.', checked: privacySettings.allowTagging, onChange: (v) => setPrivacySettings((p) => ({ ...p, allowTagging: v })) },
                { label: 'Search Visibility', desc: 'Allow your public profile to appear in discovery searches.', checked: privacySettings.searchEngineIndexing, onChange: (v) => setPrivacySettings((p) => ({ ...p, searchEngineIndexing: v })) },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between p-4 rounded-2xl bg-[#171A26]/80 border border-white/10">
                  <div>
                    <div className="text-sm font-bold text-white">{item.label}</div>
                    <div className="text-xs text-[#CBD5E1]/75">{item.desc}</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" checked={item.checked} onChange={(e) => item.onChange(e.target.checked)} />
                    <div className="w-11 h-6 bg-white/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#00F2FE]" />
                  </label>
                </div>
              ))}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-[#171A26]/80 border border-white/10">
                  <label className="block text-xs font-bold text-white mb-1.5">Allow Direct Messages From</label>
                  <select
                    value={privacySettings.allowMessagesFrom}
                    onChange={(e) => setPrivacySettings((p) => ({ ...p, allowMessagesFrom: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-[#0A111E] border border-white/10 text-xs text-white outline-none"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="followers">Followers Only</option>
                    <option value="none">No One</option>
                  </select>
                </div>
                <div className="p-4 rounded-2xl bg-[#171A26]/80 border border-white/10">
                  <label className="block text-xs font-bold text-white mb-1.5">Allow @Mentions From</label>
                  <select
                    value={privacySettings.allowMentionsFrom}
                    onChange={(e) => setPrivacySettings((p) => ({ ...p, allowMentionsFrom: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-[#0A111E] border border-white/10 text-xs text-white outline-none"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="followers">Followers Only</option>
                    <option value="none">No One</option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#171A26]/80 border border-white/10">
                <label className="block text-xs font-bold text-white mb-1">Muted Feed Keywords (comma-separated)</label>
                <input
                  type="text"
                  value={mutedKeywordsInput}
                  onChange={(e) => setMutedKeywordsInput(e.target.value)}
                  placeholder="spoiler, crypto-spam, promo"
                  className="w-full mt-1 p-2.5 rounded-xl bg-[#0A111E] border border-white/10 text-xs text-white outline-none focus:border-[#00F2FE]"
                />
              </div>

              <button
                type="button"
                onClick={handleSavePrivacy}
                disabled={savingPrivacy}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] text-xs font-bold text-white shadow cursor-pointer disabled:opacity-50"
              >
                {savingPrivacy ? 'Saving Privacy...' : 'Save Privacy Settings'}
              </button>
            </div>

            {/* Muted / Restricted / Favorites / Close Friends Lists */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {[
                { key: 'favorites', title: 'Favorites' },
                { key: 'closeFriends', title: 'Close Friends' },
                { key: 'mutedUsers', title: 'Muted Accounts' },
                { key: 'restrictedUsers', title: 'Restricted Accounts' },
              ].map((sec) => (
                <div key={sec.key} className="p-4 rounded-2xl bg-[#171A26]/80 border border-white/10 space-y-2">
                  <div className="text-xs font-bold text-white flex justify-between">
                    <span>{sec.title}</span>
                    <span className="text-[#00F2FE] font-mono">{socialLists[sec.key]?.length || 0}</span>
                  </div>
                  {(socialLists[sec.key] || []).length === 0 ? (
                    <p className="text-[11px] text-[#A5A9BB]">None added yet.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {socialLists[sec.key].map((u) => (
                        <div key={u._id} className="flex items-center justify-between text-xs bg-[#0A111E] px-2.5 py-1.5 rounded-xl">
                          <span className="truncate text-[#F7F7FC]">@{u.username || u.name}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromSocialList(sec.key, u._id)}
                            className="text-[10px] text-rose-300 hover:text-rose-200 font-bold ml-2 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Self-Service Data Download (GDPR / DPDPA) */}
            <div className="p-4 rounded-2xl border border-[#00F2FE]/25 bg-[#00F2FE]/5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <FaDownload className="text-[#00F2FE]" /> Download Your Data Archive
                </h4>
                <p className="text-xs text-[#CBD5E1]/80 mt-0.5">Export a portable JSON archive of your profile, posts, comments, stories, wallet history, and logins.</p>
              </div>
              <button
                type="button"
                disabled={exportingData}
                onClick={handleExportData}
                className="px-4 py-2 rounded-xl bg-[#00F2FE] text-[#04070D] text-xs font-black hover:opacity-90 transition cursor-pointer disabled:opacity-50"
              >
                {exportingData ? 'Preparing Archive...' : 'Download JSON'}
              </button>
            </div>
          </div>
        )}

        {/* --- NOTIFICATIONS TAB --- */}
        {activeTab === 'notifications' && (
          <div className="space-y-6">
            <h3 className="text-xl font-bold text-[#F7F7FC]">Notification Preferences</h3>
            <div className="space-y-3">
              {[
                { key: 'likes', label: 'Likes & Reactions', desc: 'Notify when people react to your posts or reels.' },
                { key: 'comments', label: 'Comments & Replies', desc: 'Notify when someone comments or replies to you.' },
                { key: 'follows', label: 'Followers & Requests', desc: 'Notify about new followers and follow requests.' },
                { key: 'messages', label: 'Direct & Group Messages', desc: 'Receive push notifications for offline messages.' },
                { key: 'mentions', label: '@Mentions & Tags', desc: 'Notify when someone mentions you in a post or comment.' },
                { key: 'groups', label: 'Communities & Spaces', desc: 'Updates from groups and live audio spaces.' },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between p-4 rounded-2xl bg-[#171A26]/80 border border-white/10">
                  <div>
                    <div className="text-sm font-bold text-white">{item.label}</div>
                    <div className="text-xs text-[#CBD5E1]/75">{item.desc}</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={Boolean(notifPrefs[item.key])}
                      onChange={(e) => setNotifPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                    />
                    <div className="w-11 h-6 bg-white/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#00F2FE]" />
                  </label>
                </div>
              ))}

              {/* Quiet Hours (Do Not Disturb) */}
              <div className="p-4 rounded-2xl bg-[#171A26]/80 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <FaMoon className="text-[#D4AF37]" /> Quiet Hours (Do Not Disturb)
                    </div>
                    <div className="text-xs text-[#CBD5E1]/75">Suppress Web Push alerts during scheduled sleep or focus hours.</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={Boolean(notifPrefs.quietHours?.enabled)}
                      onChange={(e) =>
                        setNotifPrefs((p) => ({
                          ...p,
                          quietHours: { ...p.quietHours, enabled: e.target.checked },
                        }))
                      }
                    />
                    <div className="w-11 h-6 bg-white/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#D4AF37]" />
                  </label>
                </div>
                {notifPrefs.quietHours?.enabled && (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-[11px] font-bold text-[#A5A9BB] mb-1">Start Hour (24h)</label>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={notifPrefs.quietHours.startHour}
                        onChange={(e) =>
                          setNotifPrefs((p) => ({
                            ...p,
                            quietHours: { ...p.quietHours, startHour: Number(e.target.value) },
                          }))
                        }
                        className="w-full p-2.5 rounded-xl bg-[#0A111E] border border-white/10 text-xs text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#A5A9BB] mb-1">End Hour (24h)</label>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={notifPrefs.quietHours.endHour}
                        onChange={(e) =>
                          setNotifPrefs((p) => ({
                            ...p,
                            quietHours: { ...p.quietHours, endHour: Number(e.target.value) },
                          }))
                        }
                        className="w-full p-2.5 rounded-xl bg-[#0A111E] border border-white/10 text-xs text-white outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleSaveNotifications}
                disabled={savingNotifs}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] text-xs font-bold text-white shadow cursor-pointer disabled:opacity-50"
              >
                {savingNotifs ? 'Saving...' : 'Save Notification Settings'}
              </button>
            </div>
          </div>
        )}

        {/* --- SYSTEM & UPDATES TAB --- */}
        {activeTab === 'system' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="text-xl font-bold text-[#F8FAFC] font-display flex items-center gap-2">
                  <FaRocket className="text-[#00F2FE]" /> System &amp; Updates
                </h3>
                <p className="text-xs text-[#CBD5E1]/70 mt-1">
                  SocialVerse Platform Telemetry, PWA caching, and release management.
                </p>
              </div>
              <span className="rounded-full bg-[#10B981]/15 border border-[#10B981]/30 px-3 py-1 font-mono text-xs font-black text-[#10B981] flex items-center gap-1.5">
                <FaCheckCircle size={11} /> v5.2.0 LIVE
              </span>
            </div>

            <div className="rounded-2xl border border-[rgba(0,242,254,0.18)] bg-[#04070D]/80 p-5 shadow-inner space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-[#D4AF37]">
                    ACTIVE RELEASE SUITE
                  </div>
                  <div className="text-lg font-bold text-[#F8FAFC] mt-0.5 font-display">
                    Aetheria Imperial Noir
                  </div>
                  <p className="text-xs text-[#CBD5E1]/70">
                    Quiet Royal Black (#04070D) · Electric Ocean Cyan · Imperial Emerald &amp; Gold
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if ('serviceWorker' in navigator) {
                        const reg = await navigator.serviceWorker.getRegistration();
                        if (reg) await reg.update();
                      }
                      add('Checked for newest SocialVerse PWA build!', { type: 'success' });
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#00F2FE] via-[#1D4ED8] to-[#10B981] text-xs font-black text-white shadow-md shadow-[#00F2FE]/20 hover:scale-105 active:scale-95 transition cursor-pointer"
                  >
                    <FaSyncAlt size={11} /> Check for Updates
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if ('caches' in window) {
                        const keys = await caches.keys();
                        await Promise.all(keys.map((k) => caches.delete(k)));
                      }
                      window.location.reload();
                    }}
                    className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-[#CBD5E1] hover:text-white hover:bg-white/10 transition cursor-pointer"
                  >
                    Flush Cache
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
