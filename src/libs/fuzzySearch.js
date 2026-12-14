// fuzzy search using uFuzzy https://github.com/leeoniya/uFuzzy
// - case and diacritic insensitive ('cafe' matches 'Café')
// - query letters match in order, with gaps ('mtng' matches 'Meeting')
// - spaces, '-' and '_' are interchangeable ('foo bar' matches 'foo-bar' and 'foo_bar')
// - multi-word queries fall back to any word order ('notes meeting' matches 'Meeting Notes')

import uFuzzy from '@leeoniya/ufuzzy'

const uf = new uFuzzy({
  intraMode: 0,
  intraIns: Infinity,
  // allow '-' and '_' inside a term, so 'foobar' matches 'foo-bar'
  intraChars: "[a-z\\d'\\-_]",
  // always compute highlight ranges and sort, even for large result sets
  infoThresh: Infinity
})
const fieldSeparator = '\n'

// getText(item) returns [name, ...otherTexts]; only name matches are highlighted
const createFuzzySearch = (items, getText) => {
  const nameLengths = []
  const haystack = items.map(item => {
    const [name, ...rest] = getText(item)
    const nameString = name || ''
    nameLengths.push(nameString.length)
    return [nameString, ...rest.filter(Boolean)].join(fieldSeparator)
  })
  const latinHaystack = uFuzzy.latinize(haystack)

  // returns [{ item, nameMatchIndexes }], best matches first
  return (query) => {
    query = uFuzzy.latinize(query?.trim() || '')
    if (!query) { return [] }
    let [idxs, info, order] = uf.search(latinHaystack, query)
    // retry multi word queries out of order, results have no highlights
    const isMultiWord = query.split(/\s+/).length > 1
    if (!idxs?.length && isMultiWord) {
      [idxs, info, order] = uf.search(latinHaystack, query, 1)
    }
    if (!idxs?.length) { return [] }
    if (!info || !order) {
      return idxs.map(index => ({ item: items[index], nameMatchIndexes: [] }))
    }
    return order.map(orderIndex => {
      const index = info.idx[orderIndex]
      const ranges = info.ranges[orderIndex] // flat [start, end, start, end…], end exclusive
      const nameLength = nameLengths[index]
      const nameMatchIndexes = []
      for (let i = 0; i < ranges.length; i += 2) {
        const end = Math.min(ranges[i + 1], nameLength)
        for (let character = ranges[i]; character < end; character++) {
          nameMatchIndexes.push(character)
        }
      }
      return { item: items[index], nameMatchIndexes }
    })
  }
}

export default createFuzzySearch
