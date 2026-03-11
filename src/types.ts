/** Sentient SDK type definitions — mirrors the Sentient Message Protocol (SMP). */

// --- Channels ---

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

export type ChannelName = (typeof Channel)[keyof typeof Channel];

// --- Capabilities ---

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

export type MediaType = "image" | "audio" | "video" | "document" | "sticker";

export interface MediaItem {
  type: MediaType;
  data: string; // base64 encoded
  mime: string;
  name?: string;
}

// --- Location ---

export interface Location {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

// --- Input: Client → Brain ---

export interface MessageContent {
  text?: string;
  media?: MediaItem[];
  location?: Location;
}

export interface MessageContext {
  clientId: string;
  sessionId: string;
  userId?: string;
  userName?: string;
  replyTo?: string;
  capabilities: Capability[];
}

export interface SentientMessage {
  id: string;
  timestamp: string;
  content: MessageContent;
  context: MessageContext;
}

// --- Output: Brain → Client ---

export type Tone = "casual" | "enthusiastic" | "professional" | "empathetic" | "neutral" | "formal";

export interface Contact {
  name: string;
  phone?: string;
  vcard?: string;
}

export interface Poll {
  name: string;
  options: string[];
  selectableCount?: number;
}

export interface Card {
  title: string;
  body: string;
  footer?: string;
}

export interface Action {
  label: string;
  value: string;
}

export interface EnvelopeContent {
  text: string;
  markdown: boolean;
  tone: Tone;
}

export interface EnvelopeMedia {
  gifUrl?: string;
  audio?: { data: string; mime: string };
  image?: { data: string; mime: string; path?: string };
  sticker?: { data: string };
  document?: { data: string; mime: string; name?: string };
}

export interface EnvelopeRich {
  location?: Location;
  contacts?: Contact[];
  poll?: Poll;
  card?: Card;
  actions?: Action[];
  reactions?: string[];
  reactTo?: string;
}

export interface SentientEnvelope {
  id?: string;
  replyTo?: string;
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

export interface ThoughtEvent {
  stage: string;
  task?: string;
  nerve?: string;
}

export interface ActionEvent {
  nerve: string;
  args?: string;
}

export interface AudioEvent {
  audio_b64: string;
  audio_mime: string;
  source?: string;
  chat_id?: string;
}

export interface NerveResultEvent {
  nerve: string;
  output: string;
}

export interface NerveStatus {
  name: string;
  score: number;
  qualified: boolean | null;
  status: "pass" | "fail" | "testing" | "unknown";
  tools: string[];
  iteration: number;
  max_iterations: number;
}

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

export interface SystemStats {
  cpuLoad: number;
  memoryUsed: number;
  totalMem: number;
  freeMem: number;
  uptime: number;
}

export interface SenseCapability {
  available: boolean;
  error?: string;
}

export interface SenseActionNeeded {
  sense: string;
  key: string;
  prompt: string;
  options: string[];
  options_detailed?: Array<{ value: string; label: string }>;
}

export interface SenseCalibration {
  status?: string;
  available: boolean;
  error?: string;
  capabilities?: Record<string, SenseCapability>;
  user_action_needed?: SenseActionNeeded[];
  [key: string]: unknown;
}

export interface MemoryEpisode {
  task: string;
  nerve: string;
  success: boolean;
  timestamp?: string;
}

export interface MemoryFact {
  key: string;
  value: string;
  source?: string;
}

export interface MemoryState {
  session: Record<string, string>;
  conversation: Array<{ role: string; content: string }>;
  episodes?: MemoryEpisode[];
  facts?: MemoryFact[];
}

// --- Client Options ---

export interface SentientClientOptions {
  url: string;
  clientId: string;
  capabilities: Capability[];
  sessionId?: string;
  userId?: string;
  userName?: string;
  autoReconnect?: boolean;
  reconnectInterval?: number;
}

// --- Event Map ---

export interface SentientEventMap {
  [Channel.BRAIN_THOUGHT]: ThoughtEvent;
  [Channel.BRAIN_ACTION]: ActionEvent;
  [Channel.BRAIN_RESPONSE]: SentientEnvelope;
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
}
