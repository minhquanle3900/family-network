import React from 'react';
import ReactDOM from 'react-dom/client';
import AppRoot from './AppRoot';
import './index.css';
import { DialogProvider } from './components/ui/DialogProvider';
import { AuthProvider } from './hooks/useAuth';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <DialogProvider>
      <AuthProvider>
        <AppRoot />
      </AuthProvider>
    </DialogProvider>
  </React.StrictMode>
);
