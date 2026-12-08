// @vitest-environment happy-dom
// N8: a confirmation that lists its changes with a switch each, so the user keeps the ones they want.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { useUI } from './store/useUI.js'
import { confirmSheet } from './sheets.jsx'
import { bindUI } from './components/ui.jsx'

const mounted = []
function openTop() {
  const sheet = useUI.getState().sheets.at(-1)
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push([root, host])
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return host
}
const confirmBtn = host => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === 'Update routine')
const switchOf = (host, label) => [...host.querySelectorAll('.lrow')].find(r => r.textContent.includes(label)).querySelector('[role="switch"]')

describe('confirmSheet with choices', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    bindUI(useUI)
    useUI.setState({ sheets: [] })
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() }) }) })

  const open = onConfirm => {
    confirmSheet({
      title: 'Update “Push”?', message: 'Pick what to keep.', confirmText: 'Update routine', onConfirm,
      choices: [{ key: 'restSec', label: 'Rest 1:30 → 2:30' }, { key: 'sets', label: 'Work sets 3 → 4' }],
    })
    return openTop()
  }

  it('lists every change, all on, and confirms them all', () => {
    const onConfirm = vi.fn()
    const host = open(onConfirm)
    expect(switchOf(host, 'Rest 1:30 → 2:30').getAttribute('aria-checked')).toBe('true')
    expect(switchOf(host, 'Work sets 3 → 4').getAttribute('aria-checked')).toBe('true')
    act(() => confirmBtn(host).click())
    expect(onConfirm).toHaveBeenCalledWith(['restSec', 'sets'])
  })

  it('confirms only the ones left on', () => {
    const onConfirm = vi.fn()
    const host = open(onConfirm)
    act(() => switchOf(host, 'Rest 1:30 → 2:30').click())
    act(() => confirmBtn(host).click())
    expect(onConfirm).toHaveBeenCalledWith(['sets'])
  })

  it('cannot confirm with every change off', () => {
    const onConfirm = vi.fn()
    const host = open(onConfirm)
    act(() => switchOf(host, 'Rest 1:30 → 2:30').click())
    act(() => switchOf(host, 'Work sets 3 → 4').click())
    expect(confirmBtn(host).disabled).toBe(true)
  })
})
