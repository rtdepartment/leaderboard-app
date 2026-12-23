'use client'

import { useEffect, useRef, useState } from 'react'

// Sends the result card to WhatsApp and friends: the share sheet on phones,
// "copy picture" on computers.
export default function ShareResult({ id, text }) {
  const card = `/games/${id}/card`
  const image = useRef(null)
  const [can, setCan] = useState({ share: false, copy: false })
  const [note, setNote] = useState('')

  useEffect(() => {
    let live = true
    // Loaded ahead of time: phones only open the share sheet right after a tap.
    fetch(card)
      .then(res => (res.ok ? res.blob() : Promise.reject(new Error('card'))))
      .then(blob => {
        if (!live) return
        image.current = blob
        const files = [new File([blob], 'strikers.png', { type: 'image/png' })]
        const phone = window.matchMedia('(pointer: coarse)').matches
        setCan({
          share: phone && !!navigator.canShare?.({ files }),
          copy: typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write,
        })
      })
      .catch(() => {})
    return () => { live = false }
  }, [card])

  const attempt = async (action, done) => {
    try {
      await action()
      setNote(done)
    } catch (error) {
      if (error?.name !== 'AbortError') setNote('That did not work here. Use Open picture instead.')
    }
  }
  const link = () => `${window.location.origin}/games/${id}`

  return (
    <section className="share" aria-label="Share this result">
      {can.share && (
        <button type="button" className="main" onClick={() => attempt(() => navigator.share({
          files: [new File([image.current], 'strikers.png', { type: 'image/png' })], text: `${text}\n${link()}`,
        }), '')}>Share result</button>
      )}
      {!can.share && can.copy && (
        <button type="button" className="main" onClick={() => attempt(
          () => navigator.clipboard.write([new ClipboardItem({ 'image/png': image.current })]), 'Picture copied. Paste it in the chat.',
        )}>Copy picture</button>
      )}
      <button type="button" onClick={() => attempt(() => navigator.clipboard.writeText(link()), 'Link copied.')}>Copy link</button>
      <a href={card} target="_blank" rel="noopener">Open picture</a>
      <span role="status">{note}</span>
    </section>
  )
}
