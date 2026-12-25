// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Routes, Route, useSearchParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Library from './Library.jsx'
import { exerciseDetailSheet, addToRoutineSheet, customExSheet } from '../sheets.jsx'
import { capWords } from '../lib/format.js'
import { areaOf } from '../lib/gym-floor.js'
import { useUI } from '../store/useUI.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const mocks = vi.hoisted(() => {
  const state = { S: null }
  state.snapshot = () => ({ S: state.S, user: state.user, config: state.config, update: mut => { const next = structuredClone(state.S); mut(next); state.S = next } })
  return state
})
vi.mock('../store/useStore.js', () => {
  const useStore = selector => selector ? selector(mocks.snapshot()) : mocks.snapshot()
  useStore.getState = mocks.snapshot
  return { useStore }
})
vi.mock('../sheets.jsx', () => ({ exerciseDetailSheet: vi.fn(), addToRoutineSheet: vi.fn(), customExSheet: vi.fn() }))

const mounted = []
function render(node = <MemoryRouter initialEntries={['/library']}>
  <Routes>
    <Route path="/library" element={<Library />} />
    <Route path="/muscles" element={<MuscleDestination />} />
    <Route path="/community" element={<h1>Community route</h1>} />
    <Route path="/addons" element={<h1>Addons route</h1>} />
  </Routes>
</MemoryRouter>) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(node))
  return host
}
const rows = host => [...host.querySelectorAll('.iv-lib-row')]
const primary = host => host.querySelector('.iv-lib-primary .btn.primary')
const select = row => row.querySelector('.iv-lib-select')
const shortcuts = host => host.querySelector('nav[aria-label="Library"]')
function MuscleDestination() {
  const [params] = useSearchParams()
  return <h1>{params.get('view') === '3d' ? '3D muscle map' : 'Muscle explorer route'}</h1>
}
const controls = host => [...(shortcuts(host)?.querySelectorAll('a, button') ?? [])]
const labels = host => controls(host).map(el => el.textContent)
function enableCommunity() {
  mocks.user = { id: 'u' }
  mocks.config = { shared: { types: ['exercises'] } }
}
beforeEach(() => {
  mocks.S = { unit: 'kg', lang: 'en', routines: [], workouts: [], customEx: [], exWeights: {}, equipProfiles: [], activeEquipId: null, equipFilterOn: false, week: {}, dayPlan: {} }
  mocks.user = null
  mocks.config = null
  useUI.setState({ sheets: [] })
  document.body.innerHTML = ''
  vi.clearAllMocks()
})
afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

describe('approved Library layout', () => {
  const rooms = host => [...host.querySelectorAll('.iv-floor button')]
  const room = (host, id) => host.querySelector(`.iv-floor [data-area="${id}"]`)
  const pickEquipment = (host, name) => {
    act(() => host.querySelector('.lib-fbtn').click())
    const sheetHost = render(useUI.getState().sheets.at(-1).render(() => {}))
    act(() => [...sheetHost.querySelectorAll('.lib-fsheet .chip')].find(el => el.textContent === name).click())
  }

  it('filters by the area tapped on the map, keeping focus, the demo and any picks', () => {
    const host = render()
    const map = host.querySelector('.iv-floor[role="group"]')
    expect(document.getElementById(map.getAttribute('aria-labelledby')).textContent).toBe('Your gym')
    const slots = rooms(host)
    expect(slots.map(el => el.querySelector('strong').textContent)).toEqual(['Racks', 'Free weights', 'Cables', 'Machines', 'Cardio', 'Open floor'])
    act(() => select(rows(host)[0]).click())
    slots.forEach(slot => {
      slot.focus()
      act(() => slot.click())
      expect(document.activeElement).toBe(slot)
      expect(slot.getAttribute('aria-pressed')).toBe('true')
      expect(map.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1)
      expect(primary(host)).toBeTruthy()
      expect(host.querySelector('.list').dataset.area).toBe(slot.dataset.area)
      expect(rows(host).length).toBeGreaterThan(0)
      act(() => rows(host)[0].querySelector('.item-open').click())
      expect(areaOf(exerciseDetailSheet.mock.calls.at(-1)[0])).toBe(slot.dataset.area)
    })
    act(() => slots.at(-1).click())
    expect(map.querySelector('[aria-pressed="true"]')).toBeNull()
    expect(host.querySelector('.list').dataset.area).toBeUndefined()
  })

  it('draws the gym of the active profile, and the whole gym with Show all equipment', () => {
    Object.assign(mocks.S, {
      activeEquipId: 'home', equipFilterOn: true,
      equipProfiles: [{ id: 'home', name: 'Home', equipment: ['kettlebell'], accV: 4 }],
    })
    const host = render()
    expect(rooms(host).map(el => el.dataset.area)).toEqual(['weights', 'floor'])
    expect(room(host, 'weights').querySelector('small').textContent).toBe('kettlebell')
    act(() => [...host.querySelectorAll('button')].find(el => el.textContent === 'Show all equipment').click())
    expect(rooms(host)).toHaveLength(6)
  })

  it('dims an area the search has nothing in, and never lets it empty the list', () => {
    const host = render(<MemoryRouter><Library searchRequest={{ id: 'a', query: 'kettlebell swing' }} /></MemoryRouter>)
    expect(room(host, 'cables').disabled).toBe(true)
    expect(room(host, 'weights').disabled).toBe(false)
    act(() => room(host, 'weights').click())
    const input = host.querySelector('.search input')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    act(() => { setter.call(input, 'cable crossover'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(room(host, 'weights').getAttribute('aria-pressed')).toBe('false')
    expect(rows(host).length).toBeGreaterThan(0)
  })

  it('lets an area and a single piece of equipment replace each other', () => {
    const host = render()
    act(() => room(host, 'weights').click())
    pickEquipment(host, 'cable')
    expect(host.querySelector('.list').dataset.equipment).toBe('cable')
    expect(host.querySelector('.iv-floor [aria-pressed="true"]')).toBeNull()
    // The area does not come back when the equipment is cleared.
    act(() => host.querySelector('[aria-label="Clear: cable"]').click())
    expect(host.querySelector('.list').dataset.area).toBeUndefined()
    act(() => room(host, 'racks').click())
    expect(host.querySelector('.list').dataset.equipment).toBeUndefined()
    expect(host.querySelector('.list').dataset.area).toBe('racks')
    act(() => host.querySelector('[aria-label="Clear: Racks"]').click())
    expect(host.querySelector('.list').dataset.area).toBeUndefined()
  })

  it('drops the area for good when a band search is handed over', () => {
    const page = searchRequest => <MemoryRouter><Library searchRequest={searchRequest} /></MemoryRouter>
    const host = render(page())
    act(() => room(host, 'racks').click())
    act(() => mounted.at(-1).render(page({ id: 'b', query: '', equipment: 'band' })))
    expect(host.querySelector('.list').dataset.equipment).toBe('band')
    act(() => host.querySelector('[aria-label="Clear: band"]').click())
    expect(host.querySelector('.list').dataset.area).toBeUndefined()
  })

  it('counts what the gym hides in the chosen area only', () => {
    Object.assign(mocks.S, {
      activeEquipId: 'home', equipFilterOn: true,
      equipProfiles: [{ id: 'home', name: 'Home', equipment: ['barbell', 'cable', 'bench', 'adjustable bench'], accV: 4 }],
    })
    const host = render(<MemoryRouter><Library searchRequest={{ id: 'p', query: 'press' }} /></MemoryRouter>)
    const hidden = () => /Not in "Home"/.test(host.querySelector('.list').textContent)
    const more = () => { for (let b; (b = [...host.querySelectorAll('button')].find(el => el.textContent === 'Show more'));) act(() => b.click()) }
    more()
    expect(hidden()).toBe(true)
    act(() => room(host, 'cables').click())
    more()
    expect(rows(host).length).toBeGreaterThan(0)
    expect(hidden()).toBe(false) // this gym has every cable press; the rest are in other areas
  })

  it('says in words which areas today’s workout uses', () => {
    mocks.S.active = { entries: [{ id: '0043' }] }
    const host = render()
    expect(rooms(host).filter(el => /Today/.test(el.textContent)).map(el => el.dataset.area)).toEqual(['racks'])
  })

  it('stars the named exercise in place without opening details, moving focus or picking it', () => {
    const page = () => <MemoryRouter><Library /></MemoryRouter>
    const host = render(page())
    const row = rows(host)[3]
    const star = row.querySelector('.iv-lib-star')
    expect(star).toBeTruthy()
    expect(star.getAttribute('aria-label')).toBe(capWords(row.querySelector('.tt').textContent) + ': Add to favourites')
    expect(star.getAttribute('aria-pressed')).toBe('false')
    star.focus()
    act(() => star.click())
    expect(mocks.S.favEx).toHaveLength(1)
    expect(star.getAttribute('aria-pressed')).toBe('true')
    expect(rows(host)[3]).toBe(row)
    expect(document.activeElement).toBe(star)
    expect(exerciseDetailSheet).not.toHaveBeenCalled()
    expect(primary(host)).toBeNull()
    act(() => star.click())
    act(() => mounted.at(-1).render(page()))
    expect(mocks.S.favEx).toEqual([])
    expect(star.getAttribute('aria-pressed')).toBe('false')
  })

  it('continues a directory query and keeps selected exercises when another query arrives', () => {
    const page = searchRequest => <MemoryRouter><Library searchRequest={searchRequest} /></MemoryRouter>
    const host = render(page({ query: 'bench press' }))
    const input = host.querySelector('#iv-library-search')
    expect(input.value).toBe('bench press')
    const selected = rows(host)[0].querySelector('.tt').textContent
    expect(selected).toMatch(/bench.*press/i)
    act(() => select(rows(host)[0]).click())
    act(() => mounted.at(-1).render(page({ query: '  cable row  ' })))
    expect(input.value).toBe('cable row')
    expect(primary(host)).not.toBeNull()
    act(() => primary(host).click())
    expect(addToRoutineSheet).toHaveBeenCalledTimes(1)
    expect(addToRoutineSheet.mock.calls[0][0].n).toBe(selected)
  })

  it('does not replay the initial directory query over an edit made before passive effects', () => {
    function EditImmediately() {
      React.useLayoutEffect(() => {
        const field = document.querySelector('#iv-library-search')
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        set.call(field, 'cable row')
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }, [])
      return <Library searchRequest={{ id: 'quick', query: 'bench press' }} />
    }
    const host = render(<MemoryRouter><EditImmediately /></MemoryRouter>)
    expect(host.querySelector('#iv-library-search').value).toBe('cable row')
  })

  it('preserves edited search text when the same handoff is restored, but accepts a new handoff of the same query', () => {
    const page = searchRequest => <MemoryRouter><Library searchRequest={searchRequest} /></MemoryRouter>
    const original = { id: 'request-1', query: 'bench press' }
    const host = render(page(original))
    const input = host.querySelector('#iv-library-search')
    expect(input.value).toBe('bench press')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    act(() => { set.call(input, 'cable row'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(input.value).toBe('cable row')
    // Sheet history may temporarily omit state and then restore a structured clone of it.
    act(() => mounted.at(-1).render(page(undefined)))
    act(() => mounted.at(-1).render(page({ ...original })))
    expect(input.value).toBe('cable row')
    act(() => mounted.at(-1).render(page({ ...original, id: 'request-2' })))
    expect(input.value).toBe('bench press')
  })

  it('ignores malformed directory queries without disturbing the normal search field', () => {
    const host = render(<MemoryRouter><Library searchRequest={{ query: { unexpected: true } }} /></MemoryRouter>)
    expect(host.querySelector('#iv-library-search').value).toBe('')
    expect(rows(host).length).toBeGreaterThan(0)
  })

  it('has a labelled search, one main action, and no icon-only row Add buttons', () => {
    const host = render()
    expect(host.querySelector('h1').textContent).toBe('Library')
    expect(host.querySelector('label[for="iv-library-search"]').textContent).toBe('Search')
    expect(host.querySelectorAll('.lib-add')).toHaveLength(0)
    // nothing is picked until the user picks, so no Add action is armed yet
    expect(rows(host).every(r => select(r).getAttribute('aria-pressed') === 'false')).toBe(true)
    expect(host.querySelector('.iv-lib-primary')).toBeNull()
    expect(select(rows(host)[0]).textContent).toContain('Select')
    act(() => select(rows(host)[0]).click())
    expect(host.querySelectorAll('.iv-lib-primary .btn.primary')).toHaveLength(1)
    expect(primary(host).textContent).toBe('Add to my plan')
  })

  it('adds several picked exercises together, keeps picks across a search, and clears them', () => {
    const host = render()
    const [a, b] = rows(host).slice(0, 2).map(r => r.querySelector('.tt').textContent)
    act(() => select(rows(host)[0]).click())
    act(() => select(rows(host)[1]).click())
    expect(primary(host).querySelector('.iv-lib-count').textContent).toBe('2')
    // a pick hidden by a search stays picked
    const input = host.querySelector('#iv-library-search')
    act(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'zzzz-no-match'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(primary(host)).not.toBeNull()
    act(() => primary(host).click())
    expect(addToRoutineSheet).toHaveBeenCalledTimes(1)
    expect(addToRoutineSheet.mock.calls[0][0].map(e => e.n)).toEqual([a, b])
    expect(host.querySelector('.iv-lib-primary')).toBeNull()
    act(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })) })
    act(() => select(rows(host)[0]).click())
    act(() => host.querySelector('.iv-lib-unpick').click())
    expect(host.querySelector('.iv-lib-primary')).toBeNull()
  })

  it('opens on what you train, not the catalogue’s alphabetical start', () => {
    mocks.S.routines = [{ id: 'r', name: 'R', ex: [{ id: '0025' }] }]
    const host = render()
    expect(rows(host)[0].querySelector('.item-open').textContent).toMatch(/bench press/i)
  })

  it('adds the exercise chosen with the visible Select control through the existing flow', () => {
    const host = render(), second = rows(host)[1]
    const name = second.querySelector('.tt').textContent
    act(() => select(second).click())
    expect(select(rows(host)[1]).getAttribute('aria-pressed')).toBe('true')
    expect(primary(host).getAttribute('aria-label')).toBe(`Add “${capWords(name)}” to my plan`)
    act(() => primary(host).click())
    expect(addToRoutineSheet).toHaveBeenCalledTimes(1)
    expect(addToRoutineSheet.mock.calls[0][0].n).toBe(name)
  })

  it('keeps exercise details and custom creation on their existing actions', () => {
    const host = render(), first = rows(host)[0]
    const name = first.querySelector('.tt').textContent
    act(() => first.querySelector('.item-open').click())
    expect(exerciseDetailSheet.mock.calls[0][0].n).toBe(name)
    act(() => host.querySelector('.ex-new').click())
    expect(customExSheet).toHaveBeenCalled()
  })

  it('keeps the labelled list/card preference directly reachable', () => {
    const host = render()
    const view = host.querySelector('.ex-view-btn.with-label')
    expect(view.closest('details:not([open])')).toBeNull()
    expect(view.textContent).toBe('Cards')
    expect(view.getAttribute('aria-label')).toBe('Cards')
    act(() => view.click())
    expect(mocks.S.exerciseView).toBe('cards')
  })

  it('can open the 3D explorer directly without changing the normal By muscle destination', () => {
    const host = render()
    const map = [...host.querySelectorAll('button')].find(b => b.textContent === '3D muscle map')
    expect(map).toBeTruthy()
    act(() => map.click())
    expect(host.querySelector('h1').textContent).toBe('3D muscle map')
  })

  it('shows all four shortcuts without expanding a disclosure', () => {
    enableCommunity()
    const host = render()
    expect(labels(host)).toEqual(['By muscle', 'Ladders', 'Community', 'More ways to train'])
    expect(shortcuts(host).closest('details')).toBeNull()
  })

  it.each(['module is off', 'guest', 'server has no shared catalogue'])('leaves Community out when %s', gate => {
    enableCommunity()
    if (gate === 'module is off') mocks.S.modules = { community: false }
    if (gate === 'guest') mocks.user = null
    if (gate === 'server has no shared catalogue') mocks.config = null
    expect(labels(render())).toEqual(['By muscle', 'Ladders', 'More ways to train'])
  })

  it.each([
    ['By muscle', '/muscles', 'Muscle explorer route'],
    ['Community', '/community', 'Community route'],
    ['More ways to train', '/addons', 'Addons route'],
  ])('navigates from %s to %s', (label, path, heading) => {
    enableCommunity()
    const host = render()
    const button = controls(host).find(el => el.textContent === label)
    expect(button).toBeDefined()
    act(() => button.click())
    expect(host.querySelector('h1').textContent).toBe(heading)
  })

  it('opens the existing Skill ladders sheet from the Ladders shortcut', () => {
    const host = render()
    const button = controls(host).find(el => el.textContent === 'Ladders')
    expect(button?.getAttribute('aria-haspopup')).toBe('dialog')
    act(() => button.click())
    const sheet = useUI.getState().sheets.at(-1)
    expect(render(sheet.render(() => {})).querySelector('h3').textContent).toBe('Skill ladders')
  })

  it('a Select tap again unpicks, and the Add bar goes with the last pick', () => {
    const host = render()
    act(() => select(rows(host)[0]).click())
    act(() => select(rows(host)[0]).click())
    expect(select(rows(host)[0]).getAttribute('aria-pressed')).toBe('false')
    expect(host.querySelector('.iv-lib-primary')).toBeNull()
  })
})
