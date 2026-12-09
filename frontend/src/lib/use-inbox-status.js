// What the screens read of the upload address's last look (lib/activity-inbox-run.js).
import { useSyncExternalStore } from 'react'
import { inboxStatus, onInboxStatus } from './activity-inbox-run.js'

export const useInboxStatus = () => useSyncExternalStore(onInboxStatus, inboxStatus, inboxStatus)
