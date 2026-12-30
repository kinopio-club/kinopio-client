<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'

import CardActions from '@/components/subsections/CardActions.vue'
import User from '@/components/User.vue'
import SpaceList from '@/components/SpaceList.vue'
import Loader from '@/components/Loader.vue'
import newSpace from '@/data/new.json'
import cache from '@/cache.js'
import utils from '@/utils.js'
import consts from '@/consts.js'

import { nanoid } from 'nanoid'
import createFuzzySearch from '@/libs/fuzzySearch.js'

const globalStore = useGlobalStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const apiStore = useApiStore()

const dialogElement = ref(null)
const cardActionsElement = ref(null)
const newSpaceNameElement = ref(null)

let unsubscribes

onMounted(() => {
  window.addEventListener('resize', updateDialogHeight)
  window.addEventListener('scroll', updateDialogHeight)
  // subscribes before SpaceList does, so when SpaceList moves focus to the card actions
  // the same key press isn't also handled here
  const globalActionUnsubscribe = globalStore.$onAction(
    ({ name, args }) => {
      if (!props.visible || state.childDialogIsVisible) { return }
      if (state.focusedList !== 'cardActions') { return }
      if (name === 'triggerPickerNavigationKey') {
        const key = args[0]
        if (key === 'ArrowUp') {
          focusPreviousCardAction()
        } else if (key === 'ArrowDown') {
          focusNextCardAction()
        }
      } else if (name === 'triggerPickerSelect') {
        selectFocusedCardAction()
      }
    }
  )
  unsubscribes = () => {
    globalActionUnsubscribe()
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateDialogHeight)
  window.removeEventListener('scroll', updateDialogHeight)
  window.removeEventListener('keyup', focusChildDialog, true)
  unsubscribes()
})

const emit = defineEmits(['closeDialog', 'selectSpace', 'selectCardAction'])

const props = defineProps({
  visible: Boolean,
  card: Object,
  tagsInCard: Array,
  position: Object,
  search: String,
  cardActionIsSelected: Boolean
})
watch(() => props.visible, async (value, prevValue) => {
  await nextTick()
  clearState()
  if (value) {
    updateCardActionNames()
    updateFocusedItem()
    updateDialogHeight()
    updateSpaces()
    scrollIntoView()
  }
})
watch(() => props.cardActionIsSelected, (value, prevValue) => {
  if (value) { return }
  state.childDialogIsVisible = false
})
watch(() => props.search, (value, prevValue) => {
  updateFocusedItem()
})

const state = reactive({
  isLoading: false,
  spaces: [],
  newSpaceIsVisible: false,
  newSpaceName: '',
  isLoadingNewSpace: false,
  dialogHeight: null,
  focusedList: 'cardActions', // 'cardActions', 'spaces'
  cardActionNames: [],
  focusedCardAction: '',
  childDialogIsVisible: false
})

const clearState = () => {
  state.newSpaceIsVisible = false
  state.newSpaceName = utils.newSpaceName()
  state.childDialogIsVisible = false
}

// styles

const updateDialogHeight = async () => {
  if (!props.visible) { return }
  await nextTick()
  const element = dialogElement.value
  state.dialogHeight = utils.elementHeight(element)
}
const scrollIntoView = () => {
  const element = dialogElement.value
  globalStore.scrollElementIntoView({ element })
}
const styles = computed(() => {
  return {
    top: props.position?.top + 'px',
    maxHeight: state.dialogHeight + 'px'
  }
})

// user

const currentUser = computed(() => userStore.getUserAllState)
const currentUserIsSignedIn = computed(() => userStore.getUserIsSignedIn)
const triggerSignUpOrInIsVisible = () => {
  globalStore.closeAllDialogs()
  globalStore.triggerSignUpOrInIsVisible()
}

// card actions
// the textarea keeps the real focus, so typing continues to filter

const subsectionBackgroundColor = computed(() => utils.cssVariable('secondary-background'))
const cardActionButtons = () => {
  const buttons = cardActionsElement.value?.$el.querySelectorAll('button[data-name]') || []
  return Array.from(buttons)
}
const updateCardActionNames = () => {
  state.cardActionNames = cardActionButtons().map(button => button.dataset.name)
}
const hiddenCardActions = computed(() => {
  if (!props.search) { return [] }
  const fuzzySearch = createFuzzySearch(state.cardActionNames, (name) => [name])
  const matches = fuzzySearch(props.search).map(result => result.item)
  return state.cardActionNames.filter(name => !matches.includes(name))
})
const cardActionsIsVisible = computed(() => {
  return !state.cardActionNames.length || hiddenCardActions.value.length < state.cardActionNames.length
})
const selectableCardActions = () => {
  const names = cardActionButtons().filter(button => !button.disabled).map(button => button.dataset.name)
  return names.filter(name => !hiddenCardActions.value.includes(name))
}
const updateFocusedItem = () => {
  // nothing is focused until ArrowDown is pressed, or a search has results
  if (!props.search) {
    focusCardAction('')
    return
  }
  const name = selectableCardActions()[0]
  if (name) {
    focusCardAction(name)
  } else {
    focusSpaceList()
  }
}
const focusCardAction = (name) => {
  state.focusedList = 'cardActions'
  state.focusedCardAction = name
}
const focusPreviousCardAction = () => {
  const names = selectableCardActions()
  const previousName = names[names.indexOf(state.focusedCardAction) - 1]
  if (!previousName) { return }
  focusCardAction(previousName)
}
const focusNextCardAction = () => {
  const names = selectableCardActions()
  const nextName = names[names.indexOf(state.focusedCardAction) + 1]
  if (nextName) {
    focusCardAction(nextName)
  } else if (spaceListIsVisible.value) {
    focusSpaceList()
  }
}
const focusLastCardAction = () => {
  const lastName = selectableCardActions().at(-1)
  if (!lastName) { return }
  focusCardAction(lastName)
}
const focusSpaceList = () => {
  state.focusedList = 'spaces'
  state.focusedCardAction = ''
}
const selectFocusedCardAction = () => {
  const button = cardActionButtons().find(button => button.dataset.name === state.focusedCardAction)
  if (!button) { return }
  button.click()
  // wait for keyup, so that the key press that opened the child dialog doesn't also select its first item
  window.addEventListener('keyup', focusChildDialog, { once: true, capture: true })
}
// emitted before the action is applied, so that it's applied to the name without the slash command
const handleCardAction = (name) => {
  focusCardAction(name)
  emit('selectCardAction')
}
// emitted by CardActions after each button click, and after an @mention is selected
const updateChildDialogIsVisible = async () => {
  await new Promise(resolve => setTimeout(resolve)) // wait for action to complete and render
  if (!props.visible) { return }
  state.childDialogIsVisible = Boolean(childDialogElement())
  if (props.cardActionIsSelected && !state.childDialogIsVisible) {
    emit('closeDialog')
  }
}
const childDialogElement = () => cardActionsElement.value?.$el.querySelector('dialog')
const focusChildDialog = () => {
  const element = childDialogElement()
  if (!element) { return }
  if (element.contains(document.activeElement)) { return }
  if (element.classList.contains('at-picker')) { return } // navigated from the textarea
  element.querySelector('input, button, [tabindex="0"]')?.focus()
}

// spaces

const spaceListIsVisible = computed(() => {
  return currentUserIsSignedIn.value && Boolean(filteredSpaces.value.length)
})
const spaceListIsFocused = computed(() => state.focusedList === 'spaces' && !state.childDialogIsVisible)
const filteredSpaces = computed(() => {
  const spaces = state.spaces.filter(space => !spaceStore.getSpaceIsHiddenById(space.id))
  if (!props.search) { return spaces }
  const fuzzySearch = createFuzzySearch(spaces, (space) => [space.name])
  return fuzzySearch(props.search).map(result => {
    const space = utils.clone(result.item)
    space.matchIndexes = result.nameMatchIndexes
    return space
  })
})
const updateStateSpaces = (spaces) => {
  state.spaces = spaces.filter(space => space.id !== spaceStore.id)
}
const updateSpaces = async () => {
  if (!currentUserIsSignedIn.value) { return }
  updateStateSpaces(await cache.getAllSpacesMeta())
  await updateWithRemoteSpaces()
}
const updateWithRemoteSpaces = async () => {
  state.isLoading = !state.spaces.length
  let spaces = await apiStore.getUserSpaces()
  state.isLoading = false
  if (!spaces) { return }
  spaces = utils.addCurrentUserIsCollaboratorToSpaces(spaces, currentUser.value)
  updateStateSpaces(spaces)
}
const selectSpace = (space) => {
  emit('selectSpace', space)
}

// new space

const toggleNewSpaceIsVisible = async () => {
  state.newSpaceIsVisible = !state.newSpaceIsVisible
  if (state.newSpaceIsVisible) {
    await nextTick()
    focusNewSpaceNameInput()
  }
}
const focusNewSpaceNameInput = () => {
  const element = newSpaceNameElement.value
  if (!element) { return }
  element.focus()
  element.setSelectionRange(0, 99999)
}
const createNewSpace = async () => {
  if (state.isLoadingNewSpace) { return }
  state.isLoadingNewSpace = true
  const { id, color, name } = currentUser.value
  let space = utils.clone(newSpace)
  space.name = state.newSpaceName || utils.newSpaceName()
  space.id = nanoid()
  space.url = utils.url({ name: space.name, id: space.id })
  space.userId = id
  space.users.push({ id, color, name })
  space.cards = []
  space.connections = []
  space = utils.newSpaceBackground(space, currentUser.value)
  space.background = space.background || consts.defaultSpaceBackground
  space = await cache.updateIdsInSpace(space)
  console.info('🚚 create new space', space)
  await apiStore.createSpace(space)
  state.isLoadingNewSpace = false
  selectSpace(space)
}
</script>

<template lang="pug">
dialog.card-actions-space-picker(
  v-if="props.visible"
  :open="props.visible"
  ref="dialogElement"
  :style="styles"
  :class="{ 'child-dialog-is-visible': state.childDialogIsVisible }"
  @click.left.stop
  @keyup.backspace.stop
)
  //- Card Actions
  .card-actions-wrap(v-show="cardActionsIsVisible")
    CardActions(
      ref="cardActionsElement"
      :visible="true"
      :cards="[props.card]"
      :tagsInCard="props.tagsInCard"
      :backgroundColor="subsectionBackgroundColor"
      :parentIsCardDetails="true"
      :hiddenButtons="hiddenCardActions"
      :focusedButton="state.focusedCardAction"
      @action="handleCardAction"
      @closeDialogs="updateChildDialogIsVisible"
    )
  //- Sign Up or In
  section(v-if="!currentUserIsSignedIn")
    p
      span To link to a space,
      span.badge.info you need to Sign Up or In
    button(@click.left.stop="triggerSignUpOrInIsVisible") Sign Up or In
  template(v-else)
    //- New Space
    section(v-if="!props.search")
      .row.title-row
        div
          template(v-if="!props.search")
            img.icon.search(src="@/assets/search.svg")
            span Type to search
        button.small-button(@click="toggleNewSpaceIsVisible" :class="{ active: state.newSpaceIsVisible }" title="New Space")
          img.icon(src="@/assets/add.svg")
      section.subsection(v-if="state.newSpaceIsVisible")
        .row
          input(placeholder="name" ref="newSpaceNameElement" v-model="state.newSpaceName" @keyup.space.prevent @keyup.escape.stop="toggleNewSpaceIsVisible" @keyup.stop @keyup.enter.exact="createNewSpace")
        .row
          button(@click="createNewSpace")
            span Create New Space
            Loader(:visible="state.isLoadingNewSpace")
    //- Space List
    section.results-section
      Loader(:visible="state.isLoading")
      SpaceList(
        v-if="spaceListIsVisible"
        :hideFilter="true"
        :spaces="filteredSpaces"
        :search="props.search"
        :isFocused="spaceListIsFocused"
        parentDialog="cardActionsSpacePicker"
        @selectSpace="selectSpace"
        @focusBeforeFirstItem="focusLastCardAction"
      )
      .error-container(v-else-if="!state.isLoading")
        User(:user="currentUser" :isClickable="false" :key="currentUser.id")
        span(v-if="props.search") no spaces matching {{props.search}}
        span(v-else) no spaces
</template>

<style lang="stylus">
dialog.card-actions-space-picker
  min-height 150px
  overflow auto
  &.child-dialog-is-visible
    overflow initial
  .card-actions-wrap
    padding 8px
    padding-bottom 0
    section.subsection
      background-color var(--secondary-background)
      border 0
  > .results-section
    padding-top 4px
    @media(max-height 700px)
      max-height 50vh
    @media(max-height 400px)
      max-height 40vh
  .error-container
    padding 4px
    display flex
    align-items center
    .user
      margin-right 6px
</style>
