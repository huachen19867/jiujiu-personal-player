import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { enhanced } from './lib/publicAsset';

if (enhanced) window.setInterval(() => { void fetch('/ping').catch(() => {}); }, 45000);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
