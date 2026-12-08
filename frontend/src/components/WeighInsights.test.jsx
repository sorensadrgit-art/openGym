// @vitest-environment happy-dom
// N17: the weekday pattern and the unusual weigh-ins under the weekly rate, and the "Unusual"
// mark in the list of every weigh-in.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { DEF, useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { isoOf } from '../lib/format.js'
import { weighInsSheet } from '../sheets.jsx'
import WeighInsights from './WeighInsights.jsx'

const mounted = []
function render(node) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push([root, host])
  act(() => root.render(node))
  return host
}
const topSheet = () => { const sheet = useUI.getState().sheets.at(-1); return render(sheet.render(() => useUI.getState().closeSheet(sheet.id))) }

// Ten weeks of daily weigh-ins up to today, Mondays 0.8 kg up, steady otherwise; counted in
// calendar days from today's local noon, so a daylight-saving change does not skip a day.
const day = i => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); return d }
const wobble = i => [0, 0.2, -0.1, 0.15, -0.25][i % 5]
const log = (patch = () => null) => Array.from({ length: 70 }, (_, k) => {
  const i = 69 - k, d = day(i)
  return { d: isoOf(d), w: patch(i) ?? Math.round((80 + wobble(i) + (d.getDay() === 1 ? 0.8 : 0)) * 100) / 100, t: 1 }
})
const install = patch => useStore.setState({ S: { ...structuredClone(DEF), unit: 'kg', weekStart: 1, ...patch }, user: null })
const Card = ({ onOpen = () => {} }) => { const S = useStore(s => s.S); return <WeighInsights S={S} onOpen={onOpen} /> }

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  useUI.setState({ sheets: [], toast: vi.fn() })
  install({ bodyweight: log() })
})
afterEach(() => { act(() => mounted.splice(0).forEach(([root, host]) => { root.unmount(); host.remove() })) })

describe('weigh-in insights on the body-weight card', () => {
  it('names the weekday that runs heavier, in the profile unit', () => {
    const host = render(<Card />)
    expect(host.querySelector('[data-insight="weekday"]').textContent).toMatch(/^Monday weigh-ins run about 0\.\d kg heavier$/)
    expect(host.querySelector('[data-insight="unusual"]')).toBeNull()
  })

  it('counts the unusual weigh-ins of the last month and opens the list', () => {
    install({ bodyweight: log(i => (i === 2 ? 86 : null)) })
    const onOpen = vi.fn()
    const host = render(<Card onOpen={onOpen} />)
    const line = host.querySelector('[data-insight="unusual"]')
    expect(line.textContent).toBe('1 recent weigh-in looks unusual')
    act(() => line.click())
    expect(onOpen).toHaveBeenCalled()
  })

  it('says nothing with too few weigh-ins', () => {
    install({ bodyweight: log().slice(-20) })
    expect(render(<Card />).textContent).toBe('')
  })

  it('marks the unusual weigh-in in the list of every weigh-in, with a line on what it means', () => {
    install({ bodyweight: log(i => (i === 2 ? 86 : null)) })
    act(() => weighInsSheet())
    const host = topSheet()
    const marked = [...host.querySelectorAll('.bw-odd')]
    expect(marked).toHaveLength(1)
    expect(marked[0].closest('.bw-row').textContent).toContain('86 kg')
    expect(host.textContent).toContain('Unusual means far from your weigh-ins of the weeks before.')
  })
})
