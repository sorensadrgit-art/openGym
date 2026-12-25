// Into the app as Sam, past the account's own age question where it is asked.
import { expect } from '@playwright/test'

export const ageQuestion = page => page.getByRole('heading', { name: 'How old are you?' })

// A profile made just now on the app's server has no age range of its own yet: the first screen's
// answer stays on this device (src/lib/age-policy.js), so the app asks once more, for the account.
// It asks a moment after Home shows, once the profile has arrived, hence the wait. Asked, the
// question stays until it is answered: one that goes away by itself fails here.
export const inApp = async (page, timeout = 20_000) => {
  const hi = page.getByText(/^Hi Sam\b/)
  const asked = ageQuestion(page)
  await expect(hi.or(asked)).toBeVisible({ timeout })
  await asked.waitFor({ timeout: 3000 }).catch(() => {})
  if (await asked.isVisible()) await page.getByRole('button', { name: '18 or older' }).click({ timeout: 10_000 })
  await expect(asked).toBeHidden({ timeout })
  await expect(hi).toBeVisible({ timeout })
}

/**
 * Notes every time the age question is on a page of `context`, however briefly, over reloads and
 * the trip to the identity provider too. Call it before the page opens. Returns a function that
 * says how often it was seen in a page's tab.
 */
export const watchAgeQuestion = async context => {
  await context.addInitScript(() => {
    let there = false
    const look = () => {
      const now = [...document.querySelectorAll('h1, h2, h3')].some(h => h.textContent.trim() === 'How old are you?')
      if (now && !there) try { sessionStorage.setItem('e2e_age_asked', String(1 + Number(sessionStorage.getItem('e2e_age_asked') || 0))) } catch { /* not the app's page */ }
      there = now
    }
    new MutationObserver(look).observe(document, { childList: true, subtree: true, characterData: true })
  })
  return page => page.evaluate(() => Number(sessionStorage.getItem('e2e_age_asked') || 0))
}

// Into the app as Sam on another device: this account has answered before, so it is not asked.
export const inAppReturning = async (page, timesAsked, timeout = 20_000) => {
  await expect(page.getByText(/^Hi Sam\b/)).toBeVisible({ timeout })
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('gym_state_v1') || '{}').ageBand), { timeout }).toBe('adult')
  expect(await timesAsked(page), 'times the age question was shown').toBe(0)
}
