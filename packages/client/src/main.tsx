import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import './index.css';

const MapSample=React.lazy(()=>import('./sample/MapSample.js'));
const showSample=new URLSearchParams(window.location.search).get('view')==='3d-sample';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {showSample ? <React.Suspense fallback={<div className="p-8">正在打开三维地图样板…</div>}><MapSample/></React.Suspense> : <App />}
  </React.StrictMode>
);
