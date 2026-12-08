import type { IncidentReport } from '../types/cad'

function formatAge(seconds?: number): string {
  if (!seconds || seconds < 60) return `${seconds ?? 0} s`
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`
  return `${Math.round(seconds / 3600)} h`
}

/** Turns an INCIDENT message from the bridge (live, reloaded or archived) into a report. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toIncidentReport(payload: any): IncidentReport {
  const data = payload.data
  const node = payload.srcNode
  // Reloaded reports carry the time they first arrived
  const receivedAt = payload.timestamp ? new Date(payload.timestamp * 1000) : new Date()
  return {
    id: data.id || `INC-${Date.now().toString().slice(-4)}`,
    reportUuid: data.reportUuid,
    timestamp: receivedAt.toLocaleTimeString(),
    reportedAt: receivedAt,
    source: data.source || 'LORA_DIRECT',
    rawText: data.rawText || '',
    detectedLanguage: 'Cebuano',
    category: data.category || 'trapped-persons',
    urgency: data.urgency || 'HIGH',
    location: {
      name:
        data.positionSource === 'last-known'
          ? `Last known position, ${formatAge(data.positionAgeS)} old (${node || 'LoRa Node'})`
          : data.lat === undefined
            ? `No GPS position (${node || 'LoRa Node'})`
            : `Site ${node || 'LoRa Node'}`,
      // 0,0 = no position at all; never substitute a fake default location
      lat: data.lat ?? 0,
      lng: data.lng ?? 0,
      gpsFix: data.gpsFix !== false && data.lat !== undefined,
      positionAgeS: data.positionSource === 'last-known' ? data.positionAgeS : 0,
    },
    victimCount: data.victimCount || 0,
    aiBriefing: `Field transmission received via gateway from terminal ${node || 'UNKNOWN'}.`,
    recommendedUnitId: node || 'SAR-01',
    status: data.status || 'UNASSIGNED',
    assignedUnitId: data.assignedUnitId,
    dispatchedAt: data.dispatchedAt
      ? new Date(data.dispatchedAt * 1000).toLocaleTimeString()
      : undefined,
  }
}

/** Adds a report to the list, newest first. */
export function addIncident(list: IncidentReport[], incoming: IncidentReport): IncidentReport[] {
  const key = (i: IncidentReport) => i.reportUuid ?? i.id
  if (list.some((i) => key(i) === key(incoming))) return list

  // T-Beam numbers restart after a reboot, so mark a repeat to keep IDs on screen unique
  let id = incoming.id
  for (let n = 2; list.some((i) => i.id === id); n++) id = `${incoming.id} (${n})`

  return [{ ...incoming, id }, ...list].sort(
    (a, b) => b.reportedAt.getTime() - a.reportedAt.getTime()
  )
}

/**
 * The report number a dispatch command carries: the last group of digits, so
 * "INC-2026-001" is 1 and "MOB-32896" is 32896. The radio packet holds 16 bits.
 */
export function dispatchNumber(incidentId: string): number {
  const digits = incidentId.replace(/ \(\d+\)$/, '').match(/\d+$/)
  return Number(digits?.[0]) || 1
}
