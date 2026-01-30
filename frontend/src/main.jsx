import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initApm } from './utils/apmRum.js'
import App from './App.jsx'
import './styles/index.css'

// Initialize Elastic APM RUM before app (only when VITE_ELASTIC_APM_SERVER_URL is set)
initApm()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
