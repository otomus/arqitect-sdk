/** @otomus/sentient-sdk — Client SDK for communicating with a Sentient brain. */

export { SentientClient } from "./client.js";
export type { SendInput } from "./client.js";
export { MediaHelper } from "./media.js";
export { Channel } from "./types.js";
export type {
  // Message types
  SentientMessage,
  SentientEnvelope,
  MessageContent,
  MessageContext,
  MediaItem,
  MediaType,
  Location,
  Capability,

  // Envelope types
  EnvelopeContent,
  EnvelopeMedia,
  EnvelopeRich,
  Tone,
  Contact,
  Poll,
  Card,
  Action,

  // Event types
  ThoughtEvent,
  ActionEvent,
  AudioEvent,
  NerveResultEvent,
  NerveStatus,
  NerveDetails,
  SystemStats,
  SenseCalibration,
  SenseCapability,
  SenseActionNeeded,
  MemoryState,
  MemoryEpisode,
  MemoryFact,

  // Stream & channels
  ChannelName,
  SentientEventMap,

  // Auth
  AuthUser,
  TokenPayload,
  TokenStorage,

  // Client
  SentientClientOptions,
} from "./types.js";

// Sanitization
export { sanitizeText, sanitizeId, sanitizeEnvelope } from "./sanitize.js";

// Token utilities
export { decodeToken, isTokenExpired } from "./token.js";

// Transport (for advanced use — custom transports)
export type { Transport } from "./transport/base.js";
export { WebSocketTransport } from "./transport/websocket.js";
export type { WebSocketTransportOptions } from "./transport/websocket.js";
