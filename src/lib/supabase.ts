import { createClient } from '@supabase/supabase-js'

// مفتاح publishable عام بطبيعته؛ الحماية في قاعدة البيانات (RLS). لا تضع مفتاح secret هنا.
export const SUPABASE_URL = 'https://xbhlxdisgiubyupbiqkm.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_2t7WfN_-EHDCGcgkwEQ4nA_LEC4plhK'
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

export const imageUrl = (path?: string | null) => path ? supabase.storage.from('images').getPublicUrl(path).data.publicUrl : undefined

const messages: Record<string, string> = {
  'gmail required': 'Only a confirmed @gmail.com account can be used.',
  'profile incomplete': 'Please complete your profile first.',
  'room image required': 'A room image is required.',
  'password required': 'A private room needs a password of at least 4 characters.',
  'too many rooms': 'You are already a member of 5 rooms. Leave one before creating a new room.',
  'not allowed': 'You do not have permission to do this.',
  'not friends': 'You can only message accepted friends.',
}
export const explain = (error: { message: string; code?: string }) =>
  error.code === '23505' ? 'This username is already taken.' : messages[error.message] || error.message

export async function rpc<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(explain(error))
  return data as T
}

export async function uploadImage(userId: string, file: File) {
  const path = `${userId}/${crypto.randomUUID()}.${file.type.split('/')[1]}`
  const { error } = await supabase.storage.from('images').upload(path, file, { contentType: file.type })
  if (error) throw new Error(explain(error))
  return path
}
