import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

const FOLDER = 'sent'

/** "nextlevel" + "Ана Марија" → "nextlevel-ана-марија" */
export const pictureName = (prefix, name) =>
  `${prefix}-${(name || 'rodenden').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}`

/**
 * Opens Android's share sheet (Viber, Messenger…) with a picture. Resolves false
 * when it was closed without choosing. The file goes in the app's own cache, and
 * only the last one is kept: it carries a customer's details.
 */
export async function sharePicture(base64, fileName, title) {
  await clearPictures()
  const { uri } = await Filesystem.writeFile({
    path: `${FOLDER}/${fileName}`,
    data: base64,
    directory: Directory.Cache,
    recursive: true,
  })
  try {
    await Share.share({ title, files: [uri], dialogTitle: title })
    return true
  } catch (err) {
    if (/cancel/i.test(err?.message ?? '')) return false
    throw err
  }
}

export const clearPictures = () =>
  Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => {})

/**
 * A photo from the phone, made small enough to upload (the server takes 5 MB,
 * and phone photos are often larger). Resolves { base64, type, name, url }.
 */
export async function shrinkPicture(file, longest = 1600) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, longest / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff' // a see-through picture would turn black as a JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const url = canvas.toDataURL('image/jpeg', 0.88)
  return { base64: url.split(',')[1], type: 'image/jpeg', name: 'example.jpg', url }
}
