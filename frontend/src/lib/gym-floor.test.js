import { afterEach, describe, expect, it } from 'vitest'
import { AREAS, areaOf, areasFor, gymAreas } from './gym-floor.js'
import { ALL_EQUIPMENT, ACCESSORIES, ACC_V } from './equipment.js'
import { EXDB, allExercises, registerCustom } from './exercises.js'

const ISO = '2026-09-14' // a Monday
const idOf = (eq, pick = () => true) => EXDB.find(e => e.eq === eq && pick(e)).id
const state = extra => ({ routines: [], workouts: [], customEx: [], week: {}, dayPlan: {}, equipProfiles: [], ...extra })
const gym = (equipment, extra) => state({
  equipFilterOn: true, activeEquipId: 'g', equipProfiles: [{ id: 'g', name: 'Home', equipment, accV: ACC_V, ...extra }],
})
const ids = S => gymAreas(S, allExercises(S)).map(a => a.id)

describe('areaOf', () => {
  it('puts every catalogue exercise and every equipment a profile can tick in one known area', () => {
    const known = AREAS.map(a => a.id)
    expect(EXDB.filter(e => !known.includes(areaOf(e))).map(e => e.eq)).toEqual([])
    expect(ALL_EQUIPMENT.filter(eq => !ACCESSORIES.includes(eq) && !known.includes(areaOf({ eq })))).toEqual([])
  })
  it('goes by the machine, not only by the equipment word', () => {
    expect(areaOf({ eq: 'leverage machine', mk: 'cardio' })).toBe('cardio')
    expect(areaOf({ eq: 'leverage machine', mk: 'leg-press' })).toBe('machines')
    expect(areaOf({ eq: 'leverage machine' })).toBe('machines') // one of your own exercises
    expect(areaOf({ eq: 'smith machine' })).toBe('racks')
    expect(areaOf({ eq: 'assisted', mk: 'none' })).toBe('floor')
  })
  it('has no area for a word it does not know', () => {
    expect(areaOf({ eq: 'custom' })).toBeNull()
    expect(areaOf({})).toBeNull()
    expect(areaOf(undefined)).toBeNull()
  })
})

describe('gymAreas', () => {
  it('is the whole gym without a profile', () => {
    expect(ids(state())).toEqual(AREAS.map(a => a.id))
  })
  it('draws only what the active gym has, and always the open floor', () => {
    expect(ids(gym(['kettlebell']))).toEqual(['weights', 'floor'])
    expect(ids(gym([]))).toEqual(['floor'])
  })
  it('follows the machines a gym lists', () => {
    expect(ids(gym(['leverage machine'], { machines: ['cardio'] }))).toEqual(['cardio', 'floor'])
    expect(ids(gym(['leverage machine'], { machines: ['leg-press'] }))).toEqual(['machines', 'floor'])
  })
  it('names the equipment you have there, most used first', () => {
    const S = gym(['kettlebell', 'dumbbell'])
    expect(gymAreas(S, allExercises(S))[0].kit).toEqual(['dumbbell', 'kettlebell'])
  })
  it('does not call a treadmill a leverage machine', () => {
    const S = gym(['leverage machine'], { machines: ['cardio'] })
    expect(gymAreas(S, allExercises(S))[0].kit).toEqual([])
  })
  it('draws every area when all equipment is shown', () => {
    const S = gym(['kettlebell'])
    expect(gymAreas(S, allExercises(S), true)).toHaveLength(AREAS.length)
  })
})

describe('areasFor', () => {
  afterEach(() => registerCustom([]))
  const routine = { id: 'r', name: 'Push', ex: [{ id: idOf('barbell') }, { id: idOf('cable') }, { id: idOf('cable', e => e.id !== idOf('cable')) }] }
  it('reads the day off the plan', () => {
    const S = state({ routines: [routine], week: { 1: ['r'] } })
    expect([...areasFor(S, ISO)]).toEqual(['racks', 'cables'])
  })
  it('is empty on a rest day and without a plan', () => {
    expect(areasFor(state(), ISO).size).toBe(0)
    expect(areasFor(state({ routines: [routine], week: { 1: ['r'] }, dayPlan: { [ISO]: 'rest' } }), ISO).size).toBe(0)
  })
  it('goes by the workout in progress once there is one', () => {
    const S = state({ routines: [routine], week: { 1: ['r'] }, active: { entries: [{ id: idOf('dumbbell') }] } })
    expect([...areasFor(S, ISO)]).toEqual(['weights'])
  })
  it('keeps to the plan while a past day is logged or corrected', () => {
    for (const how of [{ backfill: { durationMin: 60 } }, { editingWorkoutId: 'w' }]) {
      const S = state({ routines: [routine], week: { 1: ['r'] }, active: { ...how, entries: [{ id: idOf('dumbbell') }] } })
      expect([...areasFor(S, ISO)]).toEqual(['racks', 'cables'])
    }
  })
  it('counts your own exercises and skips one that is gone', () => {
    registerCustom([{ id: 'cx1', n: 'Farm walk', eq: 'sandbag', bp: 'full body' }])
    const S = state({ active: { entries: [{ id: 'cx1' }, { id: 'deleted' }] } })
    expect([...areasFor(S, ISO)]).toEqual(['weights'])
  })
})
