import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import './styles/living-room.css';
import './styles/television.css';
import './styles/remote.css';
import './styles/era-switcher.css';
import './styles/channel-list.css';
import './styles/admin.css';
import App from './App';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
