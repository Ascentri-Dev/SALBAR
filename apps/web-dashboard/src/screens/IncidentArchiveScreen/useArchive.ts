import { useEffect, useState } from 'react'
import { toIncidentReport } from '../../data/incidents'
import type { ArchivedIncidentRecord } from './AuditTrailModal'

export interface Archive {
  /** 'memory' = the bridge could not read the database, so only recent reports are listed */
  source: 'database' | 'memory'
  records: ArchivedIncidentRecord[]
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toRecord(envelope: any): ArchivedIncidentRecord {
  const report = toIncidentReport(envelope)
  const { lat, lng } = report.location
  const loggedAt = report.reportedAt.toLocaleString()
  const dispatchedAt = envelope.data.dispatchedAt
    ? new Date(envelope.data.dispatchedAt * 1000).toLocaleString()
    : null
  return {
    id: report.id,
    reportUuid: report.reportUuid,
    loggedAt,
    category: report.category,
    urgency: report.urgency,
    locationName:
      lat || lng
        ? `${report.location.name}: ${lat.toFixed(5)}, ${lng.toFixed(5)}`
        : report.location.name,
    rawText: report.rawText || null,
    translation: null,
    assignedUnitId: report.assignedUnitId ?? null,
    dispatchedAgencies: Array.isArray(envelope.data?.dispatchedAgencies)
      ? envelope.data.dispatchedAgencies
      : Array.isArray(envelope.data?.agencies)
        ? envelope.data.agencies
        : null,
    status: report.status,
    pathway: report.source,
    timeline: {
      ingestion: loggedAt,
      nlpClassification: null,
      commanderAuthorization: dispatchedAt,
      fieldArrival: null,
      resolution: null,
    },
  }
}

/** Asks the bridge for every saved report. Null until it answers. */
export function useArchive(): Archive | null {
  const [archive, setArchive] = useState<Archive | null>(null)

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:8080')
    ws.onopen = () => ws.send(JSON.stringify({ cmd: 'ARCHIVE' }))
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type !== 'ARCHIVE') return
      // The bridge sends oldest first
      setArchive({ source: message.source, records: message.records.map(toRecord).reverse() })
      ws.close()
    }
    return () => ws.close()
  }, [])

  return archive
}
