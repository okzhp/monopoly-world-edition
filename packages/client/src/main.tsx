import React from 'react';
import ReactDOM from 'react-dom/client';
import { EntryApp } from './network/EntryApp.js';
import './index.css';

const MapSample=React.lazy(()=>import('./sample/MapSample.js'));
const TravelDesignPreview=React.lazy(()=>import('./design/TravelDesignPreview.js'));
const view=new URLSearchParams(window.location.search).get('view');
const showSample=view==='3d-sample';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {view==='design-preview' ? <React.Suspense fallback={<div className="p-8">正在打开桌游视觉样板…</div>}><TravelDesignPreview/></React.Suspense> : showSample ? <React.Suspense fallback={<div className="p-8">正在打开三维地图样板…</div>}><MapSample/></React.Suspense> : <EntryApp />}
  </React.StrictMode>
);
