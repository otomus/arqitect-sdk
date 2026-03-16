/** Media helpers — encode/decode between files, blobs, and base64. */

import type { MediaItem, MediaType } from "./types.js";

/** Utility object for converting between browser media types and SDK MediaItems. */
export const MediaHelper = {
  /**
   * Convert a File (browser file input) to a MediaItem.
   * Works in browser environments with FileReader.
   *
   * @param file - Browser File object (e.g. from an <input type="file">)
   * @returns MediaItem with base64-encoded data
   */
  async fromFile(file: File): Promise<MediaItem> {
    const data = await blobToBase64(file);
    const type = mimeToMediaType(file.type);
    return { type, data, mime: file.type, name: file.name };
  },

  /**
   * Convert a Blob to a MediaItem.
   *
   * @param blob - Binary data as a Blob
   * @param mime - MIME type (e.g. "image/png")
   * @param name - Optional human-readable filename
   * @returns MediaItem with base64-encoded data
   */
  async fromBlob(blob: Blob, mime: string, name?: string): Promise<MediaItem> {
    const data = await blobToBase64(blob);
    const type = mimeToMediaType(mime);
    return { type, data, mime, name };
  },

  /**
   * Convert a base64 string + mime to a Blob.
   *
   * @param base64 - Base64-encoded binary data
   * @param mime - MIME type for the resulting Blob
   * @returns Decoded Blob
   */
  toBlob(base64: string, mime: string): Blob {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  },

  /**
   * Create an object URL from base64 data (for rendering in <img>, <audio>, etc.).
   * Caller is responsible for calling URL.revokeObjectURL() when done.
   *
   * @param base64 - Base64-encoded binary data
   * @param mime - MIME type for the underlying Blob
   * @returns Object URL string
   */
  toObjectURL(base64: string, mime: string): string {
    const blob = MediaHelper.toBlob(base64, mime);
    return URL.createObjectURL(blob);
  },

  /**
   * Create and return an Audio element from base64 audio data.
   * The object URL is automatically revoked when playback ends.
   *
   * @param base64 - Base64-encoded audio data
   * @param mime - Audio MIME type (e.g. "audio/webm")
   * @returns HTMLAudioElement ready to play
   */
  toAudio(base64: string, mime: string): HTMLAudioElement {
    const url = MediaHelper.toObjectURL(base64, mime);
    const audio = new Audio(url);
    audio.addEventListener("ended", () => URL.revokeObjectURL(url), {
      once: true,
    });
    return audio;
  },
};

/**
 * Read a Blob as a base64-encoded string (without the data-URI prefix).
 *
 * @param blob - Blob or File to encode
 * @returns Base64 string of the blob contents
 */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1];
      if (base64) {
        resolve(base64);
      } else {
        reject(new Error("Failed to read blob as base64"));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Map a MIME type string to the SDK's MediaType discriminator.
 * Treats "image/webp" as sticker; falls back to "document" for unrecognized types.
 *
 * @param mime - MIME type string (e.g. "image/png", "audio/webm")
 * @returns Corresponding MediaType value
 */
function mimeToMediaType(mime: string): MediaType {
  if (mime.startsWith("image/webp")) return "sticker";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  return "document";
}
