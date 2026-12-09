import type { DispatchAgencyId, EmergencyCategory, UrgencyLevel } from '../types/cad'

export interface DispatchAgencyMeta {
  id: DispatchAgencyId
  code: string
  name: string
  group: 'core' | 'specialized'
  roleSummary: string
}

export const DISPATCH_AGENCIES: DispatchAgencyMeta[] = [
  // Core Emergency & LGU Command
  {
    id: 'DRRMO',
    code: 'DRRMO',
    name: 'CDRRMO / MDRRMO',
    group: 'core',
    roleSummary: 'Search & Rescue / Command',
  },
  {
    id: 'BDRRMC',
    code: 'BDRRMC',
    name: 'Barangay DRRMC / Tanod',
    group: 'core',
    roleSummary: 'First-on-scene barangay response',
  },
  {
    id: 'BFP',
    code: 'BFP',
    name: 'Bureau of Fire Protection',
    group: 'core',
    roleSummary: 'Fire, structural collapse extraction, hazmat',
  },
  {
    id: 'PNP',
    code: 'PNP',
    name: 'Philippine National Police',
    group: 'core',
    roleSummary: 'Perimeter security, crowd & traffic control',
  },
  {
    id: 'EMS',
    code: 'EMS',
    name: 'City Health / DOH / EMS',
    group: 'core',
    roleSummary: 'Trauma, ambulance & medical triage',
  },
  // Humanitarian & Specialized / Niche Agencies
  {
    id: 'PRC',
    code: 'PRC',
    name: 'Philippine Red Cross',
    group: 'specialized',
    roleSummary: 'Medical aid, blood, ambulance & welfare',
  },
  {
    id: 'PCG',
    code: 'PCG',
    name: 'Philippine Coast Guard',
    group: 'specialized',
    roleSummary: 'Swift-water & coastal flood rescue',
  },
  {
    id: 'DSWD',
    code: 'DSWD',
    name: 'CSWDO / DSWD',
    group: 'specialized',
    roleSummary: 'Evacuation centers, relief packs & shelter',
  },
  {
    id: 'DPWH',
    code: 'DPWH',
    name: 'DPWH / City Engineering',
    group: 'specialized',
    roleSummary: 'Landslide/debris clearing & heavy equipment',
  },
  {
    id: 'UTIL',
    code: 'UTIL',
    name: 'Power & Water (VECO / MCWD)',
    group: 'specialized',
    roleSummary: 'Downed live wires & utility shutoff',
  },
]

export const DISPATCH_AGENCY_MAP: Record<DispatchAgencyId, DispatchAgencyMeta> =
  DISPATCH_AGENCIES.reduce(
    (acc, agency) => {
      acc[agency.id] = agency
      return acc
    },
    {} as Record<DispatchAgencyId, DispatchAgencyMeta>
  )

/**
 * Recommends initial responding Philippine agencies based on incident category and urgency.
 * The LGU human dispatcher retains final authority to add or remove any agency.
 */
export function getRecommendedAgencies(
  category: EmergencyCategory,
  urgency: UrgencyLevel
): DispatchAgencyId[] {
  switch (category) {
    case 'trapped-persons':
      return urgency === 'CRITICAL' ? ['DRRMO', 'BFP', 'EMS'] : ['DRRMO', 'BFP']
    case 'medical-emergency':
      return urgency === 'CRITICAL' ? ['EMS', 'PRC'] : ['EMS']
    case 'flood-inundation':
      return urgency === 'CRITICAL' || urgency === 'HIGH'
        ? ['DRRMO', 'PCG', 'BDRRMC']
        : ['DRRMO', 'BDRRMC']
    case 'structural-collapse':
      return urgency === 'CRITICAL'
        ? ['BFP', 'EMS', 'DPWH', 'PNP']
        : ['BFP', 'DPWH', 'PNP']
    case 'landslide-hazard':
      return urgency === 'CRITICAL' || urgency === 'HIGH'
        ? ['DPWH', 'DRRMO', 'PNP']
        : ['DPWH', 'BDRRMC']
    case 'relief-supplies':
      return ['DSWD', 'BDRRMC']
    default:
      return ['DRRMO']
  }
}

/**
 * Formats compact downlink notes for the 32-byte LoRa SalbarDispatchPayload.brief_notes field.
 * Example: "[BFP+EMS] Bring oxygen" (capped safely at 31 chars for null termination).
 */
export function formatLoRaDispatchNotes(
  agencies: DispatchAgencyId[],
  customNotes?: string
): string {
  const tag = agencies.length > 0 ? `[${agencies.join('+')}]` : '[DRRMO]'
  const trimmed = (customNotes ?? '').trim()
  const combined = trimmed ? `${tag} ${trimmed}` : `${tag} Proceed to site`
  return combined.slice(0, 31)
}
