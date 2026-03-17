/**
 * SentientClient — main entry point for the SDK.
 *
 * Phase 1: translates between typed SDK interface and current bridge.js protocol.
 * Phase 2: will switch to formal SentientMessage/SentientEnvelope over the Brain Gateway.
 */

import type { Transport } from "./transport/base.js";
import { WebSocketTransport } from "./transport/websocket.js";
import type {
  SentientClientOptions,
  SentientEventMap,
  ChannelName,
  MessageContent,
  SentientEnvelope,
  NerveDetails,
  EnvelopeMedia,
  EnvelopeRich,
  Tone,
  TokenStorage,
  TokenPayload,
  AuthUser,
} from "./types.js";
import { Channel } from "./types.js";
import { sanitizeEnvelope } from "./sanitize.js";
import { decodeToken, isTokenExpired } from "./token.js";

// --- Constants ---

const DEFAULT_RECONNECT_INTERVAL_MS = 2000;
const NERVE_DETAILS_TIMEOUT_MS = 10_000;

// --- Internal Types ---

/** Union of all subscribable event keys (channels + lifecycle). */
type EventKey =
  | ChannelName
  | "connected"
  | "disconnected"
  | "reconnecting"
  | "error"
  | "auth_ok"
  | "token_refreshed";

/**
 * In-memory token storage — used when no persistent storage is provided.
 * Tokens are lost when the process exits.
 */
class InMemoryTokenStorage implements TokenStorage {
  private token: string | null = null;

  /** @returns The stored token, or null if none has been set. */
  getToken(): string | null {
    return this.token;
  }

  /** Persist a token in memory for the lifetime of this instance. */
  setToken(token: string): void {
    this.token = token;
  }

  /** Clear the stored token. */
  removeToken(): void {
    this.token = null;
  }
}

type EventHandler<K extends EventKey> = K extends keyof SentientEventMap
  ? (data: SentientEventMap[K]) => void
  : never;

type AnyHandler = (channel: string, data: unknown) => void;

/**
 * Send input — either a plain string or structured content with media/location.
 */
export type SendInput = string | MessageContent;

/**
 * Client for communicating with a Sentient brain over WebSocket.
 *
 * Provides a typed event system for subscribing to brain channels,
 * methods for sending messages and admin commands, and automatic
 * reconnection handling.
 */
export class SentientClient {
  private transport: Transport;
  private listeners = new Map<string, Set<(data: unknown) => void>>();
  private anyListeners = new Set<AnyHandler>();
  private reconnectAttempt = 0;
  private pendingRequests = new Map<
    string,
    { resolve: (data: unknown) => void; timeout: ReturnType<typeof setTimeout> }
  >();
  private readonly tokenStorage: TokenStorage;
  private authenticatedUser: AuthUser | null = null;

  /** Identifier for this client instance (e.g. "dashboard"). */
  readonly clientId: string;
  /** Session identifier — auto-generated if not provided in options. */
  readonly sessionId: string;

  constructor(private readonly options: SentientClientOptions) {
    this.clientId = options.clientId;
    this.sessionId = options.sessionId ?? generateId();
    this.tokenStorage = options.tokenStorage ?? new InMemoryTokenStorage();

    if (options.token) {
      this.tokenStorage.setToken(options.token);
    }

    this.transport = new WebSocketTransport({
      url: options.url,
      autoReconnect: options.autoReconnect ?? true,
      reconnectInterval: options.reconnectInterval ?? DEFAULT_RECONNECT_INTERVAL_MS,
    });

    this.setupTransport();
  }

  // --- Connection ---

  /** Open the WebSocket connection to the brain. */
  connect(): void {
    this.transport.connect();
  }

  /** Close the connection and stop reconnection attempts. */
  disconnect(): void {
    this.transport.disconnect();
  }

  /**
   * Whether the client currently has an active connection.
   *
   * @returns true when the underlying WebSocket is in the OPEN state
   */
  get isConnected(): boolean {
    return this.transport.isConnected;
  }

  /**
   * The currently stored raw JWT token.
   *
   * @returns JWT string, or null if not authenticated
   */
  get token(): string | null {
    return this.tokenStorage.getToken();
  }

  /**
   * Decoded JWT payload from the stored token, giving access to claims
   * like `sub`, `role`, `name`, and `exp` without manual parsing.
   *
   * @returns Decoded claims, or null if no token is stored or the token is malformed
   */
  get decodedToken(): TokenPayload | null {
    const raw = this.tokenStorage.getToken();
    if (!raw) return null;
    return decodeToken(raw);
  }

  /**
   * Check whether the stored token has expired or is about to expire.
   *
   * @param graceSeconds - Seconds before actual expiry to consider it expired (default 0)
   * @returns true if expired, about to expire, or no token is stored
   */
  isTokenExpired(graceSeconds = 0): boolean {
    const raw = this.tokenStorage.getToken();
    if (!raw) return true;
    return isTokenExpired(raw, graceSeconds);
  }

  /**
   * The authenticated user profile from the last auth_ok message.
   *
   * @returns User profile, or null if not yet authenticated
   */
  get user(): AuthUser | null {
    return this.authenticatedUser;
  }

  /**
   * Clear the stored token and user profile (log out).
   * Does not disconnect the WebSocket — the server may trigger re-onboarding.
   */
  clearAuth(): void {
    this.tokenStorage.removeToken();
    this.authenticatedUser = null;
  }

  // --- Send Messages ---

  /**
   * Send a message to the brain.
   * Accepts a plain string or structured content with media/location.
   *
   * @param input - Text string or structured {@link MessageContent}
   */
  send(input: SendInput): void {
    const content = typeof input === "string" ? { text: input } : input;

    // Phase 1: translate to current bridge.js protocol
    if (content.media && content.media.length > 0) {
      const first = content.media[0]!;
      if (first.type === "audio") {
        this.sendRaw({
          type: "voice",
          audio_b64: first.data,
          mime: first.mime || "audio/webm",
        });
        return;
      }
      if (first.type === "image") {
        this.sendRaw({
          type: "image",
          image_b64: first.data,
          prompt: content.text || "Describe this image in detail.",
        });
        return;
      }
    }

    if (content.text) {
      const payload: Record<string, unknown> = {
        type: "task",
        task: content.text,
        source: this.clientId,
        user_id: this.options.userId || "",
      };
      if (content.location) {
        payload["location"] = content.location;
      }
      this.sendRaw(payload);
    }
  }

  // --- Admin Operations ---

  /**
   * Request a sight peek (screenshot or camera capture).
   *
   * @param source - Capture source, defaults to "screenshot"
   */
  requestSightPeek(source: "screenshot" | "camera" = "screenshot"): void {
    this.sendRaw({ type: "peek", source });
  }

  /**
   * Update a sense configuration value.
   *
   * @param sense - Sense module name (e.g. "hearing")
   * @param key - Configuration key (e.g. "tts_voice")
   * @param value - New value for the setting
   */
  setSenseConfig(sense: string, key: string, value: string): void {
    this.sendRaw({ type: "sense_config", sense, key, value });
  }

  /**
   * Request nerve details. Resolves when the brain responds on the nerve:details channel.
   *
   * @param name - Name of the nerve to query
   * @returns Detailed nerve metadata and stats
   * @throws {Error} If the request times out
   */
  getNerveDetails(name: string): Promise<NerveDetails> {
    return new Promise((resolve, reject) => {
      const requestId = `nerve_details:${name}`;
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`Nerve details request timed out for: ${name}`));
      }, NERVE_DETAILS_TIMEOUT_MS);

      this.pendingRequests.set(requestId, {
        resolve: resolve as (data: unknown) => void,
        timeout,
      });
      this.sendRaw({ type: "nerve_details", name });
    });
  }

  /**
   * Activate the kill switch — shuts down the brain.
   *
   * @param reason - Human-readable shutdown reason
   */
  kill(reason = "Manual shutdown"): void {
    this.sendRaw({ type: "kill", reason });
  }

  // --- Event Subscription ---

  /**
   * Subscribe to events on a specific channel.
   *
   * @param channel - Channel or lifecycle event name to subscribe to
   * @param handler - Callback invoked with the typed event data
   * @returns Unsubscribe function — call it to remove this listener
   */
  on<K extends EventKey>(channel: K, handler: EventHandler<K>): () => void {
    const key = channel as string;
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }
    const wrappedHandler = handler as (data: unknown) => void;
    this.listeners.get(key)!.add(wrappedHandler);

    return () => {
      this.listeners.get(key)?.delete(wrappedHandler);
    };
  }

  /**
   * Subscribe to all events across all channels.
   *
   * @param handler - Callback invoked with channel name and raw event data
   * @returns Unsubscribe function — call it to remove this listener
   */
  onAny(handler: AnyHandler): () => void {
    this.anyListeners.add(handler);
    return () => {
      this.anyListeners.delete(handler);
    };
  }

  /**
   * Remove listeners. If a channel is specified, removes only that channel's
   * listeners; otherwise removes all listeners including onAny handlers.
   *
   * @param channel - Optional channel to clear. Omit to clear everything.
   */
  off(channel?: string): void {
    if (channel) {
      this.listeners.delete(channel);
    } else {
      this.listeners.clear();
      this.anyListeners.clear();
    }
  }

  // --- Internals ---

  private setupTransport(): void {
    this.transport.onOpen(() => {
      this.reconnectAttempt = 0;
      this.sendAuthIfAvailable();
      this.emit("connected", undefined);
    });

    this.transport.onClose(() => {
      this.emit("disconnected", undefined);
      this.reconnectAttempt++;
      this.emit("reconnecting", this.reconnectAttempt);
    });

    this.transport.onError((err) => {
      this.emit("error", err);
    });

    this.transport.onMessage((raw) => this.dispatchIncomingMessage(raw));
  }

  /**
   * Parse and route an incoming WebSocket message to the appropriate handler.
   * Auth messages are handled first; bridge-format messages are dispatched to channels.
   */
  private dispatchIncomingMessage(raw: string): void {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (this.handleAuthMessage(parsed)) return;
      if (!isBridgeMessage(parsed)) return;
      this.checkTokenRefresh(parsed.data);
      this.handleBridgeMessage(parsed.channel, parsed.data);
    } catch (err) {
      // Bridge sends best-effort JSON; surface parse failures for debugging
      console.debug("[SentientSDK] Malformed message received", err);
    }
  }

  /**
   * Send the stored auth token to the server immediately after connecting.
   * Allows the server to restore the session without re-onboarding.
   */
  private sendAuthIfAvailable(): void {
    const storedToken = this.tokenStorage.getToken();
    if (!storedToken) return;
    this.sendRaw({ type: "auth", token: storedToken });
  }

  /**
   * Handle top-level auth_ok messages from the server (not wrapped in bridge format).
   * Persists the token, stores the user profile, and emits an auth_ok event.
   *
   * @returns true if the message was an auth_ok message and was consumed
   */
  private handleAuthMessage(parsed: unknown): boolean {
    if (!isAuthOkMessage(parsed)) return false;

    this.tokenStorage.setToken(parsed.token);
    this.authenticatedUser = parsed.user;
    const eventData = { token: parsed.token, user: parsed.user };
    this.emit("auth_ok", eventData);
    this.emitAny("auth_ok", eventData);
    return true;
  }

  /**
   * Check if a bridge message's data payload contains a piggybacked token refresh.
   * The server sends a fresh token inside the data payload when the current
   * token is within 1 hour of expiry.
   */
  private checkTokenRefresh(data: unknown): void {
    if (!data || typeof data !== "object") return;

    const refreshedToken = (data as Record<string, unknown>)["token"];
    if (typeof refreshedToken !== "string") return;

    this.tokenStorage.setToken(refreshedToken);
    const eventData = { token: refreshedToken };
    this.emit("token_refreshed", eventData);
    this.emitAny("token_refreshed", eventData);
  }

  /**
   * Handle a message from bridge.js.
   * Translates raw bridge format to typed SDK events.
   */
  private handleBridgeMessage(channel: string, data: unknown): void {
    // Resolve pending request/response pairs
    if (channel === Channel.NERVE_DETAILS && data && typeof data === "object") {
      const details = data as NerveDetails;
      const requestId = `nerve_details:${details.name}`;
      const pending = this.pendingRequests.get(requestId);
      if (pending) {
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(requestId);
        pending.resolve(details);
      }
    }

    // Normalize brain:response into SentientEnvelope
    if (channel === Channel.BRAIN_RESPONSE && data && typeof data === "object") {
      const raw = data as Record<string, unknown>;
      const envelope = bridgeResponseToEnvelope(raw);
      this.emit(channel, envelope);
      this.emitAny(channel, envelope);
      return;
    }

    this.emit(channel, data);
    this.emitAny(channel, data);
  }

  private emit(channel: string, data: unknown): void {
    const handlers = this.listeners.get(channel);
    if (!handlers) return;
    for (const handler of handlers) {
      try {
        handler(data);
      } catch (err) {
        // Listener errors must not break the event loop for other listeners
        console.debug("[SentientSDK] Listener error on channel", channel, err);
      }
    }
  }

  private emitAny(channel: string, data: unknown): void {
    for (const handler of this.anyListeners) {
      try {
        handler(channel, data);
      } catch (err) {
        // Listener errors must not break the event loop for other listeners
        console.debug("[SentientSDK] onAny listener error", err);
      }
    }
  }

  private sendRaw(data: Record<string, unknown>): void {
    this.transport.send(JSON.stringify(data));
  }
}

// --- Type Guards ---

interface BridgeMessage {
  channel: string;
  data: unknown;
}

/** Validate that a parsed value has the shape of a bridge protocol message. */
function isBridgeMessage(value: unknown): value is BridgeMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    "channel" in value &&
    typeof (value as Record<string, unknown>)["channel"] === "string"
  );
}

interface AuthOkMessage {
  type: "auth_ok";
  token: string;
  user: AuthUser;
}

/** Validate that a parsed value is an auth_ok message from the server. */
function isAuthOkMessage(value: unknown): value is AuthOkMessage {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    record["type"] === "auth_ok" &&
    typeof record["token"] === "string" &&
    typeof record["user"] === "object" &&
    record["user"] !== null
  );
}

// --- Bridge Protocol Adapters ---
// These translate between the current bridge.js format and typed SDK types.
// They'll be removed when the Brain Gateway implements the formal SMP protocol.

/**
 * Convert a raw bridge.js response object to a typed {@link SentientEnvelope}.
 *
 * @param raw - Untyped bridge response payload
 * @returns Structured envelope with content, media, and rich fields
 */
function bridgeResponseToEnvelope(raw: Record<string, unknown>): SentientEnvelope {
  const envelope: SentientEnvelope = {
    content: parseContent(raw),
    media: parseMedia(raw["media"] as Record<string, unknown> | undefined),
    rich: parseRich(raw),
    routing: {
      clientId: (raw["source"] as string) || "",
      sessionId: (raw["chat_id"] as string) || "",
    },
  };
  return sanitizeEnvelope(envelope);
}

function parseContent(raw: Record<string, unknown>): SentientEnvelope["content"] {
  return {
    text: (raw["message"] as string) || "",
    markdown: (raw["markdown"] as boolean) ?? false,
    tone: ((raw["tone"] as string) || "neutral") as Tone,
  };
}

function parseMedia(rawMedia: Record<string, unknown> | undefined): EnvelopeMedia | undefined {
  if (!rawMedia) return undefined;

  const media: EnvelopeMedia = {};

  if (rawMedia["gif_url"]) {
    media.gifUrl = rawMedia["gif_url"] as string;
  }
  if (rawMedia["audio_b64"]) {
    media.audio = {
      data: rawMedia["audio_b64"] as string,
      mime: (rawMedia["audio_mime"] as string) || "audio/aiff",
    };
  }
  if (rawMedia["image_path"]) {
    media.image = {
      data: (rawMedia["image_b64"] as string) || "",
      mime: (rawMedia["image_mime"] as string) || "image/png",
      path: rawMedia["image_path"] as string,
    };
  } else if (rawMedia["image_b64"]) {
    media.image = {
      data: rawMedia["image_b64"] as string,
      mime: (rawMedia["image_mime"] as string) || "image/png",
    };
  }
  if (rawMedia["sticker_b64"]) {
    media.sticker = { data: rawMedia["sticker_b64"] as string };
  }
  if (rawMedia["document_b64"]) {
    media.document = {
      data: rawMedia["document_b64"] as string,
      mime: (rawMedia["document_mime"] as string) || "application/octet-stream",
      name: rawMedia["document_name"] as string | undefined,
    };
  }

  return Object.keys(media).length > 0 ? media : undefined;
}

function parseRich(raw: Record<string, unknown>): EnvelopeRich | undefined {
  const rawLocation = raw["location"] as Record<string, unknown> | undefined;
  const rawCard = raw["card"] as Record<string, unknown> | undefined;
  const rawPoll = raw["poll"] as Record<string, unknown> | undefined;
  const rawActions = raw["actions"] as Array<Record<string, unknown>> | undefined;
  const rawReactions = raw["reactions"] as string[] | undefined;

  if (!rawLocation && !rawCard && !rawPoll && !rawActions && !rawReactions && !raw["react_to"]) {
    return undefined;
  }

  const rich: EnvelopeRich = {};

  if (rawLocation) {
    rich.location = {
      latitude: rawLocation["latitude"] as number,
      longitude: rawLocation["longitude"] as number,
      name: rawLocation["name"] as string | undefined,
    };
  }
  if (rawCard) {
    rich.card = {
      title: (rawCard["title"] as string) || "",
      body: (rawCard["body"] as string) || "",
      footer: rawCard["footer"] as string | undefined,
    };
  }
  if (rawPoll) {
    rich.poll = {
      name: (rawPoll["name"] as string) || "",
      options: (rawPoll["options"] as string[]) || [],
      selectableCount: rawPoll["selectable_count"] as number | undefined,
    };
  }
  if (rawActions) {
    rich.actions = rawActions.map((a) => ({
      label: (a["label"] as string) || "",
      value: (a["value"] as string) || "",
    }));
  }
  if (rawReactions) {
    rich.reactions = rawReactions;
  }
  if (raw["react_to"]) {
    rich.reactTo = raw["react_to"] as string;
  }

  return rich;
}

// --- Utilities ---

/**
 * Generate a unique session identifier.
 * Uses crypto.randomUUID when available, falls back to timestamp + random suffix.
 *
 * @returns Unique ID string
 */
function generateId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + "-" + Math.random().toString(36).substring(2, 10);
}
