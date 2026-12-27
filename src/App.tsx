import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, Bell, CalendarDays, Check, ChevronDown, ChevronRight, CircleHelp, Compass, Eye, Gamepad2, Globe, Hash, Headphones, House, ImageOff, ImagePlus, Link, Lock, Menu, MessageCircle, Mic, MicOff, Pencil, Plus, Radio, Search, Send, Settings, Shield, ShoppingBag, ShoppingCart, Sparkles, TrendingUp, Trophy, UserRound, UserPlus, Users, X, Zap,
} from 'lucide-react'
import type { Session as AuthSession } from '@supabase/supabase-js'
import type { Room as VoiceRoom } from 'livekit-client'
import { imageFormats, previewImageStorage, type ImageAsset } from './prototypeMedia'
import { explain, imageUrl, rpc, supabase, uploadImage } from './lib/supabase'
import { connectVoice, syncVoice } from './lib/voice'

const nav = [
  ['Home', 'home', House], ['Discover', 'discover', Compass], ['Rooms', 'rooms', Hash],
  ['Games', 'games', Gamepad2], ['Store', 'store', ShoppingBag], ['Friends', 'friends', Users],
  ['Messages', 'messages', MessageCircle], ['Notifications', 'notifications', Bell],
] as const
const categories = ['Hangout', 'Gaming', 'Social'] as const
type Room = {
  id: string; title: string; genre: typeof categories[number]; description: string
  owner: string; ownerName: string; ownerAvatar?: ImageAsset; members: number; online: number; access: 'Public' | 'Private'; visibility: 'Listed' | 'Unlisted'; cover?: ImageAsset; joined: boolean
}
type RoomRow = { id: string; name: string; description: string; genre: Room['genre']; image_path: string; is_private: boolean; is_listed: boolean; members: number; online: number; owner_id: string; owner_name: string; owner_avatar: string | null; is_member: boolean }
type Profile = {
  id: string; username: string; name: string; firstName: string; lastName: string; country: string; phone: string; bio: string; status: string; joinedAt: number; edited: boolean
  avatar?: ImageAsset; cover?: ImageAsset; privacy: 'Public' | 'Friends only' | 'Private'
}
type Member = { user_id: string; first_name: string; username: string; avatar_path: string | null; is_admin: boolean; admin_muted: boolean; online: boolean }
type Friend = { user_id: string; first_name: string; username: string; avatar_path: string | null; state: 'friend' | 'sent' | 'received'; online: boolean; unread: number; since: string }
type Message = { id: number; user_id?: string; first_name?: string; avatar_path?: string | null; mine?: boolean; body: string }
type HistoryEntry = { title: string; date: number; path: string }
const asset = (path?: string | null): ImageAsset | undefined => path ? { key: path, url: imageUrl(path)!, name: 'Current image' } : undefined
const toRoom = (r: RoomRow): Room => ({ id: r.id, title: r.name, genre: r.genre, description: r.description, owner: r.owner_id, ownerName: r.owner_name, ownerAvatar: asset(r.owner_avatar), members: Number(r.members), online: Number(r.online), access: r.is_private ? 'Private' : 'Public', visibility: r.is_listed ? 'Listed' : 'Unlisted', cover: asset(r.image_path), joined: r.is_member })
const toProfile = (p: Record<string, any>): Profile => ({ id: p.id, username: p.username, name: p.first_name, firstName: p.first_name, lastName: p.last_name, country: p.country, phone: p.phone || '', bio: p.bio, status: p.status, privacy: p.privacy, joinedAt: Date.parse(p.created_at), edited: p.updated_at !== p.created_at, avatar: asset(p.avatar_path), cover: asset(p.cover_path) })
// صورة جديدة (data URL) تُرفع، والقديمة يبقى مسارها
const storedPath = async (userId: string, image?: ImageAsset) => {
  if (!image) return null
  if (!image.url.startsWith('data:')) return image.key
  const blob = await (await fetch(image.url)).blob()
  return uploadImage(userId, new File([blob], image.name, { type: blob.type }))
}

const games = [
  { id: 'protocol', title: 'Zero Protocol', genre: 'Action', mode: 'Multiplayer', image: 3, description: 'Squad up in a neon-lit future where every signal counts.' },
  { id: 'drift', title: 'Neon Drift', genre: 'Racing', mode: 'Multiplayer', image: 4, description: 'Own the midnight circuit in an arcade racer built for quick runs.' },
  { id: 'wild', title: 'Wildbound', genre: 'Adventure', mode: 'Solo', image: 5, description: 'Follow the trail into ancient woods and uncover their hidden magic.' },
]
const products = [
  { id: 'orbital', title: 'Orbital Banner', genre: 'Banners', price: 4.99, image: 0, description: 'Give your profile an atmospheric view of the outer rim.' },
  { id: 'neon', title: 'Neon Profile Kit', genre: 'Cosmetics', price: 7.99, image: 2, description: 'A bold neon banner and avatar accent for your profile.' },
  { id: 'founder', title: 'Protocol Bundle', genre: 'Bundles', price: 12.99, image: 3, description: 'A coordinated bundle of sci-fi profile cosmetics.' },
]
const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold transition-colors'
const primary = `${btn} bg-[#7343e5] text-white hover:bg-[#6534d5]`
const secondary = `${btn} border border-[#423a56] bg-[#171323] text-white hover:bg-[#282039]`
const iconBtn = 'relative inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-tile hover:text-white'
const field = 'min-h-11 w-full min-w-0 rounded-lg border border-line bg-panel px-3 text-white outline-none placeholder:text-muted focus:border-accent'
const box = 'rounded-[14px] border border-line bg-panel'
const badge = 'inline-flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold'
const href = (path: string) => `#/${path}`
const money = (n: number) => `$${n.toFixed(2)}`
const cover = (index: number) => `/gamez/cover-${index}.webp`
const go = (path: string) => { window.location.hash = href(path) }
// رابط تأكيد البريد يعود ببيانات الدخول في الـ hash
const readRoute = () => { const route = window.location.hash.replace(/^#\/?/, ''); return !route || /^(access_token|error)=/.test(route) ? 'home' : route }

function Art({ src, className = '' }: { src: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? <div className={`${className} grid place-items-center bg-gradient-to-br from-[#332050] to-[#131829] text-accent`}><ImageOff size={23} aria-label="Artwork unavailable" /></div>
    : <img src={src} alt="" className={`${className} object-cover`} onError={() => setFailed(true)} />
}
function Avatar({ name, presence, size = 'size-9', asset }: { name: string; presence?: string; size?: string; asset?: ImageAsset }) {
  const colors: Record<string, string> = { green: 'bg-emerald-400', violet: 'bg-violet-400', amber: 'bg-amber-400', gray: 'bg-slate-400' }
  return <span className={`relative inline-flex shrink-0 ${size}`} aria-label={name}>
    <span className="grid size-full place-items-center overflow-hidden rounded-full bg-[#33234e] text-xs font-bold text-accent">
      <span>{Array.from(name.trim())[0]?.toUpperCase()}</span>
      {asset && <img key={asset.url} src={asset.url} alt="" className="absolute inset-0 size-full rounded-full object-cover" onError={e => { e.currentTarget.hidden = true }} />}
    </span>
    {presence && <span aria-hidden="true" className={`absolute right-0 bottom-0 size-3 rounded-full border-2 border-panel ${colors[presence]}`} />}
  </span>
}
function Logo() {
  return <a href={href('home')} className="inline-flex min-h-11 items-center gap-2.5" aria-label="GameZ home">
    <span className="grid size-9 place-items-center rounded-[10px] bg-[#7546e8] shadow-[0_0_18px_#753ee84a]"><Gamepad2 size={22} strokeWidth={2.25} /></span>
    <span className="font-display text-[26px] leading-none font-bold tracking-[-1px]">Game<span className="text-accent">Z</span></span>
  </a>
}
function Section({ title, icon, to, link = 'View all', children }: { title: string; icon: ReactNode; to?: string; link?: string; children: ReactNode }) {
  return <section className="min-w-0">
    <div className="mb-2.5 flex min-h-11 items-center justify-between gap-2">
      <h2 className="flex items-center gap-2.5 font-display text-[22px] leading-tight font-bold tracking-[-.35px]"><span className="text-accent">{icon}</span>{title}</h2>
      {to && <a className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-accent hover:text-white" href={href(to)}>{link}<ArrowRight size={15} /></a>}
    </div>
    {children}
  </section>
}
function RoomArt({ room, className = '' }: { room: Pick<Room, 'cover'>; className?: string }) {
  const [broken, setBroken] = useState(false)
  return <div className={`relative isolate overflow-hidden bg-[#151122] ${className}`}>
    {room.cover && !broken && <img src={room.cover.url} alt="" className="absolute inset-0 size-full object-cover" onError={() => setBroken(true)} />}
    <div className="absolute inset-0 bg-gradient-to-t from-[#100c1d]/50 to-transparent" />
  </div>
}
function UploadImage({ label, scope, value, onChange, preview, onBusy }: { label: string; scope: string; value?: ImageAsset; onChange: (asset?: ImageAsset) => void; preview?: ReactNode; onBusy: (busy: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const serial = useRef(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => () => { serial.current++ }, [])
  const choose = async (file?: File) => {
    if (!file) return
    const request = ++serial.current
    setError(''); setBusy(true); onBusy(true)
    try {
      const asset = await previewImageStorage.prepare(scope, file)
      if (request === serial.current) onChange(asset)
    } catch (reason) {
      if (request === serial.current) setError(reason instanceof Error ? reason.message : 'Unable to preview this image.')
    } finally {
      if (request === serial.current) { setBusy(false); onBusy(false) }
    }
  }
  return <div className="space-y-2">
    <p className="font-semibold">{label}</p>
    {preview}
    <input ref={input} type="file" accept={imageFormats} className="hidden" aria-label={label} onChange={e => { void choose(e.target.files?.[0]); e.target.value = '' }} />
    <div className="flex flex-wrap items-center gap-2"><button type="button" className={secondary} onClick={() => input.current?.click()}><ImagePlus size={17} /> {value ? 'Replace image' : 'Choose image'}</button>
      {value && <button type="button" className={`${btn} text-muted hover:text-white`} onClick={() => { serial.current++; setBusy(false); onBusy(false); setError(''); onChange(undefined) }}>Remove</button>}</div>
    {busy ? <p role="status" className="text-blueglow">Preparing preview…</p> : value ? <p className="break-all text-muted">{value.name}</p> : <p className="text-muted">JPG, PNG, WebP or GIF · up to 8 MB.</p>}
    {error && <p role="alert" className="text-rose-300">{error}</p>}
  </div>
}
const dateLabel = (date: number) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
const activityDate = (date: number) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
const presenceFor = (status: string) => status === 'Online' ? 'green' : status === 'Away' ? 'amber' : 'gray'
function RoomCard({ room, userId, onJoin }: { room: Room; userId?: string; onJoin: () => void }) {
  return <article className={`${box} group relative flex min-w-0 flex-col overflow-hidden transition-colors hover:border-[#785bab]`}>
    <RoomArt key={room.cover?.url || room.id} room={room} className="h-[112px]" />
    <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-1">
      <span className={`${badge} bg-[#141220]/95 text-emerald-300`}><span className={`size-1.5 rounded-full ${room.online ? 'bg-emerald-400' : 'bg-slate-400'}`} /> {room.online} online</span>
      <span className={`${badge} bg-[#141220]/95 text-[#e7e3f2]`}>{room.access === 'Private' ? <Lock size={13} /> : room.visibility === 'Unlisted' ? <Link size={13} /> : <Globe size={13} />}{room.access === 'Private' ? 'Private' : room.visibility === 'Unlisted' ? 'Unlisted' : 'Public'}</span>
    </div>
    <div className="flex flex-1 flex-col px-3.5 pt-3 pb-3.5">
      <div className="flex flex-wrap items-start justify-between gap-1.5"><h3 className="min-w-0 font-display text-lg leading-tight font-bold break-words"><a className="after:absolute after:inset-0 hover:text-accent focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent" href={href(`rooms/${room.id}`)}>{room.title}</a></h3><span className={`${badge} bg-[#261d3a] text-accent`}>{room.genre}</span></div>
      <p className="mt-1.5 line-clamp-2 break-words leading-snug text-muted">{room.description}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-muted"><span className="flex min-w-0 items-center gap-1.5"><Avatar asset={room.ownerAvatar} name={room.ownerName} size="size-6" /><span className="truncate">{room.owner === userId ? `${room.ownerName} (you)` : room.ownerName}</span></span><span className="inline-flex shrink-0 items-center gap-1"><Users size={15} /> {room.members} {room.members === 1 ? 'member' : 'members'}</span></div>
      <div className="mt-auto pt-3"><button type="button" className={`${secondary} relative z-10 w-full justify-between text-accent`} onClick={onJoin}>{room.joined ? 'Open room' : 'Join room'} <ChevronRight size={16} /></button></div>
    </div>
  </article>
}
function CoverCard({ item, kind }: { item: typeof games[number] | typeof products[number]; kind: string }) {
  return <a href={href(`${kind}/${item.id}`)} className={`${box} group block overflow-hidden transition-colors hover:border-[#785bab]`}>
    <div className="relative h-[126px] overflow-hidden bg-tile sm:h-[142px]">
      <Art key={item.image} src={cover(item.image)} className="absolute inset-0 size-full object-[center_47%] transition-transform duration-300 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent" />
      <span className={`${badge} absolute top-3 left-3 bg-[#171523] text-[#eceaf8]`}>{'mode' in item ? item.mode : item.genre}</span>
    </div>
    <div className="flex items-center justify-between gap-2 p-3.5"><div><h3 className="font-display text-lg font-bold">{item.title}</h3><p className="text-muted">{'price' in item ? money(item.price) : item.genre}</p></div><ChevronRight size={18} className="shrink-0 text-accent" /></div>
  </a>
}
function Heading({ title, copy, action }: { title: string; copy: string; action?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="font-display text-3xl leading-tight font-bold tracking-tight sm:text-4xl">{title}</h1><p className="mt-2 max-w-xl text-muted">{copy}</p></div>{action}</div>
}
function Empty({ children }: { children: ReactNode }) {
  return <div className={`${box} px-4 py-9 text-center text-muted`}>{children}</div>
}
function FilterBar({ q, setQ, filter, setFilter, filters, label = 'Search this page' }: { q: string; setQ: (v: string) => void; filter: string; setFilter: (v: string) => void; filters: string[]; label?: string }) {
  return <div className="mb-5 flex flex-wrap gap-3"><label className="relative min-w-0 flex-1 basis-48"><span className="sr-only">{label}</span><Search size={17} className="absolute top-3.5 left-3 text-muted" /><input className={`${field} pl-9`} value={q} onChange={e => setQ(e.target.value)} placeholder={label} /></label>
    <div className="flex flex-wrap gap-2" aria-label="Category filters">{filters.map(f => <button key={f} aria-pressed={filter === f} className={`${btn} border ${filter === f ? 'border-[#7355ae] bg-[#291e43] text-[#dfd3ff]' : 'border-line bg-panel text-muted hover:text-white'}`} onClick={() => setFilter(f)}>{f}</button>)}</div></div>
}
function Unavailable() {
  return <Empty>This feature is not available in the current version.<span className="block" dir="rtl" lang="ar">هذه الخاصية غير متاحة في الإصدار الحالي.</span></Empty>
}

const backLink = 'mb-3 inline-flex min-h-11 items-center gap-2 font-semibold text-accent hover:text-white'
const labelStyle = 'block space-y-1.5 font-semibold'
const miniLabel = 'text-xs font-bold tracking-[.13em] text-accent uppercase'
const profileTabs = [
  ['Overview', 'overview', UserRound], ['My Games', 'games', Gamepad2], ['My Rooms', 'rooms', Hash],
  ['Friends', 'friends', Users], ['Achievements', 'achievements', Trophy], ['Activity History', 'activity', Activity],
  ['Account Settings', 'account', Settings],
] as const
function CreateRoomView({ profile, onCreate }: { profile: Profile; onCreate: (room: Room, password: string) => Promise<void> }) {
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [genre, setGenre] = useState<Room['genre']>('Hangout')
  const [access, setAccess] = useState<Room['access']>('Public')
  const [visibility, setVisibility] = useState<Room['visibility']>('Listed')
  const [asset, setAsset] = useState<ImageAsset>()
  const [busy, setBusy] = useState(false)
  const room: Room = { id: 'preview', title: title.trim() || 'Your room name', description: description.trim() || 'A short description of what people can expect in your room.', genre, owner: profile.id, ownerName: profile.name, ownerAvatar: profile.avatar, members: 1, online: 1, access, visibility: access === 'Private' ? 'Listed' : visibility, cover: asset, joined: true }
  const ready = !busy && !saving && !!asset && !!title.trim() && !!description.trim() && (access === 'Public' || password.length >= 4)
  return <div className="mx-auto max-w-6xl">
    <a href={href('rooms')} className={backLink}><ArrowLeft size={17} /> Universal Rooms</a>
    <p className={`${miniLabel} mb-2`}>Room studio</p>
    <Heading title="Create a new room" copy="Give your community a place to hang out, chat, and play. Games start inside your room and never replace it." />
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
      <form className={`${box} divide-y divide-line`} onSubmit={e => { e.preventDefault(); if (!ready) return; setSaving(true); setError(''); onCreate(room, password).catch(reason => { setError(reason.message); setSaving(false) }) }}>
        <section className="space-y-4 p-4 sm:p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold"><Hash size={19} className="text-accent" /> Room details</h2>
          <label className={labelStyle}>Room name<input className={field} placeholder="e.g. The Midnight Arcade" value={title} onChange={e => setTitle(e.target.value)} required maxLength={40} /></label>
          <label className={labelStyle}>Room description<textarea className={`${field} min-h-24 resize-y py-2.5`} placeholder="Tell people what your room is about" value={description} onChange={e => setDescription(e.target.value)} required maxLength={180} /></label>
          <label className={labelStyle}>Room category<select className={field} value={genre} onChange={e => setGenre(e.target.value as Room['genre'])}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
        </section>
        <section className="space-y-3 p-4 sm:p-6">
          <UploadImage label="Room cover image" scope="room-cover" value={asset} onChange={setAsset} onBusy={setBusy} preview={<RoomArt key={asset?.url || 'empty'} room={room} className="h-36 rounded-xl border border-line" />} />
          <p className="text-muted">Your cover appears on this room’s card and inside the room. A room image is required.</p>
        </section>
        <section className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <h2 className="col-span-full flex items-center gap-2 font-display text-xl font-bold"><Shield size={19} className="text-blueglow" /> Access and visibility</h2>
          <label className={labelStyle}>Room access<select className={field} value={access} onChange={e => setAccess(e.target.value as Room['access'])}><option>Public</option><option>Private</option></select><span className="block font-normal text-muted">{access === 'Public' ? 'Anyone with access to the room page can join.' : 'Members need the room password to join.'}</span></label>
          {access === 'Private' && <label className={`${labelStyle} sm:order-last`}>Room password<input type="password" className={field} value={password} onChange={e => setPassword(e.target.value)} required minLength={4} maxLength={60} autoComplete="new-password" /></label>}
          <label className={labelStyle}>Room visibility<select className={field} value={room.visibility} disabled={access === 'Private'} onChange={e => setVisibility(e.target.value as Room['visibility'])}><option>Listed</option><option>Unlisted</option></select><span className="block font-normal text-muted">{room.visibility === 'Listed' ? 'Shown in room discovery and dashboard listings.' : 'Hidden from discovery. Find it in My Rooms.'}</span></label>
        </section>
        {error && <p role="alert" className="p-4 text-rose-300 sm:px-6">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6"><a className={secondary} href={href('rooms')}>Cancel</a><button className={`${primary} disabled:cursor-not-allowed disabled:bg-tile disabled:text-muted`} disabled={!ready}><Plus size={17} /> Create room</button></div>
      </form>
      <aside className="space-y-3 xl:sticky xl:top-24">
        <div className="flex items-center gap-2 font-semibold text-accent"><Eye size={17} /> Live card preview</div>
        <div inert><RoomCard room={room} userId={profile.id} onJoin={() => {}} /></div>
        <div className={`${box} p-4`}><h2 className="flex items-center gap-2 font-semibold"><ImagePlus size={17} className="text-blueglow" /> Room image</h2><p className="mt-2 text-muted">Your image is uploaded when you create the room.</p></div>
      </aside>
    </div>
  </div>
}
function EditProfileView({ profile, focus, isNew, onSave }: { profile: Profile; focus?: string; isNew: boolean; onSave: (profile: Profile) => Promise<void> }) {
  const [draft, setDraft] = useState(profile)
  const [pending, setPending] = useState({ avatar: false, cover: false })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!focus) return
    const target = document.getElementById(`edit-${focus}`)
    target?.scrollIntoView({ block: 'center' })
    target?.querySelector('button')?.focus({ preventScroll: true })
  }, [focus])
  return <div className="mx-auto max-w-5xl">
    <a href={href('profile')} className={backLink}><ArrowLeft size={17} /> My Profile</a>
    <Heading title={isNew ? 'Complete your profile' : 'Edit profile'} copy={isNew ? 'Please fill in your details before creating or joining a room.' : 'Make your GameZ profile yours.'} />
    <form className="space-y-4" onSubmit={e => {
      e.preventDefault()
      const next = { ...draft, firstName: draft.firstName.trim(), lastName: draft.lastName.trim(), username: draft.username.trim().toLowerCase(), country: draft.country.trim().toUpperCase(), phone: draft.phone.trim(), bio: draft.bio.trim() }
      if (!next.firstName || !next.lastName || !/^[a-z0-9_]{3,20}$/.test(next.username) || !/^[A-Z]{2}$/.test(next.country)) { setError('Enter your first and last name, a username with 3–20 letters, numbers, or underscores, and a two-letter country code.'); return }
      setSaving(true); setError('')
      onSave(next).catch(reason => { setError(reason.message); setSaving(false) })
    }}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={`${box} space-y-5 p-4 sm:p-6`}>
          <h2 className="font-display text-xl font-bold">Profile images</h2>
          <div id="edit-avatar"><UploadImage label="Profile picture" scope={`profiles/${profile.id}/avatar`} value={draft.avatar} onChange={avatar => setDraft(p => ({ ...p, avatar }))} preview={<Avatar name={draft.firstName} asset={draft.avatar} size="size-20" />} onBusy={avatar => setPending(p => ({ ...p, avatar }))} /></div>
          <div id="edit-cover" className="border-t border-line pt-4"><UploadImage label="Cover image" scope={`profiles/${profile.id}/cover`} value={draft.cover} onChange={cover => setDraft(p => ({ ...p, cover }))} preview={<ProfileCover asset={draft.cover} className="h-32 rounded-lg" />} onBusy={cover => setPending(p => ({ ...p, cover }))} /></div>
        </section>
        <section className={`${box} space-y-4 p-4 sm:p-6`}>
          <h2 className="font-display text-xl font-bold">Player identity</h2>
          <label className={labelStyle}>First name<input className={field} required maxLength={40} value={draft.firstName} onChange={e => setDraft(p => ({ ...p, firstName: e.target.value }))} /></label>
          <label className={labelStyle}>Last name<input className={field} required maxLength={40} value={draft.lastName} onChange={e => setDraft(p => ({ ...p, lastName: e.target.value }))} /></label>
          <label className={labelStyle}>Country code<input className={field} required minLength={2} maxLength={2} placeholder="SO" value={draft.country} onChange={e => setDraft(p => ({ ...p, country: e.target.value }))} /></label>
          <label className={labelStyle}>Phone (optional)<input type="tel" className={field} maxLength={20} value={draft.phone} onChange={e => setDraft(p => ({ ...p, phone: e.target.value }))} /></label>
          <label className={labelStyle}>Username<input className={field} required minLength={3} maxLength={20} value={draft.username} onChange={e => setDraft(p => ({ ...p, username: e.target.value }))} /><span className="block font-normal text-muted">Use letters, numbers, and underscores.</span></label>
          <label className={labelStyle}>Bio / About me<textarea className={`${field} min-h-24 resize-y py-2.5`} maxLength={280} value={draft.bio} onChange={e => setDraft(p => ({ ...p, bio: e.target.value }))} /></label>
          <label className={labelStyle}>Online status<select className={field} value={draft.status} onChange={e => setDraft(p => ({ ...p, status: e.target.value }))}><option>Online</option><option>Away</option><option>Offline</option></select></label>
        </section>
      </div>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><a className={secondary} href={href('profile')}>Cancel</a><button className={`${primary} disabled:bg-tile disabled:text-muted`} disabled={saving || pending.avatar || pending.cover}><Check size={17} /> Save profile</button></div>
    </form>
  </div>
}
function ProfileCover({ asset, className }: { asset?: ImageAsset; className: string }) {
  return <div className={`relative isolate overflow-hidden bg-[#211735] ${className}`}>
    {asset && <Art key={asset.url} src={asset.url} className="absolute inset-0 size-full object-[center_48%]" />}
    <div className="absolute inset-0 bg-gradient-to-r from-[#161022]/50 to-transparent" />
  </div>
}

function AuthForm({ mode }: { mode: 'signin' | 'signup' }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const email = String(data.get('email')).trim().toLowerCase(), password = String(data.get('password'))
    if (!email.endsWith('@gmail.com')) { setMessage('Please use a @gmail.com address.'); return }
    setBusy(true); setMessage('')
    const { data: result, error } = mode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setMessage(error.message)
    else if (result.session) go('home')
    else setMessage('Check your Gmail inbox and open the confirmation link, then sign in.')
  }
  return <form className={`${box} w-full max-w-md space-y-4 p-6 sm:p-8`} onSubmit={e => void submit(e)}>
    <h1 className="font-display text-3xl font-bold">{mode === 'signup' ? 'Create your account' : 'Sign in to GameZ'}</h1><p className="text-muted">Use your Gmail address.</p>
    <label className="block space-y-1">Email<input name="email" type="email" className={field} required placeholder="name@gmail.com" autoComplete="email" /></label>
    <label className="block space-y-1">Password<input name="password" type="password" className={field} required minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /></label>
    {message && <p role="alert" className="text-blueglow">{message}</p>}
    <button className={`${primary} w-full`} disabled={busy}>Continue to GameZ <ArrowRight size={16} /></button><a className="inline-flex min-h-11 items-center text-accent" href={href(mode === 'signup' ? 'signin' : 'signup')}>{mode === 'signup' ? 'Already have an account? Sign in' : 'New to GameZ? Sign up'}</a>
  </form>
}

export default function App() {
  const [route, setRoute] = useState(readRoute)
  const [mobile, setMobile] = useState(false)
  const [account, setAccount] = useState(false)
  const [auth, setAuth] = useState<AuthSession | null>()
  const [me, setMe] = useState<Profile | null>()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('All')
  const [global, setGlobal] = useState('')
  const [rooms, setRooms] = useState<Room[]>([])
  const [linked, setLinked] = useState<Room>()
  const [loaded, setLoaded] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [friends, setFriends] = useState<Friend[]>([])
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [draft, setDraft] = useState('')
  const [voiceRoom, setVoiceRoom] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [muted, setMuted] = useState(false)
  const [alerts, setAlerts] = useState(() => { try { return localStorage.getItem('gz-alerts') !== '0' } catch { return true } })
  const [modal, setModal] = useState<'activity' | null>(null)
  const [toast, setToast] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const voice = useRef<VoiceRoom | null>(null)
  const [page, id, sub] = route.split('/')
  const userId = auth?.user.id
  const profile: Profile = me || { id: userId || '', username: '', name: 'Guest', firstName: '', lastName: '', country: '', phone: '', bio: '', status: 'Offline', privacy: 'Public', joinedAt: Date.now(), edited: false }
  const { name, status } = profile
  const room = rooms.find(x => x.id === id) || (linked?.id === id ? linked : undefined)
  const game = games.find(x => x.id === id)
  const product = products.find(x => x.id === id)
  const person = friends.find(x => x.user_id === id)
  const accepted = friends.filter(f => f.state === 'friend')
  const requests = friends.filter(f => f.state === 'received')
  const unread = requests.length > 0 || friends.some(f => Number(f.unread) > 0)
  const listedRooms = rooms.filter(r => r.visibility === 'Listed')
  const myRooms = rooms.filter(r => r.joined)
  const [params, setParams] = useState({ query: '' })

  const notify = (message: string) => setToast(message)
  const run = async (task: () => Promise<unknown>) => { try { await task() } catch (reason) { notify(reason instanceof Error ? reason.message : 'Something went wrong.') } }
  const loadProfile = async () => {
    if (!userId) { setMe(null); return }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error) throw new Error(explain(error))
    setMe(data ? toProfile(data) : null)
  }
  const loadRooms = async () => { setRooms((await rpc<RoomRow[]>('visible_rooms')).map(toRoom)); setLoaded(true) }
  const loadFriends = async () => setFriends(me ? await rpc<Friend[]>('list_friends') : [])
  const loadHistory = async () => setHistory(me ? (await rpc<{ title: string; room_id: string | null; created_at: string }[]>('my_activity')).map(a => ({ title: a.title, date: Date.parse(a.created_at), path: a.room_id ? `rooms/${a.room_id}` : 'profile' })) : [])
  const current = useRef(route)
  current.current = route
  const refreshRoom = async (roomId: string) => {
    const [m, t, one] = await Promise.all([rpc<Member[]>('room_members_list', { p_room: roomId }), rpc<Message[]>('room_messages_list', { p_room: roomId }), rpc<RoomRow[]>('visible_rooms', { p_room: roomId })])
    if (current.current !== `rooms/${roomId}`) return
    setMembers(m); setMessages(t); setLinked(one[0] ? toRoom(one[0]) : undefined)
  }

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setAuth(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setAuth(next))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => { if (auth !== undefined) { setMe(undefined); void run(loadProfile) } }, [userId, auth === undefined])
  // حساب جديد: يكمل بياناته أولاً
  useEffect(() => { if (userId && me === null && route === 'home') go('profile/edit') }, [userId, me, route])
  useEffect(() => { if (userId && (page === 'signin' || page === 'signup')) go('home') }, [userId, page])
  useEffect(() => {
    const load = () => void run(async () => { await Promise.all([loadRooms(), loadFriends()]); if (me) await rpc('touch_presence') })
    load()
    const timer = window.setInterval(load, 10000)
    return () => window.clearInterval(timer)
  }, [me?.id])
  useEffect(() => { void run(loadHistory) }, [me?.id, route])
  useEffect(() => {
    setMembers([]); setMessages([])
    const contact = page === 'messages' ? friends.find(f => f.state === 'friend' && f.user_id === id)?.user_id || accepted[0]?.user_id : undefined
    const load = page === 'rooms' && id && id !== 'new' && id !== 'mine' ? () => me ? refreshRoom(id) : rpc<RoomRow[]>('visible_rooms', { p_room: id }).then(one => setLinked(one[0] ? toRoom(one[0]) : undefined))
      : contact && me ? async () => { const list = await rpc<Message[]>('dm_list', { p_user: contact }); if (current.current.startsWith('messages')) setMessages(list) }
      : undefined
    if (!load) return
    void run(load)
    const timer = window.setInterval(() => void run(load), 3000)
    return () => window.clearInterval(timer)
  }, [route, me?.id, page === 'messages' ? accepted[0]?.user_id : ''])

  useEffect(() => {
    const update = () => { setRoute(readRoute()); setMobile(false); setAccount(false); setModal(null); setQ(''); setFilter('All'); setDraft(''); setGlobal(''); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => { if (toast) { const timer = window.setTimeout(() => setToast(''), 3200); return () => window.clearTimeout(timer) } }, [toast])
  useEffect(() => { if (modal && !dialog.current?.open) dialog.current?.showModal(); else if (!modal && dialog.current?.open) dialog.current.close() }, [modal])

  const leaveVoice = () => { const old = voice.current; voice.current = null; setVoiceRoom(''); setMuted(false); void old?.disconnect() }
  // طرد أو مغادرة: يُقطع الصوت
  const inMyRoom = rooms.find(r => r.id === voiceRoom)?.joined
  useEffect(() => { if (voiceRoom && loaded && !inMyRoom) leaveVoice() }, [voiceRoom, inMyRoom])
  const adminMuted = !!members.find(m => m.user_id === userId)?.admin_muted
  useEffect(() => { if (adminMuted && voiceRoom === id) { setMuted(true); void voice.current?.localParticipant.setMicrophoneEnabled(false) } }, [adminMuted, voiceRoom])
  const joinVoice = (roomId: string) => run(async () => {
    leaveVoice(); setConnecting(true)
    try {
      const next = await connectVoice(roomId, adminMuted, () => { if (voice.current === next) { voice.current = null; setVoiceRoom('') } })
      voice.current = next; setVoiceRoom(roomId); setMuted(adminMuted)
    } finally { setConnecting(false) }
  })
  const toggleMic = () => run(async () => { await voice.current?.localParticipant.setMicrophoneEnabled(muted); setMuted(!muted) })

  const signOut = async () => { leaveVoice(); await supabase.auth.signOut(); setMembers([]); setMessages([]); setLinked(undefined); go('landing') }
  const matching = (item: { title: string; genre: string; description: string; mode?: string }, search = q) =>
    `${item.title} ${item.genre} ${item.description} ${item.mode || ''}`.toLowerCase().includes(search.trim().toLowerCase()) &&
    (filter === 'All' || filter === item.genre || filter === item.mode)
  const requireProfile = () => { if (me) return true; go(userId ? 'profile/edit' : 'signin'); return false }
  const joinRoom = (next: Room) => {
    if (!requireProfile()) return
    if (next.joined) { go(`rooms/${next.id}`); return }
    const password = next.access === 'Private' ? window.prompt('Enter the room password') : null
    if (next.access === 'Private' && password === null) return
    void run(async () => {
      const result = await rpc<string>('join_room', { p_room: next.id, p_password: password })
      const problems: Record<string, string> = { gone: 'This room no longer exists.', banned: 'You can no longer join this room.', rate: 'Too many attempts. Please try again later.', bad_password: 'The password is incorrect.' }
      if (result !== 'ok') { notify(problems[result]); return }
      await loadRooms(); notify(`You joined ${next.title}.`); go(`rooms/${next.id}`)
      if (current.current === `rooms/${next.id}`) await refreshRoom(next.id)
    })
  }
  const createRoom = async (next: Room, password: string) => {
    const path = await storedPath(userId!, next.cover)
    const created = await rpc<string>('create_room', { p_name: next.title, p_description: next.description, p_genre: next.genre, p_image: path, p_private: next.access === 'Private', p_listed: next.visibility === 'Listed', p_password: password || null })
    await loadRooms(); notify('Your room is ready.'); go(`rooms/${created}`)
  }
  const saveProfile = async (next: Profile) => {
    const fields = { first_name: next.firstName, last_name: next.lastName, username: next.username, country: next.country, phone: next.phone || null }
    if (!me) {
      const { error } = await supabase.from('profiles').insert({ id: userId!, ...fields })
      // محاولة سابقة أنشأت الملف ثم فشل رفع الصورة: نكمل بالتحديث
      if (error && !error.message.includes('profiles_pkey')) throw new Error(explain(error))
    }
    const avatar_path = await storedPath(userId!, next.avatar), cover_path = await storedPath(userId!, next.cover)
    const { error } = await supabase.from('profiles').update({ ...fields, bio: next.bio, status: next.status, avatar_path, cover_path }).eq('id', userId!)
    if (error) throw new Error(explain(error))
    await loadProfile(); go('profile'); notify('Profile saved.')
  }
  const moderate = (action: 'kick_member' | 'set_admin_mute' | 'transfer_admin', target: Member) => {
    if (action !== 'set_admin_mute' && !window.confirm(action === 'kick_member' ? `Remove ${target.first_name} from this room? They will not be able to return.` : `Make ${target.first_name} the room admin?`)) return
    void run(async () => {
      await rpc(action, { p_room: id, p_user: target.user_id, ...(action === 'set_admin_mute' ? { p_muted: !target.admin_muted } : {}) })
      await refreshRoom(id)
      await syncVoice(id, target.user_id)
    })
  }
  const leaveRoom = (target: Room) => {
    if (target.owner === userId && !window.confirm('You are the admin. If you leave, admin passes to the oldest member and you cannot rejoin. Leave?')) return
    void run(async () => { await rpc('leave_room', { p_room: target.id }); if (voiceRoom === target.id) leaveVoice(); setMembers([]); setMessages([]); await loadRooms(); notify('You left the room.'); go('rooms') })
  }
  const send = (e: FormEvent, key: string) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    setDraft('')
    void run(async () => {
      try {
        if (key.startsWith('dm-')) { const other = key.slice(3); await rpc('send_dm', { p_user: other, p_body: text }); setMessages(await rpc<Message[]>('dm_list', { p_user: other })) }
        else { await rpc('send_room_message', { p_room: key, p_body: text }); await refreshRoom(key) }
      } catch (reason) { setDraft(text); throw reason }
    })
  }
  const chatPanel = (key: string, lines: { key: number; author: string; text: string; avatar?: ImageAsset }[], canSend = true) => <div className={`${box} flex min-h-[330px] min-w-0 flex-col overflow-hidden`}>
    <div className="flex-1 space-y-4 p-4 sm:p-5" role="log" aria-label="Chat messages">
      {lines.length === 0 && <p className="text-muted">No messages yet. Say hello!</p>}
      {lines.map(m => <div key={m.key} className="flex min-w-0 items-start gap-3"><Avatar name={m.author} asset={m.avatar} /><div className="min-w-0"><p className="font-semibold">{m.author}</p><p className="mt-0.5 whitespace-pre-wrap break-words text-muted">{m.text}</p></div></div>)}
    </div>
    <form onSubmit={e => send(e, key)} className="flex min-w-0 gap-2 border-t border-line p-3"><input aria-label="Message" className={field} disabled={!canSend} value={draft} maxLength={500} onChange={e => setDraft(e.target.value)} placeholder={canSend ? 'Write a message…' : 'Join the room to chat'} /><button className={primary} aria-label="Send message" disabled={!canSend || !draft.trim()}><Send size={17} /></button></form>
  </div>
  const roomGrid = (items: Room[], empty = 'No rooms match your search.') => items.length ? <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">{items.map(r => <RoomCard key={r.id} room={r} userId={userId} onJoin={() => joinRoom(r)} />)}</div> : <Empty>{empty}</Empty>
  const gameGrid = (items: typeof games) => items.length ? <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">{items.map(g => <CoverCard key={g.id} item={g} kind="games" />)}</div> : <Empty>No games match your search.</Empty>
  const friendAction = (task: () => Promise<unknown>) => void run(async () => { await task(); await loadFriends() })
  const friendList = (items: Friend[]) => items.length ? <div className={`${box} divide-y divide-line`}>{items.map(p => <div key={p.user_id} className="flex flex-wrap items-center justify-between gap-2 p-3"><a href={href(`friends/${p.user_id}`)} className="flex min-h-11 items-center gap-3 hover:text-accent"><Avatar name={p.first_name} asset={asset(p.avatar_path)} presence={p.online ? 'green' : 'gray'} /><span><strong className="block">{p.first_name}</strong><span className="text-muted">@{p.username}{p.state === 'sent' ? ' · Request sent' : ''}</span></span></a>
    <span className="flex gap-2">{p.state === 'received' && <button className={primary} onClick={() => friendAction(() => rpc('add_friend', { p_username: p.username }))}><Check size={17} /> Accept</button>}{p.state === 'friend' ? <a href={href(`messages/${p.user_id}`)} aria-label={`Message ${p.first_name}`} className={iconBtn}><MessageCircle size={19} /></a> : <button className={iconBtn} aria-label={`Remove request ${p.first_name}`} onClick={() => friendAction(() => rpc('remove_friend', { p_user: p.user_id }))}><X size={18} /></button>}</span></div>)}</div> : <Empty>No friends yet.</Empty>


  if (['landing', 'signin', 'signup'].includes(page)) return <div className="relative isolate flex min-h-screen flex-col overflow-hidden">
    <Art src="/gamez/hero.webp" className="absolute inset-0 -z-20 size-full object-[65%_center]" /><div className="absolute inset-0 -z-10 bg-gradient-to-r from-base via-base/90 to-base/25" />
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5"><Logo /><a href={href('home')} className={secondary}>Open dashboard <ArrowRight size={16} /></a></header>
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-16">
      {page === 'landing' ? <div className="max-w-xl"><span className={`${badge} bg-[#2d2050] text-accent`}><Sparkles size={15} /> THE SOCIAL GAMING HUB</span><h1 className="mt-5 font-display text-5xl leading-none font-bold sm:text-7xl">Gaming is better <span className="text-accent">together.</span></h1><p className="my-6 max-w-md text-lg text-muted">Find your people, discover your next favorite game, and make any room your own.</p><div className="flex flex-wrap gap-3"><a href={href('signup')} className={primary}>Get started <ArrowRight size={17} /></a><a href={href('signin')} className={secondary}>Sign in</a></div></div>
      : <AuthForm key={page} mode={page === 'signup' ? 'signup' : 'signin'} />}
    </main>
  </div>

  let content: ReactNode
  if (page === 'home') content = <div className="space-y-6">
    <div><div className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[.16em] text-accent uppercase"><span className="h-px w-4 bg-accent" /> Your gaming hub</div><h1 className="font-display text-[34px] leading-[1.08] font-bold tracking-[-1.15px] sm:text-[39px]">{me ? `Welcome back, ${name}.` : 'Welcome to GameZ.'}</h1><p className="mt-2 text-muted">Here’s what’s happening in your GameZ universe.</p></div>
    <section className="relative isolate flex min-h-[274px] flex-col justify-center overflow-hidden rounded-[17px] border border-[#413056] bg-[#130d23] p-6 sm:p-8">
      <Art src="/gamez/hero.webp" className="absolute inset-0 -z-20 size-full object-[center_54%]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#100b1f] via-[#100b1f]/80 to-transparent sm:via-[#100b1f]/25" />
      <div className={`${badge} mb-4 border border-[#7053a3] bg-[#221637] tracking-[.1em] text-[#d6c5ff]`}><Zap size={13} fill="currentColor" /> THE GAMEZ EXPERIENCE</div>
      <h2 className="font-display text-[39px] leading-[.99] font-bold tracking-[-1.7px] sm:text-[52px]">Good games.<br /><span className="text-[#c5afff]">Better together.</span></h2>
      <p className="mt-3.5 max-w-[330px] text-[14px] leading-relaxed text-[#c5bfd3]">Drop into a room, find your squad, and make tonight a GameZ night.</p>
      <div className="mt-5 flex flex-wrap gap-2.5"><a href={href('rooms')} className={primary}><Radio size={17} /> Explore rooms</a><a href={href('games')} className={secondary}><Gamepad2 size={17} /> Browse games</a></div>
      <span className="absolute right-4 bottom-4 hidden items-center gap-1.5 rounded-full border border-[#68518a] bg-[#1b112a] px-2.5 py-1 text-xs font-semibold text-[#e1d2ff] sm:flex"><span className="size-1.5 rounded-full bg-emerald-400" /> {listedRooms.length} listed rooms</span>
    </section>
    <Section title="Live rooms" icon={<Radio size={21} />} to="rooms" link="All rooms">{roomGrid(listedRooms.slice(0, 3), 'No rooms yet.')}</Section>
    <Section title="Trending games" icon={<TrendingUp size={22} />} to="games" link="All games">{gameGrid(games)}</Section>
  </div>
  else if (page === 'rooms' && id === 'new') content = me ? <CreateRoomView profile={me} onCreate={createRoom} /> : <Empty>{userId ? <a className="text-accent underline" href={href('profile/edit')}>Complete your profile</a> : <a className="text-accent underline" href={href('signin')}>Sign in</a>} to create a room.</Empty>
  else if (page === 'rooms' && room) {
    const isJoined = room.joined, inVoice = voiceRoom === room.id
    const mine = room.owner === userId
    content = <><a href={href('rooms')} className={backLink}><ArrowLeft size={17} /> Universal Rooms</a>
      <section className={`${box} mb-5 overflow-hidden`}>
        <div className="relative"><RoomArt key={room.cover?.url || room.id} room={room} className="h-36 sm:h-52" /><div className="absolute top-3 left-3 flex flex-wrap gap-1.5 sm:top-5 sm:left-5"><span className={`${badge} bg-[#171220] text-accent`}><Hash size={14} /> {room.genre}</span><span className={`${badge} bg-[#171220] text-white`}>{room.access === 'Private' ? <Lock size={14} /> : <Globe size={14} />}{room.access}</span>{room.visibility === 'Unlisted' && <span className={`${badge} bg-[#171220] text-blueglow`}><Eye size={14} /> Unlisted</span>}</div></div>
        <div className="flex flex-wrap items-end justify-between gap-4 p-4 sm:p-6"><div className="min-w-0"><h1 className="font-display text-3xl font-bold break-words sm:text-4xl">{room.title}</h1><p className="mt-2 max-w-xl break-words text-muted">{room.description}</p><div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted"><span className="flex items-center gap-2"><Avatar name={room.ownerName} asset={room.ownerAvatar} size="size-7" /><span>Hosted by <strong className="text-white">{mine ? `${room.ownerName} (you)` : room.ownerName}</strong></span></span><span className="inline-flex items-center gap-1.5"><Users size={16} /> {room.members} {room.members === 1 ? 'member' : 'members'}</span><span className="inline-flex items-center gap-1.5 text-emerald-300"><span className="size-2 rounded-full bg-emerald-400" /> {room.online} online</span></div></div>
        <button className={isJoined ? secondary : primary} onClick={() => isJoined ? leaveRoom(room) : joinRoom(room)}>{isJoined ? 'Leave room' : 'Join room'}</button></div>
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <section className="min-w-0"><h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold"><MessageCircle size={19} className="text-accent" /> Room chat</h2>{chatPanel(room.id, isJoined ? messages.map(m => ({ key: m.id, author: m.first_name!, text: m.body, avatar: asset(m.avatar_path) })) : [], isJoined)}</section>
        <aside className="space-y-3">
          <div className={`${box} space-y-3 p-4`}><h2 className="flex items-center gap-2 font-semibold"><Users size={18} className="text-accent" /> Room members</h2>
            {!isJoined && <p className="text-muted">Join the room to see its members.</p>}
            {members.map(p => <div key={p.user_id}><div className="flex min-h-11 items-center gap-2.5"><Avatar name={p.first_name} asset={asset(p.avatar_path)} presence={p.online ? 'green' : 'gray'} /><span className="min-w-0 break-words">{p.first_name}<span className="block text-muted">{[p.is_admin && 'Room admin', p.user_id === userId && 'You', p.admin_muted && 'Muted'].filter(Boolean).join(' · ') || `@${p.username}`}</span></span></div>
              {mine && p.user_id !== userId && <div className="flex flex-wrap gap-1"><button className={iconBtn} title={p.admin_muted ? 'Unmute' : 'Mute'} aria-label={`${p.admin_muted ? 'Unmute' : 'Mute'} ${p.first_name}`} onClick={() => moderate('set_admin_mute', p)}>{p.admin_muted ? <MicOff size={16} /> : <Mic size={16} />}</button><button className={iconBtn} title="Make admin" aria-label={`Make ${p.first_name} admin`} onClick={() => moderate('transfer_admin', p)}><Shield size={16} /></button><button className={iconBtn} title="Remove" aria-label={`Remove ${p.first_name}`} onClick={() => moderate('kick_member', p)}><X size={16} /></button></div>}</div>)}
          </div>
          <div className={`${box} space-y-3 p-4`}><h2 className="flex items-center gap-2 font-semibold"><Headphones size={18} className="text-blueglow" /> Voice lounge</h2><p className="text-muted">{inVoice ? adminMuted ? 'Connected · muted by the admin' : 'Connected' : connecting ? 'Connecting…' : 'Optional voice chat'}</p><button disabled={!isJoined || connecting} className={`${secondary} w-full disabled:text-muted`} onClick={() => inVoice ? leaveVoice() : void joinVoice(room.id)}>{inVoice ? 'Disconnect' : 'Join voice'}</button>{inVoice && <button className={`${secondary} w-full disabled:text-muted`} disabled={adminMuted} aria-pressed={muted} onClick={() => void toggleMic()}>{muted ? <MicOff size={16} /> : <Mic size={16} />} {muted ? 'Unmute' : 'Mute'}</button>}</div>
          <div className={`${box} space-y-3 p-4`}><h2 className="flex items-center gap-2 font-semibold"><Gamepad2 size={18} className="text-accent" /> Room activities</h2><p className="text-muted">Start something together. Your room stays open.</p><button className={`${primary} w-full disabled:bg-tile disabled:text-muted`} disabled={!isJoined} onClick={() => setModal('activity')}>Pick an activity</button></div>
        </aside>
      </div></>
  } else if (page === 'rooms' && (!id || id === 'mine')) {
    const ownedView = id === 'mine'
    content = <><section className="mb-5 overflow-hidden rounded-2xl border border-[#453259] bg-gradient-to-r from-[#24183b] to-[#131522] px-4 pt-5 pb-1 sm:px-7 sm:pt-7"><p className={`${miniLabel} mb-2 flex items-center gap-2`}><Radio size={16} /> GameZ communities</p><Heading title="Universal Rooms" copy="Find a space to talk, hang out, or start something together." action={<a className={primary} href={href('rooms/new')}><Plus size={17} /> Create room</a>} /></section>
      <nav aria-label="Room library" className="mb-4 flex flex-wrap gap-2">{[['rooms', 'Discover rooms'], ['rooms/mine', 'My rooms']].map(([path, label]) => <a key={path} href={href(path)} aria-current={route === path ? 'page' : undefined} className={route === path ? primary : secondary}>{label}</a>)}</nav>
      <FilterBar q={q} setQ={setQ} filter={filter} setFilter={setFilter} filters={['All', ...categories]} label="Search rooms" />
      {ownedView && !myRooms.length && !q && filter === 'All' ? <Empty>No rooms yet. <a href={href('rooms/new')} className="font-semibold text-accent underline">Create a room</a> or join one from Discover rooms.</Empty> : roomGrid((ownedView ? myRooms : listedRooms).filter(r => matching(r)))}</>
  } else if (page === 'rooms') content = <Empty>{loaded ? 'This room is no longer available. ' : 'Loading… '}<a className="text-accent underline" href={href('rooms')}>Browse rooms</a></Empty>
  else if ((page === 'games' && game) || (page === 'store' && product)) {
    const item = (page === 'games' ? game : product)!
    content = <><a href={href(page)} className="mb-4 inline-flex min-h-11 items-center gap-2 text-accent"><ArrowLeft size={17} /> Back to {page}</a><article className={`${box} overflow-hidden`}><Art key={item.image} src={cover(item.image)} className="h-58 w-full object-[center_43%] sm:h-76" /><div className="p-5 sm:p-7"><span className={`${badge} mb-3 bg-[#2b2042] text-accent`}>{item.genre}{'mode' in item ? ` · ${item.mode}` : ''}</span><Heading title={item.title} copy={item.description} /><Unavailable /></div></article></>
  } else if (page === 'games') content = <><Heading title="Games Library" copy="Discover a new favorite. Play solo or bring your squad." /><FilterBar q={q} setQ={setQ} filter={filter} setFilter={setFilter} filters={['All', 'Action', 'Racing', 'Adventure', 'Multiplayer', 'Solo']} label="Search games" />{gameGrid(games.filter(g => matching(g)))}</>
  else if (page === 'store') {
    const items = products.filter(p => matching(p))
    content = <><Heading title="GameZ Store" copy="Make your corner of GameZ your own." /><FilterBar q={q} setQ={setQ} filter={filter} setFilter={setFilter} filters={['All', 'Banners', 'Cosmetics', 'Bundles']} label="Search products" />{items.length ? <div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">{items.map(p => <CoverCard key={p.id} item={p} kind="store" />)}</div> : <Empty>No products match your search.</Empty>}</>
  } else if (page === 'cart' || page === 'checkout') content = <><Heading title="Shopping cart" copy="GameZ Store purchases." action={<a href={href('store')} className={secondary}>Browse store</a>} /><Unavailable /></>
  else if (page === 'friends' && person) content = <><a href={href('friends')} className="mb-3 inline-flex min-h-11 items-center gap-2 text-accent"><ArrowLeft size={17} /> Friends</a><div className={`${box} p-6`}><Avatar name={person.first_name} asset={asset(person.avatar_path)} size="size-18" /><h1 className="mt-3 font-display text-3xl font-bold">{person.first_name}</h1><p className="mt-2 text-muted">@{person.username} · {person.online ? 'Online' : 'Offline'}</p><div className="mt-5 flex flex-wrap gap-2">{person.state === 'friend' && <a href={href(`messages/${person.user_id}`)} className={primary}><MessageCircle size={17} /> Message</a>}<button className={secondary} onClick={() => friendAction(async () => { await rpc('remove_friend', { p_user: person.user_id }); go('friends') })}>Remove</button></div></div></>
  else if (page === 'friends') content = <><Heading title="Friends" copy="See who’s around, start a conversation, or send a friend request." />{me ? <><form className={`${box} mb-5 flex flex-wrap gap-2 p-4`} onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const handle = String(new FormData(form).get('handle')).trim(); if (!handle) return; friendAction(async () => { const result = await rpc<string>('add_friend', { p_username: handle }); notify(({ not_found: 'No player has that username.', self: 'That is your own username.', friends: 'You are already friends.', accepted: 'You are now friends.', sent: 'Friend request sent.' } as Record<string, string>)[result]); form.reset() }) }}><input className={`${field} flex-1 basis-40`} name="handle" aria-label="Friend username" placeholder="Enter a username" required /><button className={primary}><UserPlus size={17} /> Invite friend</button></form>{friendList(friends)}</> : <Empty><a className="text-accent underline" href={href('signin')}>Sign in</a> to add friends.</Empty>}</>
  else if (page === 'messages') {
    const contact = accepted.find(f => f.user_id === id) || accepted[0]
    content = <><Heading title="Messages" copy="Private conversations with your friends." />{contact ? <div className="grid gap-4 lg:grid-cols-[175px_minmax(0,1fr)]"><div className={`${box} flex flex-wrap content-start gap-1 p-2 lg:flex-col`}>{accepted.map(p => <a key={p.user_id} href={href(`messages/${p.user_id}`)} aria-current={contact.user_id === p.user_id ? 'page' : undefined} className={`flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold ${contact.user_id === p.user_id ? 'bg-[#2b2042] text-accent' : 'hover:bg-tile'}`}><Avatar name={p.first_name} asset={asset(p.avatar_path)} size="size-7" />{p.first_name}</a>)}</div>{chatPanel(`dm-${contact.user_id}`, messages.map(m => ({ key: m.id, author: m.mine ? name : contact.first_name, text: m.body, avatar: m.mine ? profile.avatar : asset(contact.avatar_path) })))}</div> : <Empty>Add a friend to start a conversation. <a className="text-accent underline" href={href('friends')}>Friends</a></Empty>}</>
  } else if (page === 'notifications') content = <><Heading title="Notifications" copy="Friend requests and unread messages." />{!alerts ? <Empty>Activity notifications are paused. <a href={href('settings')} className="text-accent underline">Manage settings</a></Empty> : unread ? <div className={`${box} divide-y divide-line`}>{friends.filter(f => f.state === 'received' || Number(f.unread) > 0).map(f => <a key={f.user_id} href={href(f.state === 'received' ? 'friends' : `messages/${f.user_id}`)} className="flex items-center gap-3 p-4 hover:bg-tile"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-accent">{f.state === 'received' ? <UserPlus size={19} /> : <MessageCircle size={19} />}</span><span className="flex-1"><strong>{f.first_name}</strong> {f.state === 'received' ? 'sent you a friend request' : `sent you ${f.unread} new message(s)`}</span><ChevronRight size={17} className="text-accent" /></a>)}</div> : <Empty>No new notifications.</Empty>}</>
  else if (page === 'profile' && !userId || page === 'settings' && !userId) content = <Empty><a className="text-accent underline" href={href('signin')}>Sign in</a> to view your profile.</Empty>
  else if (userId && me === undefined && (page === 'profile' || page === 'settings')) content = <Empty>Loading…</Empty>
  else if (page === 'profile' && (id === 'edit' || !me) || page === 'settings' && !me) content = <EditProfileView key={me?.id || 'new'} profile={me || { ...profile, name: '', status: 'Online' }} isNew={!me} focus={sub} onSave={saveProfile} />
  else if (page === 'profile' || page === 'settings') {
    const activeTab = page === 'settings' ? 'account' : profileTabs.find(t => t[1] === id)?.[1] || 'overview'
    const joinedCount = history.filter(e => /^(Joined|Created) /.test(e.title)).length
    const edited = !!me?.edited
    const xp = joinedCount * 20 + Number(edited) * 15
    const level = Math.floor(xp / 100) + 1
    const achievements = [
      { title: 'First Signal', description: 'Launch your first game.', achieved: false, icon: Gamepad2, color: 'text-blueglow bg-blue-500/15' },
      { title: 'Room Regular', description: 'Join or create a Universal Room.', achieved: joinedCount > 0, icon: Hash, color: 'text-accent bg-violet-500/15' },
      { title: 'Signal Hunter', description: 'Win your first game.', achieved: false, icon: Trophy, color: 'text-amber-300 bg-amber-500/15' },
      { title: 'Make It Yours', description: 'Save your first profile edit.', achieved: edited, icon: UserRound, color: 'text-emerald-300 bg-emerald-500/15' },
    ]
    const unlocked = achievements.filter(a => a.achieved).length
    const timeline = (items: HistoryEntry[]) => items.length ? <div className={`${box} divide-y divide-line`}>{items.map((item, i) => {
      const Icon = item.path === 'profile' ? UserRound : Hash
      return <a key={`${item.date}-${i}`} href={href(item.path)} className="flex items-center gap-3 px-3 py-3 hover:bg-tile sm:px-4"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#291e44] text-accent"><Icon size={17} /></span><span className="min-w-0 flex-1"><strong className="block break-words">{item.title}</strong><time className="block text-muted" dateTime={new Date(item.date).toISOString()}>{activityDate(item.date)}</time></span><ChevronRight size={16} className="shrink-0 text-muted" /></a>
    })}</div> : <Empty>No activity yet. Join a room to get started.</Empty>
    const accountForm = <div className="space-y-4">
      <div className={`${box} flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5`}><div><h2 className="font-display text-xl font-bold">Player identity</h2><p className="mt-1 text-muted">Change your display name, username, bio, images, and activity status.</p></div><a href={href('profile/edit')} className={secondary}><Pencil size={16} /> Edit profile</a></div>
      <form key={sub || 'general'} className={`${box} divide-y divide-line`} onSubmit={e => {
        e.preventDefault(); const data = new FormData(e.currentTarget)
        setAlerts(data.has('alerts'))
        try { localStorage.setItem('gz-alerts', data.has('alerts') ? '1' : '0') } catch { /* التفضيل محلي فقط */ }
        void run(async () => { const { error } = await supabase.from('profiles').update({ privacy: String(data.get('privacy')) }).eq('id', userId!); if (error) throw new Error(explain(error)); await loadProfile(); notify('Settings saved.') })
      }}>
        <section id="account-privacy" className={`space-y-3 p-4 sm:p-5 ${sub === 'privacy' ? 'bg-violet-500/10' : ''}`}><h2 className="flex items-center gap-2 font-display text-xl font-bold"><Shield size={19} className="text-blueglow" /> Privacy</h2><label className={`${labelStyle} max-w-md`}>Profile visibility<select className={field} autoFocus={sub === 'privacy'} name="privacy" key={profile.privacy} defaultValue={profile.privacy}><option>Public</option><option>Friends only</option><option>Private</option></select></label><p className="text-muted">This sets the visibility preference shown on your profile.</p></section>
        <section id="account-notifications" className={`p-4 sm:p-5 ${sub === 'notifications' ? 'bg-violet-500/10' : ''}`}><h2 className="flex items-center gap-2 font-display text-xl font-bold"><Bell size={19} className="text-accent" /> Notifications</h2><label className="flex min-h-11 items-center gap-3"><input type="checkbox" autoFocus={sub === 'notifications'} name="alerts" defaultChecked={alerts} className="size-5 accent-violet-500" /> Show activity notifications</label></section>
        <div className="p-4 sm:p-5"><button className={primary}><Check size={17} /> Save settings</button></div>
      </form>
      <a className={backLink} href={href('landing')}>Go to the welcome page <ArrowRight size={16} /></a>
      <button type="button" className={secondary} onClick={() => void signOut()}>Sign out</button>
    </div>
    if (page === 'settings') content = <><Heading title="Settings" copy="Manage your profile and preferences." />{accountForm}</>
    else content = <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className={miniLabel}>Player hub</p><h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">My Profile</h1></div><a href={href('profile/edit')} className={primary}><Pencil size={16} /> Edit profile</a></div>
      <section className={`${box} overflow-hidden`}>
        <div className="relative"><ProfileCover asset={profile.cover} className="h-38 sm:h-52" /><a className={`${secondary} absolute top-3 right-3 sm:top-4 sm:right-4`} href={href('profile/edit/cover')}><ImagePlus size={16} /> Change cover image</a></div>
        <div className="relative flex flex-wrap items-end justify-between gap-4 px-4 pb-5 sm:px-6">
          <div className="min-w-0"><a href={href('profile/edit/avatar')} title="Change profile picture" aria-label="Change profile picture" className="group relative -mt-9 inline-flex rounded-full border-4 border-panel align-top sm:-mt-10"><Avatar name={name} size="size-[76px] sm:size-[88px]" asset={profile.avatar} /><span className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full border-2 border-panel bg-[#2b1c48] text-white group-hover:bg-violet-700"><Pencil size={14} /></span></a>
          <div className="mt-2 flex flex-wrap items-center gap-2"><h2 className="min-w-0 font-display text-3xl font-bold break-words">{name}</h2><span className={`${badge} bg-[#211a31] text-accent`}><span className={`size-2 rounded-full ${status === 'Online' ? 'bg-emerald-400' : status === 'Away' ? 'bg-amber-400' : 'bg-slate-400'}`} /> {status}</span></div>
          <p className="mt-1 text-muted">@{profile.username}</p></div>
          <dl className="flex flex-wrap gap-x-5 gap-y-2 text-muted"><div><dt className="flex items-center gap-1.5"><CalendarDays size={15} className="text-accent" /> Joined</dt><dd className="mt-1 font-semibold text-white">{dateLabel(profile.joinedAt)}</dd></div><div><dt className="flex items-center gap-1.5"><Hash size={15} className="text-blueglow" /> Player ID</dt><dd className="mt-1 font-semibold text-white">{profile.id.slice(0, 8).toUpperCase()}</dd></div></dl>
        </div>
      </section>
      <nav aria-label="Profile sections" className={`${box} flex flex-wrap gap-1 p-2`}>{profileTabs.map(([label, key, Icon]) => <a key={key} href={href(key === 'overview' ? 'profile' : `profile/${key}`)} aria-current={activeTab === key ? 'page' : undefined} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-semibold ${activeTab === key ? 'bg-[#2b2042] text-accent' : 'text-muted hover:bg-tile hover:text-white'}`}><Icon size={16} /> {label}</a>)}</nav>
      {activeTab === 'overview' && <>
        <div className="grid gap-3 min-[380px]:grid-cols-2 xl:grid-cols-4">
          {[[Gamepad2, 'Games played', 0, 'profile/games'], [Hash, 'Rooms joined', joinedCount, 'profile/rooms'], [Users, 'Friends', friends.length, 'profile/friends'], [Trophy, 'Achievements', unlocked, 'profile/achievements']].map(([StatIcon, label, value, target]) => {
            const Icon = StatIcon as typeof Gamepad2
            return <a key={String(label)} href={href(String(target))} className={`${box} flex min-w-0 items-center gap-3 p-3.5 transition-colors hover:border-accent`}><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#2b2042] text-accent"><Icon size={19} /></span><span><strong className="block font-display text-2xl leading-tight">{String(value)}</strong><span className="text-muted">{String(label)}</span></span></a>
          })}
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
          <div className="space-y-4">
            <section className={`${box} p-4 sm:p-5`}><h2 className="font-display text-xl font-bold">About me</h2><p className="mt-2 whitespace-pre-wrap break-words text-muted">{profile.bio || 'No bio yet. Add one from Edit profile.'}</p><p className="mt-4 flex items-center gap-2 text-muted"><Shield size={16} className="text-blueglow" /> {profile.privacy} profile preference</p></section>
            <Section title="Gaming activity" icon={<Gamepad2 size={19} />} to="profile/games" link="View gaming history"><Unavailable /></Section>
          </div>
          <div className="space-y-4">
            <section className={`${box} space-y-3 bg-gradient-to-br from-[#211632] to-panel p-4 sm:p-5`}><p className={miniLabel}>Player progression</p><div className="flex items-center justify-between gap-2"><h2 className="font-display text-2xl font-bold">Level {level}</h2><Zap size={22} className="text-accent" /></div><div role="progressbar" aria-label="Experience toward next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={xp % 100} className="h-2 overflow-hidden rounded-full bg-[#3c2f51]"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blueglow" style={{ width: `${xp % 100}%` }} /></div><p className="text-muted">{xp} total XP · {100 - (xp % 100)} XP to next level</p></section>
            <div className={`${box} divide-y divide-line px-3`}>{[['Manage privacy', 'profile/account/privacy', Shield], ['Manage notifications', 'profile/account/notifications', Bell], ['View friends', 'profile/friends', Users]].map(([label, path, ItemIcon]) => { const Icon = ItemIcon as typeof Shield; return <a key={String(path)} href={href(String(path))} className="flex min-h-11 items-center gap-2 px-1 hover:text-accent"><Icon size={16} className="text-accent" /> <span className="flex-1">{String(label)}</span><ChevronRight size={15} className="text-muted" /></a> })}</div>
          </div>
        </div>
      </>}
      {activeTab === 'games' && <Section title="My Games" icon={<Gamepad2 size={20} />} to="games" link="Browse library"><Unavailable /></Section>}
      {activeTab === 'rooms' && <Section title="My Rooms" icon={<Hash size={20} />} to="rooms/new" link="Create room">{myRooms.length ? roomGrid(myRooms) : <Empty>No rooms yet. <a href={href('rooms')} className="font-semibold text-accent underline">Discover a room</a> to join.</Empty>}</Section>}
      {activeTab === 'friends' && <Section title="Friends" icon={<Users size={20} />} to="friends" link="Manage friends">{friendList(friends)}</Section>}
      {activeTab === 'achievements' && <Section title="Achievements" icon={<Trophy size={20} />}><p className="mb-3 text-muted">{unlocked} of {achievements.length} unlocked</p><div className="grid gap-3 sm:grid-cols-2">{achievements.map(({ icon: Icon, ...milestone }) => <article className={`${box} flex min-w-0 gap-3 p-4`} key={milestone.title}><span className={`grid size-11 shrink-0 place-items-center rounded-lg ${milestone.color}`}><Icon size={21} /></span><div><h3 className="font-display text-lg font-bold">{milestone.title}</h3><p className="mt-1 text-muted">{milestone.description}</p><span className={`${badge} mt-2 ${milestone.achieved ? 'bg-emerald-500/15 text-emerald-300' : 'bg-tile text-muted'}`}>{milestone.achieved ? <Check size={13} /> : <Lock size={13} />}{milestone.achieved ? 'Unlocked' : 'Locked'}</span></div></article>)}</div></Section>}
      {activeTab === 'activity' && <Section title="Activity History" icon={<Activity size={20} />}>{timeline(history)}</Section>}
      {activeTab === 'account' && accountForm}
    </div>
  }
  else if (page === 'discover') {
    const search = params.query || q
    const matchRooms = listedRooms.filter(r => matching(r, search)), matchGames = games.filter(g => matching(g, search)), matchProducts = products.filter(p => matching(p, search))
    content = <><Heading title="Discover" copy="Explore rooms, games, and digital goods across GameZ." /><FilterBar q={search} setQ={v => { setParams({ query: '' }); setQ(v) }} filter="All" setFilter={() => { setParams({ query: '' }); setQ('') }} filters={[]} label="Search all of GameZ" /><div className="space-y-5">{matchRooms.length > 0 && <Section title="Rooms" icon={<Radio size={20} />} to="rooms">{roomGrid(matchRooms)}</Section>}{matchGames.length > 0 && <Section title="Games" icon={<Gamepad2 size={20} />} to="games">{gameGrid(matchGames)}</Section>}{matchProducts.length > 0 && <Section title="Store" icon={<ShoppingBag size={20} />} to="store"><div className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">{matchProducts.map(p => <CoverCard key={p.id} item={p} kind="store" />)}</div></Section>}{!(matchRooms.length + matchGames.length + matchProducts.length) && <Empty>No matches found. Try another search.</Empty>}</div></>
  } else content = <Empty>That page isn’t available. <a className="text-accent underline" href={href('home')}>Return home</a></Empty>

  return <div className="min-h-screen lg:pl-[216px] 2xl:pl-[232px]">
    <a href="#main-content" onClick={e => { e.preventDefault(); document.getElementById('main-content')?.focus() }} className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-panel focus:p-3">Skip to content</a>
    {mobile && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-black/70 lg:hidden" onClick={() => setMobile(false)} />}
    <aside id="main-navigation" className={`${mobile ? 'flex' : 'hidden'} fixed inset-y-0 left-0 z-40 w-[216px] flex-col overflow-y-auto border-r border-[#242331] bg-[#11111a] px-4 pt-5 pb-4 lg:flex 2xl:w-[232px]`}>
      <div className="mb-7 px-2"><Logo /></div>
      <nav className="space-y-1" aria-label="Main navigation">
        {nav.map(([label, path, Icon], i) => <div key={path}>{(i === 0 || i === 5) && <p className={`px-3 pb-2 text-xs font-bold tracking-[.12em] text-[#a4a0b7] ${i ? 'pt-5' : ''}`}>{i ? 'SOCIAL' : 'PLATFORM'}</p>}<a href={href(path)} onClick={() => { setMobile(false); if (path === 'discover') { setParams({ query: '' }); setQ('') } }} aria-current={page === path ? 'page' : undefined} className={`relative flex min-h-11 items-center gap-3 rounded-lg border px-3 font-medium ${page === path ? 'border-[#463369] bg-[#271d3d] text-[#e2d6ff]' : 'border-transparent text-muted hover:bg-tile hover:text-white'}`}><Icon size={18} className={page === path ? 'text-accent' : ''} />{label}{path === 'notifications' && unread && alerts && <span className="ml-auto size-2 rounded-full bg-violet-400" />}</a></div>)}
      </nav>
      <div className="mt-auto space-y-1 pt-6"><a href={href('settings')} className="flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium text-muted hover:bg-tile hover:text-white"><Settings size={18} /> Settings</a><a href={href('landing')} className="flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium text-muted hover:bg-tile hover:text-white"><CircleHelp size={18} /> About GameZ</a><a href={href('profile')} aria-label="My Profile" aria-current={page === 'profile' ? 'page' : undefined} className={`mt-3 flex min-h-14 items-center gap-2.5 rounded-xl border bg-tile px-2.5 hover:border-accent ${page === 'profile' ? 'border-[#785bab]' : 'border-line'}`}><Avatar name={name} asset={profile.avatar} presence={presenceFor(status)} /><span className="min-w-0 flex-1"><strong className="block truncate">{name}</strong><span className="block truncate text-muted">{me ? 'My Profile' : 'Sign in'}</span></span><ChevronRight size={15} className="text-muted" /></a></div>
    </aside>
    <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between gap-2 border-b border-[#242331] bg-[#101018]/97 px-3 sm:gap-5 sm:px-6 xl:px-7">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-5">
        <button className={`${iconBtn} lg:hidden`} aria-label="Toggle navigation" aria-expanded={mobile} aria-controls="main-navigation" onClick={() => setMobile(!mobile)}><Menu size={22} /></button>
        <div className="hidden shrink-0 items-center gap-2 text-muted xl:flex"><span>Platform</span><ChevronRight size={14} /><span className="font-semibold text-white">{nav.find(n => n[1] === page)?.[0] || ({ profile: 'Profile', settings: 'Settings', cart: 'Cart', checkout: 'Checkout', play: 'Play' } as Record<string, string>)[page] || 'GameZ'}</span></div>
        <form className="relative max-w-[340px] min-w-0 flex-1" onSubmit={e => { e.preventDefault(); setParams({ query: global.trim() }); if (page === 'discover') setQ(''); else go('discover'); setGlobal('') }}><Search size={17} className="pointer-events-none absolute top-3.5 left-3 text-muted" /><input className={`${field} bg-tile pl-9 sm:pr-16`} aria-label="Search GameZ" placeholder="Search GameZ…" value={global} onChange={e => setGlobal(e.target.value)} /><span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2 hidden rounded border border-line px-1.5 py-1 text-xs text-muted sm:block">Enter</span></form>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
        <a href={href('cart')} className={`${iconBtn} ${page === 'store' || page === 'cart' ? '' : 'hidden sm:inline-flex'}`} aria-label="Shopping cart"><ShoppingCart size={19} /></a>
        <a href={href('notifications')} className={iconBtn} aria-label={unread && alerts ? 'Notifications, unread activity' : 'Notifications'}><Bell size={20} />{unread && alerts && <span className="absolute top-2 right-2.5 size-2 rounded-full bg-violet-400 ring-2 ring-panel" />}</a>
        <div className="relative ml-0.5 border-l border-line pl-1 sm:ml-1 sm:pl-3"><button className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-1 hover:bg-tile" aria-label="Account options" aria-expanded={account} onClick={() => setAccount(!account)} onKeyDown={e => { if (e.key === 'Escape') setAccount(false) }}><Avatar name={name} asset={profile.avatar} size="size-8" /><span className="hidden max-w-28 truncate font-semibold sm:block">{name}</span><ChevronDown size={15} className="hidden text-muted sm:block" /></button>{account && <div onKeyDown={e => { if (e.key === 'Escape') { setAccount(false); document.querySelector<HTMLButtonElement>('[aria-label="Account options"]')?.focus() } }} className={`${box} absolute top-full right-0 mt-2 w-44 p-1 shadow-xl`}>{(userId ? [['profile', 'My Profile'], ['settings', 'Settings'], ['landing', 'Welcome page']] : [['signin', 'Sign in'], ['signup', 'Create account'], ['landing', 'Welcome page']]).map(([path, label]) => <a className="flex min-h-11 items-center rounded-md px-3 hover:bg-tile" href={href(path)} onClick={() => setAccount(false)} key={path}>{label}</a>)}</div>}</div>
      </div>
    </header>
    <div className={`mx-auto grid max-w-[1610px] grid-cols-[minmax(0,1fr)] ${page === 'home' ? 'xl:grid-cols-[minmax(0,1fr)_272px] 2xl:grid-cols-[minmax(0,1fr)_300px]' : ''}`}>
      <main id="main-content" tabIndex={-1} className="min-w-0 px-4 pt-6 pb-9 outline-none sm:px-6 xl:px-7">
        {content}
      </main>
      {page === 'home' && <aside aria-label="Social activity" className="min-w-0 space-y-4 border-[#242331] px-4 pb-8 sm:px-6 xl:min-h-[calc(100vh-68px)] xl:border-l xl:px-4 xl:pt-6 2xl:px-5">
        <div className={`${box} px-3.5 pt-2 pb-2`}>
          <div className="flex min-h-11 items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-display text-[17px] font-bold"><Users size={17} className="text-accent" /> Friends online</h2><span className={`${badge} bg-[#17302c] text-emerald-300`}><span className="size-1.5 rounded-full bg-emerald-400" /> {accepted.filter(p => p.online).length} online</span></div>
          <div className="space-y-1">{accepted.filter(p => p.online).map(p => <div key={p.user_id} className="flex min-w-0 items-center gap-1"><a href={href(`friends/${p.user_id}`)} className="flex min-h-[51px] min-w-0 flex-1 items-center gap-2.5 rounded-md hover:text-accent"><Avatar name={p.first_name} asset={asset(p.avatar_path)} presence="green" /><span className="min-w-0"><strong className="block truncate font-semibold">{p.first_name}</strong><span className="block truncate text-sm text-muted">@{p.username}</span></span></a><a className={iconBtn} href={href(`messages/${p.user_id}`)} aria-label={`Message ${p.first_name}`}><MessageCircle size={16} /></a></div>)}{!accepted.some(p => p.online) && <p className="py-2 text-muted">No friends online.</p>}</div>
          <a href={href('friends')} className="mt-2 flex min-h-11 items-center justify-center gap-2 border-t border-line font-semibold text-accent hover:text-white">View all friends <ArrowRight size={14} /></a>
        </div>
        <div className={`${box} px-3.5 pt-2 pb-3`}>
          <h2 className="flex min-h-11 items-center gap-2 font-display text-[17px] font-bold"><Activity size={17} className="text-blueglow" /> Recent activity</h2>
          <div className="space-y-1">{history.slice(0, 3).map((item, i) => <a key={i} href={href(item.path)} className="flex min-h-[62px] items-start gap-2.5 rounded-lg py-2 hover:bg-tile"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-accent"><Hash size={16} /></span><span className="leading-snug text-muted"><strong className="font-semibold text-white">{item.title}</strong><span className="mt-1 block text-xs">{activityDate(item.date)}</span></span></a>)}{!history.length && <p className="text-muted">No activity yet.</p>}</div>
        </div>
        <div className="relative isolate overflow-hidden rounded-[14px] border border-[#4b356e] bg-gradient-to-br from-[#24183d] via-[#1d162c] to-[#161321] p-3.5"><Sparkles size={76} strokeWidth={1} aria-hidden="true" className="absolute -right-2 -bottom-4 -z-10 text-[#3b2856]" /><span className={`${badge} bg-[#352453] text-[#ddcbff]`}><UserPlus size={14} /> BETTER WITH FRIENDS</span><h2 className="mt-3 font-display text-lg font-bold">Bring your squad</h2><p className="mt-1 text-sm leading-snug text-[#c5bbd5]">Good times are one invite away.</p><a href={href('friends')} className={`${secondary} mt-3 w-full justify-between border-[#624688]`}><span className="flex items-center gap-2"><Plus size={16} /> Invite friends</span><ArrowDownRight size={16} /></a></div>
      </aside>}
    </div>
    <dialog ref={dialog} aria-labelledby="dialog-title" onClose={() => setModal(null)} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-panel p-5 text-white backdrop:bg-black/75">
      <div className="mb-2 flex items-center justify-between gap-2"><h2 id="dialog-title" className="font-display text-2xl font-bold">Pick an activity</h2><button className={iconBtn} aria-label="Close dialog" onClick={() => setModal(null)}><X size={20} /></button></div>
      {room && <div className="space-y-2"><button className={`${secondary} w-full justify-start`} onClick={() => { setModal(null); void run(async () => { await rpc('send_room_message', { p_room: room.id, p_body: 'Icebreaker · What was the first game you ever loved?' }); await refreshRoom(room.id) }) }}><Sparkles size={17} /> Start an icebreaker</button><Unavailable /></div>}
    </dialog>
    {toast && <div role="status" className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-xl border border-[#654995] bg-[#241938] px-4 py-3 font-semibold shadow-xl"><Check size={17} className="shrink-0 text-emerald-300" />{toast}</div>}
  </div>
}
