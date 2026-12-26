export type OpenMode = "flyout" | "dialog" | "window" | "fullscreen";

export interface MetrixEnv {
  id?: string;
  title?: string;
  reason?: string;
  openMode?: OpenMode;
  viewport?: { width: number };
  inputs?: Record<string, unknown>;
}

export interface MetrixEventPayload {
  type?: string;
  id?: string;
  tag?: string;
}

export interface MetrixOutputs {
  notch?: string;
}

declare global {
  const $metrix: {
    readonly platform?: string;
    readonly timeZone?: string;
    readonly panel?: {
      open(): Promise<unknown>;
    };
    readonly settings?: {
      open(options?: {
        section?: "inputs" | "privacy" | "presentation" | "inbox";
      }): Promise<unknown>;
    };
    readonly notch?: {
      setState(state: "expanded" | "collapsed", options?: { durationMs?: number }): Promise<string>;
    };
    secret(name: string): string | undefined;
    invalidate(): void;
    openURL(url: string): void;
    togglePanel(): void;
    outputs?(): MetrixOutputs;
    caniuse?(name: string): Promise<boolean>;
    system?(command: "app.locale"): Promise<string>;
  };
}
