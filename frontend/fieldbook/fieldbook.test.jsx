// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Fieldbook } from './fieldbook.jsx'
import { createFieldbookStore } from './session-store.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let host, root, storage
const storageKey = 'ironvane:fieldbook:v1:main'

beforeEach(() => {
  history.replaceState(null, '', '/')
  host = document.createElement('div')
  document.body.append(host)
  const values = new Map()
  storage = {
    getItem: vi.fn(key => values.get(key) ?? null),
    setItem: vi.fn((key, value) => values.set(key, value)),
  }
})

afterEach(() => {
  if (root) act(() => root.unmount())
  root = null
  host.remove()
})

function mount(hash = '', scenario = 'main') {
  if (root) act(() => root.unmount())
  history.replaceState(null, '', `/${hash}`)
  root = createRoot(host)
  act(() => root.render(<Fieldbook store={createFieldbookStore({ storage, scenario })} motionDriver={null} />))
}

const find = (selector, text) => [...host.querySelectorAll(selector)].find(el => {
  const content = el.cloneNode(true)
  content.querySelectorAll('[aria-hidden="true"]').forEach(node => node.remove())
  return content.textContent.trim() === text
})
function click(text, selector = 'button') {
  const target = find(selector, text)
  expect(target, `Missing ${selector}: ${text}`).toBeTruthy()
  act(() => target.click())
}

function expectSpread(title, hash) {
  const heading = host.querySelector('main h1')
  expect(heading.textContent).toBe(title)
  expect(document.activeElement).toBe(heading)
  expect(host.querySelectorAll('main h1')).toHaveLength(1)
  const current = host.querySelectorAll('nav [aria-current="page"]')
  expect(current).toHaveLength(1)
  expect(current[0].getAttribute('href')).toBe(hash)
}

describe('the standalone fieldbook', () => {
  it('starts once, logs, resumes on direct Train, and restores the set without extra writes', () => {
    mount()
    expectSpread('Today', '#today')
    click('Start sample session')
    expectSpread('Train', '#train')
    expect(location.hash).toBe('#train')
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(host.querySelector('input[aria-label="Set 1 weight in kg"]').value).toBe('20')

    const log = find('button', 'Log set 1')
    log.focus()
    act(() => { log.click(); log.click() })
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    expect(document.activeElement.textContent).toBe('Set ledger')
    expect(host.querySelector('[role="status"]').textContent).toContain('1 of 2 sets logged')

    click('Plan', 'nav a')
    expectSpread('Plan', '#plan')
    click('Back to Today', 'a')
    expectSpread('Today', '#today')
    click('Resume sample session')
    expectSpread('Train', '#train')
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    const active = JSON.parse(storage.setItem.mock.lastCall[1]).active

    mount('#train')
    expectSpread('Train', '#train')
    expect(host.querySelector('[data-next-set]').getAttribute('data-next-set')).toBe('set-2')
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    find('button', 'Undo last set').focus()
    click('Undo last set')
    expect(document.activeElement.textContent).toBe('Set ledger')
    expect(storage.setItem).toHaveBeenCalledTimes(3)
    const reloaded = JSON.parse(storage.setItem.mock.lastCall[1])
    expect(reloaded).toMatchObject({ revision: 3, active: { id: active.id }, undo: null })
    expect(storage.setItem.mock.calls.every(([key]) => key === storageKey)).toBe(true)

    mount('#train')
    expectSpread('Train', '#train')
    expect(host.querySelector('[data-next-set]').getAttribute('data-next-set')).toBe('set-1')
    expect(host.querySelector('input[aria-label="Set 1 weight in kg"]').value).toBe('20')
    expect(find('button', 'Undo last set')).toBeUndefined()
    expect(storage.setItem).toHaveBeenCalledTimes(3)
  })

  it('moves focus to the first invalid input and preserves the other field error until it is corrected', () => {
    mount()
    click('Start sample session')
    const weight = host.querySelector('input[aria-label="Set 1 weight in kg"]')
    const reps = host.querySelector('input[aria-label="Set 1 reps"]')
    const fill = (input, value) => {
      const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
      act(() => {
        set.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    fill(weight, '')
    fill(reps, '0')
    find('button', 'Log set 1').focus()
    click('Log set 1')

    expect(document.activeElement).toBe(weight)
    expect(weight.getAttribute('aria-invalid')).toBe('true')
    expect(reps.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(weight.getAttribute('aria-describedby'))).toBeTruthy()
    expect(document.getElementById(reps.getAttribute('aria-describedby'))).toBeTruthy()
    expect(storage.setItem).toHaveBeenCalledTimes(1)

    fill(weight, '25')
    expect(weight.hasAttribute('aria-invalid')).toBe(false)
    expect(reps.getAttribute('aria-invalid')).toBe('true')
    click('Log set 1')
    expect(document.activeElement).toBe(reps)
    expect(storage.setItem).toHaveBeenCalledTimes(1)

    fill(reps, '9')
    find('button', 'Log set 1').focus()
    click('Log set 1')
    const confirmation = host.querySelector('[role="status"]')
    const ledger = host.querySelector('#fb-ledger-heading')
    const nextSet = find('button', 'Log set 2')
    expect(document.activeElement).toBe(ledger)
    expect(confirmation.textContent).toBe('Logged set 1. 1 of 2 sets logged.')
    expect(ledger.compareDocumentPosition(confirmation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(confirmation.compareDocumentPosition(nextSet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(storage.setItem).toHaveBeenCalledTimes(2)
  })

  it('shows read-only plan, history and filter states for direct and history navigation', () => {
    mount('#unknown')
    expectSpread('Today', '#today')
    expect(location.hash).toBe('#unknown')
    click('View plan', 'a')
    click('Rest day')
    expect(host.querySelector('main').textContent).toContain('No sample session planned')
    click('Progress', 'nav a')
    expectSpread('Progress', '#progress')
    expect(host.querySelector('main').textContent).toContain('0 sets logged')
    expect(host.querySelector('main').textContent).toContain('320 kg·reps')
    click('Explore', 'nav a')
    expectSpread('Explore', '#explore')
    const filter = host.querySelector('select[aria-label="Equipment"]')
    act(() => {
      filter.value = 'bands'
      filter.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.querySelector('main').textContent).toContain('No sample exercises match')
    click('Clear filters')
    expect(host.querySelectorAll('main details')).toHaveLength(3)

    act(() => {
      history.replaceState(null, '', '/#plan')
      window.dispatchEvent(new PopStateEvent('popstate'))
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expectSpread('Plan', '#plan')
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('never creates a session on a direct Train visit with no stored ledger', () => {
    mount('#train')
    expectSpread('Train', '#train')
    expect(host.textContent).toContain('No sample session in progress')
    expect(host.textContent).not.toContain('Reconciliation example')
    click('Go to Today', 'a')
    expectSpread('Today', '#today')
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('keeps the six-stage opt-in example separate from the training ledger and default history', () => {
    mount('#progress', 'reconcile-a2')
    expect(host.querySelector('main').textContent).toContain('No sample workouts yet')
    expect(host.querySelector('main').textContent).not.toContain('320 kg·reps')
    click('Reconciliation example', 'summary')
    const stage = () => host.querySelector('[data-reconciliation-stage]').textContent
    expect(stage()).toContain('Seed')
    click('Next example step')
    expect(stage()).toContain('Pending local edit')
    click('Plan', 'nav a')
    expect(host.querySelectorAll('[data-routine-id="routine-a"]')).toHaveLength(1)
    expect(host.querySelector('[data-routine-id="routine-a"]').textContent).toContain('No exercises in this sample routine')
    click('Next example step')
    expect(stage()).toContain('409 received')
    click('Next example step')
    expect(stage()).toContain('Merged')
    click('Progress', 'nav a')
    expect(host.querySelectorAll('[data-workout-id="workout-a"]')).toHaveLength(1)
    expect(host.querySelector('[data-workout-id="workout-a"]').textContent).toContain('160 kg·reps')
    click('Next example step')
    expect(stage()).toContain('Retried')
    click('Next example step')
    expect(stage()).toContain('Readback')
    expect(find('button', 'Next example step').disabled).toBe(true)

    click('Plan', 'nav a')
    click('Progress', 'nav a')
    expect(stage()).toContain('Readback')
    expect(host.querySelectorAll('[data-workout-id="workout-a"]')).toHaveLength(1)
    expect(host.querySelector('main').textContent).not.toContain('active-local-a2')
    expect(host.textContent).not.toContain('routine-b')
    expect(storage.setItem).not.toHaveBeenCalled()
  })
})
