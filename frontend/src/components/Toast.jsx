import { useRef } from 'react'
import { useUI } from '../store/useUI.js'
import Icon from './Icon.jsx'
import { t } from '../lib/i18n.js'

// The one toast. Mostly text; with an action (the Undo after a set is removed) it carries a button
// at its end, stays longer and holds still while a finger, the mouse or the keyboard's focus rests on it. Its × sends it
// away at once: five seconds of Undo over the set list is long when you did mean to delete. The ×
// sits at the start, the far end from Undo, so a thumb aiming for one never lands on the other.
export default function Toast() {
  const msg = useUI(s => s.toastMsg)
  const action = useUI(s => s.toastAction)
  const retired = useUI(s => s.starterToast?.retired)
  const { pauseToast, resumeToast, runToastAction, dismissToast } = useUI.getState()
  const live = !!(msg && action)
  // The focus a mouse press leaves behind is no keyboard: without this the toast would stay for good.
  const pressed = useRef(false)
  const hold = () => pauseToast('pointer')
  const letGo = () => { pressed.current = false; resumeToast('pointer') }
  return <div id="toast" role="status" className={(msg && !retired ? 'show' : '') + (live ? ' has-action' : '')}
    style={retired ? { transition: 'none' } : undefined}
    onFocus={live ? (() => { if (!pressed.current) pauseToast('focus') }) : undefined} onBlur={live ? (() => resumeToast('focus')) : undefined}
    onPointerEnter={live ? hold : undefined} onPointerDown={live ? (() => { pressed.current = true; hold() }) : undefined}
    onPointerLeave={live ? letGo : undefined} onPointerCancel={live ? letGo : undefined}
    onPointerUp={live ? (e => { pressed.current = false; if (e.pointerType !== 'mouse') letGo() }) : undefined}>
    {live && <button type="button" className="toast-x" aria-label={t('Close')} onClick={dismissToast}>
      <Icon name="xmark" />
    </button>}
    <span className="toast-msg">{msg}</span>
    {live && <button type="button" className="toast-act" key={action.id} onClick={runToastAction}>
      <Icon name="undo" />{action.label}
    </button>}
  </div>
}
