import { describe, it, expect, vi, beforeEach } from "vitest";
import { SentientClient } from "../src/client.js";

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

  // Simulate connection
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

// Install mock before tests
let mockWs: MockWebSocket;
const OriginalWebSocket = globalThis.WebSocket;

beforeEach(() => {
  mockWs = new MockWebSocket();
  // @ts-expect-error — replacing global WebSocket with mock
  globalThis.WebSocket = class extends MockWebSocket {
    constructor() {
      super();
      // Copy the instance reference so tests can control it
      Object.assign(mockWs, this);
      Object.setPrototypeOf(mockWs, Object.getPrototypeOf(this));
      return mockWs;
    }
  };
});

describe("SentientClient", () => {
  it("should create a client with required options", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "test",
      capabilities: ["text"],
    });

    expect(client.clientId).toBe("test");
    expect(client.sessionId).toBeTruthy();
  });

  it("should use provided sessionId", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "test",
      capabilities: ["text"],
      sessionId: "my-session",
    });

    expect(client.sessionId).toBe("my-session");
  });

  it("should emit connected event on WebSocket open", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "test",
      capabilities: ["text"],
    });

    const handler = vi.fn();
    client.on("connected", handler);
    client.connect();
    mockWs.simulateOpen();

    expect(handler).toHaveBeenCalled();
  });

  it("should emit disconnected event on WebSocket close", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "test",
      capabilities: ["text"],
    });

    const handler = vi.fn();
    client.on("disconnected", handler);
    client.connect();
    mockWs.simulateOpen();
    mockWs.simulateClose();

    expect(handler).toHaveBeenCalled();
  });

  it("should send text messages as bridge-compatible task", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    client.connect();
    mockWs.simulateOpen();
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
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text", "audio"],
    });

    client.connect();
    mockWs.simulateOpen();
    client.send({
      media: [{ type: "audio", data: "base64audio", mime: "audio/webm" }],
    });

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "voice",
        audio_b64: "base64audio",
        mime: "audio/webm",
      }),
    );
  });

  it("should send image messages as bridge-compatible image", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text", "image"],
    });

    client.connect();
    mockWs.simulateOpen();
    client.send({
      text: "What is this?",
      media: [{ type: "image", data: "base64img", mime: "image/jpeg" }],
    });

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({
        type: "image",
        image_b64: "base64img",
        prompt: "What is this?",
      }),
    );
  });

  it("should route brain:response events to listeners", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    const handler = vi.fn();
    client.on("brain:response", handler);
    client.connect();
    mockWs.simulateOpen();

    mockWs.simulateMessage({
      channel: "brain:response",
      data: {
        message: "Hello!",
        markdown: false,
        tone: "neutral",
      },
    });

    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        content: {
          text: "Hello!",
          markdown: false,
          tone: "neutral",
        },
      }),
    );
  });

  it("should route brain:thought events to listeners", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    const handler = vi.fn();
    client.on("brain:thought", handler);
    client.connect();
    mockWs.simulateOpen();

    mockWs.simulateMessage({
      channel: "brain:thought",
      data: { stage: "routing", task: "find weather" },
    });

    expect(handler).toHaveBeenCalledWith({
      stage: "routing",
      task: "find weather",
    });
  });

  it("should call onAny handler for all events", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    const handler = vi.fn();
    client.onAny(handler);
    client.connect();
    mockWs.simulateOpen();

    mockWs.simulateMessage({
      channel: "system:stats",
      data: { cpuLoad: 0.5, memoryUsed: 60 },
    });

    expect(handler).toHaveBeenCalledWith("system:stats", { cpuLoad: 0.5, memoryUsed: 60 });
  });

  it("should return unsubscribe function from on()", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    const handler = vi.fn();
    const unsub = client.on("brain:thought", handler);
    client.connect();
    mockWs.simulateOpen();

    unsub();

    mockWs.simulateMessage({
      channel: "brain:thought",
      data: { stage: "routing" },
    });

    expect(handler).not.toHaveBeenCalled();
  });

  it("should send peek requests", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    client.connect();
    mockWs.simulateOpen();
    client.requestSightPeek("camera");

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "peek", source: "camera" }),
    );
  });

  it("should send sense config updates", () => {
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    client.connect();
    mockWs.simulateOpen();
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
    const client = new SentientClient({
      url: "ws://localhost:3000",
      clientId: "dashboard",
      capabilities: ["text"],
    });

    client.connect();
    mockWs.simulateOpen();
    client.kill("Testing shutdown");

    expect(mockWs.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "kill", reason: "Testing shutdown" }),
    );
  });
});
