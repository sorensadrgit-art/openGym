// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import CardHead from './CardHead.jsx'

let host, root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

const labelledText = button => (button.getAttribute('aria-labelledby') || '').split(/\s+/)
  .map(id => document.getElementById(id)?.textContent).filter(Boolean).join(' ')

test('the primary action includes all of its visible label in reading order', () => {
  act(() => root.render(<CardHead eyebrow="At the gym" title="Check in" sub="Membership cards"
    open={{ onClick() {} }} action={<button>Dismiss</button>} />))
  const primary = host.querySelector('.tap-main')
  expect(labelledText(primary)).toBe('At the gym Check in Membership cards')
  expect(primary.textContent.replace(/\s+/g, ' ').trim()).toBe(labelledText(primary))
  expect(labelledText(primary)).not.toContain('Dismiss')
  expect(primary.hasAttribute('aria-describedby')).toBe(false)
})

test('custom title ids stay connected and absent labels create no dangling references', () => {
  act(() => root.render(<CardHead title="Your week" titleProps={{ id: 'weekly-title' }} open={{ onClick() {} }} />))
  const primary = host.querySelector('.tap-main')
  expect(labelledText(primary)).toBe('Your week')
  expect(primary.getAttribute('aria-labelledby')).toBe('weekly-title')
})
