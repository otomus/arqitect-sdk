/** Arqitect SDK type definitions — mirrors the Arqitect Message Protocol (SMP). */

// --- Channels ---

/**
 * Channel constants for the Arqitect Message Protocol.
 *
 * Each channel represents a distinct event stream between brain, nerves,
 * senses, and system components.
 */
export const Channel = {
  BRAIN_THOUGHT: "brain:thought",
  BRAIN_ACTION: "brain:action",
  BRAIN_RESPONSE: "brain:response",
  BRAIN_AUDIO: "brain:audio",
  BRAIN_TASK: "brain:task",
  BRAIN_CHECKLIST: "brain:checklist",
  NERVE_RESULT: "nerve:result",
  NERVE_QUALIFICATION: "nerve:qualification",
  NERVE_DETAILS: "nerve:details",
  SYSTEM_STATUS: "system:status",
  SYSTEM_STATS: "system:stats",
  SYSTEM_KILL: "system:kill",
  MEMORY_UPDATE: "memory:update",
  MEMORY_STATE: "memory:state",
  SENSE_CALIBRATION: "sense:calibration",
  SENSE_STATUS: "sense:status",
  SENSE_CONFIG: "sense:config",
  SENSE_SAVED_CONFIG: "sense:saved_config",
  SENSE_PEEK: "sense:peek",
  SENSE_VOICE: "sense:voice",
  SENSE_IMAGE: "sense:image",
  SENSE_SIGHT_FRAME: "sense:sight:frame",
  SENSE_STT_RESULT: "sense:stt:result",
  MCP_TOOL_CALL: "mcp:tool_call",
} as const;

/** Union of all valid channel name strings. */
export type ChannelName = (typeof Channel)[keyof typeof Channel];

// --- Capabilities ---

/** Client capabilities that determine which content types the client can render. */
export type Capability =
  | "text"
  | "markdown"
  | "image"
  | "audio"
  | "gif"
  | "location"
  | "poll"
  | "reactions"
  | "sticker"
  | "document"
  | "card"
  | "actions"
  | "voice_input";

// --- Media ---

/** Discriminator for the kind of media content. */
export type MediaType = "image" | "audio" | "video" | "document" | "sticker";

/** A base64-encoded media attachment. */
export interface MediaItem {
  /** Kind of media (image, audio, etc.). */
  type: MediaType;
  /** Base64-encoded binary data. */
  data: string;
  /** MIME type (e.g. "image/png", "audio/webm"). */
  mime: string;
  /** Optional human-readable filename. */
  name?: string;
}

// --- Location ---

/** Geographic coordinates with optional human-readable metadata. */
export interface Location {
  latitude: number;
  longitude: number;
  /** Display name for the location (e.g. "Eiffel Tower"). */
  name?: string;
  /** Formatted street address. */
  address?: string;
}

// --- Input: Client → Brain ---

/** Content payload sent from client to brain. */
export interface MessageContent {
  /** Text body of the message. */
  text?: string;
  /** Attached media items (images, audio, documents). */
  media?: MediaItem[];
  /** Location attachment. */
  location?: Location;
}

/** Metadata context attached to every outgoing message. */
export interface MessageContext {
  clientId: string;
  sessionId: string;
  userId?: string;
  userName?: string;
  /** ID of the message being replied to, if any. */
  replyTo?: string;
  /** Capabilities the sending client supports. */
  capabilities: Capability[];
}

/** Complete message from client to brain, including content and context. */
export interface ArqitectMessage {
  /** Unique message identifier. */
  id: string;
  /** ISO 8601 timestamp. */
  timestamp: string;
  content: MessageContent;
  context: MessageContext;
}

// --- Output: Brain → Client ---

/** Emotional tone applied to a brain response. */
export type Tone = "casual" | "enthusiastic" | "professional" | "empathetic" | "neutral" | "formal";

/** A contact card (vCard) attachment. */
export interface Contact {
  name: string;
  phone?: string;
  /** Raw vCard string data. */
  vcard?: string;
}

/** An interactive poll with selectable options. */
export interface Poll {
  name: string;
  options: string[];
  /** Maximum number of options a user can select. */
  selectableCount?: number;
}

/** A rich card with title, body, and optional footer. */
export interface Card {
  title: string;
  body: string;
  footer?: string;
}

/** A quick-reply or button action. */
export interface Action {
  /** User-visible label. */
  label: string;
  /** Machine-readable value sent back when the action is selected. */
  value: string;
}

/** Text content within a brain response envelope. */
export interface EnvelopeContent {
  text: string;
  /** Whether the text contains Markdown formatting. */
  markdown: boolean;
  tone: Tone;
}

/** Media attachments within a brain response envelope. */
export interface EnvelopeMedia {
  gifUrl?: string;
  audio?: { data: string; mime: string };
  image?: { data: string; mime: string; path?: string };
  sticker?: { data: string };
  document?: { data: string; mime: string; name?: string };
}

/** Rich interactive content within a brain response envelope. */
export interface EnvelopeRich {
  location?: Location;
  contacts?: Contact[];
  poll?: Poll;
  card?: Card;
  actions?: Action[];
  reactions?: string[];
  /** Message ID that reactions should be applied to. */
  reactTo?: string;
}

/** Complete response envelope from brain to client. */
export interface ArqitectEnvelope {
  id?: string;
  /** ID of the message this envelope is replying to. */
  replyTo?: string;
  /** ISO 8601 timestamp. */
  timestamp?: string;
  content: EnvelopeContent;
  media?: EnvelopeMedia;
  rich?: EnvelopeRich;
  routing?: {
    clientId: string;
    sessionId: string;
  };
}

// --- Stream Events ---

/** Emitted when the brain enters a reasoning stage. */
export interface ThoughtEvent {
  stage: string;
  task?: string;
  nerve?: string;
}

/** Emitted when the brain dispatches work to a nerve. */
export interface ActionEvent {
  nerve: string;
  args?: string;
}

/** Emitted when the brain produces audio output. */
export interface AudioEvent {
  audio_b64: string;
  audio_mime: string;
  source?: string;
  chat_id?: string;
}

/** Emitted when a nerve completes execution. */
export interface NerveResultEvent {
  nerve: string;
  output: string;
}

/** Current qualification status of a nerve. */
export interface NerveStatus {
  name: string;
  score: number;
  qualified: boolean | null;
  status: "pass" | "fail" | "testing" | "unknown";
  tools: string[];
  iteration: number;
  max_iterations: number;
}

/** Detailed metadata and stats for a single nerve. */
export interface NerveDetails {
  name: string;
  description: string;
  role: string;
  system_prompt: string;
  examples: Array<{ input: string; output: string }>;
  tools: string[];
  total_invocations: number;
  successes: number;
  failures: number;
  score: number;
  qualified: boolean | null;
  iterations?: number;
  test_count?: number;
  pass_count?: number;
  test_results?: unknown[];
  last_qualified?: string;
  error?: string;
}

/** System resource utilization snapshot. */
export interface SystemStats {
  cpuLoad: number;
  memoryUsed: number;
  totalMem: number;
  freeMem: number;
  /** System uptime in seconds. */
  uptime: number;
}

/** Availability status of a single sense capability. */
export interface SenseCapability {
  available: boolean;
  error?: string;
}

/** A sense that requires user action before it can operate. */
export interface SenseActionNeeded {
  sense: string;
  key: string;
  prompt: string;
  options: string[];
  options_detailed?: Array<{ value: string; label: string }>;
}

/** Calibration state for a sense, including availability and pending user actions. */
export interface SenseCalibration {
  status?: string;
  available: boolean;
  error?: string;
  capabilities?: Record<string, SenseCapability>;
  user_action_needed?: SenseActionNeeded[];
  [key: string]: unknown;
}

/** A single episodic memory entry. */
export interface MemoryEpisode {
  task: string;
  nerve: string;
  success: boolean;
  timestamp?: string;
}

/** A key-value fact stored in memory. */
export interface MemoryFact {
  key: string;
  value: string;
  source?: string;
}

/** Complete memory state snapshot including session, conversation, and long-term memories. */
export interface MemoryState {
  session: Record<string, string>;
  conversation: Array<{ role: string; content: string }>;
  episodes?: MemoryEpisode[];
  facts?: MemoryFact[];
}

// --- Auth ---

/** Authenticated user profile returned by the server on successful auth. */
export interface AuthUser {
  id: string;
  name: string;
  role: string;
}

/** Decoded JWT payload from the auth token. */
export interface TokenPayload {
  /** User ID (subject). */
  sub: string;
  /** User role (e.g. "user", "admin", "owner"). */
  role: string;
  /** User's preferred display name. */
  name: string;
  /** Token issued-at (Unix seconds). */
  iat: number;
  /** Token expiry (Unix seconds). */
  exp: number;
  /** Additional claims the server may include. */
  [key: string]: unknown;
}

/**
 * Pluggable storage backend for persisting the auth token.
 *
 * Implementations must be synchronous (localStorage-style).
 * The SDK ships with an in-memory default; consumers should provide
 * a persistent implementation (e.g. localStorage, SecureStore).
 */
export interface TokenStorage {
  /** Retrieve the stored token, or null if none exists. */
  getToken(): string | null;
  /** Persist a new token value. */
  setToken(token: string): void;
  /** Remove the stored token. */
  removeToken(): void;
}

// --- Client Options ---

/** Configuration options for creating a {@link ArqitectClient}. */
export interface ArqitectClientOptions {
  /** WebSocket URL of the brain backend. */
  url: string;
  /** Unique identifier for this client instance (e.g. "dashboard", "mobile-app"). */
  clientId: string;
  /** Content types this client can render. */
  capabilities: Capability[];
  /** Override the auto-generated session ID. */
  sessionId?: string;
  /** User identifier for multi-user contexts. */
  userId?: string;
  /** Display name of the user. */
  userName?: string;
  /** Whether to reconnect automatically after an unintentional disconnect. Defaults to true. */
  autoReconnect?: boolean;
  /** Delay in milliseconds between reconnection attempts. Defaults to 2000. */
  reconnectInterval?: number;
  /** Pre-existing auth token to use on first connect (e.g. from a previous session). */
  token?: string;
  /** Custom storage backend for token persistence. Defaults to in-memory storage. */
  tokenStorage?: TokenStorage;
}

// --- Event Map ---

/** Maps each channel name to the event payload type emitted on that channel. */
export interface ArqitectEventMap {
  [Channel.BRAIN_THOUGHT]: ThoughtEvent;
  [Channel.BRAIN_ACTION]: ActionEvent;
  [Channel.BRAIN_RESPONSE]: ArqitectEnvelope;
  [Channel.BRAIN_AUDIO]: AudioEvent;
  [Channel.BRAIN_TASK]: { task: string; source?: string };
  [Channel.NERVE_RESULT]: NerveResultEvent;
  [Channel.NERVE_QUALIFICATION]: { nerves: NerveStatus[] };
  [Channel.NERVE_DETAILS]: NerveDetails;
  [Channel.SYSTEM_STATUS]: { status: string; reason?: string };
  [Channel.SYSTEM_STATS]: SystemStats;
  [Channel.SYSTEM_KILL]: { reason: string };
  [Channel.MEMORY_UPDATE]: unknown;
  [Channel.MEMORY_STATE]: MemoryState;
  [Channel.SENSE_CALIBRATION]: Record<string, SenseCalibration>;
  [Channel.SENSE_STATUS]: Record<string, SenseCalibration>;
  [Channel.SENSE_SAVED_CONFIG]: Record<string, string>;
  [Channel.BRAIN_CHECKLIST]: { items: Array<{ task: string; done: boolean }> };
  [Channel.SENSE_CONFIG]: { sense: string; key: string; value: string };
  [Channel.SENSE_SIGHT_FRAME]: {
    image?: string;
    image_b64?: string;
    source?: string;
    error?: string;
  };
  [Channel.SENSE_STT_RESULT]: { text: string };
  [Channel.MCP_TOOL_CALL]: {
    tool: string;
    args: unknown;
    result_preview?: string;
    elapsed?: number;
    error?: string;
  };
  connected: undefined;
  disconnected: undefined;
  reconnecting: number;
  error: Error;
  auth_ok: { token: string; user: AuthUser };
  token_refreshed: { token: string };
}
