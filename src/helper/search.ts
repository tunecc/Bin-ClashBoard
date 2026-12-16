export type SearchMatcher = {
  test: (value: string) => boolean
  testAny: (values: string[]) => boolean
}

export const toSearchRegexes = (filter: string): RegExp[] | null => {
  const normalizedFilter = filter.trim()

  if (!normalizedFilter) {
    return null
  }

  const tokens = normalizedFilter.split(/\s+/).filter(Boolean)
  const regexes: RegExp[] = []

  for (const token of tokens) {
    try {
      regexes.push(new RegExp(token, 'i'))
    } catch {
      return null
    }
  }

  return regexes.length ? regexes : null
}

export const toSearchRegex = (filter: string): SearchMatcher | null => {
  const regexes = toSearchRegexes(filter)

  if (!regexes) {
    return null
  }

  return {
    test: (value) => regexes.every((regex) => regex.test(value)),
    testAny: (values) => regexes.every((regex) => values.some((value) => regex.test(value))),
  }
}
