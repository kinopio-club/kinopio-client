<script setup>
import { reactive, computed, onMounted, onUnmounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useSpaceStore } from '@/stores/useSpaceStore'

import Loader from '@/components/Loader.vue'
import utils from '@/utils.js'

import dayjs from 'dayjs'
import createFuzzySearch from '@/libs/fuzzySearch.js'

const globalStore = useGlobalStore()
const spaceStore = useSpaceStore()

const resultsFilterElement = ref(null)
const filterInputElement = ref(null)

let unsubscribes

onMounted(() => {
  if (props.initialValue) {
    state.filter = props.initialValue
  }
  clearExpiredFilter()
  autoFocus()
  const globalActionUnsubscribe = globalStore.$onAction(
    async ({ name, args }) => {
      if (name === 'closeAllDialogs') {
        const origin = args[0]
        const element = resultsFilterElement.value
        if (origin === 'page') { return }
        if (!element) { return }
        if (props.filterIsPersistent) { return }
        if (props.parentIsPinned) { return }
        clearFilter()
      }
      if (name === 'triggerFocusResultsFilter') {
        forceShowFilterState()
        await nextTick()
        focusFilterInput()
      }
    }
  )
  unsubscribes = () => {
    globalActionUnsubscribe()
  }
})
onBeforeUnmount(() => {
  if (unsubscribes) {
    unsubscribes()
  }
})

const emit = defineEmits([
  'updateFilter',
  'updateFilteredItems',
  'clearFilter',
  'onFocus',
  'onBlur',
  'focusNextItem',
  'focusPreviousItem',
  'selectItem'
])

const props = defineProps({
  hideFilter: Boolean,
  showFilter: Boolean,
  filterIsPersistent: Boolean,
  items: Array,
  placeholder: String,
  initialValue: String,
  isLoading: Boolean,
  parentIsPinned: Boolean,
  showCreateNewSpaceFromSearch: Boolean,
  isInitialValueFromSpaceListFilterInfo: Boolean,
  spaceListParentDialog: String,
  searchByAliases: Boolean,
  shouldNotAutofocus: Boolean,
  shouldUpdateResultsOnItemsChange: Boolean
})

const state = reactive({
  filter: '',
  forceShowFilter: false
})

const forceShowFilterState = () => {
  state.forceShowFilter = true
}

// items

const isManyItems = computed(() => Boolean(props.items.length >= 5))

// add space

const addSpaceIsVisible = computed(() => props.showCreateNewSpaceFromSearch && state.filter.length > 1)
const addSpace = async () => {
  const name = state.filter
  window.scrollTo(0, 0)
  await spaceStore.createSpace(name)
  await nextTick()
  const shouldClearFilterInfo = true
  clearFilter(shouldClearFilterInfo)
  globalStore.triggerSpaceDetailsUpdateLocalSpaces()
  globalStore.triggerFocusSpaceDetailsName()
}

// input

const clearExpiredFilter = () => {
  if (!props.isInitialValueFromSpaceListFilterInfo) { return }
  const time = 60
  const info = globalStore.spaceListFilterInfo
  if (!info.filter) { return }
  // only restore a filter that was typed in the same dialog
  if (info.parentDialog !== props.spaceListParentDialog) { return }
  let isExpired = dayjs().diff(info.updatedAt, 'seconds')
  isExpired = isExpired > time
  if (!isExpired) {
    updateFilter(info.filter)
  }
}
const inputPlaceholder = computed(() => {
  if (props.placeholder) {
    return props.placeholder
  } else if (props.showCreateNewSpaceFromSearch) {
    return 'Search or Create'
  } else {
    return 'Search'
  }
})
const shouldShowFilter = computed(() => {
  if (props.showFilter || state.forceShowFilter || props.showCreateNewSpaceFromSearch) {
    return true
  } else if (props.hideFilter || !isManyItems.value) {
    return false
  } else {
    return true
  }
})
const filterItems = computed({
  get () {
    return state.filter
  },
  set (newValue) {
    updateFilter(newValue)
  }
})
const autoFocus = async () => {
  if (globalStore.isTouchDevice) { return }
  if (props.shouldNotAutofocus) { return }
  await nextTick()
  focusFilterInput()
}
const updateFilter = (newValue) => {
  state.filter = newValue
  emit('updateFilter', state.filter)
  updateFilteredItems()
}
const updateFilteredItems = () => {
  const results = fuzzySearch.value(state.filter)
  const items = results.map(result => {
    result.item.matchIndexes = props.searchByAliases ? [] : result.nameMatchIndexes
    return result.item
  })
  emit('updateFilteredItems', items)
}
defineExpose({ updateFilteredItems })
// long descriptions slow down matching without improving results much
const maxDescriptionLength = 300
// built once per items change, instead of on every keystroke
const fuzzySearch = computed(() => {
  return createFuzzySearch(props.items || [], (item) => {
    let name
    if (props.searchByAliases) {
      name = item.aliases?.join(' ')
    } else {
      name = item.name
    }
    const description = item.urlPreviewDescription?.slice(0, maxDescriptionLength)
    return [name, item.urlPreviewTitle, description]
  })
})
// items can load after the filter is typed
watch(() => props.items, () => {
  if (!props.shouldUpdateResultsOnItemsChange || !state.filter) { return }
  updateFilteredItems()
})
const focusFilterInput = () => {
  const element = filterInputElement.value
  if (!element) { return }
  element.focus()
  element.setSelectionRange(0, 99999)
}
const clearFilter = (shouldClearFilterInfo) => {
  state.filter = ''
  emit('updateFilter', state.filter, true)
  emit('updateFilteredItems', [])
  emit('clearFilter')
  if (shouldClearFilterInfo) {
    globalStore.spaceListFilterInfo = {
      filter: '',
      updatedAt: new Date().toISOString()
    }
  }
}

// event handlers

const focus = (event) => {
  emit('onFocus', event)
}
const blur = () => {
  emit('onBlur')
  triggerUpdateHeaderAndFooterPosition()
}
const triggerUpdateHeaderAndFooterPosition = () => {
  globalStore.triggerUpdateHeaderAndFooterPosition()
}
const focusNextItem = () => {
  emit('focusNextItem')
}
const focusPreviousItem = () => {
  emit('focusPreviousItem')
}
const selectItem = (event) => {
  if (utils.isCompositionKeyboardEvent(event)) { return }
  event.preventDefault()
  emit('selectItem')
}
</script>

<template lang="pug">
.search-wrap.results-filter(v-if="shouldShowFilter" @mouseup.stop @touchend.stop ref="resultsFilterElement")
  template(v-if="isLoading")
    Loader(:visible="true")
  template(v-else)
    img.icon.search(src="@/assets/search.svg" @click.left="focusFilterInput")
  input(
    name="filter"
    type="text"
    autocomplete="off"
    :placeholder="inputPlaceholder"
    v-model="filterItems"
    ref="filterInputElement"
    @focus="focus"
    @blur="blur"
    @keydown.down.exact.prevent="focusNextItem"
    @keydown.up.exact.prevent="focusPreviousItem"
    @keydown.enter.exact.stop="selectItem"
    @keyup.space.prevent
    @keyup.backspace.stop
    @keyup.delete.stop
    @keyup.clear.stop
  )
  button.borderless.clear-input-wrap(v-if="addSpaceIsVisible" @click="addSpace" title="New Space")
    img.icon.add(src="@/assets/add.svg")
  button.borderless.clear-input-wrap(@click.left="clearFilter(true)" title="Clear")
    img.icon.cancel(src="@/assets/add.svg")
</template>

<style lang="stylus">
.results-filter
  .loader
    width 13px
    height 14px
    margin-right 3px
    flex-shrink 0
    margin-top 2px
  .clear-input-wrap
    flex-shrink 0
    .icon
      width 8px
</style>
