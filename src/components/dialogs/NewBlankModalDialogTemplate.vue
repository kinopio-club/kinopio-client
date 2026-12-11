<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'

import utils from '@/utils.js'

const globalStore = useGlobalStore()
const cardStore = useCardStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()

let unsubscribes

const dialogElement = ref(null)

onMounted(() => {
  window.addEventListener('resize', updateDialogHeight)
  showModal()

  const globalActionUnsubscribe = globalStore.$onAction(
    ({ name, args }) => {
      if (name === 'clearDraggingItems') {
        console.log('clearDraggingItems')
      }
    }
  )
  unsubscribes = () => {
    globalActionUnsubscribe()
  }
})
onBeforeUnmount(() => {
  unsubscribes()
  window.removeEventListener('resize', updateDialogHeight)
})

const emit = defineEmits(['close', 'updateCount'])

const props = defineProps({
  visible: Boolean
})
const state = reactive({
  count: 0,
  dialogHeight: null
})

watch(() => props.visible, (value, prevValue) => {
  if (value) {
    showModal()
  }
})
// watch(() => globalStore.spaceZoomPercent, (value, prevValue) => {

const updateDialogHeight = async () => {
  if (!props.visible) { return }
  await nextTick()
  const element = dialogElement.value
  state.dialogHeight = utils.elementHeight(element)
}

// modal

const showModal = async () => {
  if (!props.visible) { return }
  await nextTick()
  const element = dialogElement.value
  if (!element || element.open) { return }
  element.showModal() // top layer, ::backdrop, inert page, esc fires cancel
  updateDialogHeight()
}
const closeDialog = () => {
  emit('close')
}
const isOutsideDialog = (event) => {
  const element = dialogElement.value
  if (event.target !== element) { return } // clicks on dialog content target its children
  const rect = element.getBoundingClientRect()
  const isOutsideX = event.clientX < rect.left || event.clientX > rect.right
  const isOutsideY = event.clientY < rect.top || event.clientY > rect.bottom
  return isOutsideX || isOutsideY
}
// only close if the click both starts and ends on the backdrop, so selecting text and releasing outside doesn't close
let pointerDownIsOutside = false
const handlePointerDown = (event) => {
  pointerDownIsOutside = isOutsideDialog(event)
}
const handleClick = (event) => {
  if (pointerDownIsOutside && isOutsideDialog(event)) {
    closeDialog()
  }
  pointerDownIsOutside = false
}
const handleCancel = (event) => {
  event.preventDefault() // let the parent own visibility
  closeDialog()
}

const themeName = computed(() => userStore.theme)
const incrementBy = () => {
  state.count = state.count + 1
  emit('updateCount', state.count)
  // themeStore.updateThemeIsSystem(false)
}
</script>

<template lang="pug">
dialog.modal-dialog.dialog-name(
  v-if="props.visible"
  ref="dialogElement"
  @pointerdown="handlePointerDown"
  @click.left.stop="handleClick"
  @cancel="handleCancel"
  :style="{'max-height': state.dialogHeight + 'px'}"
)
  section.title-section
    p blank modal dialog, please duplicate
  section
    button(@click="incrementBy")
      span Count is: {{ state.count }}
    p Current theme is: {{ themeName }}
</template>

<style lang="stylus">
dialog.modal-dialog
  width calc(100% - 16px)
  max-width 600px
  position fixed
  top 48px
  left 0
  right 0
  margin 0 auto // horizontally centered
  overflow auto
  &::backdrop
    background-color var(--light-shadow)

// dialog.dialog-name
</style>
