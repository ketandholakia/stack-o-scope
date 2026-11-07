import React from 'react';
import { createRoot } from 'react-dom/client';
import { ScanView } from '../../src/ui/scan-ui';
import '../style.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ScanView mode="panel" />
  </React.StrictMode>,
);
