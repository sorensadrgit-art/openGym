// The season's CSS is loaded on every screen while the season is on.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const css = name => readFileSync(new URL(`./${name}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const selectors = text => [...text.matchAll(/([^{};]+)\{/g)].map(m => m[1].trim()).filter(s => s.includes(':has('))
// The last compound of a selector: what the rule is about. Without a class, id, tag or attribute of its own
// it matches anything, and behind a :has() the browser then restyles the whole page at every change.
// The commas and :has() inside a pseudo-class belong to it, so the parts are cut by depth.
const partsOf = selector => {
  const parts = ['']
  let depth = 0
  for (const c of selector) {
    depth += c === '(' ? 1 : c === ')' ? -1 : 0
    if (c === ',' && !depth) parts.push(''); else parts[parts.length - 1] += c
  }
  return parts
}
const lastOf = part => {
  let depth = 0, last = ''
  for (const c of part.trim()) {
    depth += c === '(' ? 1 : c === ')' ? -1 : 0
    if (!depth && /[\s>+~]/.test(c)) last = ''; else last += c
  }
  return last
}
const loose = selector => partsOf(selector).some(part => {
  if (!part.includes(':has(')) return false
  // What :not() and :has() name is not what the rule is about; what :is() and :where() name is.
  let last = lastOf(part)
  for (let cut; (cut = last.search(/:(not|has)\(/)) >= 0;) {
    let end = last.indexOf('(', cut), depth = 0
    do { depth += last[end] === '(' ? 1 : last[end] === ')' ? -1 : 0; end++ } while (depth && end < last.length)
    last = last.slice(0, cut) + last.slice(end)
  }
  return !/[.#[]|^[a-z]/i.test(last)
})

describe('the season never makes the page expensive', () => {
  it('knows a rule about anything from a rule about something', () => {
    expect(loose('[data-season="christmas"] .hdr:has(> .xm-lights) > :not(.xm-lights)')).toBe(true)
    expect(loose('.hdr:has(> .a) > *')).toBe(true)
    expect(loose('.whdr:has(> .a) > :not(.b,.c)')).toBe(true)
    expect(loose(':is(.a:has(> .b), .c) > :not(.d)')).toBe(true)
    expect(loose('.a:not(:has(> .b)) > *')).toBe(true)
    expect(loose('.hdr:has(> .a)')).toBe(false)
    expect(loose('.hdr:has(> .a) > .b:not(.c)')).toBe(false)
    expect(loose(':is(.card, .tile):has(> .a)')).toBe(false)
  })
  it.each(['christmas', 'halloween'])('%s has no rule about any element behind a :has()', name => {
    const all = selectors(css(name))
    expect(all.length).toBeGreaterThan(2)
    expect(all.filter(loose)).toEqual([])
  })
})
