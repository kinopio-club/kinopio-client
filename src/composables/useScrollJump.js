// scroll jump
// for long distances, jumps instantly to near the target before a native smooth scrollIntoView,
// so the smooth scroll is short and runs on the compositor instead of the main thread

// scroll position that scrollIntoView would end at, for one axis
// alignment is 'start', 'center' or 'nearest', like scrollIntoView block/inline
const scrollIntoViewTarget = ({ scroll, start, size, viewportSize, maxScroll, alignment }) => {
  const end = start + size
  let target = scroll
  if (alignment === 'center') {
    target = scroll + start + (size / 2) - (viewportSize / 2)
  } else if (alignment === 'start') {
    target = scroll + start
  } else if (start < 0 || size > viewportSize) {
    target = scroll + start
  } else if (end > viewportSize) {
    target = scroll + end - viewportSize
  }
  return Math.min(Math.max(target, 0), maxScroll)
}
// for long distances, instantly jump to near the target so that the
// native smooth scroll after it is short and the same speed for any distance
export const jumpNearScrollTarget = ({ element, vertical, horizontal }) => {
  const rect = element.getBoundingClientRect()
  const viewportWidth = document.documentElement.clientWidth
  const viewportHeight = document.documentElement.clientHeight
  const targetX = scrollIntoViewTarget({
    scroll: window.scrollX,
    start: rect.left,
    size: rect.width,
    viewportSize: viewportWidth,
    maxScroll: document.documentElement.scrollWidth - viewportWidth,
    alignment: horizontal
  })
  const targetY = scrollIntoViewTarget({
    scroll: window.scrollY,
    start: rect.top,
    size: rect.height,
    viewportSize: viewportHeight,
    maxScroll: document.documentElement.scrollHeight - viewportHeight,
    alignment: vertical
  })
  // distance left for the smooth scroll to animate
  const smoothDistanceX = viewportWidth / 2
  const smoothDistanceY = viewportHeight / 2
  const deltaX = targetX - window.scrollX
  const deltaY = targetY - window.scrollY
  const shouldJumpX = Math.abs(deltaX) > smoothDistanceX
  const shouldJumpY = Math.abs(deltaY) > smoothDistanceY
  if (!shouldJumpX && !shouldJumpY) { return }
  let left = window.scrollX
  let top = window.scrollY
  if (shouldJumpX) {
    left = targetX - Math.sign(deltaX) * smoothDistanceX
  }
  if (shouldJumpY) {
    top = targetY - Math.sign(deltaY) * smoothDistanceY
  }
  window.scrollTo({ left, top, behavior: 'instant' })
}
