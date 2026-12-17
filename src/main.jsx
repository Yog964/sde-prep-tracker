import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyWorkspaceTheme, readWorkspaceTheme } from './workspaceTheme';
import './themes.css';
import './index.css';

applyWorkspaceTheme(readWorkspaceTheme());

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
