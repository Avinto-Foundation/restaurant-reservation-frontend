import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/mali/500.css'
import '@fontsource/mali/700.css'
import '@fontsource/nunito/400.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import './styles/tokens.css'
import './styles/global.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
