import { nextTick } from 'vue'
import { defineStore } from 'pinia'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useCardStore } from '@/stores/useCardStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'

import utils from '@/utils.js'
import consts from '@/consts.js'

import { nanoid } from 'nanoid'

const blockedExtensions = ['.exe', '.msi', '.bat', '.ps1', '.sh', '.dmg', '.pkg']

export const useUploadStore = defineStore('upload', {
  state: () => ({
    pendingUploads: [],
    sessionUploadDataUrl: {}
  }),
  actions: {
    getPendingUploadByItemId (id) {
      return this.pendingUploads.find(item => item.cardId === id)
    },
    getSessionUploadByItemId (id) {
      return this.sessionUploadDataUrl[id]
    },
    s3Policy (value) {
      utils.typeCheck({ value, type: 'object', origin: 's3Policy' })
      this.s3Policy = value
    },
    addPendingUpload (upload) { // key, fileName, spaceId
      upload.percentComplete = 0
      this.pendingUploads = this.pendingUploads.filter(item => (item.cardId !== upload.cardId || item.spaceId === upload.spaceId))
      this.pendingUploads.push(upload)
    },
    updatePendingUpload ({ cardId, spaceId, percentComplete, imageDataUrl }) {
      this.pendingUploads = this.pendingUploads.map(item => {
        if (percentComplete && item.cardId === cardId) {
          item.percentComplete = percentComplete
        }
        if (imageDataUrl && item.cardId === cardId) {
          item.imageDataUrl = imageDataUrl
        }
        return item
      })
      if (percentComplete === 100) {
        this.updateCardSessionUploadDataUrl(cardId)
      }
      this.pendingUploads = this.pendingUploads.filter(item => item.percentComplete < 100)
    },
    updateCardSessionUploadDataUrl (cardId) {
      if (!cardId) { return }
      const cardStore = useCardStore()
      const upload = this.getPendingUploadByItemId(cardId)
      if (!upload) { return }
      this.sessionUploadDataUrl[cardId] = upload
    },
    removePendingUpload ({ cardId, spaceId, boxId }) {
      this.updateCardSessionUploadDataUrl(cardId)
      this.pendingUploads = this.pendingUploads.filter(item => (item.cardId !== cardId || item.spaceId === spaceId || item.boxId !== boxId))
    },

    checkIfFileTooBig (file) {
      const userStore = useUserStore()
      const userIsUpgraded = userStore.isUpgraded
      const isFileTooBig = utils.isFileTooBig({ file, userIsUpgraded })
      if (isFileTooBig) {
        throw {
          type: 'sizeLimit',
          message: `To upload files over ${consts.freeUploadSizeLimit}mb, upgrade for unlimited size uploads`
        }
      }
    },
    checkIfFileTypeBlocked (file) {
      const name = file.name.toLowerCase()
      const isBlocked = blockedExtensions.some(ext => name.endsWith(ext))
      if (isBlocked) {
        throw {
          type: 'blockedFileType',
          message: 'for security reasons, executable files cannot be uploaded'
        }
      }
    },
    addImageDataUrl ({ file, cardId, spaceId }) {
      const fileType = file.type || utils.imageFileTypeFromName(file)
      const isImage = fileType.includes('image')
      if (!isImage) { return null }
      this.updatePendingUpload({
        cardId,
        spaceId,
        imageDataUrl: URL.createObjectURL(file)
      })
    },
    async uploadFile ({ file, cardId, spaceId, boxId }) {
      const globalStore = useGlobalStore()
      const broadcastStore = useBroadcastStore()
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const cardStore = useCardStore()
      const spaceStore = useSpaceStore()
      const uploadId = nanoid()
      const fileName = utils.normalizeFileUrl(file.name)
      let key = `${spaceStore.id}/${nanoid(6)}/${fileName}`
      if (file.presignedPostKey) {
        key = file.presignedPostKey
      }
      this.checkIfFileTooBig(file)
      this.checkIfFileTypeBlocked(file)
      // add presignedPostData to upload
      let presignedPostData
      if (file.presignedPostData) {
        presignedPostData = file.presignedPostData
      } else {
        presignedPostData = await apiStore.createPresignedPost({ key, type: file.type })
      }
      const formData = new FormData()
      Object.keys(presignedPostData.fields).forEach(key => {
        formData.append(key, presignedPostData.fields[key])
      })
      formData.append('file', file)
      // upload
      return new Promise(resolve => {
        const request = new XMLHttpRequest()
        // progress
        request.upload.onprogress = async (event) => {
          const percentComplete = event.loaded / event.total * 100
          const percentCompleteDisplay = Math.floor(percentComplete)
          const id = cardId || boxId || spaceId
          console.info(`🛫 Uploading ${fileName} for ${id}, percent: ${percentCompleteDisplay}`)
          const updates = {
            cardId,
            spaceId,
            boxId,
            percentComplete: percentCompleteDisplay,
            userId: userStore.id,
            id: uploadId
          }
          this.updatePendingUpload(updates)
          broadcastStore.update({ updates, action: 'updateRemotePendingUploads' })
          cardStore.insertCardUploadPlaceholder(file, cardId)
          // end
          if (percentComplete >= 100) {
            const complete = {
              cardId,
              spaceId,
              boxId,
              url: `${consts.cdnHost}/${key}`,
              fileName
            }
            console.info('🛬 Upload completed or failed', event, complete)
            globalStore.triggerUploadComplete(complete)
            this.removePendingUpload({ cardId, spaceId, boxId })
            resolve(request.response)
          }
        }
        // start
        request.open('POST', presignedPostData.url)
        request.send(formData)
        this.addPendingUpload({ key, fileName, cardId, spaceId, boxId })
        this.addImageDataUrl({ file, cardId, spaceId, boxId })
      })
    },
    async addCardsAndUploadFiles ({ files, event, position }) {
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const cardStore = useCardStore()
      const globalStore = useGlobalStore()
      const spaceStore = useSpaceStore()
      position = position || utils.cursorPositionInSpace(event)
      userStore.notifyReadOnly(position)
      const canEditSpace = userStore.getUserCanEditSpace
      if (!canEditSpace) {
        globalStore.addNotification({ message: 'You can only upload files on spaces you can edit', type: 'info' })
        return
      }
      const cardIds = []
      if (!userStore.getUserIsSignedIn) {
        globalStore.addNotificationWithPosition({ message: 'Sign Up or In', position, type: 'info', layer: 'space', icon: 'cancel' })
        globalStore.addNotification({ message: 'To upload files, you need to Sign Up or In', type: 'info' })
        return
      }
      // check if outside space
      const isOutsideSpace = utils.isPositionOutsideOfSpace(position)
      if (isOutsideSpace) {
        position = utils.cursorPositionInPage(event)
        globalStore.addNotificationWithPosition({ message: 'Outside Space', position, type: 'info', icon: 'cancel', layer: 'app' })
        return
      }
      // check free cards created limit, each file creates a card
      const cardsCreatedWillBeOverLimit = userStore.cardsCreatedCount + files.length > consts.freeCardsCreatedLimit
      const shouldPreventAddFreeCards = !userStore.isUpgraded && !spaceStore.getSpaceCreatorIsUpgraded && cardsCreatedWillBeOverLimit
      if (shouldPreventAddFreeCards) {
        globalStore.addNotificationWithPosition({ message: 'Over Card Limit', position, type: 'danger', layer: 'space', icon: 'cancel' })
        globalStore.updateNotifyCardsCreatedIsOverLimit(true)
        return
      }
      // check blocked file types
      const hasBlockedFile = files.find(file => blockedExtensions.some(ext => file.name.toLowerCase().endsWith(ext)))
      if (hasBlockedFile) {
        globalStore.addNotificationWithPosition({ message: 'File Type Blocked', position, type: 'danger', layer: 'space', icon: 'cancel' })
        globalStore.addNotification({ message: 'Executable files cannot be uploaded', type: 'danger' })
        return
      }
      // check sizeLimit
      const userIsUpgraded = userStore.isUpgraded
      const filesTooBig = files.find(file => {
        return utils.isFileTooBig({ file, userIsUpgraded })
      })
      if (filesTooBig) {
        globalStore.addNotificationWithPosition({ message: 'Too Big', position, type: 'danger', layer: 'space', icon: 'cancel' })
        globalStore.addNotification({ message: `To upload files over ${consts.freeUploadSizeLimit}mb, upgrade for unlimited size uploads`, type: 'danger' })
        return
      }
      // add cards
      const filesPostData = []
      for (const [index, file] of files.entries()) {
        const positionOffset = 20
        const cardId = nanoid()
        cardIds.push(cardId)
        const cards = cardStore.getAllCards
        const highestCardZ = utils.highestItemZ(cards)
        const newCard = {
          position: {
            x: position.x + (index * positionOffset),
            y: position.y + (index * positionOffset),
            z: highestCardZ
          },
          name: consts.uploadPlaceholder,
          id: cardId
        }
        cardStore.createCard(newCard)
        const fileName = utils.normalizeFileUrl(file.name)
        const key = `${spaceStore.id}/${nanoid(6)}/${fileName}`
        filesPostData.push({
          key,
          type: file.type,
          size: file.size
        })
        console.info('🍡 addCardsAndUploadFiles', file.type, file)
      }
      // add presignedPostData to files
      const multiplePresignedPostData = await apiStore.createMultiplePresignedPosts({ files: filesPostData })
      files.map((file, index) => {
        file.presignedPostData = multiplePresignedPostData[index]
        file.presignedPostKey = filesPostData[index].key
      })
      // upload files
      await Promise.all(files.map(async (file, index) => {
        const cardId = cardIds[index]
        try {
          await this.uploadFile({ file, cardId })
        } catch (error) {
          console.error('🚒', error)
          globalStore.addNotificationWithPosition({ message: error.message, position, type: 'danger', layer: 'space', icon: 'cancel' })
          globalStore.addNotification({ message: error.message, type: 'danger' })
        }
      }))
    }

  }
})
