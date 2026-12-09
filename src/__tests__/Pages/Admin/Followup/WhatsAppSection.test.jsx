import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent, within, act, cleanup } from '@testing-library/react'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ default: toast, toast }))
const mocks = vi.hoisted(() => ({
  followupAPI: {
    listTemplates: vi.fn(), getConfig: vi.fn(), saveConfig: vi.fn(), saveTemplate: vi.fn(), resetTemplate: vi.fn(), previewTemplate: vi.fn(),
    getWhatsapp: vi.fn(), saveWhatsapp: vi.fn(), verifyWhatsapp: vi.fn(), disconnectWhatsapp: vi.fn(), submitTemplate: vi.fn(), syncTemplates: vi.fn(),
  },
}))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() }, followupAPI: mocks.followupAPI }))
let auth = { user: { isTenantOwner: true } }
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))

import SettingsTab from '@/Pages/Admin/Followup/SettingsTab'
import WhatsAppSection from '@/Pages/Admin/Followup/WhatsAppSection'

const { followupAPI } = mocks
const SECRET_TOKEN = 'EAAG-super-secret-token-9876'
const SECRET_APP = 'app-secret-value-xyz'
const PH = ['name', 'offer', 'code']
const tpl = (key, metaStatus = 'none', extra = {}) => ({ key, channel: 'whatsapp', body: `Body ${key}. Reply STOP.`, isDefault: true, placeholders: PH, meta: { metaName: key, language: 'en', metaStatus, metaReason: '', ...extra } })
const CONN = { phoneNumberId: '1001', wabaId: '2002', displayPhoneNumber: '+1 555 000 1234', verifiedName: 'Spice Hut', qualityRating: 'GREEN', status: 'connected', statusMessage: '', lastCheckedAt: '2026-12-01T10:00:00Z', tokenLast4: '1234', appSecretSet: true }
const WEBHOOK = { url: 'https://api.example.test/api/v1/webhooks/whatsapp/hook123', verifyToken: 'verify-abc' }
const wa = (over = {}) => ({ data: { success: true, configured: true, connection: CONN, webhook: WEBHOOK, ...over } })
const fail = (status, data) => ({ response: { status, data: { success: false, ...data } } })
const CONFIG = { mode: 'whatsapp_link', quietStart: '09:00', quietEnd: '21:00', dailyCap: 200, perContactPerDay: 1, perContactPerMonth: 4, maxReminders: 1 }

beforeEach(() => {
  vi.clearAllMocks()
  auth = { user: { isTenantOwner: true } }
  followupAPI.getWhatsapp.mockResolvedValue(wa())
  followupAPI.listTemplates.mockResolvedValue({ data: { success: true, templates: [tpl('offer', 'approved'), tpl('reminder', 'approved')] } })
  followupAPI.getConfig.mockResolvedValue({ data: { success: true, config: CONFIG, window: { open: true }, usage: { waLinkOpened: 0, dailyCap: 200 } } })
  followupAPI.previewTemplate.mockResolvedValue({ data: { success: true, text: 'x' } })
})

const renderSection = async (templates = [tpl('offer'), tpl('reminder', 'rejected', { metaReason: 'Wrong format' })], props = {}) => {
  const onTemplatesChange = vi.fn(); const onConnection = vi.fn(); const onChanged = vi.fn()
  const r = render(<WhatsAppSection templates={templates} onTemplatesChange={onTemplatesChange} onConnection={onConnection} onChanged={onChanged} {...props} />)
  await screen.findByTestId('wa-status')
  return { ...r, onTemplatesChange, onConnection, onChanged }
}

describe('WhatsApp connection', () => {
  test('shows the five steps with a link to Meta docs', async () => {
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: null, webhook: null }))
    await renderSection()
    const steps = within(screen.getByTestId('wa-steps')).getAllByRole('listitem')
    expect(steps).toHaveLength(5)
    expect(steps[0]).toHaveTextContent('developers.facebook.com')
    expect(steps[4]).toHaveTextContent('Turn on automatic WhatsApp sending')
    expect(screen.getByRole('link', { name: /Meta/ })).toHaveAttribute('href', 'https://developers.facebook.com/docs/whatsapp/cloud-api/get-started')
  })

  test('not connected: chip, empty form, only Save and check', async () => {
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: null, webhook: null }))
    await renderSection()
    expect(screen.getByTestId('wa-status')).toHaveTextContent('Not connected')
    expect(screen.getByRole('button', { name: 'Save and check' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull()
    expect(screen.queryByTestId('wa-webhook')).toBeNull()
  })

  test('connected: shows number, verified name, quality and the last 4 only', async () => {
    const { container } = await renderSection()
    expect(screen.getByTestId('wa-status')).toHaveTextContent('Connected')
    const d = screen.getByTestId('wa-details')
    expect(d).toHaveTextContent('+1 555 000 1234')
    expect(d).toHaveTextContent('Spice Hut')
    expect(d).toHaveTextContent('green')
    expect(screen.getByTestId('wa-token-hint')).toHaveTextContent('Saved, ends with ****1234')
    expect(screen.getByTestId('wa-secret-hint')).toHaveTextContent('Saved')
    expect(screen.getByLabelText('Access token')).toHaveValue('')
    expect(screen.getByLabelText('Access token')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('Phone Number ID')).toHaveValue('1001')
    expect(container.textContent).not.toMatch(/deliver/i)
  })

  test('error state shows the message', async () => {
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: { ...CONN, status: 'error', statusMessage: 'Token expired' } }))
    await renderSection()
    expect(screen.getByTestId('wa-status')).toHaveTextContent('Error')
    expect(screen.getByTestId('wa-status-message')).toHaveTextContent('Token expired')
  })

  test('server without a credentials key: notice and locked form', async () => {
    followupAPI.getWhatsapp.mockResolvedValue(wa({ configured: false, connection: null, webhook: null }))
    await renderSection()
    expect(screen.getByTestId('wa-not-configured')).toHaveTextContent('This server is not set up to store WhatsApp credentials yet. Ask your administrator.')
    expect(screen.getByLabelText('Phone Number ID')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Save and check' })).toBeDisabled()
  })

  test('non-owner sees status read-only and no form, no webhook', async () => {
    auth = { user: { isTenantOwner: false } }
    await renderSection()
    expect(screen.getByTestId('wa-status')).toHaveTextContent('Connected')
    expect(screen.getByTestId('wa-owner-only')).toHaveTextContent('Only the owner can change this')
    expect(screen.queryByLabelText('Access token')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save and check' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Disconnect' })).toBeNull()
    expect(screen.queryByTestId('wa-webhook')).toBeNull()
    expect(document.body.textContent).not.toContain('verify-abc')
  })

  test('save sends only what was typed (blank secrets are kept) and never renders the secrets', async () => {
    followupAPI.saveWhatsapp.mockResolvedValue(wa())
    const { container, onChanged, onConnection } = await renderSection()
    fireEvent.change(screen.getByLabelText('Access token'), { target: { value: SECRET_TOKEN } })
    fireEvent.change(screen.getByLabelText('App secret'), { target: { value: SECRET_APP } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    await waitFor(() => expect(followupAPI.saveWhatsapp).toHaveBeenCalledWith({ phoneNumberId: '1001', wabaId: '2002', accessToken: SECRET_TOKEN, appSecret: SECRET_APP }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(onConnection).toHaveBeenLastCalledWith({ loaded: true, connected: true })
    expect(screen.getByLabelText('Access token')).toHaveValue('')
    expect(screen.getByLabelText('App secret')).toHaveValue('')
    expect(container.innerHTML).not.toContain(SECRET_TOKEN)
    expect(container.innerHTML).not.toContain(SECRET_APP)
    expect(screen.queryByDisplayValue(SECRET_TOKEN)).toBeNull()
    // second save with blank secrets omits them
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    await waitFor(() => expect(followupAPI.saveWhatsapp).toHaveBeenLastCalledWith({ phoneNumberId: '1001', wabaId: '2002' }))
  })

  test('first connection needs ids and a token before calling the server', async () => {
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: null, webhook: null }))
    await renderSection()
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    expect(screen.getByText('Enter the Phone Number ID.')).toBeInTheDocument()
    expect(screen.getByText('Enter the WhatsApp Business Account ID.')).toBeInTheDocument()
    expect(screen.getByText('Paste the access token.')).toBeInTheDocument()
    expect(followupAPI.saveWhatsapp).not.toHaveBeenCalled()
  })

  test('422 WHATSAPP_AUTH_FAILED, 503 and 400 messages; the typed token is never printed', async () => {
    const { container } = await renderSection()
    followupAPI.saveWhatsapp.mockRejectedValueOnce(fail(422, { code: 'WHATSAPP_AUTH_FAILED', message: 'raw' }))
    fireEvent.change(screen.getByLabelText('Access token'), { target: { value: SECRET_TOKEN } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    expect(await screen.findByTestId('wa-error')).toHaveTextContent('Meta did not accept the token. Create a permanent token and paste it again.')
    expect(container.textContent).not.toContain(SECRET_TOKEN)

    followupAPI.saveWhatsapp.mockRejectedValueOnce(fail(503, { code: 'FOLLOWUP_NOT_CONFIGURED', message: 'raw' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    await waitFor(() => expect(screen.getByTestId('wa-error')).toHaveTextContent('This server is not set up to store WhatsApp credentials yet. Ask your administrator.'))

    followupAPI.saveWhatsapp.mockRejectedValueOnce(fail(400, { code: 'WHATSAPP_INVALID', message: 'Phone Number ID must be digits only.', field: 'phoneNumberId' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    await waitFor(() => expect(screen.getByTestId('wa-error')).toHaveTextContent('Phone Number ID must be digits only.'))
    expect(screen.getAllByText('Phone Number ID must be digits only.').length).toBeGreaterThan(1)
  })

  test('Check again calls verify', async () => {
    followupAPI.verifyWhatsapp.mockResolvedValue(wa({ connection: { ...CONN, qualityRating: 'YELLOW' } }))
    await renderSection()
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    await waitFor(() => expect(followupAPI.verifyWhatsapp).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('wa-details')).toHaveTextContent('yellow'))
  })

  test('Disconnect asks first, then wipes and shows Not connected', async () => {
    followupAPI.disconnectWhatsapp.mockResolvedValue({ data: { success: true } })
    const { onChanged } = await renderSection()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(followupAPI.disconnectWhatsapp).not.toHaveBeenCalled()
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: null, webhook: null }))
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    await waitFor(() => expect(followupAPI.disconnectWhatsapp).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('wa-status')).toHaveTextContent('Not connected'))
    expect(onChanged).toHaveBeenCalled()
    confirm.mockRestore()
  })
})

describe('Webhook box', () => {
  test('shows URL and verify token with copy buttons', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await renderSection()
    expect(screen.getByTestId('wa-webhook')).toHaveTextContent('Subscribe to the messages field'.replace('Subscribe', 'subscribe'))
    expect(screen.getByTestId('copy-value-Callback URL')).toHaveTextContent(WEBHOOK.url)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Callback URL' })) })
    expect(writeText).toHaveBeenCalledWith(WEBHOOK.url)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Verify token' })) })
    expect(writeText).toHaveBeenLastCalledWith('verify-abc')
    expect(screen.getAllByText('Copied').length).toBeGreaterThan(0)
  })
})

describe('Templates box', () => {
  test('status chips for every state, with the rejection reason', async () => {
    const t = [tpl('offer'), tpl('reminder', 'pending'), tpl('birthday', 'approved'), tpl('inactive', 'rejected', { metaReason: 'Too promotional' }), tpl('code_expiry', 'paused')]
    await renderSection(t)
    expect(screen.getByTestId('tpl-status-offer')).toHaveTextContent('Not submitted')
    expect(screen.getByTestId('tpl-status-reminder')).toHaveTextContent('Pending')
    expect(screen.getByTestId('tpl-status-birthday')).toHaveTextContent('Approved')
    expect(screen.getByTestId('tpl-status-inactive')).toHaveTextContent('Rejected')
    expect(screen.getByTestId('tpl-reason-inactive')).toHaveTextContent('Too promotional')
    expect(screen.getByTestId('tpl-status-code_expiry')).toHaveTextContent('Paused')
    expect(screen.getByTestId('wa-templates')).toHaveTextContent(/editing|change the text/i)
    // submit offered for none / rejected / paused, not for pending or approved
    expect(screen.getAllByRole('button', { name: /Submit .* to WhatsApp/ })).toHaveLength(3)
  })

  test('also reads flat metaStatus on the row', async () => {
    await renderSection([{ key: 'offer', body: 'x', metaStatus: 'approved' }])
    expect(screen.getByTestId('tpl-status-offer')).toHaveTextContent('Approved')
  })

  test('Submit calls the API for that key and updates the row', async () => {
    followupAPI.submitTemplate.mockResolvedValue({ data: { success: true, template: { key: 'offer', meta: { metaStatus: 'pending', metaReason: '' } } } })
    const { onTemplatesChange } = await renderSection([tpl('offer'), tpl('reminder', 'approved')])
    fireEvent.click(screen.getByRole('button', { name: 'Submit Offer to WhatsApp' }))
    await waitFor(() => expect(followupAPI.submitTemplate).toHaveBeenCalledWith('offer'))
    await waitFor(() => expect(onTemplatesChange).toHaveBeenCalled())
    const next = onTemplatesChange.mock.calls[0][0]([tpl('offer'), tpl('reminder', 'approved')])
    expect(next[0].meta.metaStatus).toBe('pending')
    expect(next[1].meta.metaStatus).toBe('approved')
  })

  test('Submit failure shows the server message', async () => {
    followupAPI.submitTemplate.mockRejectedValue(fail(400, { message: 'Template text is too long.' }))
    await renderSection([tpl('offer')])
    fireEvent.click(screen.getByRole('button', { name: 'Submit Offer to WhatsApp' }))
    expect(await screen.findByText('Template text is too long.')).toBeInTheDocument()
  })

  test('Refresh status syncs all and merges the result', async () => {
    followupAPI.syncTemplates.mockResolvedValue({ data: { success: true, templates: [{ key: 'offer', meta: { metaStatus: 'approved' } }] } })
    const { onTemplatesChange } = await renderSection([tpl('offer', 'pending')])
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }))
    await waitFor(() => expect(followupAPI.syncTemplates).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(onTemplatesChange).toHaveBeenCalled())
    expect(onTemplatesChange.mock.calls[0][0]([tpl('offer', 'pending')])[0].meta.metaStatus).toBe('approved')
  })

  test('submit and refresh are disabled until connected', async () => {
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: null, webhook: null }))
    await renderSection([tpl('offer')])
    expect(screen.getByRole('button', { name: 'Submit Offer to WhatsApp' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Refresh status' })).toBeDisabled()
  })
})

describe('Sending mode (inside Settings)', () => {
  const load = async () => { render(<SettingsTab />); await screen.findByText('Offer message'); await screen.findByTestId('wa-status') }
  const waRadio = () => screen.getByRole('radio', { name: /WhatsApp \(automatic, from your own number\)/ })

  test('disabled with the reason until connected', async () => {
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: null, webhook: null }))
    await load()
    expect(waRadio()).toBeDisabled()
    expect(screen.getByTestId('mode-whatsapp-reason')).toHaveTextContent('Connect your WhatsApp number first')
  })

  test('disabled with the reason until the offer and reminder are approved', async () => {
    followupAPI.listTemplates.mockResolvedValue({ data: { success: true, templates: [tpl('offer', 'approved'), tpl('reminder', 'pending')] } })
    await load()
    expect(waRadio()).toBeDisabled()
    expect(screen.getByTestId('mode-whatsapp-reason')).toHaveTextContent('approved your offer and reminder')
  })

  test('enabled when connected and approved; switching saves mode whatsapp', async () => {
    followupAPI.saveConfig.mockImplementation(async () => {
      followupAPI.getConfig.mockResolvedValue({ data: { success: true, config: { ...CONFIG, mode: 'whatsapp' }, window: { open: true }, usage: {} } })
      return { data: { success: true, config: { ...CONFIG, mode: 'whatsapp' } } }
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await load()
    expect(waRadio()).toBeEnabled()
    expect(screen.queryByTestId('mode-whatsapp-reason')).toBeNull()
    fireEvent.click(waRadio())
    await waitFor(() => expect(followupAPI.saveConfig).toHaveBeenCalledWith({ mode: 'whatsapp' }))
    await waitFor(() => expect(waRadio()).toBeChecked())
    expect(screen.getByTestId('whatsapp-mode-info')).toHaveTextContent('Automatic WhatsApp')
  })

  test('409 WHATSAPP_NOT_READY lists what is missing', async () => {
    followupAPI.saveConfig.mockRejectedValue(fail(409, { code: 'WHATSAPP_NOT_READY', message: 'raw', missing: ['The birthday message is not approved yet', 'The first visit message is not approved yet'] }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await load()
    fireEvent.click(waRadio())
    const list = await screen.findByTestId('mode-missing')
    expect(within(list).getAllByRole('listitem').map(l => l.textContent)).toEqual(['The birthday message is not approved yet', 'The first visit message is not approved yet'])
    expect(waRadio()).not.toBeChecked()
  })

  test('the two existing options stay', async () => {
    await load()
    expect(screen.getByRole('radio', { name: /^WhatsApp link \(you tap send\)/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Test mode/ })).toBeInTheDocument()
  })
})

describe('changing the WhatsApp number', () => {
  test('connected owners see the change-number help; first-time connection does not', async () => {
    await renderSection()
    expect(screen.getByTestId('wa-change-help')).toHaveTextContent('Change WhatsApp number')
    cleanup()
    followupAPI.getWhatsapp.mockResolvedValue(wa({ connection: null, webhook: null }))
    await renderSection()
    expect(screen.queryByTestId('wa-change-help')).toBeNull()
  })

  test('a new number in the same business account asks for confirmation, then saves and says messages now use the new number', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    followupAPI.saveWhatsapp.mockResolvedValue(wa({ connection: { ...CONN, phoneNumberId: '1999' }, change: { numberChanged: true, accountChanged: false, templatesReset: false, modeReset: false } }))
    await renderSection()
    fireEvent.change(screen.getByLabelText('Phone Number ID'), { target: { value: '1999' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    await waitFor(() => expect(followupAPI.saveWhatsapp).toHaveBeenCalledWith({ phoneNumberId: '1999', wabaId: '2002' }))
    expect(confirm.mock.calls[0][0]).toMatch(/same business account, so your approved messages stay approved/)
    expect(await screen.findByTestId('wa-change-notice')).toHaveTextContent('Messages now go out from the new number')
    confirm.mockRestore()
  })

  test('declining the confirmation sends nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await renderSection()
    fireEvent.change(screen.getByLabelText('Phone Number ID'), { target: { value: '1999' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    expect(confirm).toHaveBeenCalled()
    expect(followupAPI.saveWhatsapp).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  test('a different business account warns about re-approval and shows the notice when the server reset the templates', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    followupAPI.saveWhatsapp.mockResolvedValue(wa({ connection: { ...CONN, phoneNumberId: '1999', wabaId: '3003' }, change: { numberChanged: true, accountChanged: true, templatesReset: true, modeReset: true } }))
    await renderSection()
    fireEvent.change(screen.getByLabelText('Phone Number ID'), { target: { value: '1999' } })
    fireEvent.change(screen.getByLabelText('WhatsApp Business Account ID'), { target: { value: '3003' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    await waitFor(() => expect(followupAPI.saveWhatsapp).toHaveBeenCalled())
    expect(confirm.mock.calls[0][0]).toMatch(/different WhatsApp Business Account/)
    expect(await screen.findByTestId('wa-change-notice')).toHaveTextContent('submit your messages for approval again')
    confirm.mockRestore()
  })

  test('an error from the server leaves the form with the message (the old number keeps working)', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    followupAPI.saveWhatsapp.mockRejectedValue({ response: { status: 400, data: { code: 'WHATSAPP_INVALID', message: 'WhatsApp does not know that number' } } })
    await renderSection()
    fireEvent.change(screen.getByLabelText('Phone Number ID'), { target: { value: '7777' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and check' }))
    expect(await screen.findByTestId('wa-error')).toBeInTheDocument()
    expect(screen.getByTestId('wa-status')).toHaveTextContent('Connected')
    confirm.mockRestore()
  })
})
