import { describe, it, expect, vi } from 'vitest'
import utils from './utils.js'

describe('clearTrailingSlash', () => {
  it('removes trailing slash from string', () => {
    const result = utils.clearTrailingSlash('https://example.com/')
    expect(result).toBe('https://example.com')
  })

  it('handles string without trailing slash', () => {
    const result = utils.clearTrailingSlash('https://example.com')
    expect(result).toBe('https://example.com')
  })

  it('handles empty string', () => {
    const result = utils.clearTrailingSlash('')
    expect(result).toBeUndefined()
  })
})

describe('spaceIdFromUrl', () => {
  it('extracts space ID from URL and strips hidden parameter', () => {
    const url = 'https://kinopio.club/space-abcdefghijk1mn0pqrstu?hidden=true'
    const result = utils.spaceIdFromUrl(url)
    expect(result).toBe('abcdefghijk1mn0pqrstu')
  })

  it('extracts space ID from URL without hidden parameter', () => {
    const url = 'https://kinopio.club/space-abcdefghijk1mn0pqrstu'
    const result = utils.spaceIdFromUrl(url)
    expect(result).toBe('abcdefghijk1mn0pqrstu')
  })

  it('handles URLs with multiple hidden parameters', () => {
    const url = 'https://kinopio.club/space-abcdefghijk1mn0pqrstu?hidden=true&foo=bar&hidden=true'
    const result = utils.spaceIdFromUrl(url)
    expect(result).toBe('abcdefghijk1mn0pqrstu')
  })

  it('handles URLs with fragments', () => {
    const url = 'https://kinopio.club/space-abcdefghijk1mn0pqrstu#hello'
    const result = utils.spaceIdFromUrl(url)
    expect(result).toBe('abcdefghijk1mn0pqrstu')
  })

  it('returns undefined for invalid space IDs', () => {
    const url = 'https://kinopio.club/abcdefghijk1/n0pqrstu'
    const result = utils.spaceIdFromUrl(url)
    expect(result).toBeUndefined()
  })

  it('handles URLs that are too short to be a space', () => {
    const url = 'https://kinopio.club/k1mn0pqrstu'
    const result = utils.spaceIdFromUrl(url)
    expect(result).toBeUndefined()
  })

  it('uses window.location.href when no URL provided', () => {
    const originalLocation = window.location

    // Mock window.location
    delete window.location
    window.location = { href: 'https://kinopio.club/abcdefghijk1mn0pqrstu' }

    const result = utils.spaceIdFromUrl()
    expect(result).toBe('abcdefghijk1mn0pqrstu')

    // Restore original location
    window.location = originalLocation
  })

  it('handles empty URL gracefully', () => {
    const result = utils.spaceIdFromUrl('')
    expect(result).toBeUndefined()
  })
})

describe('idIsValid', () => {
  it('returns true for valid IDs', () => {
    const result = utils.idIsValid('validid123456789')
    expect(result).toBe(true)
  })

  it('returns undefined for IDs containing forward slash', () => {
    const result = utils.idIsValid('invalid/id')
    expect(result).toBeUndefined()
  })

  it('returns undefined for empty/null IDs', () => {
    expect(utils.idIsValid('')).toBeUndefined()
    expect(utils.idIsValid(null)).toBeUndefined()
    expect(utils.idIsValid(undefined)).toBeUndefined()
  })
})

describe('urlsFromString', () => {
  it('does not extract when scheme is missing', () => {
    const input = 'Visit example.com for info'
    const result = utils.urlsFromString(input)
    expect(result).toEqual(undefined)
  })

  it('extracts domain with trailing /', () => {
    const input = 'Visit https://example.com/ for info'
    const result = utils.urlsFromString(input)
    expect(result).toEqual(['https://example.com/'])
  })

  it('extracts domain with path URL', () => {
    const input = 'Check out https://example.com/about page'
    const result = utils.urlsFromString(input)
    expect(result).toEqual(['https://example.com/about'])
  })

  it('extracts domain with path and query parameters', () => {
    const input = 'Visit https://example.com/search?q=test&category=web'
    const result = utils.urlsFromString(input)
    expect(result).toEqual(['https://example.com/search?q=test&category=web'])
  })

  it('extracts domain with path and fragment', () => {
    const input = 'Go to https://example.com/docs#installation section'
    const result = utils.urlsFromString(input)
    expect(result).toEqual(['https://example.com/docs#installation'])
  })

  it('extracts domain with path, query parameters and fragment', () => {
    const input = 'https://example.com/page?id=123&type=full#section2 '
    const result = utils.urlsFromString(input)
    expect(result).toEqual(['https://example.com/page?id=123&type=full#section2'])
  })

  it('extracts multiple URLs from text', () => {
    const input = 'Visit https://example.com and https://www.example.com/api for more info'
    const result = utils.urlsFromString(input)
    expect(result).toEqual(['https://example.com', 'https://www.example.com/api'])
  })

  it('does not extract the trailing ?', () => {
    const input = 'Visit https://example.com/?'
    const result = utils.urlsFromString(input)
    expect(result).toEqual(['https://example.com/'])
  })
})

describe('urlWithoutQueryString', () => {
  it('removes query string from URL', () => {
    const result = utils.urlWithoutQueryString('https://example.com/path?foo=bar')
    expect(result).toBe('https://example.com/path')
  })

  it('handles URL without query string', () => {
    const result = utils.urlWithoutQueryString('https://example.com/path')
    expect(result).toBe('https://example.com/path')
  })

  it('handles URL with trailing slash via urlWithoutTrailingSlash', () => {
    const originalUrlWithoutTrailingSlash = utils.urlWithoutTrailingSlash
    utils.urlWithoutTrailingSlash = vi.fn().mockReturnValue('https://example.com')

    const result = utils.urlWithoutQueryString('https://example.com/?foo=bar')

    expect(utils.urlWithoutTrailingSlash).toHaveBeenCalledWith('https://example.com/?foo=bar')
    expect(result).toBe('https://example.com')

    utils.urlWithoutTrailingSlash = originalUrlWithoutTrailingSlash
  })
})

describe('queryString', () => {
  it('extracts query string from URL', () => {
    const result = utils.queryString('https://example.com?foo=bar&baz=qux')
    expect(result).toBe('foo=bar&baz=qux')
  })

  it('returns undefined for URL without query string', () => {
    const result = utils.queryString('https://example.com')
    expect(result).toBeUndefined()
  })

  it('returns empty string for URL with empty query string', () => {
    const result = utils.queryString('https://example.com?')
    expect(result).toBe('')
  })

  it('handles URLs with fragments', () => {
    const result = utils.queryString('https://example.com?foo=bar#fragment')
    expect(result).toBe('foo=bar')
  })
})

describe('isCompositionKeyboardEvent', () => {
  const enterKeydown = (options = {}) => {
    return new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, ...options })
  }
  const composition = (type) => {
    window.dispatchEvent(new CompositionEvent(type, { data: '日本' }))
  }

  it('ignores a normal enter keypress', () => {
    composition('compositionstart')
    composition('compositionend')
    const event = enterKeydown()
    // simulate time passing since the last composition
    Object.defineProperty(event, 'timeStamp', { value: 999999 })
    expect(utils.isCompositionKeyboardEvent(event)).toBe(false)
  })

  it('detects the enter that confirms IME input in chromium and firefox', () => {
    // keydown fires while still composing
    composition('compositionstart')
    expect(utils.isCompositionKeyboardEvent(enterKeydown({ isComposing: true }))).toBe(true)
    composition('compositionend')
  })

  it('detects composition keydowns that report keyCode 229', () => {
    const event = new KeyboardEvent('keydown', { keyCode: 229 })
    Object.defineProperty(event, 'timeStamp', { value: 999999 })
    expect(utils.isCompositionKeyboardEvent(event)).toBe(true)
  })

  it('detects the enter that confirms IME input in safari, where compositionend fires first', () => {
    composition('compositionstart')
    composition('compositionend')
    // safari keydown has isComposing false, but arrives in the same tick
    expect(utils.isCompositionKeyboardEvent(enterKeydown())).toBe(true)
  })
})

describe('nameTextEditLinkAction', () => {
  it('wraps selected text in a link and selects url', () => {
    const name = 'see docs here'
    const result = utils.nameTextEditLinkAction({ startPosition: 4, endPosition: 8, name })
    expect(result.newName).toBe('see [docs](url) here')
    expect(result.newName.slice(result.newStartPosition, result.newEndPosition)).toBe('url')
  })

  it('inserts an empty link when nothing is selected', () => {
    const name = 'see '
    const result = utils.nameTextEditLinkAction({ startPosition: 4, endPosition: 4, name })
    expect(result.newName).toBe('see [](url)')
    expect(result.newName.slice(result.newStartPosition, result.newEndPosition)).toBe('url')
  })
})

describe('urlIsSpace', () => {
  it('passes for space urls', () => {
    expect(utils.urlIsSpace('https://kinopio.club/hello-space-abcdefghijklmnopqrstu')).toBe(true)
    expect(utils.urlIsSpace('https://kinopio.club/hello-space-abcdefghijklmnopqrstu/card-id')).toBe(true)
  })

  it('fails for root domain', () => {
    expect(utils.urlIsSpace('https://kinopio.club')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/')).toBeFalsy()
  })

  it('fails for static pages', () => {
    expect(utils.urlIsSpace('https://kinopio.club/help')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/help/markdown')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/blog/some-post')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/app')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/explore')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/api')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/About')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/about?ref=x')).toBeFalsy()
    expect(utils.urlIsSpace('https://kinopio.club/about#team')).toBeFalsy()
  })

  it('passes for spaces whose url starts with a static page name', () => {
    expect(utils.urlIsSpace('https://kinopio.club/apple-pie-abcdefghijklmnopqrstu')).toBe(true)
    expect(utils.urlIsSpace('https://kinopio.club/help-wanted-abcdefghijklmnopqrstu')).toBe(true)
  })

  it('fails for other domains', () => {
    expect(utils.urlIsSpace('https://example.com/hello')).toBeFalsy()
  })
})
