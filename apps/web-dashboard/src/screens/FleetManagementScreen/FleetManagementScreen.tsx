import { useState, useMemo, type Dispatch, type SetStateAction } from 'react'
import { motion } from 'framer-motion'
import type { Variants } from 'framer-motion'
import {
  Shield,
  Activity,
  Battery,
  Crosshair,
  Radio,
  Cpu,
  MapPin,
  Search,
  Filter,
  CheckCircle2,
  Coffee,
  SlidersHorizontal,
} from 'lucide-react'
import type { FieldResponder, IncidentReport, ResponderStatus } from '../../types/cad'
import type { ScreenId } from '../../types/navigation'
import type { GatewayConnectionState } from '../../hooks/useGatewayBridge'
import { useTheme } from '../../context'
import { UnitInspectorModal, type FleetResponderUnit } from './UnitInspectorModal'

export interface FleetManagementScreenProps {
  onSelectScreen?: (screenId: ScreenId) => void
  responders?: FieldResponder[]
  setResponders?: Dispatch<SetStateAction<FieldResponder[]>>
  incidents?: IncidentReport[]
  connectionState?: GatewayConnectionState
  className?: string
}

const DEFAULT_FLEET_UNITS: FleetResponderUnit[] = [
  {
    id: 'SAR-01',
    name: 'SAR Unit Alpha (SAR-01)',
    role: 'Search and Rescue',
    status: 'AVAILABLE',
    batteryPercent: 100,
    batteryVoltage: 4.12,
    fatigueScore: 0,
    location: {
      lat: 10.3157,
      lng: 123.8854,
      accuracyMeters: 2.0,
      kalmanFiltered: true,
    },
    assignedIncidentId: null,
    lastSeen: 'Live via LoRa Gateway',
    relayedReportsCount: 0,
    terminalType: 'TTGO_T_BEAM_V12',
  },
]

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.04,
    },
  },
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      ease: [0.16, 1, 0.3, 1],
    },
  },
}

export function FleetManagementScreen({
  onSelectScreen,
  responders: externalResponders,
  setResponders: externalSetResponders,
  incidents: externalIncidents,
  connectionState,
  className = '',
}: FleetManagementScreenProps) {
  const { theme } = useTheme()
  const isLight = theme === 'light'

  const [localResponders, setLocalResponders] = useState<FleetResponderUnit[]>(DEFAULT_FLEET_UNITS)
  const [statusFilter, setStatusFilter] = useState<'ALL' | ResponderStatus | 'N/A'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [inspectingUnitId, setInspectingUnitId] = useState<string | null>(null)

  const responders: FleetResponderUnit[] = useMemo(() => {
    if (!externalResponders) return localResponders
    return externalResponders.map((r) => ({
      id: r.id,
      name: r.name,
      role: r.role,
      status: r.status,
      batteryPercent: r.batteryPercent,
      batteryVoltage: r.batteryVoltage,
      fatigueScore: r.fatigueScore,
      location: {
        lat: r.location.lat,
        lng: r.location.lng,
        accuracyMeters: r.location.accuracyMeters,
        kalmanFiltered: r.location.kalmanFiltered,
      },
      assignedIncidentId: r.assignedIncidentId ?? null,
      lastSeen: r.lastSeen,
      relayedReportsCount: r.relayedReportsCount,
      terminalType: r.terminalType,
    }))
  }, [externalResponders, localResponders])

  const inspectingUnit = useMemo(
    () => responders.find((r) => r.id === inspectingUnitId) ?? null,
    [responders, inspectingUnitId]
  )

  const fleetStats = useMemo(() => {
    const total = responders.length
    const online = responders.filter((r) => r.status !== 'OFFLINE' && r.status !== 'N/A').length
    const available = responders.filter((r) => r.status === 'AVAILABLE').length
    const fatigueValues = responders
      .map((r) => r.fatigueScore)
      .filter((v): v is number => v !== null)
    const avgFatigue =
      fatigueValues.length > 0
        ? Math.round(fatigueValues.reduce((sum, v) => sum + v, 0) / fatigueValues.length)
        : null
    const totalRelayed = responders.reduce((sum, r) => sum + (r.relayedReportsCount ?? 0), 0)
    const readinessPct = total > 0 ? Math.round((available / total) * 100) : 0
    return { total, online, available, avgFatigue, totalRelayed, readinessPct }
  }, [responders])

  // Filtered Responders
  const filteredResponders = useMemo(() => {
    return responders.filter((r) => {
      const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter
      const q = searchQuery.toLowerCase().trim()
      const matchesSearch =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q)
      return matchesStatus && matchesSearch
    })
  }, [responders, statusFilter, searchQuery])

  // Status Handlers (updates shared App state when connected, or local state in standalone/test mode)
  const handleUpdateStatus = (unitId: string, newStatus: ResponderStatus | 'N/A') => {
    if (externalSetResponders && newStatus !== 'N/A') {
      externalSetResponders((prev) =>
        prev.map((r) => (r.id === unitId ? { ...r, status: newStatus } : r))
      )
      return
    }
    setLocalResponders((prev) =>
      prev.map((r) => (r.id === unitId ? { ...r, status: newStatus } : r))
    )
  }

  const handleToggleRest = (unitId: string) => {
    if (externalSetResponders) {
      externalSetResponders((prev) =>
        prev.map((r) => {
          if (r.id !== unitId) return r
          const isResting = r.status === 'RESTING'
          return { ...r, status: isResting ? 'AVAILABLE' : 'RESTING' }
        })
      )
      return
    }
    setLocalResponders((prev) =>
      prev.map((r) => {
        if (r.id !== unitId) return r
        const isResting = r.status === 'RESTING'
        return {
          ...r,
          status: isResting ? 'AVAILABLE' : 'RESTING',
        }
      })
    )
  }

  const handleUpdateFatigue = (unitId: string, newFatigueScore: number | null) => {
    if (externalSetResponders && newFatigueScore !== null) {
      externalSetResponders((prev) =>
        prev.map((r) => (r.id === unitId ? { ...r, fatigueScore: newFatigueScore } : r))
      )
      return
    }
    setLocalResponders((prev) =>
      prev.map((r) => (r.id === unitId ? { ...r, fatigueScore: newFatigueScore } : r))
    )
  }

  const getStatusBadge = (status: ResponderStatus | 'N/A') => {
    switch (status) {
      case 'AVAILABLE':
        return {
          label: 'AVAILABLE',
          style: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500 animate-pulse',
        }
      case 'EN_ROUTE':
        return {
          label: 'EN ROUTE',
          style: 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border-[var(--accent-primary)]/30',
          dot: 'bg-[var(--accent-primary)] animate-ping',
        }
      case 'ON_SCENE':
        return {
          label: 'ON SCENE',
          style: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30',
          dot: 'bg-cyan-500',
        }
      case 'RESTING':
        return {
          label: 'RESTING',
          style: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
          dot: 'bg-purple-500',
        }
      case 'OFFLINE':
        return {
          label: 'OFFLINE',
          style: 'bg-slate-500/15 text-slate-500 border-slate-500/30',
          dot: 'bg-slate-500',
        }
      default:
        return {
          label: 'N/A',
          style: 'bg-slate-500/10 text-[var(--text-secondary)] border-slate-300 dark:border-slate-700',
          dot: 'bg-slate-400',
        }
    }
  }

  const getRoleBadge = (role: FleetResponderUnit['role']) => {
    switch (role) {
      case 'Search and Rescue':
        return 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30'
      case 'Damage Assessment':
        return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
      case 'Relief Operations':
        return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
    }
  }

  return (
    <div
      data-testid="screen-fleet-management"
      className={`screen-fleet-management flex-1 flex flex-col px-4 sm:px-6 lg:px-8 pb-8 pt-20 sm:pt-22 overflow-y-auto salbar-scrollbar select-none font-sans ${className}`.trim()}
    >
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="max-w-7xl w-full mx-auto space-y-6"
      >
        {/* Screen Header */}
        <motion.header
          variants={itemVariants}
          className="flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div>
            <h1 className="text-xl sm:text-2xl font-black font-heading tracking-wide uppercase text-[var(--text-primary)]">
              Field Responder Fleet Management
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-medium">
              Real-time terminal telemetry, fatigue indices, and operational status for deployed units.
            </p>
          </div>

          {/* Quick Fleet Health Badges */}
          <div className="flex items-center gap-2">
            <span
              className={`font-mono text-xs font-bold px-3 py-1.5 rounded-full salbar-tactile-sm flex items-center gap-2 ${
                isLight
                  ? 'bg-white text-slate-700'
                  : 'bg-[var(--bg-surface)] text-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionState?.isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              {connectionState?.isConnected
                ? `Gateway Live (${connectionState.port}) • ${fleetStats.total} Terminal${fleetStats.total === 1 ? '' : 's'}`
                : `Terminals: ${fleetStats.total} (Gateway Standby)`}
            </span>
          </div>
        </motion.header>

        {/* Fleet KPI Summary Strip */}
        <motion.section
          variants={itemVariants}
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
        >
          {/* Active Units */}
          <motion.div variants={itemVariants}>
            <div
              className={`p-4 rounded-3xl salbar-tactile-card hover:border-[var(--accent-primary)] flex items-center gap-3.5 ${
                isLight
                  ? 'bg-white text-slate-900'
                  : 'bg-[var(--bg-surface)] text-slate-100'
              }`}
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] shrink-0">
                <Shield size={20} />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)] block">
                  Deployed Terminals
                </span>
                <span className="text-lg sm:text-xl font-mono font-black leading-tight block">
                  {fleetStats.total}
                </span>
                <span className="text-[10px] text-[var(--text-secondary)] font-bold block truncate">
                  Online: {fleetStats.online} / {fleetStats.total}
                </span>
              </div>
            </div>
          </motion.div>

          {/* Operational Readiness */}
          <motion.div variants={itemVariants}>
            <div
              className={`p-4 rounded-3xl salbar-tactile-card hover:border-[var(--accent-primary)] flex items-center gap-3.5 ${
                isLight
                  ? 'bg-white text-slate-900'
                  : 'bg-[var(--bg-surface)] text-slate-100'
              }`}
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle2 size={20} />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)] block">
                  Readiness State
                </span>
                <span className="text-lg sm:text-xl font-mono font-black leading-tight block">
                  {fleetStats.available} Ready
                </span>
                <span className="text-[10px] text-[var(--text-secondary)] font-bold block truncate">
                  {fleetStats.readinessPct}% Available
                </span>
              </div>
            </div>
          </motion.div>

          {/* Average Fatigue */}
          <motion.div variants={itemVariants}>
            <div
              className={`p-4 rounded-3xl salbar-tactile-card hover:border-[var(--accent-primary)] flex items-center gap-3.5 ${
                isLight
                  ? 'bg-white text-slate-900'
                  : 'bg-[var(--bg-surface)] text-slate-100'
              }`}
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center bg-amber-500/15 text-amber-500 shrink-0">
                <Activity size={20} />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)] block">
                  Fleet Avg Fatigue
                </span>
                <span className="text-lg sm:text-xl font-mono font-black leading-tight block">
                  {fleetStats.avgFatigue !== null ? `${fleetStats.avgFatigue}%` : 'N/A'}
                </span>
                <span className="text-[10px] text-[var(--text-secondary)] font-bold block truncate">
                  {connectionState?.isConnected ? 'Live Telemetry' : 'Awaiting Packet'}
                </span>
              </div>
            </div>
          </motion.div>

          {/* Relayed Reports */}
          <motion.div variants={itemVariants}>
            <div
              className={`p-4 rounded-3xl salbar-tactile-card hover:border-[var(--accent-primary)] flex items-center gap-3.5 ${
                isLight
                  ? 'bg-white text-slate-900'
                  : 'bg-[var(--bg-surface)] text-slate-100'
              }`}
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center bg-blue-500/15 text-blue-500 shrink-0">
                <Cpu size={20} />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)] block">
                  BLE Mesh Packets
                </span>
                <span className="text-lg sm:text-xl font-mono font-black leading-tight block">
                  {fleetStats.totalRelayed}
                </span>
                <span className="text-[10px] text-[var(--text-secondary)] font-bold block truncate">
                  LoRa / BLE Relayed
                </span>
              </div>
            </div>
          </motion.div>
        </motion.section>

        {/* Filter and Search Bar: Circular Pills */}
        <motion.section
          variants={itemVariants}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-full salbar-tactile-btn font-heading text-xs font-black tracking-wider uppercase cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-[var(--accent-primary)] text-white hover:border-[var(--tactile-border)]'
                  : isLight
                    ? 'bg-white text-slate-700'
                    : 'bg-[var(--bg-surface)] text-slate-300'
              }`}
            >
              ALL ({responders.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('AVAILABLE')}
              className={`px-3.5 py-1.5 rounded-full salbar-tactile-btn font-heading text-xs font-black tracking-wider uppercase cursor-pointer ${
                statusFilter === 'AVAILABLE'
                  ? 'bg-emerald-500 text-white hover:border-[var(--tactile-border)]'
                  : isLight
                    ? 'bg-white text-slate-700'
                    : 'bg-[var(--bg-surface)] text-slate-300'
              }`}
            >
              AVAILABLE
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('EN_ROUTE')}
              className={`px-3.5 py-1.5 rounded-full salbar-tactile-btn font-heading text-xs font-black tracking-wider uppercase cursor-pointer ${
                statusFilter === 'EN_ROUTE'
                  ? 'bg-[var(--accent-primary)] text-white hover:border-[var(--tactile-border)]'
                  : isLight
                    ? 'bg-white text-slate-700'
                    : 'bg-[var(--bg-surface)] text-slate-300'
              }`}
            >
              EN ROUTE
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('RESTING')}
              className={`px-3.5 py-1.5 rounded-full salbar-tactile-btn font-heading text-xs font-black tracking-wider uppercase cursor-pointer ${
                statusFilter === 'RESTING'
                  ? 'bg-purple-500 text-white hover:border-[var(--tactile-border)]'
                  : isLight
                    ? 'bg-white text-slate-700'
                    : 'bg-[var(--bg-surface)] text-slate-300'
              }`}
            >
              RESTING
            </button>
          </div>

          {/* Search Input Pill */}
          <div className="relative min-w-[240px]">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search call-sign, unit ID, role..."
              className={`w-full pl-9 pr-4 py-1.5 rounded-full border-2 border-[var(--tactile-border)] shadow-[2px_2px_0_var(--tactile-shadow)] text-xs font-sans transition-colors focus:outline-none focus:border-[var(--accent-primary)] ${
                isLight
                  ? 'bg-white text-slate-900 placeholder:text-slate-400'
                  : 'bg-[var(--bg-surface)] text-slate-100 placeholder:text-slate-400'
              }`}
            />
          </div>
        </motion.section>

        {/* 3 Unit Cards Grid */}
        <motion.section
          variants={itemVariants}
          data-testid="responder-units-grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {filteredResponders.map((unit) => {
            const statusBadge = getStatusBadge(unit.status)
            const roleBadgeClass = getRoleBadge(unit.role)

            return (
              <motion.div
                key={unit.id}
                variants={itemVariants}
              >
                <div
                  data-testid={`unit-card-${unit.id.toLowerCase()}`}
                  className={`flex flex-col h-full rounded-3xl salbar-tactile-card hover:border-[var(--accent-primary)] p-5 sm:p-6 ${
                    isLight
                      ? 'bg-white text-slate-900'
                      : 'bg-[var(--bg-surface)] text-slate-100'
                  }`}
                >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[10px] font-mono font-black uppercase px-2.5 py-0.5 rounded-full border ${roleBadgeClass}`}>
                        {unit.role}
                      </span>
                      <span className="font-mono text-xs font-black text-[var(--accent-primary)]">
                        {unit.id}
                      </span>
                    </div>
                    <h2 className="font-heading font-black text-base sm:text-lg tracking-wide uppercase">
                      {unit.name}
                    </h2>
                  </div>

                  {/* Operational Status Pill */}
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black uppercase tracking-wider shrink-0 ${statusBadge.style}`}
                  >
                    <span className={`w-2 h-2 rounded-full ${statusBadge.dot}`} />
                    {statusBadge.label}
                  </span>
                </div>

                {/* Fatigue Index Meter Section */}
                <div
                  className={`p-3.5 rounded-2xl border-2 border-[var(--tactile-border)] mb-4 space-y-2 ${
                    isLight ? 'bg-slate-50' : 'bg-[var(--bg-surface-elevated)]/30'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-heading font-black text-[11px] tracking-wider uppercase text-[var(--text-secondary)]">
                      Fatigue Score
                    </span>
                    <span className="font-mono font-black text-xs text-[var(--text-secondary)]">
                      {unit.fatigueScore !== null ? `${unit.fatigueScore}%` : 'N/A'}
                    </span>
                  </div>

                  {/* Horizontal Fatigue Bar */}
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-slate-400 dark:bg-slate-600"
                      style={{ width: unit.fatigueScore !== null ? `${unit.fatigueScore}%` : '0%' }}
                    />
                  </div>
                </div>

                {/* Hardware & Diagnostic Tiles (2x2 Grid) */}
                <div className="grid grid-cols-2 gap-2.5 mb-4">
                  {/* Battery */}
                  <div
                    className={`p-2.5 rounded-2xl border-2 border-[var(--tactile-border)] ${
                      isLight ? 'bg-slate-50' : 'bg-[var(--bg-base)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[var(--accent-primary)] mb-1">
                      <Battery size={14} />
                      <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)]">
                        Battery
                      </span>
                    </div>
                    <span className="font-mono text-xs font-black block">
                      {unit.batteryPercent !== null ? `${unit.batteryPercent}%` : 'N/A'}
                    </span>
                  </div>

                  {/* GPS Accuracy */}
                  <div
                    className={`p-2.5 rounded-2xl border-2 border-[var(--tactile-border)] ${
                      isLight ? 'bg-slate-50' : 'bg-[var(--bg-base)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[var(--accent-primary)] mb-1">
                      <Crosshair size={14} />
                      <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)]">
                        GPS Accuracy
                      </span>
                    </div>
                    <span className="font-mono text-xs font-black block">
                      {unit.location.accuracyMeters !== null
                        ? `\u00B1${unit.location.accuracyMeters.toFixed(1)}m`
                        : 'N/A'}
                    </span>
                  </div>

                  {/* Terminal Hardware */}
                  <div
                    className={`p-2.5 rounded-2xl border-2 border-[var(--tactile-border)] ${
                      isLight ? 'bg-slate-50' : 'bg-[var(--bg-base)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[var(--accent-primary)] mb-1">
                      <Radio size={14} />
                      <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)]">
                        LoRa Mesh
                      </span>
                    </div>
                    <span className="font-mono text-xs font-black block truncate">
                      {unit.terminalType ?? 'N/A'}
                    </span>
                  </div>

                  {/* BLE Ingestion */}
                  <div
                    className={`p-2.5 rounded-2xl border-2 border-[var(--tactile-border)] ${
                      isLight ? 'bg-slate-50' : 'bg-[var(--bg-base)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[var(--accent-primary)] mb-1">
                      <Cpu size={14} />
                      <span className="text-[10px] font-mono uppercase font-bold text-[var(--text-secondary)]">
                        Reports Relayed
                      </span>
                    </div>
                    <span className="font-mono text-xs font-black block">
                      {unit.relayedReportsCount !== null
                        ? `${unit.relayedReportsCount} Packets`
                        : 'N/A'}
                    </span>
                  </div>
                </div>

                {/* Active Assignment Snippet */}
                {(() => {
                  const assignedInc = unit.assignedIncidentId
                    ? externalIncidents?.find((i) => i.id === unit.assignedIncidentId)
                    : undefined
                  const agencies = assignedInc?.dispatchedAgencies ?? []
                  return (
                    <div className="mb-5 flex-1">
                      <div
                        className={`p-3 rounded-2xl border-2 border-[var(--tactile-border)] text-xs text-[var(--text-secondary)] space-y-1.5 ${
                          isLight ? 'bg-slate-50' : 'bg-[var(--bg-base)]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            Assignment: {unit.assignedIncidentId ?? 'Standby'}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-secondary)] font-bold">
                            {unit.lastSeen ?? 'Awaiting Sync'}
                          </span>
                        </div>
                        {agencies.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {agencies.map((code) => (
                              <span
                                key={code}
                                className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40"
                              >
                                {code}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })()}

                {/* Commander Actions (Circular Pills) */}
                <div className="flex items-center gap-2 pt-3 border-t border-slate-200 dark:border-[var(--border-subtle)]/60">
                  {/* Mandatory Rest Toggle */}
                  <button
                    type="button"
                    onClick={() => handleToggleRest(unit.id)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full salbar-tactile-btn font-heading text-xs font-black tracking-wider uppercase cursor-pointer ${
                      unit.status === 'RESTING'
                        ? 'bg-purple-500 text-white hover:bg-purple-600 hover:border-[var(--tactile-border)]'
                        : isLight
                          ? 'bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-600'
                          : 'bg-[var(--bg-surface-elevated)] hover:bg-purple-900/40 text-slate-200 hover:text-purple-300'
                    }`}
                  >
                    <Coffee size={13} />
                    <span>{unit.status === 'RESTING' ? 'Resume Duty' : 'Force Rest'}</span>
                  </button>

                  {/* Inspect Telemetry */}
                  <button
                    type="button"
                    onClick={() => setInspectingUnitId(unit.id)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-full salbar-tactile-btn font-heading text-xs font-black tracking-wider uppercase cursor-pointer ${
                      isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                        : 'bg-[var(--bg-surface-elevated)] hover:bg-[var(--border-focus)] text-slate-200'
                    }`}
                  >
                    <SlidersHorizontal size={13} />
                    <span>Telemetry</span>
                  </button>

                  {/* Locate on Map Button */}
                  {onSelectScreen && (
                    <button
                      type="button"
                      onClick={() => onSelectScreen('command-map')}
                      title="Locate unit on Command Map"
                      aria-label={`Locate ${unit.name} on map`}
                      className="p-2 rounded-full salbar-tactile-sm bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)] hover:border-[var(--tactile-border)] cursor-pointer shrink-0"
                    >
                      <MapPin size={15} />
                    </button>
                  )}
                </div>
                </div>
              </motion.div>
            )
          })}
        </motion.section>

        {/* Empty State if filter yields no units */}
        {filteredResponders.length === 0 && (
          <div
            className={`flex flex-col items-center justify-center p-12 text-center rounded-3xl salbar-tactile-card space-y-3 ${
              isLight ? 'bg-white text-slate-900' : 'bg-[var(--bg-surface)] text-slate-100'
            }`}
          >
            <Filter size={32} className="text-[var(--accent-primary)] opacity-60" />
            <h3 className="font-heading font-black text-base uppercase tracking-wider">
              No Field Responders Found
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              No units match your current status filter and search query.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL')
                setSearchQuery('')
              }}
              className="px-4 py-2 rounded-full salbar-tactile-btn font-heading bg-[var(--accent-primary)] text-white text-xs font-bold uppercase tracking-wider hover:bg-[var(--accent-hover)] hover:border-[var(--tactile-border)] cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </motion.div>

      {/* Detailed Unit Telemetry Inspector Modal */}
      {inspectingUnit && (
        <UnitInspectorModal
          unit={inspectingUnit}
          assignedIncident={null}
          onClose={() => setInspectingUnitId(null)}
          onUpdateStatus={handleUpdateStatus}
          onUpdateFatigue={handleUpdateFatigue}
        />
      )}
    </div>
  )
}

export default FleetManagementScreen
