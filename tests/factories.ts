/**
 * Test factories for building typed SDK objects.
 *
 * Uses fishery to provide builder-pattern factories with sensible defaults.
 * Override any field via `build({ field: value })` or use transient params
 * for computed variations.
 */

import { Factory } from "fishery";
import type {
  ArqitectClientOptions,
  MediaItem,
  Location,
  MessageContent,
  ArqitectEnvelope,
  EnvelopeContent,
  EnvelopeMedia,
  EnvelopeRich,
  ThoughtEvent,
  ActionEvent,
  AudioEvent,
  NerveResultEvent,
  NerveStatus,
  NerveDetails,
  SystemStats,
  SenseCalibration,
  MemoryState,
  Card,
  Poll,
  Action,
} from "../src/types.js";

// --- Input Factories ---

export const clientOptionsFactory = Factory.define<ArqitectClientOptions>(({ sequence }) => ({
  url: "ws://localhost:3000",
  clientId: `client-${sequence}`,
  capabilities: ["text"],
}));

export const mediaItemFactory = Factory.define<MediaItem>(() => ({
  type: "image",
  data: "base64encodeddata",
  mime: "image/png",
}));

export const locationFactory = Factory.define<Location>(() => ({
  latitude: 32.0853,
  longitude: 34.7818,
  name: "Tel Aviv",
}));

export const messageContentFactory = Factory.define<MessageContent>(() => ({
  text: "Hello brain",
}));

// --- Envelope Factories ---

export const envelopeContentFactory = Factory.define<EnvelopeContent>(() => ({
  text: "Hello from brain",
  markdown: false,
  tone: "neutral",
}));

export const envelopeMediaFactory = Factory.define<EnvelopeMedia>(() => ({
  audio: { data: "base64audio", mime: "audio/aiff" },
}));

export const cardFactory = Factory.define<Card>(() => ({
  title: "Card Title",
  body: "Card body text",
}));

export const pollFactory = Factory.define<Poll>(() => ({
  name: "Favorite color?",
  options: ["Red", "Blue", "Green"],
}));

export const actionFactory = Factory.define<Action>(({ sequence }) => ({
  label: `Action ${sequence}`,
  value: `action-${sequence}`,
}));

export const envelopeRichFactory = Factory.define<EnvelopeRich>(() => ({
  location: locationFactory.build(),
}));

export const envelopeFactory = Factory.define<ArqitectEnvelope>(() => ({
  content: envelopeContentFactory.build(),
}));

// --- Event Factories ---

export const thoughtEventFactory = Factory.define<ThoughtEvent>(() => ({
  stage: "routing",
  task: "find weather",
}));

export const actionEventFactory = Factory.define<ActionEvent>(() => ({
  nerve: "web-search",
  args: '{"query": "weather"}',
}));

export const audioEventFactory = Factory.define<AudioEvent>(() => ({
  audio_b64: "base64audio",
  audio_mime: "audio/aiff",
}));

export const nerveResultEventFactory = Factory.define<NerveResultEvent>(() => ({
  nerve: "web-search",
  output: "The weather is sunny.",
}));

export const nerveStatusFactory = Factory.define<NerveStatus>(({ sequence }) => ({
  name: `nerve-${sequence}`,
  score: 0.95,
  qualified: true,
  status: "pass",
  tools: ["search", "browse"],
  iteration: 1,
  max_iterations: 3,
}));

export const nerveDetailsFactory = Factory.define<NerveDetails>(({ sequence }) => ({
  name: `nerve-${sequence}`,
  description: "A test nerve",
  role: "assistant",
  system_prompt: "You are a helpful assistant.",
  examples: [{ input: "hello", output: "hi there" }],
  tools: ["search"],
  total_invocations: 100,
  successes: 95,
  failures: 5,
  score: 0.95,
  qualified: true,
}));

export const systemStatsFactory = Factory.define<SystemStats>(() => ({
  cpuLoad: 0.45,
  memoryUsed: 4096,
  totalMem: 16384,
  freeMem: 12288,
  uptime: 86400,
}));

export const senseCalibrationFactory = Factory.define<SenseCalibration>(() => ({
  available: true,
  status: "ready",
}));

export const memoryStateFactory = Factory.define<MemoryState>(() => ({
  session: { task: "weather lookup" },
  conversation: [
    { role: "user", content: "What's the weather?" },
    { role: "assistant", content: "It's sunny." },
  ],
}));

// --- Bridge Message Factories ---
// These produce raw bridge.js payloads (pre-envelope) for simulating WebSocket messages.

interface BridgeMessage {
  channel: string;
  data: unknown;
}

export const bridgeMessageFactory = Factory.define<BridgeMessage>(() => ({
  channel: "brain:response",
  data: {},
}));

interface BridgeResponse {
  message: string;
  markdown: boolean;
  tone: string;
  source?: string;
  chat_id?: string;
  media?: Record<string, unknown>;
  location?: Record<string, unknown>;
  card?: Record<string, unknown>;
  poll?: Record<string, unknown>;
  actions?: Array<Record<string, unknown>>;
  reactions?: string[];
  react_to?: string;
}

export const bridgeResponseFactory = Factory.define<BridgeResponse>(() => ({
  message: "Hello from brain!",
  markdown: false,
  tone: "neutral",
}));

// --- Auth Helpers ---

/**
 * Build a fake JWT with the given payload.
 * Uses a standard header and a dummy signature — suitable for testing
 * client-side decode logic only (not signature verification).
 *
 * @param payload - Claims to encode in the JWT body
 * @returns A three-segment JWT string
 */
export function buildTestJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.test-signature`;
}
