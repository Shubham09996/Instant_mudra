import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { ToastProvider } from './components/Toast.jsx'
import './index.css'

const currentPath = window.location.pathname || '/';
const basename = (currentPath === '/sanction' || currentPath.startsWith('/sanction/')) ? '/sanction' : '';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ToastProvider>
      <BrowserRouter basename={basename}>
        <App />
      </BrowserRouter>
    </ToastProvider>
  </React.StrictMode>,
)
