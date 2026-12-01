/**
 * Common/FollowupConsentCheckbox - unticked, server-worded offers consent.
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

let slug = 'cafe-a'
vi.mock('@/utils/tenant', () => ({ getActiveTenantSlug: () => slug }))
vi.mock('@/utils/followupConsentApi', () => ({ getConsentText: vi.fn() }))

import { getConsentText } from '@/utils/followupConsentApi'
import FollowupConsentCheckbox from '@/Components/Common/FollowupConsentCheckbox'

const TEXT = 'Send me offers from Cafe A on WhatsApp. Reply STOP to opt out.'

beforeEach(() => { vi.clearAllMocks() })

describe('FollowupConsentCheckbox', () => {
  test('renders the server wording, unticked by default', async () => {
    slug = 'cafe-a'
    getConsentText.mockResolvedValue({ success: true, version: 'v1', text: TEXT })
    render(<FollowupConsentCheckbox value={false} onChange={() => {}} />)
    const box = await screen.findByRole('checkbox', { name: TEXT })
    expect(box).not.toBeChecked()
    expect(getConsentText).toHaveBeenCalledTimes(1)
  })

  test('onChange receives the ticked state and the server version', async () => {
    slug = 'cafe-a'
    getConsentText.mockResolvedValue({ success: true, version: 'v1', text: TEXT })
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<FollowupConsentCheckbox value={false} onChange={onChange} />)
    await user.click(await screen.findByRole('checkbox'))
    expect(onChange).toHaveBeenCalledWith(true, 'v1')
  })

  test('the text is fetched once per restaurant slug for the session', async () => {
    slug = 'cafe-b'
    getConsentText.mockResolvedValue({ success: true, version: 'v1', text: TEXT })
    const first = render(<FollowupConsentCheckbox value={false} onChange={() => {}} />)
    await screen.findByRole('checkbox')
    first.unmount()
    render(<FollowupConsentCheckbox value={false} onChange={() => {}} />)
    await screen.findByRole('checkbox')
    expect(getConsentText).toHaveBeenCalledTimes(1)
  })

  test('renders nothing when the fetch fails (never invents wording)', async () => {
    slug = 'cafe-c'
    getConsentText.mockRejectedValue(new Error('down'))
    const { container } = render(<FollowupConsentCheckbox value={false} onChange={() => {}} />)
    await waitFor(() => expect(getConsentText).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  test('renders nothing when the server sends no text', async () => {
    slug = 'cafe-d'
    getConsentText.mockResolvedValue({ success: true, version: 'v1' })
    const { container } = render(<FollowupConsentCheckbox value={false} onChange={() => {}} />)
    await waitFor(() => expect(getConsentText).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(container).toBeEmptyDOMElement()
  })
})
