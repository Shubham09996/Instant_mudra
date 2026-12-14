import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Register PWA Service Worker
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Relative SW path works across root domains and any subfolder on cPanel
    const swPath = './sw.js';
    
    navigator.serviceWorker
      .register(swPath)
      .then((registration) => {
        console.log('[Friendly Salary PWA] Service Worker active with scope:', registration.scope);
      })
      .catch((err) => {
        console.log('[Friendly Salary PWA] Service Worker registration info:', err);
      });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

