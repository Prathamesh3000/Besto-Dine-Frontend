import { describe, test, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => ({ user: null }))
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => ({ user: h.user }) }))

import api from '@/utils/api'
import Card from '@/Pages/SuperAdmin/components/RazorpaySettingsCard'

const env = { success: true, canStore: true, saved: null, active: { source: 'env', keyId: 'rzp_test_envkey000', mode: 'test', configured: true } }
const saved = { success: true, canStore: true, saved: { keyId: 'rzp_live_AbCd1234', secretLast4: '9876', webhookSecretSet: true }, active: { source: 'saved', keyId: 'rzp_live_AbCd1234', mode: 'live', configured: true } }

beforeEach(() => {
  vi.clearAllMocks()
  h.user = { role: 'superadmin', superadminLevel: 'full' }
  api.get.mockResolvedValue({ data: env })
})

describe('Razorpay settings card', () => {
  test.each([[{ role: 'superadmin', superadminLevel: 'support' }], [{ role: 'platformstaff' }], [{ role: 'admin' }]])('hidden and nothing is requested for %o', (user) => {
    h.user = user
    const { container } = render(<Card />)
    expect(container).toBeEmptyDOMElement()
    expect(api.get).not.toHaveBeenCalled()
  })

  test('shows which keys are in use', async () => {
    render(<Card />)
    await waitFor(() => expect(screen.getByTestId('razorpay-status')).toHaveTextContent('Test mode · from server settings'))
  })

  test('save sends the keys, then never shows the secret', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.put.mockResolvedValue({ data: saved })
    const { container } = render(<Card />)
    await waitFor(() => expect(screen.getByLabelText('Key ID')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Key ID'), { target: { value: 'rzp_live_AbCd1234' } })
    fireEvent.change(screen.getByLabelText('Key secret'), { target: { value: 'top-secret-9876' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/superadmin/settings/razorpay', { keyId: 'rzp_live_AbCd1234', keySecret: 'top-secret-9876' }))
    await waitFor(() => expect(screen.getByTestId('razorpay-status')).toHaveTextContent('Live · saved here'))
    expect(screen.getByLabelText('Key secret')).toHaveValue('')
    expect(container.innerHTML).not.toContain('top-secret-9876')
  })

  test('a wrong key id or a missing secret is stopped before the server; a server rejection is shown', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<Card />)
    await waitFor(() => expect(screen.getByLabelText('Key ID')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Key ID'), { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('rzp_live_')
    fireEvent.change(screen.getByLabelText('Key ID'), { target: { value: 'rzp_live_AbCd1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the key secret')
    expect(api.put).not.toHaveBeenCalled()
    api.put.mockRejectedValue({ response: { data: { message: 'Razorpay rejected this key ID and secret.' } } })
    fireEvent.change(screen.getByLabelText('Key secret'), { target: { value: 'nope' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('rejected'))
  })

  test('declining the confirmation saves nothing', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<Card />)
    await waitFor(() => expect(screen.getByLabelText('Key ID')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('Key ID'), { target: { value: 'rzp_live_AbCd1234' } })
    fireEvent.change(screen.getByLabelText('Key secret'), { target: { value: 'x-secret' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(api.put).not.toHaveBeenCalled()
  })
})
