import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  followupAPI: {
    listAutomations: vi.fn(), saveAutomation: vi.fn(), previewAutomation: vi.fn(), runAutomations: vi.fn(),
    automationLog: vi.fn(), listOffers: vi.fn(), getConfig: vi.fn(),
  },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))

import AutomationsTab from '@/Pages/Admin/Followup/AutomationsTab'
import { validateAutomation, buildPayload, isHttps } from '@/Pages/Admin/Followup/automationUtils'
const { followupAPI } = mocks

const DEFAULTS = {
  birthday: { daysBefore: 0 }, anniversary: { daysBefore: 0 }, inactive: { inactiveDays: 30, cooldownDays: 90 },
  code_expiry: { daysBefore: 2 }, first_visit: { delayHours: 3, reviewUrl: '' },
}
const mk = (type, over = {}) => ({ type, label: type, enabled: false, offerId: null, templateKey: `auto_${type}`, params: DEFAULTS[type], lastRunAt: null, lastRun: null, ...over })
const reply = (over = {}, autos) => ({ data: { success: true, mode: 'whatsapp_link', canAutoSend: false, automations: autos || ['birthday', 'anniversary', 'inactive', 'code_expiry', 'first_visit'].map(t => mk(t)), ...over } })
const OFFERS = [{ _id: 'o1', title: 'Diwali 20% off', status: 'active' }, { _id: 'o2', title: 'Lunch combo', status: 'active' }]
const card = (t) => within(screen.getByTestId(`card-${t}`))
const err400 = (message) => ({ response: { status: 400, data: { success: false, code: 'AUTOMATION_INVALID', message } } })

beforeEach(() => {
  vi.clearAllMocks()
  followupAPI.listAutomations.mockResolvedValue(reply())
  followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: OFFERS } })
  followupAPI.automationLog.mockResolvedValue({ data: { success: true, items: [], total: 0, page: 1, limit: 10 } })
  followupAPI.getConfig.mockResolvedValue({ data: { success: true, config: { mode: 'whatsapp_link' } } })
  followupAPI.saveAutomation.mockImplementation((type, body) => Promise.resolve({ data: { success: true, automation: mk(type, body) } }))
})
afterEach(() => vi.restoreAllMocks())

const ready = async () => { render(<AutomationsTab onNavigate={ready.nav} />); await screen.findByTestId('card-birthday') }
ready.nav = vi.fn()

describe('AutomationsTab', () => {
  test('renders intro, five cards with titles and descriptions', async () => {
    await ready()
    expect(screen.getByText('Set a rule once. BestoDine queues the message for you.')).toBeInTheDocument()
    for (const t of ['birthday', 'anniversary', 'inactive', 'code_expiry', 'first_visit']) expect(screen.getByTestId(`card-${t}`)).toBeInTheDocument()
    expect(screen.getByText('Win back customers who have not visited for a while.')).toBeInTheDocument()
    expect(screen.getByText('Thank new customers and ask for a Google review.')).toBeInTheDocument()
    expect(screen.getByText('Remind customers whose offer code is about to expire.')).toBeInTheDocument()
    expect(card('birthday').getByRole('option', { name: 'on the day' })).toBeInTheDocument()
    expect(card('birthday').getByTestId('template-birthday')).toHaveTextContent('Auto birthday')
  })

  test('link mode status strip points to Settings', async () => {
    await ready()
    expect(screen.getByTestId('auto-status')).toHaveTextContent('Your sending mode is WhatsApp link, so automations prepare messages that wait in the Send log for you to open.')
    fireEvent.click(within(screen.getByTestId('auto-status')).getByRole('button'))
    expect(ready.nav).toHaveBeenCalledWith('settings')
  })

  test('automatic and test mode status strips', async () => {
    followupAPI.listAutomations.mockResolvedValue(reply({ mode: 'whatsapp', canAutoSend: true }))
    const { unmount } = render(<AutomationsTab />)
    await waitFor(() => expect(screen.getByTestId('auto-status')).toHaveTextContent('Messages are sent automatically'))
    unmount()
    followupAPI.listAutomations.mockResolvedValue(reply({ mode: 'mock', canAutoSend: true }))
    render(<AutomationsTab />)
    await waitFor(() => expect(screen.getByTestId('auto-status')).toHaveTextContent('Test mode: nothing real is sent'))
  })

  test('switch is blocked with an explanation until an offer is chosen, then enabling saves the payload', async () => {
    await ready()
    const sw = card('birthday').getByTestId('switch-birthday')
    expect(sw).toBeDisabled()
    expect(card('birthday').getByTestId('blocked-birthday')).toHaveTextContent('Choose the offer')
    fireEvent.change(card('birthday').getByLabelText('Offer'), { target: { value: 'o1' } })
    expect(sw).not.toBeDisabled()
    fireEvent.click(sw)
    fireEvent.change(card('birthday').getByLabelText('Send'), { target: { value: '3' } })
    fireEvent.click(card('birthday').getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(followupAPI.saveAutomation).toHaveBeenCalledWith('birthday', { enabled: true, params: { daysBefore: 3 }, offerId: 'o1' }))
    expect(await card('birthday').findByRole('status')).toHaveTextContent('Saved')
  })

  test('save payloads: anniversary, inactive, code expiry, first visit', async () => {
    await ready()
    fireEvent.change(card('anniversary').getByLabelText('Offer'), { target: { value: 'o2' } })
    fireEvent.click(card('anniversary').getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(followupAPI.saveAutomation).toHaveBeenCalledWith('anniversary', { enabled: false, params: { daysBefore: 0 }, offerId: 'o2' }))

    fireEvent.change(card('inactive').getByLabelText('Offer'), { target: { value: 'o1' } })
    fireEvent.change(card('inactive').getByLabelText('Not visited for (days)'), { target: { value: '45' } })
    fireEvent.change(card('inactive').getByLabelText(/Do not message the same customer again/), { target: { value: '120' } })
    fireEvent.click(card('inactive').getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(followupAPI.saveAutomation).toHaveBeenCalledWith('inactive', { enabled: false, params: { inactiveDays: 45, cooldownDays: 120 }, offerId: 'o1' }))

    fireEvent.change(card('code_expiry').getByLabelText(/Remind/), { target: { value: '5' } })
    fireEvent.click(card('code_expiry').getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(followupAPI.saveAutomation).toHaveBeenCalledWith('code_expiry', { enabled: false, params: { daysBefore: 5 } }))

    fireEvent.change(card('first_visit').getByLabelText('Send after (hours)'), { target: { value: '6' } })
    fireEvent.change(card('first_visit').getByLabelText('Google review link'), { target: { value: ' https://g.page/r/abc ' } })
    fireEvent.click(card('first_visit').getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(followupAPI.saveAutomation).toHaveBeenCalledWith('first_visit', { enabled: false, params: { delayHours: 6, reviewUrl: 'https://g.page/r/abc' } }))
  })

  test('first visit needs an https review link; nothing is sent to the server when invalid', async () => {
    await ready()
    fireEvent.click(card('first_visit').getByRole('button', { name: 'Save' }))
    expect(await card('first_visit').findByText('Add your Google review link.')).toBeInTheDocument()
    fireEvent.change(card('first_visit').getByLabelText('Google review link'), { target: { value: 'http://g.page/x' } })
    fireEvent.click(card('first_visit').getByRole('button', { name: 'Save' }))
    expect(await card('first_visit').findByText('The review link must start with https://')).toBeInTheDocument()
    expect(followupAPI.saveAutomation).not.toHaveBeenCalled()
  })

  test('offer is required for birthday save', async () => {
    await ready()
    fireEvent.click(card('birthday').getByRole('button', { name: 'Save' }))
    expect(await card('birthday').findByText('Choose the offer this message carries.')).toBeInTheDocument()
    expect(followupAPI.saveAutomation).not.toHaveBeenCalled()
  })

  test('no offers: message with link to Offers tab', async () => {
    followupAPI.listOffers.mockResolvedValue({ data: { success: true, offers: [] } })
    await ready()
    expect(card('birthday').getByTestId('no-offers-birthday')).toHaveTextContent('Create an offer first')
    fireEvent.click(card('birthday').getByRole('button', { name: 'Go to Offers' }))
    expect(ready.nav).toHaveBeenCalledWith('offers')
  })

  test('server AUTOMATION_INVALID message shows inline', async () => {
    followupAPI.saveAutomation.mockRejectedValue(err400('That offer is not active any more.'))
    await ready()
    fireEvent.change(card('birthday').getByLabelText('Offer'), { target: { value: 'o1' } })
    fireEvent.click(card('birthday').getByRole('button', { name: 'Save' }))
    expect(await card('birthday').findByTestId('error-birthday')).toHaveTextContent('That offer is not active any more.')
  })

  test('preview shows count, masked sample and skipped reasons in words', async () => {
    followupAPI.listAutomations.mockResolvedValue(reply({}, ['birthday', 'anniversary', 'inactive', 'code_expiry', 'first_visit'].map(t => mk(t, { offerId: 'o1', params: t === 'first_visit' ? { delayHours: 3, reviewUrl: 'https://g.page/x' } : DEFAULTS[t] }))))
    followupAPI.previewAutomation.mockResolvedValue({ data: { success: true, eligible: 7, skipped: { noConsent: 2, suppressed: 1, alreadySent: 3, capped: 4 }, sample: [1, 2, 3, 4, 5, 6].map(i => ({ name: `Cust ${i}`, phoneMasked: '+91 ******123' + i })) } })
    await ready()
    fireEvent.click(card('birthday').getByRole('button', { name: 'Preview' }))
    const p = await screen.findByTestId('preview-birthday')
    expect(followupAPI.previewAutomation).toHaveBeenCalledWith('birthday')
    expect(p).toHaveTextContent('7 customers would get this today')
    expect(p).toHaveTextContent('2 not opted in, 1 opted out (STOP), 3 already sent, 4 message limit reached')
    expect(within(p).getAllByRole('listitem')).toHaveLength(5)
    expect(p).toHaveTextContent('+91 ******1231')
  })

  test('last run line', async () => {
    followupAPI.listAutomations.mockResolvedValue(reply({}, ['birthday', 'anniversary', 'inactive', 'code_expiry', 'first_visit'].map(t => mk(t, t === 'inactive' ? { lastRun: { queued: 4, skipped: 2, at: '2026-12-01T10:00:00Z' } } : {}))))
    await ready()
    expect(card('inactive').getByTestId('lastrun-inactive')).toHaveTextContent(/Last run: 4 queued, 2 skipped \(/)
  })

  test('run now asks first, then shows queued and skipped per type', async () => {
    followupAPI.runAutomations.mockResolvedValue({ data: { success: true, results: [{ type: 'birthday', queued: 3, skipped: 1 }, { type: 'inactive', queued: 0, skipped: 5 }] } })
    const conf = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    expect(conf).toHaveBeenCalledWith('This queues messages for everyone eligible right now.')
    expect(followupAPI.runAutomations).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    const r = await screen.findByTestId('run-result')
    expect(r).toHaveTextContent('Birthday: Queued 3, skipped 1')
    expect(r).toHaveTextContent('Inactive customers: Queued 0, skipped 5')
  })

  test('activity: empty state', async () => {
    await ready()
    expect(await screen.findByTestId('activity-empty')).toBeInTheDocument()
  })

  test('activity table with reasons in words and pagination', async () => {
    const items = (n) => Array.from({ length: 10 }, (_, i) => ({ id: `${n}-${i}`, at: '2026-12-01T10:00:00Z', type: 'birthday', queued: 2, skipped: 3, reasons: { noConsent: 2, capped: 1 } }))
    followupAPI.automationLog.mockImplementation(({ page }) => Promise.resolve({ data: { success: true, items: items(page), total: 25, page, limit: 10 } }))
    await ready()
    const act = await screen.findByTestId('activity')
    await waitFor(() => expect(within(act).getAllByRole('row')).toHaveLength(11))
    expect(act).toHaveTextContent('2 not opted in, 1 message limit reached')
    expect(act).toHaveTextContent('Page 1 of 3')
    fireEvent.click(within(act).getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(followupAPI.automationLog).toHaveBeenLastCalledWith({ page: 2, limit: 10 }))
    await waitFor(() => expect(act).toHaveTextContent('Page 2 of 3'))
  })

  test('never says delivered and shows no unmasked phone', async () => {
    followupAPI.automationLog.mockResolvedValue({ data: { success: true, items: [{ id: 'a', at: '2026-12-01T10:00:00Z', type: 'first_visit', queued: 1, skipped: 0, reasons: {} }], total: 1, page: 1, limit: 10 } })
    await ready()
    await screen.findByText('First visit', { selector: 'td' })
    expect(document.body.textContent).not.toMatch(/deliver/i)
    expect(document.body.textContent).not.toMatch(/\+?\d{10,}/)
  })

  test('load failure shows an error', async () => {
    followupAPI.listAutomations.mockRejectedValue({ response: { data: { message: 'No access' } } })
    render(<AutomationsTab />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No access')
  })
})

describe('automationUtils', () => {
  test('validation ranges and https', () => {
    expect(isHttps('https://a.b/c')).toBe(true)
    expect(isHttps('http://a.b')).toBe(false)
    expect(isHttps('javascript:alert(1)')).toBe(false)
    expect(validateAutomation('inactive', { offerId: 'o', params: { inactiveDays: 13, cooldownDays: 29 } })).toHaveProperty('inactiveDays')
    expect(validateAutomation('inactive', { offerId: 'o', params: { inactiveDays: 14, cooldownDays: 366 } })).toHaveProperty('cooldownDays')
    expect(validateAutomation('code_expiry', { params: { daysBefore: 0 } })).toHaveProperty('daysBefore')
    expect(validateAutomation('code_expiry', { params: { daysBefore: 7 } })).toEqual({})
    expect(validateAutomation('first_visit', { params: { delayHours: 73, reviewUrl: 'https://x.y' } })).toHaveProperty('delayHours')
    expect(buildPayload('code_expiry', { enabled: true, offerId: 'x', params: { daysBefore: '2' } })).toEqual({ enabled: true, params: { daysBefore: 2 } })
  })
})
