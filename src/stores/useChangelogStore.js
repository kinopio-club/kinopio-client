import { nextTick } from 'vue'
import { defineStore } from 'pinia'
import { useApiStore } from '@/stores/useApiStore'

import utils from '@/utils.js'
import consts from '@/consts.js'
import cache from '@/cache.js'

let checkChangelogIntervalTimer

export const useChangelogStore = defineStore('changelog', {
  state: () => ({
    isLoading: false,
    isUpdated: false,
    posts: []
  }),
  actions: {
    async init () {
      await this.restorePrevChangelogId()
      await this.checkForUpdates()
      if (!utils.arrayHasItems(this.posts)) { return }
      checkChangelogIntervalTimer = setInterval(() => {
        this.checkForUpdates()
      }, 1000 * 60 * 60 * 1) // 1 hour
    },
    async checkForUpdates () {
      await this.update()
      if (!this.isUpdated) { return }
      cache.updatePrevChangelogId(this.posts[0].id)
    },
    // refreshing a space after being notified of a post marks it as read
    async restorePrevChangelogId () {
      const id = cache.prevChangelogId()
      if (!id) { return }
      cache.removePrevChangelogId()
      await cache.updatePrevReadChangelogId(id)
    },
    async update () {
      const apiStore = useApiStore()
      try {
        this.isLoading = true
        const posts = await apiStore.getChangelog()
        if (!posts) { return }
        this.posts = posts
        await this.updateIsUpdated()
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
        this.isUpdated = prevId !== newId
      }
    },
    async updateAndRefresh () {
      const id = this.posts[0]?.id
      if (id) {
        await cache.updatePrevReadChangelogId(id)
      }
      window.location.reload()
    }
  }
})
