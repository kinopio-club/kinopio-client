<script setup>
import { reactive, computed } from 'vue'

import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'

const spaceStore = useSpaceStore()
const apiStore = useApiStore()

const emit = defineEmits(['closeDialog'])

const props = defineProps({
  visible: Boolean
})

const state = reactive({
  spamReportIsSent: false
})

const spaceName = computed(() => spaceStore.name)
const reportSpam = async () => {
  if (state.spamReportIsSent) { return }
  try {
    const space = { id: spaceStore.id }
    await apiStore.addToQueue({ name: 'reportSpam', allowNonMember: true })
    state.spamReportIsSent = true
  } catch (error) {
    console.error('🚒 reportSpam', error)
  }
}
const closeDialog = () => {
  emit('closeDialog')
}
</script>

<template lang="pug">
dialog.narrow.report-spam-confirmation(v-if="props.visible" :open="props.visible" @click.left.stop)
  section.title-section
    p Report Space as Spam?
  section
    .row
      .segmented-buttons
        button.danger(@click.left="reportSpam" :class="{ active: state.spamReportIsSent }")
          span Report Spam
        button(@click.left="closeDialog")
          img.icon.cancel(src="@/assets/add.svg")
    .row(v-if="state.spamReportIsSent")
      .badge.success Report sent to moderators for review
    .row
      img.icon(src="@/assets/spam.jpg")

</template>

<style lang="stylus">
// dialog.report-spam-confirmation
</style>
