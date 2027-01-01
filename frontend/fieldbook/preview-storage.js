export function createPreviewStorage(scenario, source) {
  const key = `ironvane:fieldbook:v1:${scenario}`
  let storage

  return {
    read(decode, seed) {
      try {
        storage = typeof source === 'function' ? source() : source
        const text = storage.getItem(key)
        if (text === null) return { snapshot: seed, storageMode: 'available' }
        const snapshot = decode(JSON.parse(text))
        if (snapshot) return { snapshot, storageMode: 'available' }
      } catch {
        storage = null
      }
      storage = null
      return { snapshot: seed, storageMode: 'memory-only' }
    },
    write(snapshot) {
      if (!storage) return 'memory-only'
      try {
        storage.setItem(key, JSON.stringify(snapshot))
        return 'available'
      } catch {
        storage = null
        return 'memory-only'
      }
    },
  }
}
