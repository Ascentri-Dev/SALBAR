import { render, screen, fireEvent, act } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { IncidentArchiveScreen } from './IncidentArchiveScreen'
import { ThemeProvider } from '../../context'

function renderScreen(props = {}) {
  return render(
    <ThemeProvider>
      <IncidentArchiveScreen {...props} />
    </ThemeProvider>
  )
}

/** Stands in for the bridge, so these tests never read the real database. */
class FakeBridge {
  static last: FakeBridge
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  constructor() {
    FakeBridge.last = this
  }
  send(message: string) {
    this.sent.push(message)
  }
  close() {}
}

const saved = (id: string, reportUuid: string, timestamp: number, data: object = {}) => ({
  type: 'INCIDENT',
  srcNode: 'MOBILE',
  timestamp,
  data: { id, reportUuid, category: 'flood-inundation', ...data },
})

function answer(source: 'database' | 'memory', records: object[]) {
  act(() => {
    FakeBridge.last.onopen?.()
    FakeBridge.last.onmessage?.({ data: JSON.stringify({ type: 'ARCHIVE', source, records }) })
  })
}

describe('Incident Archive and Audit History Screen', () => {
  beforeEach(() => vi.stubGlobal('WebSocket', FakeBridge))
  afterEach(() => vi.unstubAllGlobals())

  it('shows every saved report, newest first', () => {
    renderScreen()
    answer('database', [
      saved('MOB-1', 'a', 1_796_000_000),
      saved('MOB-2', 'b', 1_796_700_000, { status: 'DISPATCHED', assignedUnitId: 'SAR-01' }),
    ])

    expect(FakeBridge.last.sent).toEqual([JSON.stringify({ cmd: 'ARCHIVE' })])
    expect(screen.queryByText('INC-N/A-01')).not.toBeInTheDocument()
    const ids = screen.getAllByText(/^MOB-\d$/).map((cell) => cell.textContent)
    expect(ids).toEqual(['MOB-2', 'MOB-1'])
    expect(screen.getByText('SAR-01')).toBeInTheDocument()
    expect(screen.getByText('ALL (2)')).toBeInTheDocument()
    expect(screen.getByText('Sync Status: Saved in database')).toBeInTheDocument()
  })

  it('says so when the database cannot be reached', () => {
    renderScreen()
    answer('memory', [saved('MOB-1', 'a', 1_796_700_000)])

    expect(screen.getByText('Sync Status: Database unreachable')).toBeInTheDocument()
  })

  it('renders screen header, summary KPI cards with N/A, and table container', () => {
    renderScreen()

    expect(screen.getByTestId('screen-incident-archive')).toBeInTheDocument()
    expect(screen.getByText('Incident Archive & Audit History')).toBeInTheDocument()
    expect(screen.getByTestId('archive-table-container')).toBeInTheDocument()

    // Top KPIs show N/A
    expect(screen.getByText('Archived Reports')).toBeInTheDocument()
    expect(screen.getByText('Resolution Rate')).toBeInTheDocument()

    // Table rows show N/A
    expect(screen.getByText('INC-N/A-01')).toBeInTheDocument()
    expect(screen.getByText('INC-N/A-02')).toBeInTheDocument()
    expect(screen.getByText('INC-N/A-03')).toBeInTheDocument()
  })

  it('filters table rows by search query', () => {
    renderScreen()

    const searchInput = screen.getByPlaceholderText(/search id, category, location\.\.\./i)
    fireEvent.change(searchInput, { target: { value: 'INC-N/A-01' } })

    expect(screen.getByText('INC-N/A-01')).toBeInTheDocument()
    expect(screen.queryByText('INC-N/A-02')).not.toBeInTheDocument()
    expect(screen.queryByText('INC-N/A-03')).not.toBeInTheDocument()
  })

  it('triggers Export CSV and Export PDF notifications', () => {
    renderScreen()

    const exportCsvBtn = screen.getByRole('button', { name: /export csv/i })
    fireEvent.click(exportCsvBtn)
    expect(screen.getByText(/CSV Export: Generated template archive export/i)).toBeInTheDocument()

    const exportPdfBtn = screen.getByRole('button', { name: /export pdf/i })
    fireEvent.click(exportPdfBtn)
    expect(screen.getByText(/PDF Export: Formatted RDANA report template/i)).toBeInTheDocument()
  })

  it('opens and closes the Audit Trail modal', () => {
    renderScreen()

    const auditButtons = screen.getAllByRole('button', { name: /audit trail/i })
    fireEvent.click(auditButtons[0])

    expect(screen.getByTestId('audit-trail-modal')).toBeInTheDocument()
    expect(screen.getByText(/Incident Audit Log: INC-N\/A-01/i)).toBeInTheDocument()
    expect(screen.getByText('Disaster Operations Lifecycle (RDANA Standard)')).toBeInTheDocument()

    // Close the modal
    const closeButtons = screen.getAllByRole('button', { name: /close audit log/i })
    fireEvent.click(closeButtons[0])

    expect(screen.queryByTestId('audit-trail-modal')).not.toBeInTheDocument()
  })
})
