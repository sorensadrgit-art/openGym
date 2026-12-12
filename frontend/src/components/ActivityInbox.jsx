import { useEffect, useState } from 'react'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtAgo } from '../lib/format.js'
import { copyText } from '../lib/clipboard.js'
import { getInbox, makeAddress, stopAddress, checkInbox, discardWaiting } from '../lib/activity-inbox-run.js'
import { useInboxStatus } from '../lib/use-inbox-status.js'
import { confirmSheet } from '../sheets.jsx'
import { Section, Row, Button } from './ui.jsx'
import Icon from './Icon.jsx'

/* Settings → Integrations → Upload address (R14, ADR 0017): an address FitoTrack's auto-export
   (or any app that can POST a file) sends each finished run to. The server keeps the file until a
   signed-in device brings it in (lib/activity-inbox-run.js) and then deletes it. This sheet makes
   the address, copies it, shows what is waiting, lets the person discard a file this device cannot
   read, makes a new address or turns it off. Shown only where the server's owner turned it on. */

export const INBOX_DOCS = 'https://github.com/DuarteSantos8/openGym/blob/main/docs/INTEGRATIONS.md#upload-address'
const toast = m => useUI.getState().toast(m)

export const activityInboxSheet = onChange => useUI.getState().openSheet(close => <ActivityInboxSheet close={close} onChange={onChange} />)

export function ActivityInboxSheet({ close, onChange }) {
  const [view, setView] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  const status = useInboxStatus()
  const load = () => getInbox().then(v => { setView(v); setErr(false); onChange?.(v?.address || null) }).catch(() => setErr(true))
  useEffect(() => { load() }, [])
  // A look that finished while the sheet is open: what is waiting changed.
  useEffect(() => { if (view && !status.busy) load() }, [status.last])

  const apply = async (fn, msg) => {
    setBusy(true)
    try { await fn(); await load(); if (msg) toast(msg) }
    catch { toast(t('Something went wrong')) }
    finally { setBusy(false) }
  }
  const copy = async (text, msg) => { if (await copyText(text)) toast(msg); else toast(t('Something went wrong')) }

  const head = <div className="intg-head">
    <h3 className="intg-h"><Icon name="link" /><span>{t('Upload address')}</span></h3>
    {view?.address?.on && <span className="intg-pill connected">{t('Connected')}</span>}
  </div>
  if (err) return <>{head}<p className="intg-lead">{t('Could not reach your server')}</p><Button variant="plain" onClick={close}>{t('Done')}</Button></>
  if (!view) return <>{head}<p className="intg-lead">{t('Loading…')}</p></>

  const a = view.address || { on: false }
  const files = Array.isArray(view.files) ? view.files : []
  const bad = new Set(status.unreadable || [])
  const L = view.limits
  const limits = L ? <p className="intg-note">{t('Files up to {0} MB, at most {1} waiting, each kept for {2} days.', L.maxMB, L.maxFiles, L.days)}</p> : null

  const waiting = <Section title={t('Waiting on your server')}>
    {files.length === 0
      ? <Row title={t('Nothing is waiting.')} />
      : files.map(f => <Row key={f.id} icon={bad.has(f.id) ? 'warning' : 'download'} iconTint={bad.has(f.id) ? 'var(--orange)' : 'var(--teal)'}
          title={String(f.kind || '').toUpperCase() + ' · ' + fmtAgo(f.received)}
          subtitle={bad.has(f.id) ? t('This device could not read it.') : t('Comes in the next time this device looks.')}>
          {bad.has(f.id) && <Button variant="plain" size="xs" disabled={busy} onClick={() => confirmSheet({
            title: t('Discard this file?'), message: t('It is deleted from your server. Nothing was imported from it.'),
            confirmText: t('Discard'), danger: true, onConfirm: () => apply(() => discardWaiting(f.id)),
          })}>{t('Discard')}</Button>}
        </Row>)}
  </Section>

  if (!a.on) return <>
    {head}
    <p className="intg-lead">{t('An address FitoTrack or another app can send each finished run to. Your server keeps the file until one of your devices brings it in, then deletes it.')}</p>
    {limits}
    <Button variant="primary" disabled={busy} onClick={() => apply(() => makeAddress(false))}>{t('Make my upload address')}</Button>
    <div style={{ height: 8 }} />
    <Button variant="tinted" onClick={() => window.open(INBOX_DOCS, '_blank', 'noopener')}>{t('How to set it up')}</Button>
    {files.length > 0 && <><div style={{ height: 12 }} />{waiting}</>}
    <div style={{ height: 8 }} />
    <Button variant="ghost" className="dim" onClick={close}>{t('Done')}</Button>
  </>

  return <>
    {head}
    <p className="intg-lead">{t('Paste this address where the other app sends its files. It can only add files, but keep it to yourself.')}</p>
    {a.url
      ? <div className="cal-url" translate="no"><code>{a.url}</code></div>
      : <p className="intg-note warn">{t('The server cannot show this address again. Make a new one.')}</p>}
    <p className="intg-note">{a.used ? t('Last file received {0}', fmtAgo(a.used)) : t('No file received yet.')}</p>
    {a.url && <div className="intg-btns" style={{ marginTop: 12 }}>
      <Button variant="primary" icon="copy" onClick={() => copy(a.url, t('Address copied. Paste it into the other app.'))}>{t('Copy address')}</Button>
    </div>}
    <p className="intg-note">{t('In FitoTrack: Settings, Database, Export workouts as GPX. Add an HTTP POST request and paste the address as its URL.')}</p>
    {a.token && <>
      <p className="intg-note">{t('An app with a bearer token field can send to {0} with this token instead.', a.base)}</p>
      <div className="intg-btns"><Button variant="tinted" icon="key" onClick={() => copy(a.token, t('Token copied'))}>{t('Copy token')}</Button></div>
    </>}
    {limits}
    <div style={{ height: 12 }} />
    {waiting}
    <div className="sect-b">
      <button type="button" className="lrow tap" disabled={busy || status.busy} onClick={() => apply(() => checkInbox({ force: true }))}>
        <Icon name="reset" className="intg-act-i" /><span className="lrow-m"><span className="lrow-t">{t('Check now')}</span></span></button>
      <button type="button" className="lrow tap" disabled={busy} onClick={() => confirmSheet({
        title: t('Make a new address?'), message: t('The old address stops working, and the other app needs the new one.'),
        confirmText: t('Make a new address'), onConfirm: () => apply(() => makeAddress(true), t('New address made. The old one is gone.')),
      })}><Icon name="key" className="intg-act-i" /><span className="lrow-m"><span className="lrow-t">{t('Make a new address')}</span></span></button>
    </div>
    <div className="sect-b intg-end">
      <button type="button" className="lrow tap danger" disabled={busy} onClick={() => confirmSheet({
        title: t('Turn off the upload address?'), message: t('The address stops working at once. Files already waiting stay until a device brings them in.'),
        confirmText: t('Turn off'), danger: true, onConfirm: () => apply(() => stopAddress(), t('Upload address off')),
      })}><Icon name="trash" className="intg-act-i" /><span className="lrow-m"><span className="lrow-t">{t('Turn off')}</span></span></button>
    </div>
    <div style={{ height: 8 }} />
    <Button variant="plain" onClick={close}>{t('Done')}</Button>
  </>
}
