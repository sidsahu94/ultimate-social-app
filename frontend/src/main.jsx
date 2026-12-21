// frontend/src/main.jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import AppRoot from './AppRoot';
import './index.css';

try {
  const mode = localStorage.getItem('socialverse_theme_mode');
  if (mode === 'light') document.documentElement.classList.remove('dark');
  else document.documentElement.classList.add('dark');
} catch (_) {
  document.documentElement.classList.add('dark');
}

ReactDOM.createRoot(document.getElementById('root')).render(<AppRoot />);
