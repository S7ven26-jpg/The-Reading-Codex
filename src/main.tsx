import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Interfaz: tipografía del sistema (SF Pro en Apple). Lora auto-alojada para la lectura editorial.
import '@fontsource/lora/latin-400.css';
import '@fontsource/lora/latin-400-italic.css';
import '@fontsource/lora/latin-600.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
