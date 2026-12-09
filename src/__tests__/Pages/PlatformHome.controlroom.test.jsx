/**
 * "Control room for hotel dining" landing page (route `/`): hero + labelled
 * sample console, module switcher on real screens, how-it-works steps, the
 * three differentiators, the straight-answers accordion, honesty rules
 * (no Zomato/Swiggy/Tally/offline claims presented as shipped) and CTAs.
 * Pricing is covered by PlatformHome.pricing.test.jsx.
 */
import { describe, test, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const authRef = vi.hoisted(() => ({ current: { isLoggedIn: false, user: null, isLoading: false } }))
vi.mock('@/Context/AuthContext', () => ({ useAuth: () => authRef.current }))
vi.mock('@/utils/api', () => ({ publicAPI: { searchRestaurants: vi.fn(async () => ({ data: { data: [] } })) }, default: {} }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, def, opts) => (typeof def === 'string' ? def.replace(/\{\{(\w+)\}\}/g, (_, k) => String(opts?.[k] ?? '')) : _key),
    i18n: { language: 'en', changeLanguage: () => {} },
  }),
}))
vi.mock('@/Pages/Platform/platformShared', async (orig) => {
  const actual = await orig()
  return { ...actual, usePageMeta: () => {}, usePublicPlans: () => ({ data: [], isLoading: false, isError: false }) }
})

import PlatformHome from '@/Pages/Platform/PlatformHome'

function renderHome() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={qc}><MemoryRouter><PlatformHome /></MemoryRouter></QueryClientProvider>)
}

describe('hero', () => {
  test('one h1, trial and demo CTAs, and a console that says it is sample data', () => {
    renderHome()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: /start 7-day free trial/i })[0]).toHaveAttribute('href', '/start-trial')
    expect(screen.getAllByRole('link', { name: /request a demo/i })[0]).toHaveAttribute('href', '/request-demo')
    const consoleEl = screen.getByTestId('hero-console')
    expect(within(consoleEl).getByText('Sample data')).toBeInTheDocument()
  })
})

describe('features (#features)', () => {
  test('module tabs switch the real screen and follow the arrow keys', async () => {
    renderHome()
    const screenBox = screen.getByTestId('module-screen')
    expect(within(screenBox).getByRole('img').getAttribute('src')).toBe('/landing/admin-dashboard.webp')
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(5)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(tabs[1])
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'false')
    await vi.waitFor(() => expect(within(screenBox).getByRole('img').getAttribute('src')).toBe('/landing/kitchen-display.webp'))
    tabs[1].focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
  })

  test('the twelve capabilities are listed and none is a made-up integration', () => {
    renderHome()
    const list = screen.getByTestId('everything-list')
    expect(within(list).getAllByRole('listitem')).toHaveLength(12)
    expect(list.textContent).not.toMatch(/zomato|swiggy|tally/i)
  })
})

describe('how it works (#how-it-works)', () => {
  test('five struck-off tools and four numbered steps', () => {
    renderHome()
    expect(within(screen.getByTestId('stopped-list')).getAllByRole('listitem')).toHaveLength(5)
    const steps = within(screen.getByTestId('steps-strip')).getAllByRole('listitem')
    expect(steps).toHaveLength(4)
    expect(steps[0]).toHaveTextContent(/start your free trial/i)
  })
})

describe('three things only BestoDine does', () => {
  test('tips, banquet booking and the operations panel, each with a visual', () => {
    renderHome()
    const cards = screen.getAllByTestId('only-card')
    expect(cards).toHaveLength(3)
    expect(cards[0]).toHaveTextContent(/tips to staff/i)
    expect(cards[1]).toHaveTextContent(/banquet/i)
    expect(cards[2]).toHaveTextContent(/operations control panel/i)
    expect(screen.getByTestId('tips-visual')).toBeInTheDocument()
  })
})

describe('straight answers (#faq)', () => {
  test('grouped accordion: one open at a time, and unbuilt integrations are marked Coming soon', async () => {
    renderHome()
    const root = screen.getByTestId('answers-accordion')
    const buttons = within(root).getAllByRole('button')
    expect(buttons).toHaveLength(12)
    expect(buttons.filter(b => b.getAttribute('aria-expanded') === 'true')).toHaveLength(1)
    expect(within(root).getAllByTestId('coming-soon-pill')).toHaveLength(2)
    await userEvent.click(buttons[3])
    expect(buttons[3]).toHaveAttribute('aria-expanded', 'true')
    expect(buttons.filter(b => b.getAttribute('aria-expanded') === 'true')).toHaveLength(1)
  })
})

describe('navigation and honesty', () => {
  test('header anchors exist as sections, and nothing links to the old register page', () => {
    const { container } = renderHome()
    for (const id of ['features', 'how-it-works', 'pricing', 'faq']) {
      expect(container.querySelector(`#${id}`)).not.toBeNull()
      expect(container.querySelector(`header a[href="#${id}"]`)).not.toBeNull()
    }
    expect(screen.queryAllByRole('link').some(l => l.getAttribute('href')?.startsWith('/register-restaurant'))).toBe(false)
  })

  test('mobile menu opens and closes with the button', async () => {
    renderHome()
    const btn = screen.getByRole('button', { name: /open menu/i })
    await userEvent.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('fx-mobile-nav')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(document.getElementById('fx-mobile-nav')).toBeNull()
  })
})

describe('signed-in staff', () => {
  test('are redirected to their workspace', () => {
    authRef.current = { isLoggedIn: true, user: { role: 'admin' }, isLoading: false }
    const { container } = renderHome()
    expect(container.querySelector('[data-testid="control-room-home"]')).toBeNull()
    authRef.current = { isLoggedIn: false, user: null, isLoading: false }
  })
})
