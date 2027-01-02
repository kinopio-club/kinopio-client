<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useChangelogStore } from '@/stores/useChangelogStore'

import Changelog from '@/components/Changelog.vue'
import utils from '@/utils.js'

const changelogStore = useChangelogStore()

const dialogElement = ref(null)

onMounted(() => {
  window.addEventListener('resize', updateDialogHeight)
  showModal()
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateDialogHeight)
})

const emit = defineEmits(['close'])

const props = defineProps({
  visible: Boolean
})
const state = reactive({
  dialogHeight: null
})

watch(() => props.visible, (value, prevValue) => {
  if (value) {
    showModal()
  }
})

const changelogIsUpdated = computed(() => changelogStore.isUpdated)
const refreshBrowser = () => {
  window.location.reload()
}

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
</script>

<template lang="pug">
dialog.modal-dialog.changelog(
  v-if="props.visible"
  ref="dialogElement"
  @pointerdown="handlePointerDown"
  @click.left.stop="handleClick"
  @cancel="handleCancel"
  :style="{'max-height': state.dialogHeight + 'px'}"
)
  section.title-section
    .row.title-row
      p Changelog
        img.updated.icon(src="@/assets/updated.gif" alt="updated" v-if="changelogIsUpdated")
      .right-side
        .button-wrap
          button.small-button(@click.left="refreshBrowser" title="Refresh")
            img.refresh.icon(src="@/assets/refresh.svg")
        .button-wrap
          a(href="/changelog")
            button.small-button(title="Changelog Page")
              img.icon.visit(src="@/assets/visit.svg")
  Changelog(:posts="changelogStore.posts" :isLoading="changelogStore.isLoading" :firstPostIsOpen="true")
</template>

<style lang="stylus">
dialog.changelog
  img.updated
    margin-left var(--horizontal-distance-between)
  .icon.visit
    vertical-align 2px
  .post
    scroll-margin-top 10px
</style>
