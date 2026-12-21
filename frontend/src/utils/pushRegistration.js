// frontend/src/utils/pushRegistration.js
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerPush() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const token = localStorage.getItem('token');
  if (!token) return;

  try {
    const reg = await navigator.serviceWorker.ready;
    const res = await fetch('/api/v1/notifications/push-key', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;

    const data = await res.json();
    const publicKey = data.data?.publicKey || data.publicKey;
    if (!publicKey) return;

    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });

    await fetch('/api/v1/notifications/subscribe', {
      method: 'POST',
      body: JSON.stringify(sub),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch (e) {
    console.warn('Push registration skipped:', e.message);
  }
}
