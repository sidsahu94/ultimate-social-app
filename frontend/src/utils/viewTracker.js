// Batches feed impression view pings every 2.5 seconds into a single request
import API from '../services/api';

const pendingIds = new Set();
const trackedIds = new Set();
let flushTimer = null;

function flushViews() {
  flushTimer = null;
  if (pendingIds.size === 0) return;
  const batch = Array.from(pendingIds).slice(0, 50);
  batch.forEach((id) => pendingIds.delete(id));
  API.post('/posts/views/batch', { postIds: batch }).catch(() => {});
  if (pendingIds.size > 0) {
    flushTimer = setTimeout(flushViews, 2500);
  }
}

export function trackPostView(postId) {
  if (!postId || !/^[a-f0-9]{24}$/i.test(String(postId))) return;
  const id = String(postId);
  if (trackedIds.has(id)) return;
  trackedIds.add(id);
  pendingIds.add(id);
  if (!flushTimer) {
    flushTimer = setTimeout(flushViews, 2500);
  }
}
