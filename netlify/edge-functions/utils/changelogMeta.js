// changelog metadata shared by the page-meta edge function and Changelog.vue
// runs in both deno and the browser, so don't import from src or npm

const siteHost = 'https://kinopio.club'

const changelogTitle = 'Kinopio Changelog'
const changelogDescription = 'New features and fixes in Kinopio, the spatial note-taking tool.'

const postTitle = (post) => `${post.title} – ${changelogTitle}`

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
const postIdFromSlug = (slug) => slug?.split('-')[0]

const postPath = (post) => `/changelog/${postSlug(post)}`

const postUrl = (post) => siteHost + postPath(post)

// title only posts don't have enough content to be indexed as their own page
const postCanonicalUrl = (post) => {
  if (post.description) { return postUrl(post) }
  return `${siteHost}/changelog`
}

const postVideoUrl = (post) => {
  const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(post.imageOrVideoUrl)
  if (isVideo) { return post.imageOrVideoUrl }
}
const postImageUrl = (post) => {
  if (postVideoUrl(post)) { return }
  return post.imageOrVideoUrl
}

const postDescription = (post) => {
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

// posts are in the page html so that they're readable without executing js
// replaced by Changelog.vue when the app mounts, uses the same markup and styles

const postsSelector = '.changelog-posts'

const postDate = (post) => {
  // 2026-12-30T18:45:48.894Z → 12/30/2026, same format as utils.shortAbsoluteDate
  const [year, month, day] = post.createdAt.substring(0, 10).split('-')
  const time = `<time datetime="${post.createdAt}">${month}/${day}/${year}</time>`
  // title only posts aren't indexed as their own page
  if (!post.description) { return `<span class="date">${time}</span>` }
  return `<a class="date" href="${postPath(post)}">${time}</a>`
}
const postBadge = (post) => {
  if (post.isNewFeature) { return '<span class="badge new-feature">New</span>' }
  if (post.isImprovement) { return '<span class="badge improvement">Improved</span>' }
  return ''
}
const postHtml = (post, { titleTag, isOpen }) => {
  const title = `<${titleTag}>${escapeHtml(post.title)}</${titleTag}>`
  const summary = `<summary>${title}${postBadge(post)}${postDate(post)}</summary>`
  const description = post.description ? `<p>${escapeHtml(postDescription(post))}</p>` : ''
  return `<details class="post"${isOpen ? ' open' : ''}>${summary}<section class="subsection">${description}</section></details>`
}
const postsContent = (posts) => {
  return posts.map(post => postHtml(post, { titleTag: 'h2' })).join('')
}
const postContent = (post) => {
  return postHtml(post, { titleTag: 'h1', isOpen: Boolean(post.description) })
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
const breadcrumb = (post) => {
  const itemListElement = [
    { '@type': 'ListItem', position: 1, name: 'Kinopio', item: siteHost },
    { '@type': 'ListItem', position: 2, name: 'Changelog', item: `${siteHost}/changelog` }
  ]
  if (post) {
    itemListElement.push({ '@type': 'ListItem', position: 3, name: post.title, item: postUrl(post) })
  }
  return { '@type': 'BreadcrumbList', itemListElement }
}
const pageJsonLD = (posts) => {
  const postsWithDescription = posts.filter(post => post.description)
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
          numberOfItems: postsWithDescription.length,
          itemListElement: postsWithDescription.map((post, index) => {
            return { '@type': 'ListItem', position: index + 1, name: post.title, url: postUrl(post) }
          })
        }
      },
      breadcrumb()
    ]
  })
}
const postJsonLD = (post) => {
  return stringifyJsonLD({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: post.title,
        description: postDescription(post),
        url: postUrl(post),
        image: postImageUrl(post) || undefined,
        datePublished: post.createdAt,
        dateModified: post.updatedAt,
        inLanguage: 'en',
        author: organization,
        publisher: organization
      },
      breadcrumb(post)
    ]
  })
}

export default {
  title: changelogTitle,
  description: changelogDescription,
  jsonLD: pageJsonLD,
  postsSelector,
  postsContent,
  postTitle,
  postDescription,
  postIdFromSlug,
  postPath,
  postUrl,
  postCanonicalUrl,
  postImageUrl,
  postVideoUrl,
  postContent,
  postJsonLD
}
