import { createRoot } from 'react-dom/client';
import '@fontsource/dela-gothic-one';
import '@fontsource-variable/m-plus-2';
import './styles/tokens.css';
import './styles/app.css';
import App from './App';
import { start } from './store';
import { startSync } from './sync';

// The website must not send passwords over plain http
if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) location.replace('https:' + location.href.slice(5));

/** The logo screen goes once the app has been drawn behind it. */
function opened() {
  const b = document.getElementById('boot'); if (!b) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.style.background = 'var(--bg)'; b.classList.add('out'); setTimeout(() => b.remove(), 200); }));
}

if (window.anivault) document.documentElement.dataset.desktop = '';
void start().catch(() => {}).finally(() => { createRoot(document.getElementById('root')!).render(<App />); opened(); startSync(); });
