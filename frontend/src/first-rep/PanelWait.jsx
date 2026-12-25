import { BrandMark } from '../components/BrandLogo.jsx'
import { isCloud } from '../lib/edition.js'
import { t } from '../lib/i18n.js'
import FirstHead from '../views/FirstHead.jsx'

// What the sign-in panel shows while the app is still on its way, here and in App.jsx before its
// store is ready. The Cloud edition's sign-in always opens with the same words, so they are up
// already, with room held for what follows them: the text stays put when the buttons arrive.
// Elsewhere it is the mark, in the place the app shows it.
export default function PanelWait() {
  if (isCloud()) return (
    <div className="narrow iv-first">
      <FirstHead />
      <div aria-hidden="true" style={{ visibility: 'hidden' }}>
        <div className="iv-first-do">
          <span className="btn">{t('Sign in or create account')}</span>
          <span className="btn">{t('Continue without account')}</span>
        </div>
        <p className="iv-first-note">{t('With an account your training follows you to your other devices. Without one it stays on this device.')}</p>
        <span className="btn ghost">{t('Admin? Use your passkey')}</span>
      </div>
    </div>
  )
  return (
    <div style={{ paddingTop: '44vh', display: 'flex', justifyContent: 'center' }}>
      <BrandMark height={28} />
    </div>
  )
}
