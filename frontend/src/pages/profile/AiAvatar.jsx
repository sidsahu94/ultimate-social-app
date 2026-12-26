// frontend/src/pages/profile/AiAvatar.jsx
import React, { useState } from 'react';
import API from '../../services/api';
import { FaPenNib, FaUpload, FaSpinner } from 'react-icons/fa';

export default function AiAvatar() {
  const [image, setImage] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImage(URL.createObjectURL(file));
    setError('');
    setLoading(true);

    try {
      const form = new FormData();
      form.append('avatar', file);

      const r = await API.post('/extra/ai/avatar', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setResult(r.data?.url || null);
    } catch (err) {
      setError(err?.response?.data?.message || 'Portrait upload failed. Please try again.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl p-4 md:p-6 pb-24">
      <div className="bg-[#1A1518] border border-[var(--border-subtle)] rounded p-6 md:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#C9957A] mb-1">
          <FaPenNib /> Studio Portrait
        </div>
        <h1 className="text-2xl font-semibold text-[#EFE7DC] mb-2 font-display">Portrait Avatar Studio</h1>
        <p className="text-xs text-[#C9CED6] mb-6">
          Upload a portrait to crop, face-center, and enhance your SocialVerse profile photo.
        </p>

        <label className="flex items-center justify-center gap-2 p-4 rounded border border-dashed border-[var(--border-strong)] hover:border-[#C9957A] cursor-pointer transition-colors bg-[#141013] text-xs font-semibold text-[#EFE7DC]">
          <FaUpload className="text-[#C9957A]" />
          <span>Select Source Portrait</span>
          <input type="file" accept="image/*" onChange={upload} className="hidden" />
        </label>

        {error && (
          <p className="mt-3 text-xs text-[#EF4444]" role="alert">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-4 items-center justify-center">
          {image && (
            <div className="text-center">
              <span className="block text-[11px] text-[#9E968E] mb-1">Original</span>
              <img src={image} alt="Original preview" className="h-32 w-32 rounded object-cover border border-[var(--border-subtle)]" />
            </div>
          )}
          {loading && (
            <div className="flex flex-col h-32 w-32 items-center justify-center rounded border border-[var(--border-subtle)] bg-[#141013] text-xs text-[#C9957A] gap-2">
              <FaSpinner className="animate-spin text-lg" />
              <span>Processing...</span>
            </div>
          )}
          {result && (
            <div className="text-center">
              <span className="block text-[11px] text-[#C9957A] font-semibold mb-1">Processed Portrait</span>
              <img src={result} alt="Processed portrait" className="h-32 w-32 rounded object-cover border-2 border-[#C9957A]" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
