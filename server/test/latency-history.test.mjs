import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveLatencyHistory } from '../../src/helper/latencyHistory.ts'

const createEntry = (delay) => ({
  time: new Date(0).toISOString(),
  delay,
})

test('writes group test results into the extra url bucket when independent test is enabled', () => {
  const defaultHistory = [createEntry(10)]
  const node = { history: defaultHistory, extra: {} }

  const history = resolveLatencyHistory(node, node, {
    groupName: 'HK Group',
    bucketUrl: 'https://test.example/hk',
    independentLatencyTest: true,
    isSingBox: false,
  })

  history.push(createEntry(42))

  assert.deepEqual(node.extra['https://test.example/hk'].history, [createEntry(42)])
  assert.deepEqual(node.history, [createEntry(10)])
})

test('writes failure result into the same group bucket', () => {
  const node = { history: [], extra: {} }
  const history = resolveLatencyHistory(node, node, {
    groupName: 'HK Group',
    bucketUrl: 'https://test.example/hk',
    independentLatencyTest: true,
    isSingBox: false,
  })

  history.push(createEntry(10000))

  assert.equal(node.extra['https://test.example/hk'].history.at(-1).delay, 10000)
  assert.equal(node.history.length, 0)
})

test('keeps default history when independent test is disabled', () => {
  const node = { history: [], extra: {} }
  const history = resolveLatencyHistory(node, node, {
    groupName: 'HK Group',
    bucketUrl: 'https://test.example/hk',
    independentLatencyTest: false,
    isSingBox: false,
  })

  history.push(createEntry(30))

  assert.deepEqual(node.history, [createEntry(30)])
  assert.equal(node.extra['https://test.example/hk'], undefined)
})

test('keeps default history for sing-box', () => {
  const node = { history: [], extra: {} }
  const history = resolveLatencyHistory(node, node, {
    groupName: 'HK Group',
    bucketUrl: 'https://test.example/hk',
    independentLatencyTest: true,
    isSingBox: true,
  })

  history.push(createEntry(35))

  assert.deepEqual(node.history, [createEntry(35)])
  assert.equal(node.extra['https://test.example/hk'], undefined)
})

test('keeps default history when groupName is omitted', () => {
  const node = { history: [], extra: {} }
  const history = resolveLatencyHistory(node, node, {
    groupName: undefined,
    bucketUrl: 'https://test.example/hk',
    independentLatencyTest: true,
    isSingBox: false,
  })

  history.push(createEntry(36))

  assert.deepEqual(node.history, [createEntry(36)])
  assert.equal(Object.keys(node.extra).length, 0)
})

test('falls back to the current node default history when proxy node has no extra', () => {
  const fallbackHistory = [createEntry(20)]
  const proxyNode = { history: [createEntry(1)] }
  const fallbackNode = { history: fallbackHistory }

  const history = resolveLatencyHistory(proxyNode, fallbackNode, {
    groupName: 'HK Group',
    bucketUrl: 'https://test.example/hk',
    independentLatencyTest: true,
    isSingBox: false,
  })

  assert.equal(history, fallbackHistory)
  assert.equal(proxyNode.extra, undefined)
})

test('returns empty history when proxy node is missing', () => {
  const history = resolveLatencyHistory(
    undefined,
    { history: [] },
    {
      groupName: 'HK Group',
      bucketUrl: 'https://test.example/hk',
      independentLatencyTest: true,
      isSingBox: false,
    },
  )

  assert.deepEqual(history, [])
})

test('creates an empty bucket when missing', () => {
  const node = { history: [createEntry(1)], extra: {} }

  const history = resolveLatencyHistory(node, node, {
    groupName: 'HK Group',
    bucketUrl: 'https://test.example/hk',
    independentLatencyTest: true,
    isSingBox: false,
  })

  assert.deepEqual(history, [])
  assert.deepEqual(node.extra['https://test.example/hk'], { history: [], alive: true })
})
