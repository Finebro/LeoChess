import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { registerOffline } from './pwa/register';
import '@fontsource-variable/nunito';
import '@fontsource-variable/rubik';
import './theme/tokens.css';
import './theme/app.css';
import './theme/screens.css';

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

registerOffline();
