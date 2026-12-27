import { Room, RoomEvent, Track } from 'livekit-client'
import { supabase } from './supabase'

async function call(body: Record<string, unknown>) {
  const { data } = await supabase.auth.getSession()
  const response = await fetch('/.netlify/functions/voice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'Voice is not available right now.')
  return result
}

// يطبّق كتم/طرد الأدمن على LiveKit بعد تسجيله في قاعدة البيانات
export const syncVoice = (roomId: string, userId: string) => call({ action: 'sync', roomId, userId })

export async function connectVoice(roomId: string, muted: boolean, onEnd: () => void) {
  const { token, url } = await call({ action: 'token', roomId })
  const room = new Room()
  room.on(RoomEvent.TrackSubscribed, track => {
    if (track.kind === Track.Kind.Audio) document.body.appendChild(track.attach())
  })
  room.on(RoomEvent.TrackUnsubscribed, track => track.detach().forEach(element => element.remove()))
  room.on(RoomEvent.Disconnected, onEnd)
  await room.connect(url, token)
  await room.startAudio()
  if (!muted) {
    try { await room.localParticipant.setMicrophoneEnabled(true) }
    catch { await room.disconnect(); throw new Error('Microphone access was not allowed.') }
  }
  return room
}
