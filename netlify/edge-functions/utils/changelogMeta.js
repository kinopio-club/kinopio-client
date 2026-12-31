// changelog metadata shared by the page-meta edge function and Changelog.vue
// runs in both deno and the browser, so don't import from src or npm

const siteHost = 'https://kinopio.club'

export const changelogTitle = 'Kinopio Changelog'
export const changelogDescription = 'New features and fixes in Kinopio, the spatial note-taking tool.'

export const postHasDetails = (post) => Boolean(post.description || post.imageUrl || post.videoUrl)

export const postTitle = (post) => `${post.title} – ${changelogTitle}`

// { id: '96', title: 'Slash Commands' } → 96-slash-commands
const postSlug = (post) => {
  // same rules as utils.normalizeString
  const title = (post.title || '')
    .replace(/['"‘’“”]/g, '') // what's → whats
    .replace(/[^a-z0-9]+/ig, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
  if (!title) { return post.id }
  return `${post.id}-${title}`
}
// only the id is used to find the post, so old urls still work if the title changes
// 96-slash-commands → 96
export const postIdFromSlug = (slug) => slug?.split('-')[0]

export const postPath = (post) => `/changelog/${postSlug(post)}`

export const postUrl = (post) => siteHost + postPath(post)

// title only posts don't have enough content to be indexed as their own page
export const postCanonicalUrl = (post) => {
  if (postHasDetails(post)) { return postUrl(post) }
  return `${siteHost}/changelog`
}

export const postDescription = (post) => {
  if (!post.description) { return changelogDescription }
  return post.description
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // [text](url) → text
    .replace(/^\s*(#{1,4}|>)\s+/gm, '') // headings, blockquotes
    .replace(/(\*\*|__|~~|`+)/g, '') // bold, strikethrough, code
    .replace(/(^|\s)[*_](\S(?:.*?\S)?)[*_](?=\W|$)/g, '$1$2') // emphasis
    .replace(/\s+/g, ' ')
    .trim()
}

// escape user-supplied strings before injecting into HTML
const escapeHtml = (string) => {
  if (!string) { return '' }
  return String(string)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

// simplified body content for crawlers

export const changelogBodyContent = (posts) => {
  const listItems = posts.map(post => {
    const title = escapeHtml(post.title)
    if (!postHasDetails(post)) { return `<li>${title}</li>` }
    return `<li><h2><a href="${postPath(post)}">${title}</a></h2><p>${escapeHtml(postDescription(post))}</p></li>`
  }).join('')
  return `<h1>${changelogTitle}</h1><p>${changelogDescription}</p><ul>${listItems}</ul>`
}
export const changelogPostBodyContent = (post) => {
  return `<h1>${escapeHtml(post.title)}</h1><p>${escapeHtml(postDescription(post))}</p><a href="/changelog">${changelogTitle}</a>`
}

// json-ld

const organization = {
  '@type': 'Organization',
  '@id': `${siteHost}/#organization`, // matches AboutJsonLd.vue
  name: 'Kinopio',
  url: siteHost
}
// prevents content from closing the script tag, or being html escaped
const stringifyJsonLD = (jsonLD) => {
  return JSON.stringify(jsonLD)
    .replaceAll('&', '\\u0026')
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
}
const changelogBreadcrumb = (post) => {
  const itemListElement = [
    { '@type': 'ListItem', position: 1, name: 'Kinopio', item: siteHost },
    { '@type': 'ListItem', position: 2, name: 'Changelog', item: `${siteHost}/changelog` }
  ]
  if (post) {
    itemListElement.push({ '@type': 'ListItem', position: 3, name: post.title, item: postUrl(post) })
  }
  return { '@type': 'BreadcrumbList', itemListElement }
}
export const changelogJsonLD = (posts) => {
  const postsWithDetails = posts.filter(postHasDetails)
  return stringifyJsonLD({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: changelogTitle,
        description: changelogDescription,
        url: `${siteHost}/changelog`,
        inLanguage: 'en',
        publisher: organization,
        dateModified: posts[0]?.createdAt, // newest first
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: postsWithDetails.length,
          itemListElement: postsWithDetails.map((post, index) => {
            return { '@type': 'ListItem', position: index + 1, name: post.title, url: postUrl(post) }
          })
        }
      },
      changelogBreadcrumb()
    ]
  })
}
export const changelogPostJsonLD = (post) => {
  return stringifyJsonLD({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: post.title,
        description: postDescription(post),
        url: postUrl(post),
        image: post.imageUrl || undefined,
        datePublished: post.createdAt,
        dateModified: post.updatedAt,
        inLanguage: 'en',
        author: organization,
        publisher: organization
      },
      changelogBreadcrumb(post)
    ]
  })
}
