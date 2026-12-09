import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
const mocks = vi.hoisted(() => ({
  followupAPI: { listTemplates: vi.fn(), getConfig: vi.fn(), saveConfig: vi.fn(), saveTemplate: vi.fn(), resetTemplate: vi.fn(), previewTemplate: vi.fn() },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))

import SettingsTab from '@/Pages/Admin/Followup/SettingsTab'
import { timeInRange } from '@/Pages/Admin/Followup/offerUtils'

const { followupAPI } = mocks
const PH = ['name', 'offer', 'code', 'valid_till', 'restaurant']
const TEMPLATES = [
  { key: 'offer', channel: 'whatsapp', body: 'Hi {name}, {offer} code {code}. Reply STOP to opt out.', isDefault: true, placeholders: PH },
  { key: 'reminder', channel: 'whatsapp', body: 'Reminder {name} {code}. Reply STOP.', isDefault: false, placeholders: PH },
]
const CONFIG = { mode: 'wa_link', quietStart: '09:00', quietEnd: '21:00', dailyCap: 200, perContactPerDay: 1, perContactPerMonth: 4, maxReminders: 1 }
const cfgReply = (over = {}) => ({ data: { success: true, config: CONFIG, window: { open: true, nextOpenAt: null, opensAtLabel: null, timezone: 'Asia/Kolkata' }, usage: { day: '2026-12-01', waLinkOpened: 12, dailyCap: 200, remaining: 188 }, ...over } })

beforeEach(() => {
  vi.clearAllMocks()
  followupAPI.listTemplates.mockResolvedValue({ data: { success: true, templates: TEMPLATES } })
  followupAPI.getConfig.mockResolvedValue(cfgReply())
  followupAPI.previewTemplate.mockResolvedValue({ data: { success: true, text: 'Rendered preview text' } })
})
afterEach(() => { vi.useRealTimers() })

const load = async () => { render(<SettingsTab />); await screen.findByText('Offer message') }

describe('Settings tab - templates', () => {
  test('loads both editors and the plain-language help', async () => {
    await load()
    expect(screen.getByLabelText('Offer message text')).toHaveValue(TEMPLATES[0].body)
    expect(screen.getByLabelText('Reminder message text')).toHaveValue(TEMPLATES[1].body)
    expect(screen.getAllByText(/reply STOP/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/code is added automatically/i)).toBeInTheDocument()
  })

  test('chips insert the placeholder at the cursor', async () => {
    await load()
    const ta = screen.getByLabelText('Offer message text')
    ta.focus(); ta.setSelectionRange(3, 3)
    fireEvent.click(screen.getAllByRole('button', { name: 'Insert valid_till' })[0])
    expect(ta).toHaveValue('Hi {valid_till}{name}, {offer} code {code}. Reply STOP to opt out.')
  })

  test('preview is called (debounced) with the key and body and rendered', async () => {
    await load()
    await waitFor(() => expect(screen.getByTestId('preview-offer')).toHaveTextContent('Rendered preview text'))
    expect(followupAPI.previewTemplate).toHaveBeenCalledWith({ key: 'offer', body: TEMPLATES[0].body })
    const n = followupAPI.previewTemplate.mock.calls.length
    const ta = screen.getByLabelText('Offer message text')
    fireEvent.change(ta, { target: { value: 'a' } })
    fireEvent.change(ta, { target: { value: 'ab' } })
    await waitFor(() => expect(followupAPI.previewTemplate).toHaveBeenCalledWith({ key: 'offer', body: 'ab' }))
    expect(followupAPI.previewTemplate).not.toHaveBeenCalledWith({ key: 'offer', body: 'a' })
    expect(followupAPI.previewTemplate.mock.calls.length).toBe(n + 1)
  })

  test('save shows the server TEMPLATE_INVALID message', async () => {
    followupAPI.saveTemplate.mockRejectedValue({ response: { data: { success: false, code: 'TEMPLATE_INVALID', message: 'The message must include {code}.' } } })
    await load()
    fireEvent.change(screen.getByLabelText('Offer message text'), { target: { value: 'Hi {name}' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save message' })[0])
    expect(await screen.findByText('The message must include {code}.')).toBeInTheDocument()
    expect(followupAPI.saveTemplate).toHaveBeenCalledWith('offer', 'Hi {name}')
  })

  test('save success and reset to default', async () => {
    followupAPI.saveTemplate.mockResolvedValue({ data: { success: true, template: { ...TEMPLATES[0], body: 'New {code} STOP', isDefault: false } } })
    followupAPI.resetTemplate.mockResolvedValue({ data: { success: true, template: TEMPLATES[1] } })
    await load()
    fireEvent.change(screen.getByLabelText('Offer message text'), { target: { value: 'New {code} STOP' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Save message' })[0])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Message saved'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset to default' })[1])
    await waitFor(() => expect(followupAPI.resetTemplate).toHaveBeenCalledWith('reminder'))
  })
})

describe('Settings tab - sending rules', () => {
  test('time inputs refuse values outside 09:00 to 21:00', async () => {
    await load()
    const start = screen.getByLabelText(/Quiet hours start/)
    expect(start).toHaveAttribute('min', '09:00')
    expect(start).toHaveAttribute('max', '21:00')
    fireEvent.change(start, { target: { value: '07:30' } })
    expect(start).toHaveValue('09:00')
    expect(screen.getByText(/Choose a time from 09:00 to 21:00/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Quiet hours end/), { target: { value: '22:00' } })
    expect(screen.getByLabelText(/Quiet hours end/)).toHaveValue('21:00')
    expect(timeInRange('21:01')).toBe(false)
    expect(timeInRange('10:00')).toBe(true)
    expect(screen.getByText(/You can narrow this window but not widen it/)).toBeInTheDocument()
  })

  test('save sends only the changed values', async () => {
    followupAPI.saveConfig.mockResolvedValue({ data: { success: true, config: { ...CONFIG, quietStart: '10:00', dailyCap: 100 } } })
    await load()
    fireEvent.change(screen.getByLabelText(/Quiet hours start/), { target: { value: '10:00' } })
    fireEvent.change(screen.getByLabelText(/Messages per day/), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save sending rules' }))
    await waitFor(() => expect(followupAPI.saveConfig).toHaveBeenCalledWith({ quietStart: '10:00', dailyCap: 100 }))
  })

  test('invalid values block the call; reminders limited to 0-2', async () => {
    await load()
    fireEvent.change(screen.getByLabelText(/Reminders per offer/), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save sending rules' }))
    expect(await screen.findByText(/whole number from 0 to 2/)).toBeInTheDocument()
    expect(followupAPI.saveConfig).not.toHaveBeenCalled()
  })

  test('shows the server CONFIG_INVALID message', async () => {
    followupAPI.saveConfig.mockRejectedValue({ response: { data: { success: false, code: 'CONFIG_INVALID', message: 'Daily cap is above your plan limit.' } } })
    await load()
    fireEvent.change(screen.getByLabelText(/Messages per day/), { target: { value: '5000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save sending rules' }))
    expect(await screen.findByText('Daily cap is above your plan limit.')).toBeInTheDocument()
  })
})

describe('Settings tab - today panel and info', () => {
  test('open state with usage', async () => {
    await load()
    const p = screen.getByTestId('today-panel')
    expect(p).toHaveTextContent('Messages can go out now')
    expect(p).toHaveTextContent('Opened today: 12 of 200')
  })

  test('closed state shows when it opens', async () => {
    followupAPI.getConfig.mockResolvedValue(cfgReply({ window: { open: false, nextOpenAt: '2026-12-02T03:30:00Z', opensAtLabel: '9:00 AM', timezone: 'Asia/Kolkata' } }))
    await load()
    expect(screen.getByTestId('today-panel')).toHaveTextContent('Opens at 9:00 AM')
  })

  test('WhatsApp mode info box and no phone numbers', async () => {
    await load()
    expect(screen.getByTestId('whatsapp-mode-info')).toHaveTextContent(/Nothing is sent automatically\. To send from your own WhatsApp number without tapping, connect it below/)
    expect(document.body.textContent).not.toMatch(/\+91|\d{10}/)
  })

  test('load error shows retry', async () => {
    followupAPI.getConfig.mockRejectedValueOnce({ response: { data: { message: 'Down' } } })
    render(<SettingsTab />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Down')
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })) })
    expect(await screen.findByText('Offer message')).toBeInTheDocument()
  })
})

describe('Settings tab - honest wording', () => {
  test('no text contains "deliver" before and after loading', async () => {
    const { container } = render(<SettingsTab />)
    expect(container.textContent).not.toMatch(/deliver/i)
    await screen.findByText('Offer message')
    expect(container.textContent).not.toMatch(/deliver/i)
    expect(container.textContent).not.toMatch(/sent to customer/i)
  })
})
