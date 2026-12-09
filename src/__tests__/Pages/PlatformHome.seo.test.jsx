/**
 * SEO for the landing page: canonical + share tags + JSON-LD (Organization,
 * SoftwareApplication, FAQPage built from the visible answers) set while the page is mounted
 * and removed on unmount; robots.txt / sitemap.xml are consistent with each other.
 */
import { describe, test, expect, vi } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('@/Context/AuthContext', () => ({ useAuth: () => ({ isLoggedIn: false, user: null, isLoading: false }) }))
vi.mock('@/utils/api', () => ({ publicAPI: { searchRestaurants: vi.fn(async () => ({ data: { data: [] } })) }, default: {} }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key, def, opts) => (typeof def === 'string' ? def.replace(/\{\{(\w+)\}\}/g, (_, k) => String(opts?.[k] ?? '')) : _key),
    i18n: { language: 'en', changeLanguage: () => {} },
  }),
}))
vi.mock('@/Pages/Platform/platformShared', async (orig) => {
  const actual = await orig()
  return { ...actual, usePublicPlans: () => ({ data: [], isLoading: false, isError: false }) }
})

import PlatformHome from '@/Pages/Platform/PlatformHome'
import { PLATFORM_TITLE, PLATFORM_DESCRIPTION } from '@/Pages/Platform/platformShared'

const mount = () => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter><PlatformHome /></MemoryRouter></QueryClientProvider>,
)
const ld = () => [...document.head.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent))

describe('landing page head', () => {
  test('title and description are search-friendly lengths', () => {
    expect(PLATFORM_TITLE.length).toBeLessThanOrEqual(65)
    expect(PLATFORM_DESCRIPTION.length).toBeLessThanOrEqual(160)
    expect(PLATFORM_DESCRIPTION.length).toBeGreaterThanOrEqual(110)
  })

  test('sets canonical, Open Graph, Twitter and JSON-LD, then removes them on unmount', () => {
    const { unmount } = mount()
    expect(document.title).toBe(PLATFORM_TITLE)
    expect(document.head.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://bestodine.com/')
    expect(document.head.querySelector('meta[property="og:url"]').getAttribute('content')).toBe('https://bestodine.com/')
    expect(document.head.querySelector('meta[property="og:image"]').getAttribute('content')).toBe('https://bestodine.com/og-image.png')
    expect(document.head.querySelector('meta[name="twitter:card"]').getAttribute('content')).toBe('summary_large_image')

    const blocks = ld()
    expect(blocks.map((b) => b['@type'])).toEqual(['Organization', 'SoftwareApplication', 'FAQPage'])
    const faq = blocks[2]
    expect(faq.mainEntity).toHaveLength(12)
    expect(faq.mainEntity[0]).toMatchObject({ '@type': 'Question', acceptedAnswer: { '@type': 'Answer' } })
    // The integrations we do not have are described as coming soon, never as shipped.
    const tally = faq.mainEntity.find((q) => /tally/i.test(q.name))
    expect(tally.acceptedAnswer.text).toMatch(/coming soon/i)

    unmount()
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull()
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull()
    expect(ld()).toHaveLength(0)
  })

  test('has exactly one h1', () => {
    const { container } = mount()
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })
})

describe('robots.txt and sitemap.xml', () => {
  const pub = (f) => fs.readFileSync(path.resolve(__dirname, '../../../public', f), 'utf8')
  test('sitemap lists only public pages that robots.txt does not block', () => {
    const robots = pub('robots.txt')
    const disallowed = [...robots.matchAll(/^Disallow:\s*(\S+)/gm)].map((m) => m[1])
    const urls = [...pub('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
    expect(urls).toContain('/')
    for (const u of urls) expect(disallowed.some((d) => u.startsWith(d) && d !== '/')).toBe(false)
    expect(robots).toMatch(/^Sitemap:\s*https:\/\/bestodine\.com\/sitemap\.xml/m)
    for (const d of ['/admin', '/superadmin', '/waiter', '/chef', '/kiosk', '/api/']) expect(disallowed).toContain(d)
  })
})
