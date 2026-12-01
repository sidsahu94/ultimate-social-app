// frontend/src/utils/contentSafety.js
// Lightweight client-side media integrity pre-check (real moderation enforced server-side)
export const loadModel = async () => null;

export const checkImageSafety = async (imgElement) => {
  try {
    if (!imgElement) return false;
    const width = imgElement.naturalWidth || imgElement.width || 0;
    const height = imgElement.naturalHeight || imgElement.height || 0;
    return width === 0 || height === 0;
  } catch {
    return false;
  }
};