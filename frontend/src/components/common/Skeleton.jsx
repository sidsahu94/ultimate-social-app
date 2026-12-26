// frontend/src/components/common/Skeleton.jsx
import React from 'react';

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="rounded border border-white/[0.08] bg-[#1A1518] p-5 space-y-3 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-[#EFE7DC]/10" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-1/3 rounded bg-[#EFE7DC]/10" />
          <div className="h-2.5 w-1/5 rounded bg-[var(--bg-surface)]/[0.06]" />
        </div>
      </div>
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-3 rounded bg-[var(--bg-surface)]/[0.08]"
          style={{ width: `${Math.max(45, 92 - idx * 14)}%` }}
        />
      ))}
    </div>
  );
}

export function PageSkeleton({ count = 3 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export default SkeletonCard;
