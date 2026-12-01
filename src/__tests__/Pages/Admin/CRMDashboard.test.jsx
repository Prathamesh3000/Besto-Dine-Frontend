/**
 * Admin/CRMDashboard - masked phones by default, "Show full numbers" toggle
 * (refetch with ?unmask=true), search on returned digits, and the export
 * audit call before the XLSX is built.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { makeQueryClient } from '../../_helpers/queryWrapper'

vi.mock('react-hot-toast', () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() })
  return { default: toast, toast }
})
vi.mock('@/utils/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('@/utils/followupConsentApi', () => ({ postExportAudit: vi.fn() }))
vi.mock('@/Pages/Admin/components/CustomerDetailView', () => ({ default: () => <div>detail</div> }))
const sheets = []
vi.mock('xlsx', () => ({
  utils: {
    aoa_to_sheet: (aoa) => { const s = { aoa }; sheets.push(s); return s },
    book_new: () => ({}),
    book_append_sheet: () => {},
  },
  writeFile: vi.fn(),
}))

import { toast } from 'react-hot-toast'
import api from '@/utils/api'
import { postExportAudit } from '@/utils/followupConsentApi'
import * as XLSX from 'xlsx'
import CRMDashboard from '@/Pages/Admin/CRMDashboard'

const row = (over) => ({
  id: 'c1', name: 'Asha Rao', email: 'a@x.in', phone: '98XXXXX210', phoneMasked: true,
  tagCategory: 'Regular', status: 'Active', visitCount: 3, spending: 900, loyaltyPoints: 0, walletBalance: 0,
  lastVisit: '2026-11-01', memberSince: '2026-01-01', allergy: '', ...over,
})
const STATS = { totalCustomers: 2, activeCustomers: 2, loggedIn: 2, guestUsers: 0, newCustomers: 0 }
const payload = (unmasked, canViewFullPhone = true) => ({
  data: {
    success: true, canViewFullPhone, stats: STATS,
    customers: unmasked
      ? [row({ phone: '9876543210', phoneMasked: false }), row({ id: 'c2', name: 'Ben', phone: '9123456780', phoneMasked: false })]
      : [row(), row({ id: 'c2', name: 'Ben', phone: '91XXXXX780' })],
  },
})

function renderPage() {
  render(<QueryClientProvider client={makeQueryClient()}><CRMDashboard /></QueryClientProvider>)
  return userEvent.setup()
}

beforeEach(() => {
  vi.clearAllMocks()
  sheets.length = 0
  api.get.mockImplementation((url, cfg) => Promise.resolve(payload(!!cfg?.params?.unmask, true)))
  postExportAudit.mockResolvedValue({ success: true })
})

describe('CRMDashboard - phone masking', () => {
  test('shows the phone exactly as the API returns it (masked) and fetches without unmask', async () => {
    renderPage()
    expect(await screen.findByText('98XXXXX210')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/crm/customers', undefined)
    expect(screen.queryByText('9876543210')).not.toBeInTheDocument()
  })

  test('no toggle when the API says canViewFullPhone is false', async () => {
    api.get.mockImplementation(() => Promise.resolve(payload(false, false)))
    renderPage()
    await screen.findByText('98XXXXX210')
    expect(screen.queryByRole('button', { name: /full numbers/i })).not.toBeInTheDocument()
  })

  test('"Show full numbers" refetches with unmask=true and shows the returned digits', async () => {
    const user = renderPage()
    await screen.findByText('98XXXXX210')
    await user.click(await screen.findByRole('button', { name: 'Show full numbers' }))
    expect(await screen.findByText('9876543210')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/crm/customers', { params: { unmask: true } })
    expect(screen.getByRole('button', { name: 'Hide full numbers' })).toBeInTheDocument()
    // toggling back uses the cached masked list (separate query key)
    await user.click(screen.getByRole('button', { name: 'Hide full numbers' }))
    expect(await screen.findByText('98XXXXX210')).toBeInTheDocument()
  })

  test('search by phone works on the digits returned (masked or full)', async () => {
    const user = renderPage()
    await screen.findByText('98XXXXX210')
    await user.type(screen.getByPlaceholderText(/Search by name or mobile/), '91XXXXX780')
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()
    expect(screen.getByText('Ben')).toBeInTheDocument()
  })
})

describe('CRMDashboard - export audit', () => {
  const exportBtn = () => screen.getByRole('button', { name: /^Export$/ })

  test('audits the export before the workbook is written, masked phones in the file', async () => {
    const user = renderPage()
    await screen.findByText('98XXXXX210')
    await user.click(exportBtn())
    await waitFor(() => expect(XLSX.writeFile).toHaveBeenCalled())
    expect(postExportAudit).toHaveBeenCalledWith({ source: 'crm', rows: 2, unmasked: false })
    expect(postExportAudit.mock.invocationCallOrder[0]).toBeLessThan(XLSX.writeFile.mock.invocationCallOrder[0])
    const customersSheet = sheets.find((s) => s.aoa[0]?.includes('Phone'))
    expect(customersSheet.aoa[1][3]).toBe('98XXXXX210')
  })

  test('unmasked export: audit says unmasked and the file holds the full numbers', async () => {
    const user = renderPage()
    await screen.findByText('98XXXXX210')
    await user.click(await screen.findByRole('button', { name: 'Show full numbers' }))
    await screen.findByText('9876543210')
    await user.click(exportBtn())
    await waitFor(() => expect(XLSX.writeFile).toHaveBeenCalled())
    expect(postExportAudit).toHaveBeenCalledWith({ source: 'crm', rows: 2, unmasked: true })
    const customersSheet = sheets.find((s) => s.aoa[0]?.includes('Phone'))
    expect(customersSheet.aoa[1][3]).toBe('9876543210')
  })

  test('if the audit call fails the export still happens and a warning is shown', async () => {
    postExportAudit.mockRejectedValue(new Error('500'))
    const user = renderPage()
    await screen.findByText('98XXXXX210')
    await user.click(exportBtn())
    await waitFor(() => expect(XLSX.writeFile).toHaveBeenCalled())
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/audit/i), expect.anything())
  })
})
