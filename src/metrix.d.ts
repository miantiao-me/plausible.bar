export interface MetrixEnv {
  id?: string;
  title?: string;
  reason?: string;
  inputs?: Record<string, unknown>;
}

export interface MetrixEventPayload {
  type?: string;
  tag?: string;
}

declare global {
  const $metrix: {
    readonly platform?: string;
    readonly timeZone?: string;
    secret(name: string): string | undefined;
    invalidate(): void;
    openURL(url: string): void;
    togglePanel(): void;
    panel?: {
      open(): Promise<void>;
    };
    outputs?(): { notch?: string } | undefined;
    caniuse?(name: string): Promise<boolean>;
    system?(command: "app.locale"): Promise<string>;
  };
}
