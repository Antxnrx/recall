// Fixed three-container layout on the 576×288 canvas. Text updates go through
// textContainerUpgrade (flicker-free); the layout itself never changes.

export const CANVAS = { width: 576, height: 288 }

export const CONTAINERS = {
  title: { containerID: 1, containerName: 'title', xPosition: 0, yPosition: 0, width: 576, height: 52, textColor: 4, isEventCapture: 0, paddingLength: 6 },
  body: { containerID: 2, containerName: 'body', xPosition: 0, yPosition: 52, width: 576, height: 184, textColor: 3, isEventCapture: 1, paddingLength: 6 },
  footer: { containerID: 3, containerName: 'footer', xPosition: 0, yPosition: 236, width: 576, height: 52, textColor: 1, isEventCapture: 0, paddingLength: 6 },
} as const

export type ContainerKey = keyof typeof CONTAINERS
