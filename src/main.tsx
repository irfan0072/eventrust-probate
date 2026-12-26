import '@fontsource-variable/inter';
import '@fontsource-variable/newsreader';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

/** The public demo and the private workspace are separate programs. Neither loads the other's code, storage or data. */
const isPrivate = /^\/(workspace|login|register|invite|account)(\/|$)/.test(location.pathname);
const { default: App } = await (isPrivate ? import('./private/App') : import('./App'));
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
