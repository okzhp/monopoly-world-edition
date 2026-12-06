import React from 'react';
import ReactDOM from 'react-dom/client';
import { EntryApp } from './network/EntryApp.js';
import { ColorThemeProvider } from './theme/ColorTheme.js';
import './index.css';
import './mobile.css';

const MapSample=import.meta.env.DEV ? React.lazy(()=>import('./sample/MapSample.js')) : null;
const TravelDesignPreview=import.meta.env.DEV ? React.lazy(()=>import('./design/TravelDesignPreview.js')) : null;
const view=new URLSearchParams(window.location.search).get('view');
const showSample=view==='3d-sample';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ColorThemeProvider>
    {view==='design-preview' && TravelDesignPreview ? <React.Suspense fallback={<div className="p-8">正在打开桌游视觉样板…</div>}><TravelDesignPreview/></React.Suspense> : showSample && MapSample ? <React.Suspense fallback={<div className="p-8">正在打开三维地图样板…</div>}><MapSample/></React.Suspense> : <EntryApp />}
    </ColorThemeProvider>
  </React.StrictMode>
);
