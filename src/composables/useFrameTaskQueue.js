// spreads work over animation frames, so many items reacting to the same change (like crossing a zoom level) don't block a single frame

export const tasksPerFrame = 6
const priorityTasks = []
const tasks = []
let frame

const processTasks = () => {
  frame = null
  const batch = priorityTasks.splice(0, tasksPerFrame)
  batch.push(...tasks.splice(0, tasksPerFrame - batch.length))
  batch.forEach(task => task())
  if (priorityTasks.length || tasks.length) {
    frame = window.requestAnimationFrame(processTasks)
  }
}

export const queueFrameTask = (task, { isPriority } = {}) => {
  if (isPriority) {
    priorityTasks.push(task)
  } else {
    tasks.push(task)
  }
  if (frame) { return }
  frame = window.requestAnimationFrame(processTasks)
}
