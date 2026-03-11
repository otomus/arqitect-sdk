/** Transport interface — abstracts the connection layer between SDK and brain. */

export interface Transport {
  connect(): void;
  disconnect(): void;
  send(data: string): void;
  onMessage(handler: (data: string) => void): void;
  onOpen(handler: () => void): void;
  onClose(handler: () => void): void;
  onError(handler: (err: Error) => void): void;
  readonly isConnected: boolean;
}
