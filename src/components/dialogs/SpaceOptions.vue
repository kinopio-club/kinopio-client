<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'

import cache from '@/cache.js'
import utils from '@/utils.js'
import templates from '@/data/templates.js'
// import AskToAddToExplore from '@/components/AskToAddToExplore.vue'
import AddToExplore from '@/components/AddToExplore.vue'
import ImportExportButton from '@/components/ImportExportButton.vue'
import ReportSpamConfirmation from '@/components/dialogs/ReportSpamConfirmation.vue'

const globalStore = useGlobalStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()

const dialogElement = ref(null)
const importExportButtonElement = ref(null)

onMounted(() => {
  window.addEventListener('resize', updateDialogHeight)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateDialogHeight)
})

const emit = defineEmits(['updateLocalSpaces', 'removeSpaceId'])

const props = defineProps({
  visible: Boolean,
  isSpaceMember: Boolean,
  currentSpaceIsHidden: Boolean
})

const state = reactive({
  cardsCreatedIsOverLimit: false,
  reportSpamIsVisible: false,
  dialogHeight: null
})

watch(() => props.visible, (value) => {
  state.reportSpamIsVisible = false
  if (value) {
    state.cardsCreatedIsOverLimit = false
    updateDialogHeight()
  }
})

const updateDialogHeight = async () => {
  if (!props.visible) { return }
  await nextTick()
  const element = dialogElement.value
  state.dialogHeight = utils.elementHeight(element)
}
const closeChildDialogs = () => {
  state.reportSpamIsVisible = false
  importExportButtonElement.value?.closeDialogs()
}

const currentSpace = computed(() => spaceStore.getSpaceAllState)
const currentUserIsSpaceCollaborator = computed(() => userStore.getUserIsSpaceCollaborator)
const currentSpaceIsTemplate = computed(() => {
  const id = currentSpace.value.id
  const templateSpaceIds = templates.spaces().map(space => space.id)
  return templateSpaceIds.includes(id)
})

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
    await spaceStore.createSpace()
    globalStore.triggerFocusSpaceDetailsName()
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
  const isVisible = state.reportSpamIsVisible
  closeChildDialogs()
  state.reportSpamIsVisible = !isVisible
}
const closeReportSpam = () => {
  state.reportSpamIsVisible = false
}

</script>

<template lang="pug">
dialog.narrow.space-options(v-if="props.visible" :open="props.visible" @click.left.stop="closeChildDialogs" ref="dialogElement" :style="{'max-height': state.dialogHeight + 'px'}")
  section.title-section
    p Space Options
  section
    .row(v-if="canEditSpace")
      //- AskToAddToExplore
      AddToExplore
    .row
      //- Duplicate
      .button-wrap
        button(@click.left="duplicateSpace" title="Duplicate this Space")
          img.icon.duplicate(src="@/assets/duplicate.svg")
          span Duplicate
    .row
      //- Import / Export
      ImportExportButton(ref="importExportButtonElement" @childDialogIsVisible="closeReportSpam")
    //- Report Spam
    .row(v-if="!props.isSpaceMember")
      .button-wrap
        button.danger(@click.left.stop="toggleReportSpamIsVisible" title="Report this Space as Spam" :class="{active: state.reportSpamIsVisible}")
          span Report Spam
        ReportSpamConfirmation(:visible="state.reportSpamIsVisible" @closeDialog="closeReportSpam")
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
dialog.space-options
  top 16px
  // same as SpaceFilters
  left initial
  right -212px
  @media(max-width 560px)
    right -100px
  @media(max-width 430px)
    right -50px
  @media(max-width 370px)
    right -0px
</style>
