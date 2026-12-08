import { describe, it, expect } from 'vitest'
import { addIncident, dispatchNumber, toIncidentReport } from './incidents'

const envelope = (reportUuid: string, timestamp: number, data: object = {}) => ({
  type: 'INCIDENT',
  srcNode: 'SAR-01',
  timestamp,
  data: { id: 'INC-2026-001', reportUuid, ...data },
})

describe('reports from the bridge', () => {
  it('starts as unassigned and keeps its database ID', () => {
    const inc = toIncidentReport(envelope('a', 1_796_700_000))
    expect(inc.status).toBe('UNASSIGNED')
    expect(inc.reportUuid).toBe('a')
    expect(inc.reportedAt.getTime()).toBe(1_796_700_000_000)
  })

  it('restores a saved dispatch', () => {
    const inc = toIncidentReport(
      envelope('a', 1_796_700_000, {
        status: 'DISPATCHED',
        assignedUnitId: 'SAR-01',
        dispatchedAt: 1_796_700_060,
      })
    )
    expect(inc.status).toBe('DISPATCHED')
    expect(inc.assignedUnitId).toBe('SAR-01')
    expect(inc.dispatchedAt).toBe(new Date(1_796_700_060_000).toLocaleTimeString())
  })

  it('ignores a report it already has', () => {
    const first = addIncident([], toIncidentReport(envelope('a', 10)))
    expect(addIncident(first, toIncidentReport(envelope('a', 10)))).toBe(first)
  })

  it('keeps both reports when a rebooted T-Beam reuses a number', () => {
    const first = addIncident([], toIncidentReport(envelope('a', 10)))
    const both = addIncident(first, toIncidentReport(envelope('b', 20)))
    expect(both.map((i) => i.id)).toEqual(['INC-2026-001 (2)', 'INC-2026-001'])
  })

  it('lists newest first even when older reports arrive later', () => {
    const live = addIncident([], toIncidentReport(envelope('new', 20, { id: 'B' })))
    const all = addIncident(live, toIncidentReport(envelope('old', 10, { id: 'A' })))
    expect(all.map((i) => i.id)).toEqual(['B', 'A'])
  })

  it('sends the T-Beam its own report number, without the year', () => {
    expect(dispatchNumber('INC-2026-001')).toBe(1)
    expect(dispatchNumber('INC-2026-042')).toBe(42)
  })

  it('sends a mobile report number as it is', () => {
    expect(dispatchNumber('MOB-32896')).toBe(32896)
  })

  it('ignores the repeat marker', () => {
    expect(dispatchNumber('INC-2026-001 (2)')).toBe(1)
  })
})
