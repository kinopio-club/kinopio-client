import { nextTick } from 'vue'
import { defineStore } from 'pinia'
import { useApiStore } from '@/stores/useApiStore'

import utils from '@/utils.js'
import consts from '@/consts.js'
import cache from '@/cache.js'

import dayjs from 'dayjs'

let checkChangelogIntervalTimer

export const useChangelogStore = defineStore('changelog', {
  state: () => ({
    isLoading: false,
    isUpdated: false,
    posts: []
  }),
  getters: {
    getisRecentlyUpdated () {
      if (!this.posts) { return }
      const date = this.posts[0]?.updatedAt
      return dayjs().diff(dayjs(date), 'day') <= 5
    }
  },
  actions: {
    async init () {
      await this.update()
      if (!utils.arrayHasItems(this.posts)) { return }
      checkChangelogIntervalTimer = setInterval(() => {
        this.update()
      }, 1000 * 60 * 60 * 1) // 1 hour
    },
    async update () {
      const apiStore = useApiStore()
      try {
        this.isLoading = true
        const posts = await apiStore.getChangelog()
        if (!posts) { return }
        this.posts = posts
        this.updateIsUpdated()
      } catch (error) {
        console.error('🚒 changelog update', error)
      } finally {
        this.isLoading = false
      }
    },
    async updateIsUpdated () {
      if (!this.posts) { return }
      const newId = this.posts[0]?.id || 0
      const prevId = await cache.prevReadChangelogId()
      if (!prevId) {
        // first time visitors are updated to latest changelog
        cache.updatePrevReadChangelogId(newId)
        this.isUpdated = false
      } else {
        const isUpdated = prevId !== newId
        this.isUpdated = isUpdated
        cache.updatePrevReadChangelogId(newId)
      }
    }
  }
})
