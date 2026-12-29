import { useCallback, useEffect, useRef, useState } from 'react'

/** A short sound for each new alert. It is off until somebody switches it on. */
export function useChime(latestAlert: number) {
  const [isOn, setIsOn] = useState(false)
  const audio = useRef<AudioContext | null>(null)

  const play = useCallback(() => {
    const context = audio.current
    if (!context) return
    for (const [index, pitch] of [660, 880].entries()) {
      const start = context.currentTime + index * 0.16
      const tone = context.createOscillator()
      const volume = context.createGain()
      tone.frequency.value = pitch
      volume.gain.setValueAtTime(0.2, start)
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.3)
      tone.connect(volume).connect(context.destination)
      tone.start(start)
      tone.stop(start + 0.3)
    }
  }, [])

  const played = useRef(latestAlert)
  useEffect(() => {
    if (latestAlert <= played.current) return
    played.current = latestAlert
    if (isOn) play()
  }, [latestAlert, isOn, play])

  useEffect(() => () => void audio.current?.close(), [])

  /** Browsers only allow sound after a click, so the click also plays it once. */
  const toggle = () => {
    if (!isOn) {
      audio.current ??= new AudioContext()
      void audio.current.resume()
      play()
    }
    setIsOn(!isOn)
  }
  return { isOn, toggle }
}
