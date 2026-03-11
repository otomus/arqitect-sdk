/** Media helpers — encode/decode between files, blobs, and base64. */

import type { MediaItem, MediaType } from "./types.js";

export const MediaHelper = {
  /**
   * Convert a File (browser file input) to a MediaItem.
   * Works in browser environments with FileReader.
   */
  async fromFile(file: File): Promise<MediaItem> {
    const data = await fileToBase64(file);
    const type = mimeToMediaType(file.type);
    return { type, data, mime: file.type, name: file.name };
  },

  /**
   * Convert a Blob to a MediaItem.
   */
  async fromBlob(blob: Blob, mime: string, name?: string): Promise<MediaItem> {
    const data = await blobToBase64(blob);
    const type = mimeToMediaType(mime);
    return { type, data, mime, name };
  },

  /**
   * Convert a base64 string + mime to a Blob.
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
   */
  toObjectURL(base64: string, mime: string): string {
    const blob = MediaHelper.toBlob(base64, mime);
    return URL.createObjectURL(blob);
  },

  /**
   * Create and return an Audio element from base64 audio data.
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

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Strip the data:mime;base64, prefix
      const base64 = result.split(",")[1];
      if (base64) {
        resolve(base64);
      } else {
        reject(new Error("Failed to read file as base64"));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return fileToBase64(blob as File);
}

function mimeToMediaType(mime: string): MediaType {
  if (mime.startsWith("image/webp")) return "sticker";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  return "document";
}
