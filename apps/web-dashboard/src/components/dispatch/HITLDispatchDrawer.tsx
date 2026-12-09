import { useState } from 'react'
import { Send, X, Cpu, CheckCircle2, AlertCircle, Building2 } from 'lucide-react'
import type { DispatchAgencyId, IncidentReport, FieldResponder } from '../../types/cad'
import { DISPATCH_AGENCIES, getRecommendedAgencies } from '../../data/agencies'
import { useTheme } from '../../context'

export interface HITLDispatchDrawerProps {
  incident: IncidentReport | null
  responders: FieldResponder[]
  onApproveDispatch: (
    incidentId: string,
    unitId: string,
    agencies: DispatchAgencyId[],
    notes?: string
  ) => void
  onRejectProposal: (incidentId: string) => void
  onClose: () => void
  className?: string
}

export function HITLDispatchDrawer({
  incident,
  responders,
  onApproveDispatch,
  onRejectProposal,
  onClose,
  className = '',
}: HITLDispatchDrawerProps) {
  const { theme } = useTheme()
  const isLight = theme === 'light'

  const defaultRecommendedUnit =
    responders.find((r) => r.id === incident?.recommendedUnitId) || responders[0]

  const recommendedAgencies = incident
    ? getRecommendedAgencies(incident.category, incident.urgency)
    : (['DRRMO'] as DispatchAgencyId[])

  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    defaultRecommendedUnit ? defaultRecommendedUnit.id : ''
  )
  const [selectedAgencies, setSelectedAgencies] = useState<DispatchAgencyId[]>(
    incident?.dispatchedAgencies?.length ? incident.dispatchedAgencies : recommendedAgencies
  )
  const [dispatchNotes, setDispatchNotes] = useState<string>(incident?.dispatchNotes ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDispatchedSuccess, setIsDispatchedSuccess] = useState(
    incident ? incident.status === 'DISPATCHED' : false
  )

  if (!incident) return null

  const activeSelectedUnit =
    responders.find((r) => r.id === selectedUnitId) || defaultRecommendedUnit

  const toggleAgency = (agencyId: DispatchAgencyId) => {
    if (isDispatchedSuccess) return
    setSelectedAgencies((prev) =>
      prev.includes(agencyId) ? prev.filter((id) => id !== agencyId) : [...prev, agencyId]
    )
  }

  const handleApprove = () => {
    if (selectedAgencies.length === 0) return
    setIsSubmitting(true)
    setTimeout(() => {
      onApproveDispatch(incident.id, selectedUnitId, selectedAgencies, dispatchNotes.trim() || undefined)
      setIsSubmitting(false)
      setIsDispatchedSuccess(true)
    }, 500)
  }

  const handleReject = () => {
    onRejectProposal(incident.id)
    onClose()
  }

  return (
    <div
      className={`flex flex-col h-full rounded-3xl salbar-tactile-card overflow-hidden font-sans select-none transition-colors duration-300 ${
        isLight
          ? 'bg-white text-slate-900'
          : 'bg-[var(--bg-surface)] text-slate-100'
      } ${className}`.trim()}
    >
      {/* Header */}
      <div
        className={`p-3.5 border-b flex items-center justify-between gap-2 shrink-0 ${
          isLight
            ? 'bg-slate-50 border-slate-200'
            : 'bg-[var(--bg-surface-elevated)]/60 border-[var(--border-subtle)]'
        }`}
      >
        <div>
          <h3
            className={`text-xs font-black uppercase tracking-wider font-heading ${
              isLight ? 'text-slate-900' : 'text-slate-100'
            }`}
          >
            Dispatch Authorization
          </h3>
          <span
            className={`font-mono text-[10px] ${
              isLight ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            {incident.id} &bull; {incident.location.name}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Dispatch Panel"
          className={`p-1.5 rounded-full salbar-tactile-sm cursor-pointer ${
            isLight
              ? 'bg-white text-slate-700 hover:text-[var(--accent-primary)] hover:border-[var(--accent-primary)]'
              : 'bg-[var(--bg-surface)] text-slate-300 hover:text-[var(--accent-primary)] hover:border-[var(--accent-primary)]'
          }`}
        >
          <X size={16} />
        </button>
      </div>

      <div className="p-3.5 space-y-3 overflow-y-auto salbar-scrollbar flex-1 font-sans">
        {/* Civilian Input */}
        <div
          className={`p-3 rounded-2xl border-2 border-[var(--tactile-border)] space-y-1 ${
            isLight
              ? 'bg-slate-50/70'
              : 'bg-[var(--bg-base)]/40'
          }`}
        >
          <div
            className={`flex justify-between items-center text-[10px] font-mono uppercase ${
              isLight ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            <span>Resident Message ({incident.detectedLanguage})</span>
            <span>Source: {incident.source.replace(/_/g, ' ')}</span>
          </div>
          <p
            className={`text-xs italic font-normal leading-relaxed ${
              isLight ? 'text-slate-800' : 'text-slate-200'
            }`}
          >
            "{incident.rawText}"
          </p>
        </div>

        {/* AI Briefing Context */}
        <div
          className={`p-3 rounded-2xl border-2 border-[var(--tactile-border)] space-y-1 ${
            isLight
              ? 'bg-slate-50/70'
              : 'bg-[var(--bg-surface-elevated)]/40'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-primary)] uppercase tracking-wider font-heading">
            <AlertCircle size={13} />
            <span>Triage Context</span>
          </div>
          <p
            className={`text-xs leading-relaxed ${
              isLight ? 'text-slate-600' : 'text-slate-300'
            }`}
          >
            {incident.aiBriefing}
          </p>
        </div>

        {/* OR-Tools Optimization Recommendation */}
        <div
          className={`p-3 rounded-2xl border-2 border-[var(--tactile-border)] space-y-2 ${
            isLight
              ? 'bg-orange-50/40'
              : 'bg-orange-500/5'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-primary)] uppercase tracking-wider font-heading">
              <Cpu size={13} />
              <span>OR-Tools Allocation</span>
            </div>
            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30">
              Optimal Match
            </span>
          </div>

          <div
            className={`grid grid-cols-2 gap-2 text-[11px] font-mono ${
              isLight ? 'text-slate-600' : 'text-slate-300'
            }`}
          >
            <div>
              Unit:{' '}
              <strong className={isLight ? 'text-slate-900' : 'text-slate-100'}>
                {defaultRecommendedUnit.name}
              </strong>
            </div>
            <div>
              Fatigue:{' '}
              <strong className={isLight ? 'text-slate-900' : 'text-slate-100'}>
                {activeSelectedUnit.fatigueScore}%
              </strong>
            </div>
            <div>
              Battery:{' '}
              <strong className={isLight ? 'text-slate-900' : 'text-slate-100'}>
                {activeSelectedUnit.batteryPercent}%
              </strong>
            </div>
            <div>
              Est. Transit:{' '}
              <strong className="text-emerald-500 dark:text-emerald-400">~4.5m</strong>
            </div>
          </div>
        </div>

        {/* Multi-Agency Department Selection */}
        <div
          className={`p-3 rounded-2xl border-2 border-[var(--tactile-border)] space-y-2 ${
            isLight ? 'bg-slate-50/70' : 'bg-[var(--bg-base)]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider font-heading text-[var(--accent-primary)]">
              <Building2 size={13} />
              <span>Responding Departments</span>
            </div>
            <span className="font-mono text-[10px] font-bold text-[var(--text-secondary)]">
              {selectedAgencies.length} selected
            </span>
          </div>

          {/* Core LGU & Emergency */}
          <div className="space-y-1.5">
            <div className="text-[9px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Core LGU &amp; Emergency
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DISPATCH_AGENCIES.filter((a) => a.group === 'core').map((agency) => {
                const isSelected = selectedAgencies.includes(agency.id)
                const isRecommended = recommendedAgencies.includes(agency.id)
                return (
                  <button
                    key={agency.id}
                    type="button"
                    disabled={isDispatchedSuccess}
                    onClick={() => toggleAgency(agency.id)}
                    title={`${agency.name} - ${agency.roleSummary}${isRecommended ? ' (Recommended)' : ''}`}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider salbar-tactile-sm cursor-pointer disabled:opacity-70 disabled:cursor-default ${
                      isSelected
                        ? 'bg-[var(--accent-primary)] text-white hover:border-[var(--tactile-border)]'
                        : isLight
                          ? 'bg-white text-slate-700 hover:text-[var(--accent-primary)]'
                          : 'bg-[var(--bg-surface-elevated)] text-slate-200 hover:text-[var(--accent-primary)]'
                    }`}
                  >
                    {agency.code}
                    {isRecommended && !isSelected ? ' *' : ''}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Humanitarian & Specialized */}
          <div className="space-y-1.5">
            <div className="text-[9px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Humanitarian &amp; Specialized
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DISPATCH_AGENCIES.filter((a) => a.group === 'specialized').map((agency) => {
                const isSelected = selectedAgencies.includes(agency.id)
                const isRecommended = recommendedAgencies.includes(agency.id)
                return (
                  <button
                    key={agency.id}
                    type="button"
                    disabled={isDispatchedSuccess}
                    onClick={() => toggleAgency(agency.id)}
                    title={`${agency.name} - ${agency.roleSummary}${isRecommended ? ' (Recommended)' : ''}`}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider salbar-tactile-sm cursor-pointer disabled:opacity-70 disabled:cursor-default ${
                      isSelected
                        ? 'bg-[var(--accent-primary)] text-white hover:border-[var(--tactile-border)]'
                        : isLight
                          ? 'bg-white text-slate-700 hover:text-[var(--accent-primary)]'
                          : 'bg-[var(--bg-surface-elevated)] text-slate-200 hover:text-[var(--accent-primary)]'
                    }`}
                  >
                    {agency.code}
                    {isRecommended && !isSelected ? ' *' : ''}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Unit Assignment Selector */}
        <div className="space-y-1.5">
          <label
            className={`text-[10px] font-bold uppercase tracking-wider font-heading ${
              isLight ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            Assigned Field Terminal (LoRa Node)
          </label>
          <select
            value={selectedUnitId}
            onChange={(e) => setSelectedUnitId(e.target.value)}
            disabled={isDispatchedSuccess}
            className={`w-full px-4 py-2 rounded-full border-2 border-[var(--tactile-border)] text-xs font-mono transition-colors focus:outline-none focus:border-[var(--accent-primary)] ${
              isLight
                ? 'bg-white text-slate-900'
                : 'bg-[var(--bg-base)] text-slate-100'
            }`}
          >
            {responders.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} - {r.name} ({r.role}) - Fatigue: {r.fatigueScore}%
              </option>
            ))}
          </select>
        </div>

        {/* Optional Short Dispatch Directive */}
        <div className="space-y-1.5">
          <label
            className={`text-[10px] font-bold uppercase tracking-wider font-heading ${
              isLight ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            Dispatch Note (Optional, sent to OLED)
          </label>
          <input
            type="text"
            value={dispatchNotes}
            onChange={(e) => setDispatchNotes(e.target.value)}
            disabled={isDispatchedSuccess}
            maxLength={24}
            placeholder="e.g. Bring rubber boat / ERUF"
            className={`w-full px-4 py-1.5 rounded-full border-2 border-[var(--tactile-border)] text-xs font-mono transition-colors focus:outline-none focus:border-[var(--accent-primary)] disabled:opacity-70 ${
              isLight
                ? 'bg-white text-slate-900 placeholder:text-slate-400'
                : 'bg-[var(--bg-base)] text-slate-100 placeholder:text-slate-500'
            }`}
          />
        </div>

        {/* Action Buttons */}
        {isDispatchedSuccess ? (
          <div className="p-3 rounded-2xl border-2 border-[var(--tactile-border)] bg-emerald-500/10 flex flex-col gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-sans font-bold">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 size={16} /> Dispatched to {selectedUnitId} via LoRa
              </span>
              <button
                type="button"
                onClick={onClose}
                className="text-xs hover:underline cursor-pointer"
              >
                Done
              </button>
            </div>
            {selectedAgencies.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {selectedAgencies.map((code) => (
                  <span
                    key={code}
                    className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                  >
                    {code}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 pt-1 font-sans">
            <button
              type="button"
              onClick={handleApprove}
              disabled={isSubmitting || selectedAgencies.length === 0}
              className="flex-1 py-2.5 px-4 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] hover:border-[var(--tactile-border)] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 salbar-tactile-btn cursor-pointer disabled:opacity-50"
            >
              <Send size={13} />
              {isSubmitting ? 'Transmitting...' : 'Authorize Dispatch'}
            </button>
            <button
              type="button"
              onClick={handleReject}
              disabled={isSubmitting}
              className={`py-2.5 px-4 rounded-full text-xs font-bold uppercase tracking-wider salbar-tactile-btn cursor-pointer ${
                isLight
                  ? 'bg-white text-slate-700 hover:bg-slate-100'
                  : 'bg-[var(--bg-surface-elevated)] text-slate-300 hover:bg-[var(--bg-surface)]'
              }`}
            >
              Reject
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default HITLDispatchDrawer
