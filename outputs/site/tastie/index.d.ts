import type { ReactElement } from "react";

export type TastiePosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export interface ToasterProps {
  position?: TastiePosition;
  sound?: boolean;
  volume?: number;
  duration?: number | null;
  /** Hex color, `#rgb` or `#rrggbb`. Other values fall back to the default `#1b1b1b`. */
  fill?: string;
  /** `"hover"` shows only the title until the toast is hovered or focused. Default `"always"`. */
  expand?: "always" | "hover";
}
export interface TastieOptions extends ToasterProps {
  title: string;
  message?: string;
  cue?: "loading" | "success" | "error" | "delete" | "restored" | "retry" | "message";
  action?: { label: string; onClick: () => void };
}
export type TastieInput = string | TastieOptions;
export function Toaster(props?: ToasterProps): ReactElement;
type Notify = (input: TastieInput) => number;
export const tastie: {
  success: Notify;
  error: Notify;
  info: Notify;
  warning: Notify;
  loading: Notify;
  dismiss(id?: number): void;
  /** Sets measured progress (clamped to 0–100, rounded) on a live loading toast. Returns false if that toast was replaced, dismissed, or settled. */
  progress(id: number, percent: number): boolean;
  /** Settles a live loading toast as success or error. Returns false if that toast was replaced, dismissed, or already settled. */
  settle(id: number, kind: "success" | "error", input: TastieInput): boolean;
  promise<T>(task: PromiseLike<T>, states: {
    loading: TastieInput;
    success: TastieInput | ((result: T) => TastieInput);
    error: TastieInput | ((reason: unknown) => TastieInput);
  }): Promise<T>;
};
