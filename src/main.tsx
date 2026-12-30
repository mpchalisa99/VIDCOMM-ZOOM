import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Register Service Worker in production for PWA / WebAPK installability and offline support
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onNeedRefresh() {
      console.log('[PWA] Service Worker update available');
    },
    onOfflineReady() {
      console.log('[PWA] App ready to work offline');
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
