import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PollarCheck } from './pollar-check/PollarCheck.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PollarCheck />
  </StrictMode>,
);
