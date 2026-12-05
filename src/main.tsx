import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import './index.css'

const DiagramPage = lazy(() => import('./diagram/DiagramPage'))
const isDiagrams = window.location.pathname.startsWith('/diagrams')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {isDiagrams ? (
        <Suspense fallback={null}>
          <DiagramPage />
        </Suspense>
      ) : (
        <App />
      )}
    </ErrorBoundary>
  </StrictMode>,
)
