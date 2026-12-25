// How the Cloud edition's sign-in opens (views/Login.jsx): the mark, the statement and the line
// under it. A file of its own, with no store and no app code, because the boot entry draws it as
// well while the app is still on its way (first-rep/PanelWait.jsx).
import BrandLogo from '../components/BrandLogo.jsx'
import { t, useLang } from '../lib/i18n.js'
import './first-screen.css'

/** A line of short sentences, one to a row: "A. B. C." becomes ["A.", "B.", "C."]. Any script's
    full stop counts; a line with none stays whole. */
export const sentences = line => String(line || '').match(/[^.!?。！？।]+[.!?。！？।]*/g)?.map(s => s.trim()).filter(Boolean) || []

export default function FirstHead() {
  useLang()
  return <>
    <div className="iv-first-mark"><BrandLogo size={30} /></div>
    {/* The statement is the screen: one sentence a line, set large. */}
    <h1 className="iv-first-say">{sentences(t('Your workouts. Your weights. Your profile.')).map((line, i) => <span key={i}>{line}</span>)}</h1>
    <p className="iv-first-lead">{t('Answer six questions for a plan that fits you, or pick one yourself.')}</p>
  </>
}
