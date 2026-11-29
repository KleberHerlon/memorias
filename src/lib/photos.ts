import { supabase } from './supabase'
import type { PhotoBucket, PhotoVisibility, Visibility } from './types'

export const ACCEPTED_PHOTO_MIME_TYPES =
  'image/jpeg,image/png,image/webp,image/heic,image/heif,image/*'
export const MAX_RAW_PHOTO_BYTES = 15 * 1024 * 1024
export const MAX_UPLOAD_PHOTO_BYTES = 2 * 1024 * 1024

export interface CompressedPhoto {
  blob: Blob
  previewUrl: string
  width: number
  height: number
  originalBytes: number
  compressedBytes: number
  contentType: 'image/webp' | 'image/jpeg'
}

interface DecodedImage {
  width: number
  height: number
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
  cleanup: () => void
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      })
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, width, height) => ctx.drawImage(bitmap, 0, 0, width, height),
        cleanup: () => bitmap.close(),
      }
    } catch {
      // Fallback para navegadores/formatos sem suporte ao createImageBitmap com orientação
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () =>
        reject(new Error('Não foi possível abrir esta imagem no navegador.'))
      el.src = objectUrl
    })
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, width, height) => ctx.drawImage(img, 0, 0, width, height),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (err) {
    URL.revokeObjectURL(objectUrl)
    throw err
  }
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

export async function compressPhotoToWebP(
  file: File,
  maxDimension = 1600,
  quality = 0.8,
): Promise<CompressedPhoto> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Escolha um arquivo de imagem válido (JPG, PNG ou WebP).')
  }
  if (file.size > MAX_RAW_PHOTO_BYTES) {
    throw new Error(
      'Arquivo muito grande (limite de 15 MB antes da compressão).',
    )
  }

  const decoded = await decodeImage(file)
  try {
    const attempts = [
      { maxDim: maxDimension, q: quality },
      { maxDim: 1280, q: 0.68 },
      { maxDim: 1024, q: 0.56 },
    ]

    for (const attempt of attempts) {
      const largest = Math.max(decoded.width, decoded.height, 1)
      const scale = Math.min(1, attempt.maxDim / largest)
      const targetW = Math.max(1, Math.round(decoded.width * scale))
      const targetH = Math.max(1, Math.round(decoded.height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetW
      canvas.height = targetH
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Navegador sem suporte a processamento de imagens.')
      }

      decoded.draw(ctx, targetW, targetH)

      let contentType: 'image/webp' | 'image/jpeg' = 'image/webp'
      let blob = await encodeCanvas(canvas, 'image/webp', attempt.q)
      if (!blob || (blob.type && blob.type !== 'image/webp')) {
        contentType = 'image/jpeg'
        blob = await encodeCanvas(canvas, 'image/jpeg', attempt.q)
      }

      if (blob && blob.size <= MAX_UPLOAD_PHOTO_BYTES) {
        return {
          blob,
          previewUrl: URL.createObjectURL(blob),
          width: targetW,
          height: targetH,
          originalBytes: file.size,
          compressedBytes: blob.size,
          contentType,
        }
      }
    }

    throw new Error(
      'Mesmo comprimida, a foto passou de 2 MB. Tente outra imagem.',
    )
  } finally {
    decoded.cleanup()
  }
}

export function choosePhotoBucket(
  storyVisibility: Visibility,
  photoVisibility: PhotoVisibility,
): PhotoBucket {
  if (photoVisibility === 'author_cited') {
    return 'story-photos-private'
  }
  return storyVisibility === 'public'
    ? 'story-photos-public'
    : 'story-photos-private'
}

export function buildStoryPhotoPath(
  userId: string,
  contentType: 'image/webp' | 'image/jpeg' = 'image/webp',
): string {
  const ext = contentType === 'image/jpeg' ? 'jpg' : 'webp'
  const uniqueId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `${userId}/${uniqueId}.${ext}`
}

export async function uploadStoryPhoto(params: {
  userId: string
  storyVisibility: Visibility
  photoVisibility: PhotoVisibility
  fileBlob: Blob
  contentType: 'image/webp' | 'image/jpeg'
}): Promise<{ bucket: PhotoBucket; path: string }> {
  const bucket = choosePhotoBucket(
    params.storyVisibility,
    params.photoVisibility,
  )
  const path = buildStoryPhotoPath(params.userId, params.contentType)

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, params.fileBlob, {
      contentType: params.contentType,
      cacheControl: '3600',
      upsert: false,
    })

  if (error) {
    throw new Error(`Falha ao enviar a foto: ${error.message}`)
  }

  return { bucket, path }
}

export async function deleteStoryPhoto(
  bucket: PhotoBucket | null | undefined,
  path: string | null | undefined,
): Promise<void> {
  if (!bucket || !path) return
  await supabase.storage.from(bucket).remove([path])
}

export async function relocateStoryPhotoIfNeeded(params: {
  currentBucket: PhotoBucket
  currentPath: string
  targetBucket: PhotoBucket
  deleteSource?: boolean
}): Promise<{ bucket: PhotoBucket; path: string }> {
  if (params.currentBucket === params.targetBucket) {
    return { bucket: params.currentBucket, path: params.currentPath }
  }

  const { data: downloaded, error: dlErr } = await supabase.storage
    .from(params.currentBucket)
    .download(params.currentPath)

  if (dlErr || !downloaded) {
    throw new Error(
      `Não foi possível mover a foto para o novo nível de privacidade: ${
        dlErr?.message ?? 'arquivo indisponível'
      }`,
    )
  }

  const contentType =
    downloaded.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp'

  const { error: upErr } = await supabase.storage
    .from(params.targetBucket)
    .upload(params.currentPath, downloaded, {
      contentType,
      cacheControl: '3600',
      upsert: true,
    })

  if (upErr) {
    throw new Error(`Falha ao atualizar a privacidade da foto: ${upErr.message}`)
  }

  if (params.deleteSource !== false) {
    await deleteStoryPhoto(params.currentBucket, params.currentPath)
  }
  return { bucket: params.targetBucket, path: params.currentPath }
}

export async function resolveStoryPhotoUrl(
  bucket: PhotoBucket | null | undefined,
  path: string | null | undefined,
): Promise<string | null> {
  if (!bucket || !path) return null

  if (bucket === 'story-photos-public') {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path)
    return data.publicUrl || null
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 3600)

  if (error || !data?.signedUrl) return null
  return data.signedUrl
}

export function formatPhotoBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
