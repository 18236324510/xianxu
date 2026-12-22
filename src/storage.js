const db = new Promise((resolve, reject) => {
  const r = indexedDB.open('xianxu-library', 1)
  r.onupgradeneeded = () => {
    for (const store of ['scores', 'audio']) r.result.createObjectStore(store)
  }
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
async function transaction(action, mode = 'readonly') {
  const conn = await db
  return new Promise((resolve, reject) => {
    const tx = conn.transaction(['scores', 'audio'], mode)
    const req = action(tx.objectStore('scores'), tx.objectStore('audio'))
    tx.oncomplete = () => resolve(req?.result)
    tx.onabort = tx.onerror = () => reject(tx.error)
  })
}
export const allScores = () => transaction((s) => s.getAll())
export const getAudio = (id) => transaction((_, a) => a.get(id))
export const saveScore = (song, blob) =>
  transaction((s, a) => {
    s.put(song, song.id)
    if (blob) a.put(blob, song.id)
  }, 'readwrite')
export const removeScore = (id) =>
  transaction((s, a) => {
    s.delete(id)
    a.delete(id)
  }, 'readwrite')
export const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
export const put = (key, val) => {
  try {
    localStorage.setItem(key, JSON.stringify(val))
    return true
  } catch {
    return false
  }
}
