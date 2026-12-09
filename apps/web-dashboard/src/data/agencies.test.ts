import { describe, it, expect } from 'vitest'
import {
  DISPATCH_AGENCIES,
  formatLoRaDispatchNotes,
  getRecommendedAgencies,
} from './agencies'

describe('Multi-Agency Dispatch Roster & Helpers', () => {
  it('defines 10 Philippine emergency agencies across core and specialized groups', () => {
    expect(DISPATCH_AGENCIES).toHaveLength(10)
    const codes = DISPATCH_AGENCIES.map((a) => a.id)
    expect(codes).toEqual([
      'DRRMO',
      'BDRRMC',
      'BFP',
      'PNP',
      'EMS',
      'PRC',
      'PCG',
      'DSWD',
      'DPWH',
      'UTIL',
    ])
  })

  it('recommends appropriate agencies by calamity category and urgency', () => {
    expect(getRecommendedAgencies('medical-emergency', 'CRITICAL')).toEqual(['EMS', 'PRC'])
    expect(getRecommendedAgencies('flood-inundation', 'HIGH')).toEqual(['DRRMO', 'PCG', 'BDRRMC'])
    expect(getRecommendedAgencies('structural-collapse', 'CRITICAL')).toEqual([
      'BFP',
      'EMS',
      'DPWH',
      'PNP',
    ])
    expect(getRecommendedAgencies('relief-supplies', 'LOW')).toEqual(['DSWD', 'BDRRMC'])
  })

  it('formats compact LoRa downlink notes within the 31-character OLED payload limit', () => {
    expect(formatLoRaDispatchNotes(['BFP', 'EMS'], 'Bring oxygen')).toBe('[BFP+EMS] Bring oxygen')
    expect(formatLoRaDispatchNotes(['DRRMO'])).toBe('[DRRMO] Proceed to site')
    const longNote = formatLoRaDispatchNotes(
      ['DRRMO', 'BFP', 'EMS', 'PRC', 'PCG'],
      'Extremely long field dispatch note'
    )
    expect(longNote.length).toBeLessThanOrEqual(31)
  })
})
