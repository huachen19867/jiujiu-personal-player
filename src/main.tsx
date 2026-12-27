import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { enhanced } from './lib/publicAsset';

if (enhanced) window.setInterval(() => { void fetch('/ping').catch(() => {}); }, 45000);
if (!location.hash && (enhanced || /\/study-dj\/index\.html$/i.test(location.pathname))) {
  location.replace('#radio');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
