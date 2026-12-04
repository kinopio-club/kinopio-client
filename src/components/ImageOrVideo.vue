<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useStoreAction } from '@/composables/useStoreAction.js'
import { queueFrameTask } from '@/composables/useFrameTaskQueue.js'

import utils from '@/utils.js'
import consts from '@/consts.js'

const globalStore = useGlobalStore()

const videoElement = ref(null)
const videoFrameElement = ref(null)
const imageElement = ref(null)

let pausedCanvas

onMounted(() => {
  updateImageUrl(props.image)
  window.addEventListener('mousemove', updateCanvasSelectedClass)
  window.addEventListener('touchmove', updateCanvasSelectedClass)
  window.addEventListener('focus', updateIsPlaying)
  window.addEventListener('blur', updateIsPlaying)
  document.addEventListener('visibilitychange', updateIsPlaying)
})
useStoreAction(globalStore, {
  triggerUploadComplete: async (updates) => {
    const { fileName } = updates
    if (!props.video.includes(fileName)) { return }
    await nextTick()
    videoElement.value?.load()
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('mousemove', updateCanvasSelectedClass)
  window.removeEventListener('touchmove', updateCanvasSelectedClass)
  window.removeEventListener('focus', updateIsPlaying)
  window.removeEventListener('blur', updateIsPlaying)
  document.removeEventListener('visibilitychange', updateIsPlaying)
  pausedCanvas?.remove()
  pausedCanvas = null
})

const emit = defineEmits(['loadSuccess'])

const props = defineProps({
  isSelectedOrDragging: Boolean,
  pendingUploadDataUrl: String,
  image: String,
  video: String,
  videoIsPaused: Boolean,
  cardId: String,
  width: Number,
  height: Number,
  isVisibleInViewport: { type: Boolean, default: true }
})

const state = reactive({
  imageUrl: null,
  imageProxySrcSet: null,
  pendingImageIsDownscaled: false,
  imageIsDownscaled: false,
  measuredImageUrl: null,
  videoFrameIsMounted: false,
  videoIsHidden: false,
  videoFrameIsOverVideo: false,
  videoIsOverFrame: false,
  videoFrameOverlaySize: null,
  videoOverlayStyle: null
})

const isTouching = computed(() => globalStore.getIsTouchMoving)

watch(() => props.image, (url) => {
  if (!url && !props.pendingUploadDataUrl) {
    state.imageUrl = null
    state.imageProxySrcSet = null
  }
  const onLoaded = () => {
    updateImageUrl(url)
  }
  const image = new Image()
  image.addEventListener('load', onLoaded)
  image.addEventListener('error', handleError)
  image.src = url
  if (image.complete) {
    onLoaded()
  }
})
watch(() => props.pendingUploadDataUrl, (url) => {
  if (url) {
    state.imageUrl = url
    state.pendingImageIsDownscaled = false
  }
})
watch(() => props.width, (width) => {
  updateImageUrl(props.image)
})
watch(() => props.height, (height) => {
  updateImageUrl(props.image)
})
watch(() => globalStore.multipleSelectedActionsIsVisible, (value) => {
  if (value) { return }
  removeCanvasSelectedClass()
})

const lazyLoading = computed(() => {
  if (globalStore.disableViewportOptimizations) {
    return 'eager' // default
  } else {
    return 'lazy'
  }
})

// pause when item details dialog is visible

const handleItemDetailsDialogIsVisible = (value) => {
  if (value) {
    pause()
  } else {
    play()
  }
}
watch(() => globalStore.cardDetailsIsVisibleForCardId, (value) => {
  handleItemDetailsDialogIsVisible(value)
})
watch(() => globalStore.connectionDetailsIsVisibleForConnectionId, (value) => {
  handleItemDetailsDialogIsVisible(value)
})
watch(() => globalStore.boxDetailsIsVisibleForBoxId, (value) => {
  handleItemDetailsDialogIsVisible(value)
})
watch(() => globalStore.listDetailsIsVisibleForListId, (value) => {
  handleItemDetailsDialogIsVisible(value)
})
watch(() => globalStore.lineDetailsIsVisibleForLineId, (value) => {
  handleItemDetailsDialogIsVisible(value)
})

// video

watch(() => props.videoIsPaused, (value) => {
  if (!props.video) { return }
  if (value) {
    pauseVideo()
  } else {
    playVideo()
  }
})
const pause = () => {
  pauseVideo()
  pauseGif()
}
const play = () => {
  playVideo()
  playGif()
}
const pauseVideo = () => {
  if (!props.video) { return }
  const element = videoElement.value
  element?.pause()
}
const playVideo = () => {
  if (!props.video) { return }
  if (props.videoIsPaused) { return }
  const element = videoElement.value
  element?.play()
}

// video frame
// while the space is moving from touch, a video is hidden behind a still frame on a canvas, like a paused gif.
// ios always gives a video its own compositing layer, which makes the zoomed space a full resolution layer that grows as the space zooms out, crashing ios safari while swiping
const shouldShowVideoFrame = computed(() => {
  if (!props.video) { return }
  if (props.pendingUploadDataUrl) { return }
  if (globalStore.disableViewportOptimizations) { return }
  return isTouching.value
})
// swapping between the video and its still frame keeps the one that's drawn until the other is ready, so the card doesn't blank for a frame.
// the one being swapped to is positioned over the other one, which stays where it is
let videoSwapId = 0
// exact size, clientWidth and clientHeight are rounded
const elementSize = (element) => {
  const style = getComputedStyle(element)
  return { width: style.width, height: style.height }
}
// on ios a newly shown or moved element can take a few frames to reach the screen, so hiding the one under it after only 2 animation frames
// drew neither for a frame when zoomed out (on an iphone at 20% and 40%: most times after 2 frames, never after 100ms)
const isOnScreen = () => new Promise(resolve => setTimeout(() => requestAnimationFrame(resolve), 100))
const videoHasDrawn = (video) => new Promise(resolve => {
  let isDone = false
  const done = () => {
    if (isDone) { return }
    isDone = true
    clearTimeout(timer)
    resolve()
  }
  // a paused video may not draw a new frame
  const timer = setTimeout(done, 300)
  video.requestVideoFrameCallback?.(done)
})
const showVideoFrame = async () => {
  const swapId = ++videoSwapId // cancels a pending hide
  const video = videoElement.value
  if (!video) { return }
  // the video was being shown over the frame, so the frame is still drawn under it
  if (state.videoIsOverFrame) {
    state.videoIsOverFrame = false
    state.videoOverlayStyle = null
    state.videoIsHidden = true
    return
  }
  if (state.videoIsHidden) { return }
  // needs a decoded frame, see handleVideoLoadedData
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) { return }
  state.videoFrameOverlaySize = elementSize(video)
  state.videoFrameIsOverVideo = true
  state.videoFrameIsMounted = true
  await nextTick()
  const canvas = videoFrameElement.value
  if (swapId !== videoSwapId || !canvas) { return }
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
  // hide the video under the frame once the frame is on screen
  await isOnScreen()
  if (swapId !== videoSwapId) { return }
  state.videoIsHidden = true
  state.videoFrameIsOverVideo = false
  state.videoFrameOverlaySize = null
}
const hideVideoFrame = async () => {
  const swapId = ++videoSwapId // cancels a pending show
  if (!state.videoFrameIsMounted) { return }
  const video = videoElement.value
  const canvas = videoFrameElement.value
  // the video is shown over the frame, which stays drawn under it until the video is on screen
  if (state.videoIsHidden && video && canvas) {
    const size = elementSize(canvas)
    // absolute positioned at where it would be in flow, after the frame, so moved up over it
    state.videoOverlayStyle = { ...size, marginTop: `-${size.height}` }
    state.videoIsOverFrame = true
    state.videoIsHidden = false
    await videoHasDrawn(video)
    await isOnScreen()
  }
  if (swapId !== videoSwapId) { return }
  state.videoFrameIsMounted = false
  state.videoFrameIsOverVideo = false
  state.videoFrameOverlaySize = null
  state.videoIsOverFrame = false
  state.videoOverlayStyle = null
  state.videoIsHidden = false
}
const handleVideoLoadedData = () => {
  if (!shouldShowVideoFrame.value) { return }
  showVideoFrame()
}
watch(() => shouldShowVideoFrame.value, (value) => {
  if (value) {
    showVideoFrame()
  } else {
    hideVideoFrame()
  }
})

const shouldAutoplayVideo = computed(() => !props.videoIsPaused)
const videoPreload = computed(() => {
  if (shouldAutoplayVideo.value) {
    return 'auto'
  } else {
    return 'metadata'
  }
})
// use first frame of video as poster thumbnail
const videoUrl = computed(() => {
  if (props.video.includes('#')) { return props.video }
  return `${props.video}#t=0.001`
})
// gif

watch(() => isTouching.value, (value) => {
  if (value) {
    pause()
  } else {
    play()
  }
})
const imageIsGif = computed(() => {
  const url = state.imageUrl
  if (!url) { return }
  return url.includes('.gif')
})
const updateIsPlaying = () => {
  // pause gifs and videos while the window or tab is inactive to reduce idle cpu and gpu use
  const windowIsActive = !document.hidden && document.hasFocus()
  if (windowIsActive) {
    play()
  } else {
    pause()
  }
}
// swapping between the gif and its paused canvas keeps the one that's drawn until the other is ready, so the card doesn't blank for a frame
let gifSwapId = 0
const pauseGif = () => {
  // adapted from https://stackoverflow.com/a/24707088
  // create canvas element from first frame of video
  if (globalStore.disableViewportOptimizations) { return }
  if (!imageIsGif.value) { return }
  const image = imageElement.value
  if (!image) { return }
  const swapId = ++gifSwapId // cancels a pending play
  // already paused, or playing but still waiting to remove the canvas
  if (canvasElement()) {
    image.style.opacity = 0
    return
  }
  // laid out size. image.width is the gif's full size while its card is hidden offscreen, which made the paused canvas too big when the card came back into view.
  // hidden or not loaded gifs are paused when their card is shown, see isVisibleInViewport
  const width = image.clientWidth
  const height = image.clientHeight
  if (!width || !height) { return } // not laid out yet
  if (!image.complete || !image.naturalWidth) { return } // nothing to draw yet
  const canvas = pausedCanvas || document.createElement('canvas')
  pausedCanvas = canvas
  let attr
  let i = 0
  for (i = 0; i < image.attributes.length; i++) {
    attr = image.attributes[i]
    if (attr.name !== '"') { // test for invalid attributes
      canvas.setAttribute(attr.name, attr.value)
    }
  }
  const imageWasResized = canvas.width !== width || canvas.height !== height
  if (imageWasResized) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext('2d')
  context.clearRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  canvas.style.position = 'absolute'
  // the copied .image class has content-visibility auto, which safari can skip drawing for a frame after the canvas is inserted
  canvas.style.contentVisibility = 'visible'
  canvas.classList.remove('is-animated-gif')
  canvas.classList.add('pause')
  image.parentNode.insertBefore(canvas, image)
  // hide the gif under the canvas once the canvas has been drawn
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (swapId !== gifSwapId) { return }
      image.style.opacity = 0
    })
  })
}
const canvasElement = () => {
  const canvasElement = imageElement.value?.previousElementSibling
  const isCanvas = canvasElement?.nodeName === 'CANVAS'
  if (!isCanvas) { return }
  return canvasElement
}
const playGif = async () => {
  // remove pause canvas
  if (globalStore.disableViewportOptimizations) { return }
  if (!imageIsGif.value) { return }
  const canvas = canvasElement()
  if (!canvas) { return }
  const image = imageElement.value
  const swapId = ++gifSwapId // cancels a pending pause
  image.style.opacity = 1
  // the canvas stays over the gif until the gif is decoded, otherwise safari can draw nothing for a moment
  try {
    await image.decode()
  } catch (error) {}
  if (swapId !== gifSwapId) { return }
  canvas.remove()
}
const updateCanvasSelectedClass = () => {
  if (!globalStore.currentUserIsPaintSelecting) { return }
  const canvas = canvasElement()
  if (!canvas) { return }
  const multipleCardsSelectedIds = globalStore.multipleCardsSelectedIds
  const isSelected = multipleCardsSelectedIds.includes(props.cardId)
  if (!isSelected) { return }
  canvas.classList.add('selected')
}
const removeCanvasSelectedClass = () => {
  const canvas = canvasElement()
  if (!canvas) { return }
  canvas.classList.remove('selected')
}

// serve smaller images w imgproxy

const imgproxyUrl = (imageUrl, width, height, zoomLevel = globalStore.getMediaZoomLevel) => {
  if (props.pendingUploadDataUrl) {
    return props.pendingUploadDataUrl
  }
  const maxDimensions = Math.max(width || 0, height || 0) * zoomLevel
  return utils.imgproxyBreakpointUrl(imageUrl, maxDimensions)
}
const updateImageUrl = (imageUrl) => {
  const url = imgproxyUrl(imageUrl, props.width, props.height)
  state.imageUrl = url
  // applied once it loads, because the previous image stays drawn until then
  state.pendingImageIsDownscaled = url !== imgproxyUrl(imageUrl, props.width, props.height, 1)
}
const mediaZoomLevel = computed(() => globalStore.getMediaZoomLevel)
const updateImageUrlForZoom = () => {
  if (!props.image) { return }
  if (globalStore.isPinchZooming) { return }
  // offscreen cards update when they become visible, so crossing a zoom level doesn't update every image in the space in one frame
  if (!props.isVisibleInViewport) { return }
  // the previous image stays drawn until the new src loads
  queueFrameTask(() => {
    if (!props.image) { return }
    updateImageUrl(props.image)
  })
}
watch(() => props.isVisibleInViewport, async (value) => {
  if (!value) { return }
  updateImageUrlForZoom()
  // a gif that was hidden when touch moving started is paused once it's laid out
  if (!isTouching.value) { return }
  await nextTick()
  if (!isTouching.value) { return }
  pauseGif()
})
// a downscaled image would lay out smaller than at full zoom, so keep it at the card's saved width
const imageStyles = computed(() => {
  if (!state.imageIsDownscaled) { return }
  if (!props.width) { return }
  return { width: `${props.width}px` }
})
watch(() => mediaZoomLevel.value, updateImageUrlForZoom)
watch(() => globalStore.isPinchZooming, updateImageUrlForZoom)

// events

const handleSuccess = () => {
  emit('loadSuccess')
}
const handleImageLoad = (event) => {
  state.imageIsDownscaled = state.pendingImageIsDownscaled
  // the card's dimensions come from the full size image
  if (state.imageIsDownscaled) { return }
  // reloading the same full size image after zooming back in can't change the card's dimensions,
  // and measuring every visible card at once causes a hitch
  const url = event.target.getAttribute('src')
  if (url === state.measuredImageUrl) { return }
  state.measuredImageUrl = url
  if (savedSizeFitsImage(event.target)) { return }
  handleSuccess()
}
// measuring the card forces a layout, so skip it when the card's saved size already fits the image,
// new cards (default size), changed images, and missing sizes still get measured
const savedSizeFitsImage = (image) => {
  if (!props.width || !props.height) { return }
  if (!image.naturalWidth || !image.naturalHeight) { return }
  const expectedHeight = props.width * (image.naturalHeight / image.naturalWidth)
  return Math.abs(expectedHeight - props.height) <= 2
}
const handleError = (event) => {
}
</script>

<template lang="pug">
//- Video
canvas.video-frame(v-if="state.videoFrameIsMounted" ref="videoFrameElement" :class="{selected: isSelectedOrDragging, 'is-over-video': state.videoFrameIsOverVideo}" :style="state.videoFrameOverlaySize")
//- hidden instead of unmounted behind the still frame, so it keeps its place and isn't reloaded on every swipe. a hidden video isn't a compositing layer
video(v-if="props.video" v-show="!state.videoIsHidden" :autoplay="shouldAutoplayVideo" :preload="videoPreload" loop muted playsinline :key="props.video" :class="{selected: isSelectedOrDragging, 'is-over-frame': state.videoIsOverFrame}" :style="state.videoOverlayStyle" @canplay="handleSuccess" @loadeddata="handleVideoLoadedData" ref="videoElement" @load="handleSuccess")
  source(:src="videoUrl")
//- Image
img.image(
  v-if="state.imageUrl"
  ref="imageElement"
  :loading="lazyLoading"
  decoding="async"
  :src="state.imageUrl"
  :class="{selected: isSelectedOrDragging, 'is-animated-gif': imageIsGif}"
  :style="imageStyles"
  @load="handleImageLoad"
  @error="handleError"
)
</template>

<style lang="stylus">
.media-card
  .image,
  video,
  .video-frame
    border-radius var(--entity-radius)
    display block
    -webkit-touch-callout none // prevents safari mobile press-and-hold from interrupting
    content-visibility auto
    &.selected
      mix-blend-mode color-burn
  // seperate compositing layer, so each gif frame redraws only the gif instead of repainting the space layer.
  // not when zoomed out, because any layer inside the zoomed space makes ios safari rasterize the whole space at full resolution (~400MB at 30%), which crashes it
  #space:not(.is-zoomed-out) & .image.is-animated-gif
    will-change transform
  .video-frame
    max-width 100%
    height auto
    // safari can skip drawing a newly inserted element with content-visibility auto for a frame
    content-visibility visible
    // over the video, at its place, while swapping to the frame
    &.is-over-video
      position absolute
  // over the frame, at its place, while swapping to the video
  video.is-over-frame
    position absolute
</style>
