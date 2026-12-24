// src/main.jsx
import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider, RUTA_RESTABLECER } from './context/AuthContext'
import RestablecerPassword from './components/RestablecerPassword'

// El panel se carga bajo demanda: no pesa ni cambia nada en la tienda pública
const Admin = lazy(() => import('./Admin.jsx'))
const esAdmin = window.location.pathname.startsWith('/admin')
const esRestablecer = window.location.pathname.replace(/\/+$/, '') === RUTA_RESTABLECER

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {esAdmin ? (
      <Suspense fallback={null}>
        <Admin />
      </Suspense>
    ) : esRestablecer ? (
      <AuthProvider>
        <RestablecerPassword />
      </AuthProvider>
    ) : (
      <App />
    )}
  </StrictMode>,
)
