import { listenKeys } from 'nanostores'
import { useCallback, useRef, useSyncExternalStore } from 'react'

export function useStore(store, { keys, deps = [store, keys], ssr } = {}) {
  let snapshotRef = useRef()
  snapshotRef.current = store.get()

  let subscribe = useCallback(onChange => {
    // The store filters writes; React compares the emitted snapshots.
    let listener = value => {
      snapshotRef.current = value
      onChange()
    }
    snapshotRef.current = store.value

    return keys?.length
      ? listenKeys(store, keys, listener)
      : store.listen(listener)
  }, deps)

  let get = () => snapshotRef.current

  let server = get
  if (ssr && 'init' in store) {
    server = ssr === 'initial' ? () => store.init : ssr
  }

  return useSyncExternalStore(subscribe, get, server)
}

let loadings = new WeakMap()

let isLoading = value => value.isLoading || value.state === 'loading'

function suspend(store) {
  let promise = loadings.get(store)
  if (!promise) {
    promise = new Promise(resolve => {
      let unbind = store.listen(value => {
        if (!isLoading(value)) {
          loadings.delete(store)
          unbind()
          resolve()
        }
      })
    })
    loadings.set(store, promise)
  }
  return promise
}

export function useLoadingStore(store) {
  let value = useStore(store)
  if (isLoading(value)) throw suspend(store)
  if (value.state === 'failed' || value.error) throw value.error
  return value.state === 'ready' ? value.value : value
}
