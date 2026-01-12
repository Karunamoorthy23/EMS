import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles/index.css'
import apm from 'elastic-apm-node'

initApm({
  serviceName: 'Employment Productivity',
  secretToken: 'fVT59KIPHzlQ8b8LxL',
  serverUrl: 'https://aab1eda3739c437aba73ab33e5a25e0a.apm.us-central1.gcp.cloud.es.io:443',
  environment: import.meta.env.VITE_APP_ENV || 
    (typeof window !== 'undefined' && 
     (window.location.hostname === 'localhost' || 
      window.location.hostname === '127.0.0.1' || 
      window.location.hostname === '0.0.0.0') 
       ? 'development' 
       : window.location.hostname.includes('t-iapps') || 
         window.location.hostname.includes('employee-app-475124303668')
         ? 'development' 
         : 'production')
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
