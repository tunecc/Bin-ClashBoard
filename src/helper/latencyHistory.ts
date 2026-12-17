export type LatencyHistoryEntry = {
  time: string
  delay: number
}

export type LatencyHistoryNode = {
  history?: LatencyHistoryEntry[]
  extra?: Record<
    string,
    {
      history: LatencyHistoryEntry[]
      alive?: boolean
    }
  >
}

export const usesIndependentLatencyBucket = (
  groupName: string | undefined,
  independentLatencyTest: boolean,
  isSingBox: boolean,
) => Boolean(groupName && independentLatencyTest && !isSingBox)

export const resolveLatencyHistory = (
  proxyNode: LatencyHistoryNode | undefined,
  fallbackNode: LatencyHistoryNode | undefined,
  options: {
    groupName?: string
    bucketUrl: string
    independentLatencyTest: boolean
    isSingBox: boolean
  },
): LatencyHistoryEntry[] => {
  if (
    usesIndependentLatencyBucket(
      options.groupName,
      options.independentLatencyTest,
      options.isSingBox,
    )
  ) {
    if (!proxyNode) {
      return []
    }

    if (!proxyNode.extra) {
      return fallbackNode?.history ?? []
    }

    if (!proxyNode.extra[options.bucketUrl]) {
      proxyNode.extra[options.bucketUrl] = {
        history: [],
        alive: true,
      }
    }

    return proxyNode.extra[options.bucketUrl].history
  }

  return fallbackNode?.history ?? []
}
