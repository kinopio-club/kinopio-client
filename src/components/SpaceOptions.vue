<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'

import cache from '@/cache.js'
import templates from '@/data/templates.js'
// import AskToAddToExplore from '@/components/AskToAddToExplore.vue'
import AddToExplore from '@/components/AddToExplore.vue'
import ImportExportButton from '@/components/ImportExportButton.vue'
import ReportSpamConfirmation from '@/components/dialogs/ReportSpamConfirmation.vue'

const globalStore = useGlobalStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()

let unsubscribes

onMounted(() => {
  const globalActionUnsubscribe = globalStore.$onAction(
    ({ name, args }) => {
      if (name === 'triggerCloseChildDialogs') {
        updateReportSpamIsVisible(false)
      }
    }
  )
  unsubscribes = () => {
    globalActionUnsubscribe()
  }
})
onBeforeUnmount(() => {
  unsubscribes()
})

const emit = defineEmits(['closeDialogsAndEmit', 'updateLocalSpaces', 'removeSpaceId', 'addSpace'])

const props = defineProps({
  visible: Boolean,
  isSpaceMember: Boolean,
  currentSpaceIsHidden: Boolean
})

const state = reactive({
  cardsCreatedIsOverLimit: false,
  reportSpamIsVisible: false
})

watch(() => props.visible, (value) => {
  if (value) {
    state.cardsCreatedIsOverLimit = false
    state.reportSpamIsVisible = false
  } else {
    state.reportSpamIsVisible = false
  }
})

const currentSpace = computed(() => spaceStore.getSpaceAllState)
const currentUserIsSpaceCollaborator = computed(() => userStore.getUserIsSpaceCollaborator)
const currentSpaceIsTemplate = computed(() => {
  const id = currentSpace.value.id
  const templateSpaceIds = templates.spaces().map(space => space.id)
  return templateSpaceIds.includes(id)
})

const closeDialogsAndEmit = () => {
  emit('closeDialogsAndEmit')
}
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

const toggleReportSpamIsVisible = () => {
  state.reportSpamIsVisible = !state.reportSpamIsVisible
}
const updateReportSpamIsVisible = (value) => {
  state.reportSpamIsVisible = value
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
  //- Report Spam
  .row(v-if="!props.isSpaceMember")
    .button-wrap
      button.danger(@click.left.stop="toggleReportSpamIsVisible" title="Report this Space as Spam" :class="{active: state.reportSpamIsVisible}")
        span Report
      ReportSpamConfirmation(:visible="state.reportSpamIsVisible" @closeDialog="closeDialogsAndEmit")
  //- Card Count
  template(v-if="state.cardsCreatedIsOverLimit")
    .row
      span.badge.danger Out of cards. To duplicate this space you'll need to upgrade
    .row
      button(@click.left.stop="triggerUpgradeUserIsVisible") Upgrade for Unlimited
  //- Remove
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
</style>
