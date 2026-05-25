import React, { useState, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import NFCVoicePage from './pages/NFCVoicePage'
import SentinelNfcView from './components/SentinelNfcView'
import SentinelCameraView from './components/SentinelCameraView'
import SentinelControlView from './components/SentinelControlView'
import { AgentProvider } from './context/AgentContext' // DHARMARAKSHA NEW
import './index.css'

function Router() {
  const [route, setRoute] = useState(window.location.hash)
  const [viewParam, setViewParam] = useState<string | null>(null)
  const [wsConnected, setWsConnected] = useState(false)
  const [sentinelState, setSentinelState] = useState<any>({
    scanning_state: "IDLE",
    current_mode: "AADHAAR",
    current_session_id: ""
  })

  // Parse hash and query parameter changes
  useEffect(() => {
    const updateRoutes = () => {
      setRoute(window.location.hash)
      const params = new URLSearchParams(window.location.search)
      setViewParam(params.get('view'))
    }
    updateRoutes()
    window.addEventListener('hashchange', updateRoutes)
    window.addEventListener('popstate', updateRoutes)
    return () => {
      window.removeEventListener('hashchange', updateRoutes)
      window.removeEventListener('popstate', updateRoutes)
    }
  }, [])

  // Connect to WebSocket server for real-time Sentinel state sync
  useEffect(() => {
    let ws: WebSocket | null = null
    let active = true

    function connect() {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
      ws = new WebSocket(`${proto}//${location.host}/ws`)

      ws.onopen = () => {
        if (active) setWsConnected(true)
      }

      ws.onclose = () => {
        if (active) {
          setWsConnected(false)
          setTimeout(connect, 3000)
        }
      }

      ws.onmessage = (e) => {
        if (!active) return
        try {
          const msg = JSON.parse(e.data)
          if (msg.type === "SENTINEL_SYNC" && msg.data) {
            setSentinelState(msg.data)
          }
        } catch {}
      }

      ws.onerror = () => ws?.close()
    }

    connect()

    return () => {
      active = false
      ws?.close()
    }
  }, [])

  // State update dispatcher
  const updateState = async (updates: any) => {
    // Optimistic local state update
    setSentinelState((prev: any) => ({ ...prev, ...updates }))

    // Persist in Firebase Realtime DB via Express
    try {
      await fetch(`${location.protocol}//${location.host}/api/sentinel/state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates)
      })
    } catch (err) {
      console.error("Failed to sync Sentinel state:", err)
    }
  }

  // Routing checks
  const isNfc = viewParam === 'nfc' || route === '#/sentinel-nfc'
  const isCamera = viewParam === 'camera' || route === '#/sentinel-camera'
  const isControl = viewParam === 'control' || route === '#/sentinel-control'

  if (isNfc) {
    return <SentinelNfcView sentinelState={sentinelState} updateState={updateState} wsConnected={wsConnected} />
  }
  if (isCamera) {
    return <SentinelCameraView sentinelState={sentinelState} updateState={updateState} wsConnected={wsConnected} />
  }
  if (isControl) {
    return <SentinelControlView sentinelState={sentinelState} updateState={updateState} wsConnected={wsConnected} />
  }

  if (route === '#/nfc-voice') return <NFCVoicePage />
  return <App />
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AgentProvider>{/* DHARMARAKSHA NEW */}
      <Router />
    </AgentProvider>
  </React.StrictMode>,
)
