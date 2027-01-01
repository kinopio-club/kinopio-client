import { HTMLRewriter } from 'https://ghuc.cc/worker-tools/html-rewriter/index.ts' // html-rewriter will cause the build to fail if cloudflare is down

const cacheExpiry = 3600 // 3600s = 1 hour
const notFoundCacheExpiry = 60 // 60s

const imageType = (previewImage) => {
  // https://cdn.kinopio.club/image.jpg → jpg
  const extension = previewImage.split('.').pop().toLowerCase()
  return `image/${extension}`
}

export default async ({ context, title, description, previewImage, previewVideo, jsonLD, bodyContent, visibleContent, canonicalUrl, pageUrl, type, status }) => {
  console.log('🔮 rewriteIndexHtml', canonicalUrl)
  try {
    const response = await context.next()
    // check if response is valid HTML
    const contentType = response.headers.get('content-type')
    if (!contentType || !contentType.includes('text/html')) {
      console.log('🚑 Skipping non-HTML response:', contentType)
      return response
    }
    // check if response is successful
    if (!response.ok) {
      console.log('🚑 Response not OK:', response.status)
      return response
    }
    // set meta
    let expiry = cacheExpiry
    if (status === 404) {
      expiry = notFoundCacheExpiry
    }
    response.headers.set('Cache-Control', `public, durable, s-maxage=${expiry}`)
    let transformations = []
    // title
    if (title) {
      transformations = transformations.concat([
        {
          selector: 'title',
          transform: element => element.setInnerContent(title)
        },
        {
          selector: 'meta[property="og:title"]',
          transform: element => element.setAttribute('content', title)
        },
        {
          selector: 'meta[name="twitter:title"]',
          transform: element => element.setAttribute('content', title)
        }
      ])
    }
    // description
    if (description) {
      transformations = transformations.concat([
        {
          selector: 'meta[property="og:description"]',
          transform: element => element.setAttribute('content', description)
        },
        {
          selector: 'meta[name="description"]',
          transform: element => element.setAttribute('content', description)
        },
        {
          selector: 'meta[name="twitter:description"]',
          transform: element => element.setAttribute('content', description)
        }
      ])
    }
    // image
    if (previewImage) {
      transformations = transformations.concat([
        {
          selector: 'meta[property="og:image"]',
          transform: element => element.setAttribute('content', previewImage)
        },
        {
          selector: 'meta[property="og:image:width"]',
          transform: element => element.setAttribute('content', '1200')
        },
        {
          selector: 'meta[property="og:image:height"]',
          transform: element => element.setAttribute('content', '630')
        },
        {
          selector: 'meta[property="og:image:type"]',
          transform: element => element.setAttribute('content', imageType(previewImage))
        }
      ])
    }
    // type
    if (type) {
      transformations.push({
        selector: 'meta[property="og:type"]',
        transform: element => element.setAttribute('content', type)
      })
    }
    // page url, only in prerendered pages, app.html doesn't have an og:url
    if (pageUrl) {
      transformations.push({
        selector: 'meta[property="og:url"]',
        transform: element => element.setAttribute('content', pageUrl)
      })
    }
    // video
    if (previewVideo) {
      transformations.push({
        selector: 'head',
        transform: element => element.append(`<meta property="og:video" content="${previewVideo}"><meta property="og:video:secure_url" content="${previewVideo}"><meta property="og:video:type" content="video/mp4">`, { html: true })
      })
    }
    // json-ld
    if (jsonLD) {
      transformations.push({
        selector: 'script[type="application/ld+json"]',
        transform: element => element.setInnerContent(jsonLD)
      })
    }
    // simplified body content for crawlers
    if (bodyContent) {
      transformations.push({
        selector: 'body',
        transform: element => element.prepend(`<main id="static-space" hidden>${bodyContent}</main>`, { html: true })
      })
    }
    // content inside a prerendered page
    if (visibleContent) {
      transformations.push({
        selector: visibleContent.selector,
        transform: element => element.setInnerContent(visibleContent.html, { html: true })
      })
    }
    // canonical
    if (canonicalUrl) {
      transformations.push({
        selector: 'link[rel="canonical"]',
        transform: element => element.setAttribute('href', canonicalUrl)
      })
    }
    const rewriter = transformations.reduce((rewriter, { selector, transform }) => {
      return rewriter.on(selector, { element: transform })
    }, new HTMLRewriter())
    const transformed = rewriter.transform(response)
    if (!status) { return transformed }
    return new Response(transformed.body, { status, headers: transformed.headers })
  } catch (error) {
    console.error('🚒 rewriteIndexHtml', error)
    return await context.next()
  }
}
