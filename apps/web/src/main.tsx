import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { registerOffline } from './pwa/register';
import '@fontsource-variable/nunito';
import './theme/tokens.css';
import './theme/app.css';
import './theme/skin.css';

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

registerOffline();
