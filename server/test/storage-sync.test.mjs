import assert from 'node:assert/strict'
import test from 'node:test'

import { createStorageSyncQueue } from '../../src/helper/storageSync.ts'

const createFakeTimers = () => {
  let now = 0
  let nextHandle = 0
  const tasks = new Map()

  return {
    timers: {
      setTimeout: (callback, delay) => {
        const handle = ++nextHandle
        tasks.set(handle, { callback, at: now + delay })
        return handle
      },
      clearTimeout: (handle) => {
        tasks.delete(handle)
      },
    },
    advance: (ms) => {
      now += ms
      while (true) {
        const due = [...tasks.entries()]
          .filter(([, task]) => task.at <= now)
          .sort((left, right) => left[1].at - right[1].at)[0]
        if (!due) return
        tasks.delete(due[0])
        due[1].callback()
      }
    },
  }
}

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await new Promise((resolve) => setImmediate(resolve))
}

const createDeferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('debounces regular changes and sends the latest snapshot', async () => {
  const { timers, advance } = createFakeTimers()
  let snapshot = { 'config/default-theme': 'light' }
  const saved = []
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: async (value) => {
      saved.push(value)
      return value
    },
    delayMs: 400,
    timers,
  })

  snapshot = { 'config/default-theme': 'dark' }
  queue.notifyChange()
  snapshot = { 'config/default-theme': 'sepia' }
  queue.notifyChange()

  assert.equal(saved.length, 0)
  advance(399)
  assert.equal(saved.length, 0)
  advance(1)
  await flushMicrotasks()

  assert.deepEqual(saved, [{ 'config/default-theme': 'sepia' }])
  assert.equal(queue.isDirty(), false)
})

test('serializes in-flight saves and never lets an older request overwrite the latest', async () => {
  const { timers } = createFakeTimers()
  let snapshot = { 'config/connection-sort-key': 'default' }
  const requests = []
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: (value) => {
      const deferred = createDeferred()
      requests.push({ value, deferred })
      return deferred.promise
    },
    timers,
  })

  queue.notifyChange({ immediate: true })
  await flushMicrotasks()
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].value, { 'config/connection-sort-key': 'default' })

  snapshot = { 'config/connection-sort-key': 'download' }
  queue.notifyChange({ immediate: true })
  snapshot = { 'config/connection-sort-key': 'recent' }
  queue.notifyChange()
  await flushMicrotasks()

  assert.equal(requests.length, 1)

  requests[0].deferred.resolve(requests[0].value)
  await flushMicrotasks()
  await flushMicrotasks()
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[1].value, { 'config/connection-sort-key': 'recent' })

  requests[1].deferred.resolve(requests[1].value)
  await flushMicrotasks()
  await flushMicrotasks()
  assert.equal(requests.length, 2)
  assert.equal(queue.isDirty(), false)
})

test('keeps pending changes after a failed save and retries automatically', async () => {
  const { timers, advance } = createFakeTimers()
  let snapshot = { 'config/independent-latency-test': 'false' }
  const attempts = []
  const errors = []
  const savedBaselines = []
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: async (value) => {
      attempts.push(value)
      if (attempts.length === 1) {
        throw new Error('network down')
      }
      return value
    },
    onSaved: (value) => savedBaselines.push(value),
    onError: (error) => errors.push(error),
    retryDelayMs: 2000,
    timers,
  })

  queue.notifyChange({ immediate: true })
  await flushMicrotasks()

  assert.equal(attempts.length, 1)
  assert.equal(errors.length, 1)
  assert.equal(savedBaselines.length, 0)
  assert.equal(queue.isDirty(), true)

  snapshot = { 'config/independent-latency-test': 'true', 'config/default-theme': 'dark' }
  advance(2000)
  await flushMicrotasks()

  assert.equal(attempts.length, 2)
  assert.deepEqual(attempts[1], snapshot)
  assert.equal(savedBaselines.length, 1)
  assert.deepEqual(savedBaselines[0], snapshot)
  assert.equal(queue.isDirty(), false)
})

test('retries pending changes when the page becomes visible or the network returns', async () => {
  const { timers } = createFakeTimers()
  const snapshot = { 'config/provider-proxy-category-feature-enabled': 'false' }
  let shouldFail = true
  let successfulSaves = 0
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: async (value) => {
      if (shouldFail) {
        throw new Error('offline')
      }
      successfulSaves += 1
      return value
    },
    timers,
  })

  queue.notifyChange({ immediate: true })
  await flushMicrotasks()
  assert.equal(successfulSaves, 0)
  assert.equal(queue.isDirty(), true)

  shouldFail = false
  queue.retryNow()
  await flushMicrotasks()
  await flushMicrotasks()

  assert.equal(successfulSaves, 1)
  assert.equal(queue.isDirty(), false)
})

test('flushes pending snapshot with keepalive on hide or unload', async () => {
  const { timers } = createFakeTimers()
  const snapshot = { 'config/table-sorting': JSON.stringify([{ id: 'dlSpeed', desc: true }]) }
  const saves = []
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: async (value, options) => {
      saves.push({ value, options })
      return value
    },
    delayMs: 400,
    timers,
  })

  queue.notifyChange()
  queue.flush({ keepalive: true })
  await flushMicrotasks()

  assert.equal(saves.length, 1)
  assert.deepEqual(saves[0].value, snapshot)
  assert.equal(saves[0].options.keepalive, true)
})

test('syncNow waits for an in-flight save before sending the latest snapshot', async () => {
  const { timers } = createFakeTimers()
  let snapshot = { 'config/a': '1' }
  const requests = []
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: (value) => {
      const deferred = createDeferred()
      requests.push({ value, deferred })
      return deferred.promise
    },
    timers,
  })

  queue.notifyChange({ immediate: true })
  await flushMicrotasks()
  snapshot = { 'config/a': '2' }
  const wait = queue.syncNow()

  assert.equal(requests.length, 1)
  requests[0].deferred.resolve(requests[0].value)
  await flushMicrotasks()
  await flushMicrotasks()

  assert.equal(requests.length, 2)
  assert.deepEqual(requests[1].value, { 'config/a': '2' })
  requests[1].deferred.resolve(requests[1].value)
  await wait

  assert.equal(queue.isDirty(), false)
})

test('never commits before the remote snapshot is merged and sends the latest snapshot once merged', async () => {
  const { timers, advance } = createFakeTimers()
  let snapshot = { 'config/independent-latency-test': 'true' }
  let commitAllowed = false
  const saved = []
  const errors = []
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: async (value) => {
      saved.push(value)
      return value
    },
    isCommitAllowed: () => commitAllowed,
    onError: (error) => errors.push(error),
    delayMs: 400,
    retryDelayMs: 2000,
    timers,
  })

  queue.notifyChange({ immediate: true })
  await flushMicrotasks()
  queue.notifyChange()
  advance(400)
  await flushMicrotasks()
  await queue.syncNow()
  await flushMicrotasks()

  assert.deepEqual(saved, [], 'a local-only snapshot must not replace the shared one')
  assert.equal(queue.isDirty(), true, 'pending changes stay queued while the pull is missing')
  assert.deepEqual(errors, [], 'a blocked commit is not a failed request')

  snapshot = { 'config/independent-latency-test': 'true', 'config/default-theme': 'night' }
  queue.notifyChange()
  commitAllowed = true
  queue.retryNow()
  await flushMicrotasks()
  await flushMicrotasks()

  assert.deepEqual(saved, [snapshot], 'the merged snapshot is sent after the pull succeeds')
  assert.equal(queue.isDirty(), false)
})

test('keeps the guard independent from save failures so retries still work once merged', async () => {
  const { timers, advance } = createFakeTimers()
  let snapshot = { 'config/provider-proxy-category-feature-enabled': 'false' }
  let commitAllowed = false
  let attempts = 0
  const queue = createStorageSyncQueue({
    readSnapshot: () => snapshot,
    saveSnapshot: async (value) => {
      attempts += 1
      if (attempts === 1) throw new Error('network down')
      return value
    },
    isCommitAllowed: () => commitAllowed,
    delayMs: 400,
    retryDelayMs: 2000,
    timers,
  })

  queue.notifyChange()
  advance(400)
  await flushMicrotasks()
  assert.equal(attempts, 0)

  commitAllowed = true
  snapshot = {
    'config/provider-proxy-category-feature-enabled': 'false',
    'config/default-theme': 'business',
  }
  queue.notifyChange()
  advance(400)
  await flushMicrotasks()
  assert.equal(attempts, 1, 'merged snapshot is attempted once the guard opens')

  advance(2000)
  await flushMicrotasks()
  assert.equal(attempts, 2, 'failed saves still retry after the guard opened')
})
