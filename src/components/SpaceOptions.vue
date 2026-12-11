<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'

import cache from '@/cache.js'
import templates from '@/data/templates.js'
// import AskToAddToExplore from '@/components/AskToAddToExplore.vue'
import AddToExplore from '@/components/AddToExplore.vue'
import ImportExportButton from '@/components/ImportExportButton.vue'

const globalStore = useGlobalStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const apiStore = useApiStore()

const emit = defineEmits(['closeDialogsAndEmit', 'updateLocalSpaces', 'removeSpaceId', 'addSpace'])

const props = defineProps({
  visible: Boolean,
  isSpaceMember: Boolean,
  currentSpaceIsHidden: Boolean
})

const state = reactive({
  cardsCreatedIsOverLimit: false,
  spamReportIsSent: false
})

watch(() => props.visible, (value) => {
  if (value) {
    state.cardsCreatedIsOverLimit = false
    state.spamReportIsSent = false
  }
})

const currentSpace = computed(() => spaceStore.getSpaceAllState)
const currentUserIsSpaceCollaborator = computed(() => userStore.getUserIsSpaceCollaborator)
const currentSpaceIsTemplate = computed(() => {
  const id = currentSpace.value.id
  const templateSpaceIds = templates.spaces().map(space => space.id)
  return templateSpaceIds.includes(id)
})

const closeDialogsAndEmit = computed(() => emit('closeDialogsAndEmit'))
const canEditSpace = computed(() => userStore.getUserCanEditSpace)

// duplicate

const duplicateSpace = async () => {
  state.cardsCreatedIsOverLimit = false
  const isDuplicated = await spaceStore.duplicateSpace()
  if (!isDuplicated) {
    state.cardsCreatedIsOverLimit = true
    return
  }
  emit('updateLocalSpaces')
}
const triggerUpgradeUserIsVisible = () => {
  globalStore.closeAllDialogs()
  globalStore.triggerUpgradeUserIsVisible()
}

// remove

const removeCurrentSpace = async () => {
  const currentSpaceId = spaceStore.id
  if (currentUserIsSpaceCollaborator.value) {
    spaceStore.removeCollaboratorFromSpace(userStore.getUserAllState)
  } else {
    spaceStore.removeSpace()
    globalStore.notifyCurrentSpaceIsNowRemoved = true
  }
  emit('removeSpaceId', currentSpaceId)
  await changeToPrevSpace()
  await nextTick()
  emit('updateLocalSpaces')
}
const changeToPrevSpace = async () => {
  const currentSpaceId = spaceStore.id
  const cachedSpaces = await cache.getAllSpaces()
  const spaces = cachedSpaces.filter(space => space.id !== currentSpaceId)
  const recentSpace = spaces[0]
  if (globalStore.prevSpaceIdInSession) {
    spaceStore.loadPrevSpaceInSession()
  } else if (recentSpace) {
    spaceStore.changeSpace(recentSpace)
  } else {
    emit('addSpace')
  }
}

// hide

const toggleHideSpace = async () => {
  const value = !props.currentSpaceIsHidden
  const currentSpaceId = spaceStore.id
  await userStore.updateUserHiddenSpace(currentSpaceId, value)
  globalStore.notifySpaceIsHidden = value
  emit('updateLocalSpaces')
}

// spam report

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

</script>

<template lang="pug">
section.subsection.space-options(v-if="props.visible")
  .row(v-if="canEditSpace")
    //- AskToAddToExplore
    AddToExplore
  .row
    //- Import / Export
    ImportExportButton(@closeDialogs="closeDialogsAndEmit")
    //- Duplicate
    .button-wrap
      button(@click.left="duplicateSpace" title="Duplicate this Space")
        img.icon.duplicate(src="@/assets/duplicate.svg")
        span Duplicate
  .row(v-if="!props.isSpaceMember")
    .button-wrap
      button.danger(@click.left="reportSpam" title="Report this Space as Spam" :class="{active: state.spamReportIsSent}")
        img.icon.cancel(src="@/assets/add.svg")
        span Report Spam
  .row(v-if="state.spamReportIsSent")
    .badge.success Spam report sent to moderators. Thanks for the help (`･ω･´)ゞ
  template(v-if="state.cardsCreatedIsOverLimit")
    .row
      span.badge.danger Out of cards. To duplicate this space you'll need to upgrade
    .row
      button(@click.left.stop="triggerUpgradeUserIsVisible") Upgrade for Unlimited
  .row(v-if="props.isSpaceMember")
    .button-wrap
      .segmented-buttons
        //- Remove
        button.danger(@click.left="removeCurrentSpace" :class="{ disabled: currentSpaceIsTemplate }")
          template(v-if="currentUserIsSpaceCollaborator")
            img.icon.cancel(src="@/assets/add.svg")
            span Leave
          template(v-else)
            img.icon.remove(src="@/assets/remove.svg")
            span Remove
        //- Hide
        button(@click.stop="toggleHideSpace" :class="{ active: props.currentSpaceIsHidden }")
          span Hide
</template>

<style lang="stylus">
.space-options
  .background-preview
    vertical-align middle
    margin-right 5px
    .preview-wrap
      height 16px
      width 16px
      vertical-align 0px
      border-radius 4px
  p
    white-space normal
</style>
