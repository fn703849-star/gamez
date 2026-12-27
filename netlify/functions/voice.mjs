// إصدار توكن LiveKit وتطبيق كتم/طرد الأدمن. المفاتيح تُقرأ من متغيرات البيئة في Netlify.
import { createHmac } from 'node:crypto'

const SUPABASE_URL = 'https://xbhlxdisgiubyupbiqkm.supabase.co'
const SUPABASE_KEY = 'sb_publishable_2t7WfN_-EHDCGcgkwEQ4nA_LEC4plhK'

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const part = value => Buffer.from(JSON.stringify(value)).toString('base64url')
function sign(key, secret, claims, seconds = 60) {
  const now = Math.floor(Date.now() / 1000)
  const data = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ iss: key, nbf: now - 10, exp: now + seconds, ...claims })}`
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`
}

export default async function voice(request) {
  const key = process.env.LIVEKIT_API_KEY
  const secret = process.env.LIVEKIT_API_SECRET
  const url = process.env.LIVEKIT_URL || process.env.VITE_LIVEKIT_URL
  if (!key || !secret || !url) return reply(500, { error: 'Voice is not configured (LiveKit variables are missing).' })
  if (request.method !== 'POST') return reply(405, { error: 'Method not allowed' })

  const authorization = request.headers.get('authorization') || ''
  const { action, roomId, userId } = await request.json().catch(() => ({}))
  if (!authorization.startsWith('Bearer ') || typeof roomId !== 'string') return reply(401, { error: 'Sign in first.' })
  const headers = { apikey: SUPABASE_KEY, Authorization: authorization, 'Content-Type': 'application/json' }

  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers })
  if (!who.ok) return reply(401, { error: 'Sign in first.' })
  const me = await who.json()
  // الدالة لا تُرجع شيئاً لغير أعضاء الغرفة
  const list = await fetch(`${SUPABASE_URL}/rest/v1/rpc/room_members_list`, { method: 'POST', headers, body: JSON.stringify({ p_room: roomId }) })
  const members = list.ok ? await list.json() : []
  const mine = members.find(m => m.user_id === me.id)

  if (action === 'token') {
    if (!mine) return reply(403, { error: 'Join the room first.' })
    const token = sign(key, secret, {
      sub: me.id, name: mine.first_name,
      video: { roomJoin: true, room: roomId, canSubscribe: true, canPublish: !mine.admin_muted, canPublishData: false },
    })
    return reply(200, { token, url })
  }

  if (action === 'sync') {
    // يعكس حالة قاعدة البيانات فقط، لذلك يكفي أن يكون الطالب عضواً (الأدمن السابق بعد نقل الإشراف)
    if (!mine || typeof userId !== 'string') return reply(403, { error: 'Members only.' })
    const target = members.find(m => m.user_id === userId)
    const method = target ? 'UpdateParticipant' : 'RemoveParticipant'
    const body = { room: roomId, identity: userId }
    if (target) body.permission = { canSubscribe: true, canPublish: !target.admin_muted, canPublishData: false }
    const result = await fetch(`${url.replace(/^ws/, 'http').replace(/\/$/, '')}/twirp/livekit.RoomService/${method}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sign(key, secret, { video: { roomAdmin: true, room: roomId } })}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    // 404: العضو غير متصل بالصوت
    return result.ok || result.status === 404 ? reply(200, { ok: true }) : reply(502, { error: 'LiveKit rejected the request.' })
  }
  return reply(400, { error: 'Unknown action' })
}
