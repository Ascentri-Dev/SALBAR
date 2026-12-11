import { useState, useEffect, useRef, useCallback } from 'react'
import type { DispatchAgencyId, IncidentReport, ResponderStatus } from '../types/cad'
import { dispatchNumber, toIncidentReport } from '../data/incidents'

export interface LiveTelemetryUpdate {
  id: string
  lat?: number
  lng?: number
  accuracyMeters?: number
  kalmanFiltered?: boolean
  gpsFix?: boolean
  gpsModuleOk?: boolean
  satellites?: number
  satellitesInView?: number
  batteryVoltage?: number
  batteryPercent?: number
  status?: ResponderStatus
  fatigueScore?: number
  relayedReportsCount?: number
}

export interface GatewayConnectionState {
  isConnected: boolean
  port: string
  lastPacketTime: Date | null
}

export function useGatewayBridge(
  onTelemetryReceived?: (telemetry: LiveTelemetryUpdate) => void,
  onIncidentReceived?: (incident: IncidentReport) => void
) {
  const [connectionState, setConnectionState] = useState<GatewayConnectionState>({
    isConnected: false,
    port: 'DISCONNECTED',
    lastPacketTime: null,
  })

  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<number | null>(null)

  const connect = useCallback(() => {
    try {
      const ws = new WebSocket('ws://localhost:8080')
      wsRef.current = ws

      ws.onopen = () => {
        // Get back the reports received before this page was opened or refreshed
        ws.send(JSON.stringify({ cmd: 'HISTORY' }))
        setConnectionState((prev) => ({
          ...prev,
          isConnected: true,
        }))
      }

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data)
          const now = new Date()

          if (payload.type === 'GATEWAY_STATUS') {
            setConnectionState({
              isConnected: Boolean(payload.connected),
              port: payload.port || 'UNKNOWN',
              lastPacketTime: now,
            })
          } else if (payload.type === 'TELEMETRY' && payload.data) {
            setConnectionState((prev) => ({ ...prev, lastPacketTime: now }))
            if (onTelemetryReceived) {
              onTelemetryReceived({
                id: payload.data.id || payload.srcNode,
                lat: payload.data.lat,
                lng: payload.data.lng,
                accuracyMeters: payload.data.accuracyMeters,
                kalmanFiltered: payload.data.kalmanFiltered,
                gpsFix: payload.data.gpsFix,
                gpsModuleOk: payload.data.gpsModuleOk,
                satellites: payload.data.satellites,
                satellitesInView: payload.data.satellitesInView,
                batteryVoltage: payload.data.batteryVoltage,
                batteryPercent: payload.data.batteryPercent,
                fatigueScore: payload.data.fatigueScore,
                status: payload.data.status,
                relayedReportsCount: payload.data.relayedReportsCount,
              })
            }
          } else if (payload.type === 'INCIDENT' && payload.data) {
            setConnectionState((prev) => ({ ...prev, lastPacketTime: now }))
            if (onIncidentReceived) {
              onIncidentReceived(toIncidentReport(payload))
            }
          }
        } catch (err) {
          console.warn('[SALBAR Gateway Hook] Failed to parse WebSocket packet:', err)
        }
      }

      ws.onclose = () => {
        setConnectionState((prev) => ({
          ...prev,
          isConnected: false,
        }))
        reconnectTimeoutRef.current = window.setTimeout(() => {
          connect()
        }, 4000)
      }

      ws.onerror = () => {
        ws.close()
      }
    } catch {
      reconnectTimeoutRef.current = window.setTimeout(() => {
        connect()
      }, 4000)
    }
  }, [onTelemetryReceived, onIncidentReceived])

  useEffect(() => {
    connect()
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current)
      }
      if (wsRef.current) {
        const socket = wsRef.current
        if (socket.readyState === WebSocket.OPEN) {
          socket.close()
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.onopen = () => {
            socket.close()
          }
        }
      }
    }
  }, [connect])

  const sendDispatch = useCallback(
    (
      targetUnit: string,
      incidentId: string,
      notes?: string,
      reportUuid?: string,
      agencies?: DispatchAgencyId[]
    ) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            cmd: 'DISPATCH',
            targetUnit,
            incidentIdNum: dispatchNumber(incidentId),
            actionCode: 0,
            agencies,
            notes: notes || 'Proceed to coordinate',
            reportUuid,
          })
        )
      }
    },
    []
  )

  const sendPing = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ cmd: 'PING' }))
    }
  }, [])

  return {
    connectionState,
    sendDispatch,
    sendPing,
  }
}
