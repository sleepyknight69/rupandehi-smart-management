import React from 'react';
import ReactDOM from 'react-dom/client';
import { AuthProvider } from './context/AuthContext';
import { App } from './App';
import { initFontSize } from './utils/fontSize';
import './index.css';

// 1. Prevent "Confirm Form Resubmission" dialog on refresh:
// Clean any POST history entry so browser treats refresh as clean GET
if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {}
}

// 2. Global form submit protection: intercept any native browser submit that might cause a page reload/POST
if (typeof window !== 'undefined') {
  window.addEventListener('submit', (e) => {
    e.preventDefault();
  }, true);
}

// Initialize user's preferred font size scaling
initFontSize();

// 3. Register Service Worker for cold start resilience and offline caching
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('SW registration skipped:', err);
    });
  });
}

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <AuthProvider>
        <App />
      </AuthProvider>
    </React.StrictMode>
  );
}
