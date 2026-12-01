/**
 * Customer sign-in banner — each restaurant's admin chooses the image and
 * text (public profile `loginBanner`); empty falls back to the default.
 */
import { describe, test, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

const auth = { login: vi.fn(), register: vi.fn(), loginWithGoogle: vi.fn(), isLoggedIn: false, user: null, setGuestMode: vi.fn(), logout: vi.fn() }
const getBySlug = vi.hoisted(() => vi.fn())
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/utils/api', () => ({
  default: { post: vi.fn(() => Promise.resolve({})) },
  publicAPI: { getRestaurantBySlug: getBySlug, listRestaurants: vi.fn(() => Promise.resolve({ data: { data: [] } })) },
}))
vi.mock('@/utils/tenant', () => ({ getActiveTenantSlug: () => 'cafe-uno', activeRestaurantPath: () => '/cafe-uno' }))
vi.mock('@/utils/googleSignIn', () => ({ isGoogleSignInAvailable: () => false }))
vi.mock('@/Components/Common/GoogleSignInButton', () => ({ default: () => null }))
vi.mock('@/Components/Common/ForgotPasswordModal', () => ({ default: () => null }))
vi.mock('@/Components/Common/AllergyPicker', () => ({ default: () => null }))
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }), toast: vi.fn() }))

import Login from '@/Pages/Loggedin/Login'

const renderLogin = () => render(
  <MemoryRouter initialEntries={['/login']}>
    <Routes><Route path="/login" element={<Login />} /></Routes>
  </MemoryRouter>,
)

describe('Customer login banner', () => {
  test("shows the restaurant admin's image, headline and text", async () => {
    getBySlug.mockResolvedValue({ data: { data: { name: 'Cafe Uno', loginBanner: { image: 'https://cdn.example.com/uno.jpg', title: 'Welcome to Uno', subtitle: 'Order from your table' } } } })
    renderLogin()
    expect(await screen.findByText('Welcome to Uno')).toBeInTheDocument()
    expect(screen.getByText('Order from your table')).toBeInTheDocument()
    expect(screen.getByTestId('login-banner-image')).toHaveAttribute('src', 'https://cdn.example.com/uno.jpg')
    expect(screen.queryByText(/Celebrate Bigger/)).not.toBeInTheDocument()
  })

  test('nothing set: the default banner and wording', async () => {
    getBySlug.mockResolvedValue({ data: { data: { name: 'Cafe Uno', loginBanner: { image: '', title: '', subtitle: '' } } } })
    renderLogin()
    expect(await screen.findByText(/Celebrate Bigger/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/Reserve tables, host events/)).toBeInTheDocument())
    expect(screen.getByTestId('login-banner-image')).toHaveAttribute('src', '/Login.jpg')
  })
})
