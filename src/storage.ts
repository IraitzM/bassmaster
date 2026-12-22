import type { Session } from './music.ts'

let connection: Promise<IDBDatabase> | undefined
const memory = new Map<string, Blob>()

function db() {
  return connection ??= new Promise<IDBDatabase>((resolve,reject) => {
    const req=indexedDB.open(FILES_ONLY?'bassmaster-files':'bassmaster',1)
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('sessions',{keyPath:'id'})
      req.result.createObjectStore('audio')
    }
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}

async function transaction<T>(mode: IDBTransactionMode, action:(tx: IDBTransaction)=>IDBRequest<T>) {
  const database = await db()
  return new Promise<T>((resolve,reject) => {
    const tx=database.transaction(['sessions','audio'],mode)
    const req=action(tx)
    tx.oncomplete=()=>resolve(req.result)
    tx.onabort=()=>reject(tx.error)
  })
}

export const sessions = () => transaction('readonly',tx=>tx.objectStore('sessions').getAll() as IDBRequest<Session[]>)
export async function save(s: Session,audio?: Blob) {
  if (audio) memory.set(s.id,audio)
  const pending = memory.get(s.id)
  await transaction('readwrite',tx=>{
    if (pending) tx.objectStore('audio').put(pending,s.id)
    return tx.objectStore('sessions').put(s)
  })
  memory.delete(s.id)
}
export async function recording(id: string): Promise<Blob|undefined> {
  return memory.get(id) || transaction('readonly',tx=>tx.objectStore('audio').get(id))
}
export async function remove(id: string) {
  if (memory.delete(id)) return
  await transaction('readwrite',tx=>{
    tx.objectStore('audio').delete(id)
    return tx.objectStore('sessions').delete(id)
  })
}
