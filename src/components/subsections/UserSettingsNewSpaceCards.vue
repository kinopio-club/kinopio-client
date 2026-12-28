<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'

const globalStore = useGlobalStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()

// date cards

const dateImageUrl = computed(() => globalStore.getDateImageUrl)
const shouldHideDateCards = computed(() => { return userStore.shouldHideDateCards })
const toggleShouldHideDateCards = () => {
  const value = !shouldHideDateCards.value
  userStore.updateUser({ shouldHideDateCards: value })
}
</script>

<template lang="pug">
span.user-settings-new-spaces
  .row
    label(:class="{active: shouldHideDateCards}" @click.left.prevent="toggleShouldHideDateCards" @keydown.stop.enter="toggleShouldHideDateCards")
      input(type="checkbox" v-model="shouldHideDateCards")
      img.date-image(:src="dateImageUrl")
      span Hide Date Card
</template>

<style lang="stylus">
.user-settings-new-spaces
  .date-image
    display inline
    width 17px
    vertical-align -3px
    border-radius var(--small-entity-radius)
    margin-right var(--horizontal-distance-between)
</style>
