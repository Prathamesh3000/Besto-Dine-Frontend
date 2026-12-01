/**
 * Admin → Settings → Landing Page — "Customer sign-in banner" card: text
 * fields are saved with the rest of the landing page (PATCH payload).
 */
import { describe, test, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }), toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock('@/utils/api', () => ({ default: { post: vi.fn(), get: vi.fn(() => Promise.resolve({ data: { data: [] } })) } }))

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import LandingPageSettings from '@/Pages/Admin/components/LandingPageSettings'

const renderIt = (props) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <LandingPageSettings slug="cafe" {...props} />
  </QueryClientProvider>,
)

describe('Landing Page settings — sign-in banner', () => {
  test('loads the saved banner and sends edits on save', () => {
    const onSave = vi.fn()
    renderIt({ initial: { loginBanner: { image: 'https://cdn.example.com/a.jpg', title: 'Hello', subtitle: '' } }, onSave })
    expect(screen.getByLabelText('Headline')).toHaveValue('Hello')
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: ' Welcome to Cafe ' } })
    fireEvent.change(screen.getByLabelText('Text under the headline'), { target: { value: 'Order from your table' } })
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave.mock.calls[0][0].loginBanner).toEqual({ image: 'https://cdn.example.com/a.jpg', title: 'Welcome to Cafe', subtitle: 'Order from your table' })
  })

  test('Remove clears the image only', () => {
    const onSave = vi.fn()
    renderIt({ initial: { loginBanner: { image: 'https://cdn.example.com/a.jpg', title: 'Hello', subtitle: 'x' } }, onSave })
    fireEvent.click(screen.getByRole('button', { name: /Remove/ }))
    expect(screen.getByText('Default BestoDine banner')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    expect(onSave.mock.calls[0][0].loginBanner).toEqual({ image: '', title: 'Hello', subtitle: 'x' })
  })
})
