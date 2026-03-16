/** WebSocket transport — works in browser (native WebSocket) and Node.js. */

import type { Transport } from "./base.js";

/** Configuration for the WebSocket transport. */
export interface WebSocketTransportOptions {
  /** WebSocket server URL (e.g. "ws://localhost:3000"). */
  url: string;
  /** Whether to automatically reconnect after an unintentional close. */
  autoReconnect: boolean;
  /** Delay in milliseconds between reconnection attempts. */
  reconnectInterval: number;
}

/**
 * WebSocket-based transport implementation.
 *
 * Manages a single WebSocket connection with optional automatic reconnection.
 * Works with both the browser-native WebSocket API and Node.js equivalents.
 */
export class WebSocketTransport implements Transport {
  private ws: WebSocket | null = null;
  private messageHandler: ((data: string) => void) | null = null;
  private openHandler: (() => void) | null = null;
  private closeHandler: (() => void) | null = null;
  private errorHandler: ((err: Error) => void) | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;

  constructor(private readonly options: WebSocketTransportOptions) {}

  /** Whether the underlying WebSocket is in the OPEN ready-state. */
  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** Open a new WebSocket connection to the configured URL. */
  connect(): void {
    this.intentionalClose = false;
    this.createConnection();
  }

  /** Close the connection and cancel any pending reconnection. */
  disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /**
   * Send a string payload over the WebSocket.
   *
   * @param data - Serialized message to send
   * @throws {Error} If the WebSocket is not in the OPEN state
   */
  send(data: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not connected");
    }
    this.ws.send(data);
  }

  /** @inheritdoc */
  onMessage(handler: (data: string) => void): void {
    this.messageHandler = handler;
  }

  /** @inheritdoc */
  onOpen(handler: () => void): void {
    this.openHandler = handler;
  }

  /** @inheritdoc */
  onClose(handler: () => void): void {
    this.closeHandler = handler;
  }

  /** @inheritdoc */
  onError(handler: (err: Error) => void): void {
    this.errorHandler = handler;
  }

  private createConnection(): void {
    try {
      this.ws = new WebSocket(this.options.url);
    } catch (err) {
      this.errorHandler?.(err instanceof Error ? err : new Error(String(err)));
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.openHandler?.();
    };

    this.ws.onmessage = (event: MessageEvent) => {
      const data = typeof event.data === "string" ? event.data : String(event.data);
      this.messageHandler?.(data);
    };

    this.ws.onclose = () => {
      this.closeHandler?.();
      if (!this.intentionalClose) {
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = () => {
      this.errorHandler?.(new Error("WebSocket error"));
    };
  }

  private scheduleReconnect(): void {
    if (!this.options.autoReconnect || this.intentionalClose) return;
    if (this.reconnectTimer) return;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.createConnection();
    }, this.options.reconnectInterval);
  }
}
