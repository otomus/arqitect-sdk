import { describe, it, expect, vi, beforeEach } from "vitest";
import { SentientClient } from "../src/client.js";
import {
  clientOptionsFactory,
  mediaItemFactory,
  bridgeMessageFactory,
  bridgeResponseFactory,
  thoughtEventFactory,
  systemStatsFactory,
} from "./factories.js";

// Mock WebSocket since we're in Node.js test environment
class MockWebSocket {
  static OPEN = 1;
  static CLOSED = 3;
  readyState = MockWebSocket.OPEN;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  send = vi.fn();
  close = vi.fn(() => {
    this.readyState = MockWebSocket.CLOSED;
  });

  simulateOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  simulateMessage(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) });
  }

  simulateClose() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }
}

let mockWs: MockWebSocket;

beforeEach(() => {
  mockWs = new MockWebSocket();
  // @ts-expect-error — replacing global WebSocket with mock
  globalThis.WebSocket = class extends MockWebSocket {
    constructor() {
      super();
      Object.assign(mockWs, this);
      Object.setPrototypeOf(mockWs, Object.getPrototypeOf(this));
      return mockWs;
    }
  };
});

function createConnectedClient(
  overrides: Partial<Parameters<typeof SentientClient>[0]> = {},
): SentientClient {
  const client = new SentientClient(clientOptionsFactory.build(overrides));
  client.connect();
  mockWs.simulateOpen();
  return client;
}

describe("SentientClient", () => {
  it("should create a client with required options", () => {
    const opts = clientOptionsFactory.build({ clientId: "test" });
    const client = new SentientClient(opts);

    expect(client.clientId).toBe("test");
    expect(client.sessionId).toBeTruthy();
  });

  it("should use provided sessionId", () => {
    const opts = clientOptionsFactory.build({ sessionId: "my-session" });
    const client = new SentientClient(opts);

    expect(client.sessionId).toBe("my-session");
  });

  it("should emit connected event on WebSocket open", () => {
    const client = new SentientClient(clientOptionsFactory.build());
    const handler = vi.fn();
    client.on("connected", handler);
    client.connect();
    mockWs.simulateOpen();

    expect(handler).toHaveBeenCalled();
  });

  it("should emit disconnected event on WebSocket close", () => {
    const client = createConnectedClient();
    const handler = vi.fn();
    client.on("disconnected", handler);
    mockWs.simulateClose();

    expect(handler).toHaveBeenCalled();
  });

  it("should send text messages as bridge-compatible task", () => {
    const client = createConnectedClient({ clientId: "dashboard" });
    client.send("Hello brain");

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "task",
        task: "Hello brain",
        source: "dashboard",
        user_id: "",
      }),
    );
  });

  it("should send voice messages as bridge-compatible voice", () => {
    const voiceMedia = mediaItemFactory.build({
      type: "audio",
      data: "base64audio",
      mime: "audio/webm",
    });
    const client = createConnectedClient({ capabilities: ["text", "audio"] });
    client.send({ media: [voiceMedia] });

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "voice",
        audio_b64: "base64audio",
        mime: "audio/webm",
      }),
    );
  });

  it("should send image messages as bridge-compatible image", () => {
    const imageMedia = mediaItemFactory.build({
      type: "image",
      data: "base64img",
      mime: "image/jpeg",
    });
    const client = createConnectedClient({ capabilities: ["text", "image"] });
    client.send({ text: "What is this?", media: [imageMedia] });

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "image",
        image_b64: "base64img",
        prompt: "What is this?",
      }),
    );
  });

  it("should route brain:response events to listeners", () => {
    const client = createConnectedClient();
    const handler = vi.fn();
    client.on("brain:response", handler);

    const responseData = bridgeResponseFactory.build({
      message: "Hello!",
      markdown: false,
      tone: "neutral",
    });
    mockWs.simulateMessage(
      bridgeMessageFactory.build({ channel: "brain:response", data: responseData }),
    );

    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        content: { text: "Hello!", markdown: false, tone: "neutral" },
      }),
    );
  });

  it("should route brain:thought events to listeners", () => {
    const client = createConnectedClient();
    const handler = vi.fn();
    client.on("brain:thought", handler);

    const thought = thoughtEventFactory.build({ stage: "routing", task: "find weather" });
    mockWs.simulateMessage(
      bridgeMessageFactory.build({ channel: "brain:thought", data: thought }),
    );

    expect(handler).toHaveBeenCalledWith({ stage: "routing", task: "find weather" });
  });

  it("should call onAny handler for all events", () => {
    const client = createConnectedClient();
    const handler = vi.fn();
    client.onAny(handler);

    const stats = systemStatsFactory.build({ cpuLoad: 0.5, memoryUsed: 60 });
    mockWs.simulateMessage(
      bridgeMessageFactory.build({ channel: "system:stats", data: stats }),
    );

    expect(handler).toHaveBeenCalledWith("system:stats", expect.objectContaining({ cpuLoad: 0.5 }));
  });

  it("should return unsubscribe function from on()", () => {
    const client = createConnectedClient();
    const handler = vi.fn();
    const unsub = client.on("brain:thought", handler);

    unsub();

    const thought = thoughtEventFactory.build();
    mockWs.simulateMessage(
      bridgeMessageFactory.build({ channel: "brain:thought", data: thought }),
    );

    expect(handler).not.toHaveBeenCalled();
  });

  it("should send peek requests", () => {
    const client = createConnectedClient();
    client.requestSightPeek("camera");

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "peek", source: "camera" }),
    );
  });

  it("should send sense config updates", () => {
    const client = createConnectedClient();
    client.setSenseConfig("hearing", "tts_voice", "samantha");

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "sense_config",
        sense: "hearing",
        key: "tts_voice",
        value: "samantha",
      }),
    );
  });

  it("should send kill command", () => {
    const client = createConnectedClient();
    client.kill("Testing shutdown");

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "kill", reason: "Testing shutdown" }),
    );
  });
});
