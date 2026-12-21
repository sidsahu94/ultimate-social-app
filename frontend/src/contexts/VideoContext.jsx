// frontend/src/contexts/VideoContext.jsx
import React, { createContext, useContext, useState } from 'react';
import { FaTimes, FaExpand } from 'react-icons/fa';

const VideoContext = createContext();

export const useVideo = () => useContext(VideoContext);

export const VideoProvider = ({ children }) => {
  const [activeVideo, setActiveVideo] = useState(null);
  const [isMinimized, setIsMinimized] = useState(false);

  const playVideo = (url) => {
    setActiveVideo({ url });
    setIsMinimized(false);
  };

  const closeVideo = () => {
    setActiveVideo(null);
    setIsMinimized(false);
  };

  const minimize = () => setIsMinimized(true);

  return (
    <VideoContext.Provider value={{ playVideo, closeVideo }}>
      {children}

      {activeVideo && (
        <div
          className={`fixed z-[70] overflow-hidden bg-black transition-all duration-200 ${
            isMinimized
              ? 'bottom-20 right-5 h-[120px] w-[200px] rounded-xl border border-white/15'
              : 'inset-0 h-full w-full'
          }`}
        >
          <video
            src={activeVideo.url}
            className="h-full w-full object-cover"
            controls={!isMinimized}
            autoPlay
          />

          <div className="absolute top-2 right-2 flex gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isMinimized) setIsMinimized(false);
                else minimize();
              }}
              aria-label={isMinimized ? 'Expand video' : 'Minimize video'}
              className="rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80 cursor-pointer"
            >
              <FaExpand size={12} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeVideo();
              }}
              aria-label="Close video"
              className="rounded-full bg-[#991B1B] p-1.5 text-white hover:bg-[#7F1D1D] cursor-pointer"
            >
              <FaTimes size={12} />
            </button>
          </div>
        </div>
      )}
    </VideoContext.Provider>
  );
};
