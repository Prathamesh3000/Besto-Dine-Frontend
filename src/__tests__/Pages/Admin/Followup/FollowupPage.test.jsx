import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

let auth
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))

const mocks = vi.hoisted(() => ({
  followupAPI: {
    listCustomers: vi.fn(), getCustomer: vi.fn(), addContact: vi.fn(),
    updateContact: vi.fn(), setConsent: vi.fn(), getConsentText: vi.fn(), logExport: vi.fn(),
    listOffers: vi.fn(), previewSend: vi.fn(), sendOffer: vi.fn(), previewRemind: vi.fn(), remind: vi.fn(),
    listOutbox: vi.fn(), getConfig: vi.fn(), usage: vi.fn(), lookupVoucher: vi.fn(), redeemVoucher: vi.fn(), listVouchers: vi.fn(),
  },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))

import FollowupPage from '@/Pages/Admin/Followup/FollowupPage'
import { formatMonthDay } from '@/Pages/Admin/Followup/followupUtils'

const { followupAPI } = mocks

const mk = (i, over = {}) => ({
  key: `k${i}`, name: `Cust ${i}`, phone: `+91 ******${1000 + i}`, phoneMasked: true, userId: null, source: 'crm',
  lastVisit: '2026-11-01T10:00:00Z', visits: i, totalSpent: 1500 * i, tag: 'Regular',
  birthday: null, anniversary: null,
  consent: { status: 'not_asked', since: null, source: null }, canSend: false, phoneVerified: null, ...over,
})
const GRANTED = mk(1, { birthday: { month: 3, day: 14 }, consent: { status: 'granted', since: '2026-10-01T00:00:00Z', source: 'staff_entry' }, canSend: true })
const ASKED_NOT = mk(2)
const OPTED_OUT = mk(3, { consent: { status: 'suppressed', since: null, source: 'stop_reply' } })

const listReply = (customers, extra = {}) => ({ data: { success: true, customers, total: customers.length, page: 1, limit: 25, canViewFullPhone: false, ...extra } })

function setAuth(over = {}) {
  auth = { hasPermission: () => true, hasFeature: () => true, user: { role: 'admin' }, ...over }
}
const renderPage = () => render(<MemoryRouter><FollowupPage /></MemoryRouter>)
const lastParams = () => followupAPI.listCustomers.mock.calls.at(-1)[0]

beforeEach(() => {
  vi.clearAllMocks()
  setAuth()
  followupAPI.listCustomers.mockResolvedValue(listReply([GRANTED, ASKED_NOT, OPTED_OUT]))
  followupAPI.getConsentText.mockResolvedValue({ data: { success: true, version: 'v1', text: 'Customer agreed to receive offers (v1 wording).' } })
})

describe('Followup customers tab - list', () => {
  test('renders masked phones, birthday, spend and consent badges', async () => {
    renderPage()
    expect(await screen.findByText('Cust 1')).toBeInTheDocument()
    expect(screen.getByText('+91 ******1001')).toBeInTheDocument()
    expect(screen.getByText('14 Mar')).toBeInTheDocument()
    expect(screen.getByText('₹1,500')).toBeInTheDocument()
    const table = within(screen.getByRole('table'))
    expect(table.getByText('Opted in')).toBeInTheDocument()
    expect(table.getByText('Not asked')).toBeInTheDocument()
    // suppressed shows as Opted out
    expect(table.getByText('Opted out')).toBeInTheDocument()
    expect(followupAPI.listCustomers.mock.calls[0][0]).toMatchObject({ filter: 'all', page: 1, limit: 25, sort: 'lastVisit', order: 'desc' })
    expect(lastParams()).not.toHaveProperty('unmask')
  })

  test('formatMonthDay', () => {
    expect(formatMonthDay({ month: 3, day: 14 })).toBe('14 Mar')
    expect(formatMonthDay(null)).toBe('-')
  })

  test('lock icon only on rows that cannot be sent offers', async () => {
    renderPage()
    await screen.findByText('Cust 1')
    expect(screen.queryByTestId('lock-k1')).toBeNull()
    expect(screen.getByTestId('lock-k2')).toHaveAttribute('title', 'Cannot be sent offers: no consent')
    expect(screen.getByTestId('lock-k3')).toBeInTheDocument()
  })

  test('Send offer button is disabled until a row is selected, then shows the can-receive count', async () => {
    renderPage()
    await screen.findByText('Cust 1')
    const btn = screen.getByRole('button', { name: 'Send offer' })
    expect(btn).toBeDisabled()
    fireEvent.click(screen.getAllByLabelText(/^Select Cust/)[0])
    expect(btn).not.toBeDisabled()
    fireEvent.click(screen.getByLabelText('Select Cust 2'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2 selected')
    expect(screen.getByTestId('can-receive')).toHaveTextContent('1 can receive offers')
  })

  test('select all matching sends the current list filters to the drawer preview', async () => {
    followupAPI.listCustomers.mockResolvedValue(listReply([GRANTED, ASKED_NOT], { total: 80 }))
    followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: [{ _id: 'o1', title: 'Promo', status: 'active' }] } })
    followupAPI.previewSend.mockResolvedValue({ data: { success: true, counts: { eligible: 5 } } })
    renderPage()
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getByRole('button', { name: 'Lapsed' }))
    await waitFor(() => expect(lastParams().filter).toBe('lapsed'))
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getByLabelText('Select all on this page'))
    fireEvent.click(within(screen.getByTestId('select-all-banner')).getByRole('button', { name: 'Select all 80 matching' }))
    expect(screen.getByTestId('can-receive')).toHaveTextContent('server will skip people who did not opt in')
    fireEvent.click(screen.getByRole('button', { name: 'Send offer' }))
    const dlg = await screen.findByRole('dialog', { name: 'Send offer' })
    fireEvent.click(await within(dlg).findByLabelText(/Promo/))
    await waitFor(() => expect(followupAPI.previewSend).toHaveBeenCalledWith('o1', { allMatching: true, filter: { filter: 'lapsed', lapsedDays: 30, search: '' } }))
  })

  test('after queuing, "Go to Send log" switches the page to the Send log tab', async () => {
    followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: [{ _id: 'o1', title: 'Promo', status: 'active' }] } })
    followupAPI.previewSend.mockResolvedValue({ data: { success: true, counts: { eligible: 1 } } })
    followupAPI.sendOffer.mockResolvedValue({ data: { success: true, preview: false, queued: 1, items: [] } })
    followupAPI.listOutbox.mockResolvedValue({ data: { success: true, items: [], total: 0, page: 1, limit: 25 } })
    followupAPI.getConfig.mockResolvedValue({ data: { success: true, config: { dailyCap: 200 }, window: { open: true }, usage: { waLinkOpened: 0, dailyCap: 200 } } })
    followupAPI.usage.mockResolvedValue({ data: { success: true, usage: { waLinkOpened: 0, dailyCap: 200, windowOpen: true } } })
    renderPage()
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getAllByLabelText(/^Select Cust/)[0])
    fireEvent.click(screen.getByRole('button', { name: 'Send offer' }))
    const dlg = await screen.findByRole('dialog', { name: 'Send offer' })
    fireEvent.click(await within(dlg).findByLabelText(/Promo/))
    fireEvent.click(await within(dlg).findByRole('button', { name: /Confirm and queue 1/ }))
    fireEvent.click(await within(dlg).findByRole('button', { name: 'Go to Send log' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Send log', selected: true })).toBeInTheDocument())
    await waitFor(() => expect(followupAPI.listOutbox).toHaveBeenCalled())
  })

  test('three primary tabs plus Campaigns and More dropdowns', async () => {
    renderPage()
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Customers', 'Due soon', 'Offers', 'Campaigns', 'More'])
    fireEvent.click(screen.getByRole('tab', { name: 'More' }))
    expect(screen.getByRole('tab', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Redeem' })).toBeInTheDocument()
  })
})

describe('Followup customers tab - filters, search, paging', () => {
  test('filter chip changes the query and resets to page 1', async () => {
    renderPage()
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getByRole('button', { name: 'Birthday this month' }))
    await waitFor(() => expect(lastParams().filter).toBe('birthdayThisMonth'))
    expect(lastParams().page).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Opted in' }))
    await waitFor(() => expect(lastParams().filter).toBe('optedIn'))
  })

  test('lapsed shows a days input (default 30) and sends lapsedDays', async () => {
    renderPage()
    await screen.findByText('Cust 1')
    expect(screen.queryByLabelText('Lapsed days')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Lapsed' }))
    const input = await screen.findByLabelText('Lapsed days')
    expect(input.value).toBe('30')
    await waitFor(() => expect(lastParams()).toMatchObject({ filter: 'lapsed', lapsedDays: 30 }))
    fireEvent.change(input, { target: { value: '60' } })
    await waitFor(() => expect(lastParams().lapsedDays).toBe(60))
  })

  test('search is debounced and sent as `search`', async () => {
    renderPage()
    await screen.findByText('Cust 1')
    const before = followupAPI.listCustomers.mock.calls.length
    fireEvent.change(screen.getByLabelText('Search customers'), { target: { value: 'asha' } })
    fireEvent.change(screen.getByLabelText('Search customers'), { target: { value: 'ashal' } })
    expect(followupAPI.listCustomers.mock.calls.length).toBe(before)
    await waitFor(() => expect(lastParams().search).toBe('ashal'))
    expect(followupAPI.listCustomers.mock.calls.length).toBe(before + 1)
  })

  test('pagination requests the next page and sort is passed through', async () => {
    followupAPI.listCustomers.mockResolvedValue(listReply([GRANTED], { total: 60 }))
    renderPage()
    await screen.findByText('Cust 1')
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(lastParams().page).toBe(2))
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'spend' } })
    await waitFor(() => expect(lastParams()).toMatchObject({ sort: 'spend', page: 1 }))
  })

  test('Show full numbers toggle only when the server says canViewFullPhone, then sends unmask=true', async () => {
    renderPage()
    await screen.findByText('Cust 1')
    expect(screen.queryByLabelText('Show full numbers')).toBeNull()
  })

  test('toggle appears when canViewFullPhone and re-queries with unmask', async () => {
    followupAPI.listCustomers.mockResolvedValue(listReply([GRANTED], { canViewFullPhone: true }))
    renderPage()
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getByLabelText('Show full numbers'))
    await waitFor(() => expect(lastParams().unmask).toBe(true))
  })
})

describe('Followup customers tab - selection', () => {
  test('select one, page, then all matching with a count', async () => {
    followupAPI.listCustomers.mockResolvedValue(listReply([GRANTED, ASKED_NOT], { total: 80 }))
    renderPage()
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getByLabelText('Select Cust 1'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('1 selected')
    fireEvent.click(screen.getByLabelText('Select all on this page'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2 selected')
    const banner = screen.getByTestId('select-all-banner')
    fireEvent.click(within(banner).getByRole('button', { name: 'Select all 80 matching' }))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('80 selected')
    expect(screen.getByTestId('all-matching-banner')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(screen.queryByTestId('selected-count')).toBeNull()
  })
})

describe('Followup add customer modal', () => {
  const open = async () => {
    renderPage()
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getByRole('button', { name: /add customer/i }))
    return screen.findByRole('dialog', { name: 'Add customer' })
  }
  const fill = (dlg) => {
    fireEvent.change(within(dlg).getByLabelText(/^Name/), { target: { value: 'Ravi' } })
    fireEvent.change(within(dlg).getByLabelText(/Mobile number/), { target: { value: '98765 43210' } })
  }

  test('consent box is never pre-ticked, wording comes from the server, agreed=false by default', async () => {
    followupAPI.addContact.mockResolvedValue({ data: { success: true, customer: GRANTED } })
    const dlg = await open()
    const box = within(dlg).getByLabelText(/Customer agreed to receive offers on WhatsApp and SMS/)
    expect(box).not.toBeChecked()
    expect(await within(dlg).findByTestId('consent-text')).toHaveTextContent('v1 wording')
    fill(dlg)
    fireEvent.click(within(dlg).getByRole('button', { name: 'Add customer' }))
    await waitFor(() => expect(followupAPI.addContact).toHaveBeenCalled())
    expect(followupAPI.addContact.mock.calls[0][0]).toEqual({ name: 'Ravi', phone: '9876543210', agreed: false })
  })

  test('agreed=true only when ticked, with optional birthday', async () => {
    followupAPI.addContact.mockResolvedValue({ data: { success: true, customer: GRANTED } })
    const dlg = await open()
    fill(dlg)
    fireEvent.click(within(dlg).getByLabelText(/Customer agreed to receive offers/))
    fireEvent.change(within(dlg).getByLabelText('Birthday month'), { target: { value: '3' } })
    fireEvent.change(within(dlg).getByLabelText('Birthday day'), { target: { value: '14' } })
    fireEvent.click(within(dlg).getByRole('button', { name: 'Add customer' }))
    await waitFor(() => expect(followupAPI.addContact).toHaveBeenCalled())
    expect(followupAPI.addContact.mock.calls[0][0]).toEqual({ name: 'Ravi', phone: '9876543210', agreed: true, birthday: { month: 3, day: 14 } })
  })

  test('invalid mobile blocks the save', async () => {
    const dlg = await open()
    fireEvent.change(within(dlg).getByLabelText(/^Name/), { target: { value: 'Ravi' } })
    fireEvent.change(within(dlg).getByLabelText(/Mobile number/), { target: { value: '12345' } })
    fireEvent.click(within(dlg).getByRole('button', { name: 'Add customer' }))
    expect(await within(dlg).findByText(/10 digits/)).toBeInTheDocument()
    expect(followupAPI.addContact).not.toHaveBeenCalled()
  })
})

describe('Followup customer drawer', () => {
  const openDrawer = async (customer) => {
    followupAPI.getCustomer.mockResolvedValue({ data: { success: true, customer } })
    renderPage()
    await screen.findByText('Cust 1')
    fireEvent.click(screen.getByRole('button', { name: customer.name }))
    return screen.findByRole('dialog', { name: 'Customer details' })
  }

  test('suppressed customer: opt-in message, no grant button', async () => {
    const dlg = await openDrawer({ ...OPTED_OUT, consentHistory: [] })
    expect(await within(dlg).findByTestId('suppressed-note')).toHaveTextContent('Customer opted out. They must opt in themselves.')
    expect(within(dlg).queryByRole('button', { name: 'Customer agreed' })).toBeNull()
  })

  test('not asked: grant button works and dates are disabled until consent', async () => {
    const user = userEvent.setup()
    const dlg = await openDrawer({ ...ASKED_NOT, consentHistory: [] })
    expect(await within(dlg).findByRole('button', { name: 'Customer agreed' })).toBeInTheDocument()
    expect(within(dlg).getByLabelText('Birthday month')).toBeDisabled()
    followupAPI.setConsent.mockResolvedValue({ data: { success: true, customer: { ...GRANTED, name: 'Cust 2', consentHistory: [] } } })
    await user.click(within(dlg).getByRole('button', { name: 'Customer agreed' }))
    await waitFor(() => expect(followupAPI.setConsent).toHaveBeenCalledWith('k2', 'granted'))
    await waitFor(() => expect(within(dlg).getByLabelText('Birthday month')).not.toBeDisabled())
  })

  test('granted: shows history incl. who entered, can withdraw and save dates', async () => {
    const user = userEvent.setup()
    const dlg = await openDrawer({ ...GRANTED, consentHistory: [{ action: 'granted', source: 'staff_entry', at: '2026-10-01T00:00:00Z', textVersion: 'v1', enteredByName: 'Meena' }] })
    expect(await within(dlg).findByTestId('consent-history')).toHaveTextContent('entered by Meena')
    expect(within(dlg).queryByRole('button', { name: 'Customer agreed' })).toBeNull()
    followupAPI.updateContact.mockResolvedValue({ data: { success: true, customer: { ...GRANTED, consentHistory: [] } } })
    fireEvent.change(within(dlg).getByLabelText('Anniversary month'), { target: { value: '11' } })
    fireEvent.change(within(dlg).getByLabelText('Anniversary day'), { target: { value: '2' } })
    await user.click(within(dlg).getByRole('button', { name: 'Save dates' }))
    await waitFor(() => expect(followupAPI.updateContact).toHaveBeenCalledWith('k1', { birthday: { month: 3, day: 14 }, anniversary: { month: 11, day: 2 } }))
    followupAPI.setConsent.mockResolvedValue({ data: { success: true, customer: { ...ASKED_NOT, consent: { status: 'withdrawn' }, consentHistory: [] } } })
    await user.click(within(dlg).getByRole('button', { name: 'Customer asked to stop' }))
    await waitFor(() => expect(followupAPI.setConsent).toHaveBeenCalledWith('k1', 'withdrawn'))
  })
})

describe('Followup gating', () => {
  test('locked plan shows the locked screen and makes no API call', () => {
    setAuth({ hasFeature: () => false })
    renderPage()
    expect(followupAPI.listCustomers).not.toHaveBeenCalled()
    expect(screen.queryByRole('tab', { name: 'Customers' })).toBeNull()
  })

  test('missing permission shows a message and makes no API call', () => {
    setAuth({ hasPermission: () => false })
    renderPage()
    expect(screen.getByTestId('followup-no-permission')).toBeInTheDocument()
    expect(followupAPI.listCustomers).not.toHaveBeenCalled()
  })
})
