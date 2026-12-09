import Skeleton from './Skeleton.jsx'
import { t } from '../lib/i18n.js'

// Keep the current shell available while a route chunk arrives. The shared skeleton owns the
// one status announcement and already respects both system and in-app reduced motion.
export default function RouteLoading() {
  return <div className="iv-route-loading">
    <p className="iv-route-loading-label" aria-hidden="true">{t('Loading…')}</p>
    <Skeleton label={t('Loading…')} lines={3} />
  </div>
}
