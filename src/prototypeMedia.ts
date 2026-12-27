export type ImageAsset = { key: string; url: string; name: string }

export interface ImageStorage {
  prepare(key: string, file: File): Promise<ImageAsset>
}

export const imageFormats = 'image/jpeg,image/png,image/webp,image/gif'

// Reads and validates the chosen image; upload happens on save (see lib/supabase.ts).
export const previewImageStorage: ImageStorage = {
  async prepare(key, file) {
    if (!imageFormats.split(',').includes(file.type)) throw new Error('Choose a JPG, PNG, WebP, or GIF image.')
    if (file.size > 8 * 1024 * 1024) throw new Error('Choose an image smaller than 8 MB.')
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('This image could not be read. Try a different file.'))
      reader.readAsDataURL(file)
    })
    const image = new Image()
    image.src = url
    try { await image.decode() } catch { throw new Error('This file is not a readable image. Try a different file.') }
    return { key, url, name: file.name }
  },
}
