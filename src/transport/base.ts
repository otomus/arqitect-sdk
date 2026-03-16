/**
 * Transport — abstract communication layer between SDK and brain backend.
 *
 * Implementations handle the actual protocol (WebSocket, HTTP polling, etc.)
 * while the SDK client remains transport-agnostic.
 */
export interface Transport {
  /** Open the connection to the backend. */
  connect(): void;

  /** Gracefully close the connection. */
  disconnect(): void;

  /**
   * Send a serialized message to the backend.
   *
   * @param data - JSON-encoded string payload
   * @throws If the transport is not connected
   */
  send(data: string): void;

  /**
   * Register a handler for incoming messages.
   *
   * @param handler - Called with the raw string payload of each received message
   */
  onMessage(handler: (data: string) => void): void;

  /**
   * Register a handler for successful connection events.
   *
   * @param handler - Called each time the transport establishes a connection
   */
  onOpen(handler: () => void): void;

  /**
   * Register a handler for connection close events.
   *
   * @param handler - Called each time the transport connection closes
   */
  onClose(handler: () => void): void;

  /**
   * Register a handler for transport-level errors.
   *
   * @param handler - Called with an Error describing the failure
   */
  onError(handler: (err: Error) => void): void;

  /** Whether the transport currently has an active connection. */
  readonly isConnected: boolean;
}
