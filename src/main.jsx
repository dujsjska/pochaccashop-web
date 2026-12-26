// src/main.jsx
import { StrictMode, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider, RUTA_RESTABLECER } from './context/AuthContext'
import CargaSegura from './components/CargaSegura'

// El panel se carga bajo demanda: no pesa ni cambia nada en la tienda pública
const Admin = lazy(() => import('./Admin.jsx'))
const RestablecerPassword = lazy(() => import('./components/RestablecerPassword'))
const esAdmin = window.location.pathname.startsWith('/admin')
const esRestablecer = window.location.pathname.replace(/\/+$/, '') === RUTA_RESTABLECER

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {esAdmin ? (
      <CargaSegura espera={null}>
        <Admin />
      </CargaSegura>
    ) : esRestablecer ? (
      <AuthProvider>
        <CargaSegura>
          <RestablecerPassword />
        </CargaSegura>
      </AuthProvider>
    ) : (
      <App />
    )}
  </StrictMode>,
)
