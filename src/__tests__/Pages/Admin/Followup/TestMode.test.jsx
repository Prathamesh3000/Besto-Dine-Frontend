import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
const mocks = vi.hoisted(() => ({
  followupAPI: {
    listTemplates: vi.fn(), getConfig: vi.fn(), saveConfig: vi.fn(), usage: vi.fn(), runNow: vi.fn(), simulateInbound: vi.fn(),
    listOutbox: vi.fn(), openLink: vi.fn(), markSent: vi.fn(), cancelOutbox: vi.fn(), requeueOutbox: vi.fn(), listOffers: vi.fn(),
    previewSend: vi.fn(), previewRemind: vi.fn(), sendOffer: vi.fn(), remind: vi.fn(), previewTemplate: vi.fn(),
  },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => ({ hasPermission: () => true, hasFeature: () => true }) }))
vi.mock('@/Components/RequireFeature', () => ({ FeatureLockedScreen: () => null }))
vi.mock('@/Pages/Admin/Followup/CustomersTab', () => ({ default: () => <div>customers</div> }))
vi.mock('@/Pages/Admin/Followup/OffersTab', () => ({ default: () => <div>offers</div> }))
vi.mock('@/Pages/Admin/Followup/RedeemTab', () => ({ default: () => <div>redeem</div> }))

import SettingsTab from '@/Pages/Admin/Followup/SettingsTab'
import LogTab from '@/Pages/Admin/Followup/LogTab'
import SendDrawer from '@/Pages/Admin/Followup/SendDrawer'
import FollowupPage from '@/Pages/Admin/Followup/FollowupPage'
import { statusLabel, statusDetail, skipReasonText } from '@/Pages/Admin/Followup/followupStatus'

const { followupAPI } = mocks
const CONFIG = (mode) => ({ mode, quietStart: '09:00', quietEnd: '21:00', dailyCap: 200, perContactPerDay: 1, perContactPerMonth: 4, maxReminders: 1 })
const cfgReply = (mode = 'whatsapp_link') => ({ data: { success: true, config: CONFIG(mode), window: { open: true, timezone: 'Asia/Kolkata' }, usage: { waLinkOpened: 3, dailyCap: 200 } } })
const usageReply = (month, mode = 'whatsapp_link') => ({ data: { success: true, mode, usage: { waLinkOpened: 3, dailyCap: 200, month } } })
const month = (o = {}) => ({ period: '2026-12', used: 40, limit: 100, remaining: 60, providerChannel: true, ...o })
const PH = ['name', 'offer', 'code']

function setup({ mode = 'whatsapp_link', m = month() } = {}) {
  followupAPI.listTemplates.mockResolvedValue({ data: { success: true, templates: [{ key: 'offer', body: 'Hi {name} {code} STOP', isDefault: true, placeholders: PH }] } })
  followupAPI.getConfig.mockResolvedValue(cfgReply(mode))
  followupAPI.usage.mockResolvedValue(usageReply(m, mode))
  followupAPI.previewTemplate.mockResolvedValue({ data: { text: 'x' } })
  followupAPI.listOffers.mockResolvedValue({ data: { offers: [{ _id: 'o1', title: 'Diwali', status: 'active' }] } })
}
beforeEach(() => { vi.clearAllMocks(); vi.restoreAllMocks() })

const loadSettings = async () => { render(<SettingsTab />); await screen.findByText('Offer message') }

describe('Settings: sending mode', () => {
  test('switching to test mode asks first, declining does nothing, accepting saves mode', async () => {
    setup()
    await loadSettings()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    followupAPI.saveConfig.mockResolvedValue({ data: { success: true, config: CONFIG('mock') } })
    const test = screen.getByRole('radio', { name: /Test mode \(nothing is sent to anyone\)/ })
    expect(screen.getByRole('radio', { name: /WhatsApp link \(you tap send\)/ })).toBeChecked()
    fireEvent.click(test)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    expect(followupAPI.saveConfig).not.toHaveBeenCalled()
    fireEvent.click(test)
    await waitFor(() => expect(followupAPI.saveConfig).toHaveBeenCalledWith({ mode: 'mock' }))
    await waitFor(() => expect(screen.getByTestId('test-tools')).toBeInTheDocument())
  })

  test('test mode option is disabled with the reason when the plan limit is 0', async () => {
    setup({ m: month({ limit: 0, used: 0, remaining: 0, providerChannel: false }) })
    await loadSettings()
    await waitFor(() => expect(screen.getByTestId('mode-disabled-note')).toHaveTextContent('Your plan does not include provider messages (test mode and WhatsApp/SMS sending are unavailable)'))
    expect(screen.getByRole('radio', { name: /Test mode/ })).toBeDisabled()
  })

  test('month usage with progress bar; quota used up message', async () => {
    setup()
    await loadSettings()
    await waitFor(() => expect(screen.getByTestId('month-usage')).toHaveTextContent('This month: 40 / 100'))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40')
    expect(screen.getByText(/Opened today: 3 of 200/)).toBeInTheDocument()
    expect(screen.queryByTestId('quota-used-up')).toBeNull()
  })

  test('quota used up says rows will be skipped', async () => {
    setup({ m: month({ used: 100, remaining: 0 }) })
    await loadSettings()
    expect(await screen.findByTestId('quota-used-up')).toHaveTextContent(/used up.*skipped/)
  })

  test('test tools are hidden in link mode', async () => {
    setup()
    await loadSettings()
    expect(screen.queryByTestId('test-tools')).toBeNull()
  })
})

describe('Settings: test mode tools', () => {
  test('process queue now shows counts', async () => {
    setup({ mode: 'mock' })
    await loadSettings()
    followupAPI.runNow.mockResolvedValue({ data: { success: true, processed: 5, sent: 3, retrying: 1, failed: 0, skipped: 1 } })
    fireEvent.click(await screen.findByRole('button', { name: 'Process queue now' }))
    expect(await screen.findByTestId('run-now-result')).toHaveTextContent('Processed 5: 3 sent (test), 1 retrying, 0 failed, 1 skipped.')
  })

  test('run-now refusal is shown', async () => {
    setup({ mode: 'mock' })
    await loadSettings()
    followupAPI.runNow.mockRejectedValue({ response: { data: { code: 'NOT_MOCK_MODE', message: 'Not in test mode' } } })
    fireEvent.click(await screen.findByRole('button', { name: 'Process queue now' }))
    expect(await screen.findByText('Not in test mode')).toBeInTheDocument()
  })

  test('simulate a reply: STOP default, handled and ignored results', async () => {
    setup({ mode: 'mock' })
    await loadSettings()
    const form = await screen.findByRole('form', { name: 'Simulate a customer reply' })
    expect(within(form).getByLabelText('Reply text')).toHaveValue('STOP')
    fireEvent.change(within(form).getByLabelText('Customer phone'), { target: { value: '9876543210' } })
    followupAPI.simulateInbound.mockResolvedValueOnce({ data: { success: true, handled: true } })
    fireEvent.click(within(form).getByRole('button', { name: 'Simulate reply' }))
    expect(await screen.findByTestId('simulate-result')).toHaveTextContent('STOP recorded: this customer will not be messaged')
    expect(followupAPI.simulateInbound).toHaveBeenCalledWith('9876543210', 'STOP')
    followupAPI.simulateInbound.mockResolvedValueOnce({ data: { success: true, handled: false } })
    fireEvent.change(within(form).getByLabelText('Reply text'), { target: { value: 'hello' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Simulate reply' }))
    await waitFor(() => expect(screen.getByTestId('simulate-result')).toHaveTextContent('Ignored'))
  })
})

describe('Follow-up page banner', () => {
  test('banner shows only in test mode', async () => {
    setup({ mode: 'mock' })
    const { unmount } = render(<FollowupPage />)
    expect(await screen.findByText('Test mode: no real messages are sent')).toBeInTheDocument()
    unmount()
    setup()
    render(<FollowupPage />)
    await waitFor(() => expect(followupAPI.getConfig).toHaveBeenCalled())
    expect(screen.queryByTestId('test-mode-banner')).toBeNull()
  })
})

describe('SendDrawer in test mode', () => {
  test('button says Queue for test sending and a note says nothing real is sent', async () => {
    setup({ mode: 'mock' })
    followupAPI.previewSend.mockResolvedValue({ data: { counts: { eligible: 2 } } })
    followupAPI.sendOffer.mockResolvedValue({ data: { queued: 2 } })
    render(<SendDrawer open onClose={() => {}} selection={{ contactKeys: ['a', 'b'] }} count={2} onDone={() => {}} />)
    expect(await screen.findByTestId('send-test-note')).toHaveTextContent('nothing real is sent')
    fireEvent.click(await screen.findByRole('radio'))
    const btn = await screen.findByRole('button', { name: 'Queue for test sending (2)' })
    await waitFor(() => expect(btn).not.toBeDisabled())
    fireEvent.click(btn)
    expect(await screen.findByTestId('send-result')).toHaveTextContent('Queued for test sending. Nothing real is sent')
  })
})

const row = (id, over = {}) => ({
  id, offerId: 'o1', offerTitle: 'Diwali', key: `k${id}`, name: `Cust ${id}`, phone: '+91 ******1234', channel: 'mock', kind: 'send', reminderNumber: 0,
  status: 'pending', attempts: 0, nextAttemptAt: null, skipReason: null, errorCode: null, createdAt: '2026-12-01T10:00:00Z', openedAt: null, sentAt: null, ...over,
})

describe('LogTab statuses', () => {
  const future = new Date(Date.now() + 3600e3).toISOString()
  const rows = [
    row(1), row(2, { status: 'claimed' }), row(3, { channel: 'whatsapp_link', status: 'ready' }),
    row(4, { channel: 'whatsapp_link', status: 'opened', openedAt: '2026-12-01T11:00:00Z' }),
    row(5, { status: 'sent', sentAt: '2026-12-01T12:00:00Z' }), row(6, { channel: 'whatsapp_link', status: 'sent', sentAt: '2026-12-01T12:00:00Z' }),
    row(7, { status: 'failed', attempts: 3, errorCode: 'PROVIDER_DOWN' }), row(8, { status: 'pending', attempts: 1, nextAttemptAt: future }),
    row(9, { status: 'skipped', skipReason: 'QUOTA_EXHAUSTED' }), row(10, { status: 'skipped', skipReason: 'QUOTA_NOT_INCLUDED' }),
    row(11, { status: 'skipped', skipReason: 'NO_CONSENT' }), row(12, { status: 'skipped', skipReason: 'SUPPRESSED' }),
    row(13, { status: 'skipped', skipReason: 'QUIET_HOURS' }), row(14, { status: 'cancelled' }),
  ]
  beforeEach(() => {
    setup({ mode: 'mock' })
    followupAPI.listOutbox.mockResolvedValue({ data: { items: rows, total: rows.length } })
  })

  test('labels, retry, attempts and skip reasons; never "delivered"', async () => {
    const { container } = render(<LogTab />)
    await screen.findByText('Cust 1')
    const t = (id) => screen.getByTestId(`status-${id}`).textContent
    expect([t(1), t(2), t(3), t(4), t(5), t(6), t(7), t(9), t(14)]).toEqual(['Queued', 'Sending', 'Queued', 'Opened', 'Sent (test)', 'Marked sent', 'Failed', 'Skipped', 'Cancelled'])
    expect(screen.getByTestId('detail-7')).toHaveTextContent('After 3 attempts')
    expect(screen.getByTestId('detail-8')).toHaveTextContent(/Retrying .*attempt 1/)
    expect(screen.getByTestId('detail-9')).toHaveTextContent('monthly message quota is used up')
    expect(screen.getByTestId('detail-10')).toHaveTextContent('does not include provider messages')
    expect(screen.getByTestId('detail-11')).toHaveTextContent('not agreed')
    expect(screen.getByTestId('detail-12')).toHaveTextContent('opted out')
    expect(screen.getByTestId('detail-13')).toHaveTextContent('sending hours')
    expect(screen.getByTestId('channel-1')).toHaveTextContent('Test')
    expect(screen.getByTestId('channel-3')).toHaveTextContent('WhatsApp link')
    // 'Delivered' exists only as a status filter option (real WhatsApp rows); never in mock or wa.me rows.
    expect(container.querySelector('table').textContent).not.toMatch(/deliver/i)
  })

  test('mock rows hide Open and Mark sent; Cancel stays for pending; link rows keep all actions', async () => {
    render(<LogTab />)
    await screen.findByText('Cust 1')
    const r1 = within(screen.getByTestId('row-1'))
    expect(r1.queryByRole('button', { name: 'Open WhatsApp' })).toBeNull()
    expect(r1.queryByRole('button', { name: 'Mark sent' })).toBeNull()
    expect(r1.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    const r4 = within(screen.getByTestId('row-4'))
    expect(r4.getByRole('button', { name: 'Open WhatsApp' })).toBeInTheDocument()
    expect(r4.getByRole('button', { name: 'Mark sent' })).toBeInTheDocument()
    expect(within(screen.getByTestId('row-5')).queryByRole('button')).toBeNull()
  })

  test('filter offers the new statuses and passes them through', async () => {
    render(<LogTab />)
    await screen.findByText('Cust 1')
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'skipped' } })
    await waitFor(() => expect(followupAPI.listOutbox).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'skipped' })))
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'pending' } })
    await waitFor(() => expect(followupAPI.listOutbox).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'pending' })))
    expect(screen.getByText(/Test mode: messages are queued/)).toBeInTheDocument()
  })

  test('helpers', () => {
    expect(statusLabel({ status: 'sent', channel: 'mock' })).toBe('Sent (test)')
    expect(statusLabel({ status: 'sent' })).toBe('Marked sent')
    expect(skipReasonText('DAILY_CAP')).toMatch(/daily/)
    expect(skipReasonText('SOMETHING_NEW')).toBe('Something new')
    expect(statusDetail({ status: 'pending', attempts: 1, nextAttemptAt: new Date(Date.now() - 1000).toISOString() })).toBe('')
  })
})

describe('no "deliver" wording in the Settings tab or the send drawer', () => {
  test('settings (test mode)', async () => {
    setup({ mode: 'mock', m: month({ used: 100, remaining: 0 }) })
    const { container } = render(<SettingsTab />)
    await screen.findByText('Offer message')
    await screen.findByTestId('quota-used-up')
    expect(container.textContent).not.toMatch(/deliver/i)
  })
})

describe('SendDrawer in automatic WhatsApp mode', () => {
  test('says messages are queued for automatic sending, not that you must open each one', async () => {
    setup({ mode: 'whatsapp' })
    followupAPI.previewSend.mockResolvedValue({ data: { counts: { eligible: 1 } } })
    followupAPI.sendOffer.mockResolvedValue({ data: { queued: 1 } })
    render(<SendDrawer open onClose={() => {}} selection={{ contactKeys: ['a'] }} count={1} onDone={() => {}} />)
    expect(await screen.findByTestId('send-auto-note')).toHaveTextContent('from your own WhatsApp number')
    fireEvent.click(await screen.findByRole('radio'))
    fireEvent.click(await screen.findByRole('button', { name: /Confirm and queue 1/ }))
    expect(await screen.findByText('1 message is queued in the Send log')).toBeInTheDocument()
    expect(screen.getByText(/Queued for automatic sending from your WhatsApp number/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/Open each one|press send in WhatsApp/)
  })
})
