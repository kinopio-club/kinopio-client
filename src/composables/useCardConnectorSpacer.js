// card connector spacer
// on cards the name flows around the connector, instead of reserving a column for it.
// a float in the name reserves the connector's space: on the first line for top positions, or on the last line for bottom positions.
// when the last line is too full for its spacer, the spacer would drop onto an empty line of its own.
// instead the floats are offset down from the start of the name, so the end of the last line wraps beside the connector

import { ref, computed, watch, nextTick } from 'vue'

// offsetTop ignores transforms, like card tilt and the jiggle while connecting
const layoutTop = (element) => {
  let top = 0
  while (element) {
    top += element.offsetTop
    element = element.offsetParent
  }
  return top
}

// connectorPosition is a computed connector position
// isVisible is a computed, true when the name should flow around the connector
// dependencies are watch sources that change how the name wraps
// onOffsetChange is called after a new offset has rendered, to update the item's dimensions
export const useCardConnectorSpacer = ({ connectorPosition, isVisible, shouldRender, cardElement, dependencies = [], onOffsetChange }) => {
  const offset = ref(null)
  let updateId = 0

  const isTop = computed(() => connectorPosition.value.startsWith('top-'))
  const isBottom = computed(() => isVisible.value && !isTop.value)
  // floats before the name, on its first line
  const connectorSpacerIsAtNameStart = computed(() => isVisible.value && isTop.value)
  // floats after the name, on its last line
  const connectorSpacerIsAtNameEnd = computed(() => isBottom.value && !offset.value)
  // floats offset down from the start of the name
  const connectorSpacerIsOffset = computed(() => isBottom.value && Boolean(offset.value))
  const connectorSpacerOffsetStyles = computed(() => {
    if (!offset.value) { return {} }
    const { top, lineHeight } = offset.value
    return {
      left: { height: `${top + lineHeight}px` }, // the left spacer goes on the line after the last line
      right: { height: `${top}px` }, // the line breaker goes on the last line
      line: { height: `${lineHeight}px` }
    }
  })

  // the spacer at the end of the name either sits on the last line, or drops below it
  const measure = () => {
    if (!isBottom.value || !shouldRender.value) { return }
    const nameWrap = cardElement.value?.querySelector('.name-wrap')
    const spacer = nameWrap?.querySelector('.name-badge > .connector-spacer')
    const lastLine = nameWrap?.querySelector('.name-badge > .name-end-marker')
    if (!spacer || !lastLine || !spacer.offsetHeight) { return }
    const spacerTop = layoutTop(spacer)
    const lastLineTop = layoutTop(lastLine)
    const isOnLastLine = spacerTop <= lastLineTop + 1
    if (isOnLastLine) { return }
    const paddingTop = parseFloat(getComputedStyle(nameWrap).paddingTop)
    return {
      top: lastLineTop - layoutTop(nameWrap) - paddingTop,
      lineHeight: spacerTop - lastLineTop
    }
  }
  const update = async () => {
    // hidden items aren't laid out, so keep the current offset until they render again
    if (!shouldRender.value) { return }
    updateId += 1
    const currentUpdateId = updateId
    const prevOffset = offset.value
    // measure with the spacer at the end of the name
    offset.value = null
    await nextTick()
    // a newer update has started
    if (currentUpdateId !== updateId) { return }
    offset.value = measure()
    // without a previous offset the layout didn't change.
    // with one, other dimension updates may have measured the name without it, even if the new offset is the same
    if (!prevOffset && !offset.value) { return }
    await nextTick()
    if (currentUpdateId !== updateId) { return }
    onOffsetChange?.()
  }
  watch([...dependencies, isVisible, connectorPosition, shouldRender], update, { flush: 'post', immediate: true })

  return {
    connectorSpacerIsAtNameStart,
    connectorSpacerIsAtNameEnd,
    connectorSpacerIsOffset,
    connectorSpacerOffsetStyles
  }
}
