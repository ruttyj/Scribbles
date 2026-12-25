import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/belleza';
import { App } from './App';
import './styles/base.css';
import './styles/scene.css';
import './styles/glass.css';
import './styles/metric.css';

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
