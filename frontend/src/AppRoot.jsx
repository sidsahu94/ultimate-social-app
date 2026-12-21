// frontend/src/AppRoot.jsx
import React, { useEffect } from 'react';
import { Provider } from 'react-redux';
import App from './App';
import { store } from './redux/store';
import { ThemeProvider } from './contexts/ThemeProvider';
import { ToastProvider } from './components/ui/ToastProvider';
import { VideoProvider } from './contexts/VideoContext';
import { SocketProvider } from './contexts/SocketContext';
import useKeyboardShortcuts from './hooks/useKeyboardShortcuts';
import { fetchMe } from './redux/slices/authSlice';
import { registerPush } from './utils/pushRegistration';

function AuthInitializer({ children }) {
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      store.dispatch(fetchMe());
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        registerPush();
      }
    }
  }, []);

  return children;
}

export default function AppRoot() {
  useKeyboardShortcuts();

  return (
    <Provider store={store}>
      <AuthInitializer>
        <ThemeProvider>
          <ToastProvider>
            <SocketProvider>
              <VideoProvider>
                <App />
              </VideoProvider>
            </SocketProvider>
          </ToastProvider>
        </ThemeProvider>
      </AuthInitializer>
    </Provider>
  );
}
