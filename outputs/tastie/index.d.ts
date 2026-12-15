import type { ReactElement } from "react";

export type TastiePosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export type TastieCue = "loading" | "success" | "error" | "warning" | "delete" | "restored" | "retry" | "message";
/** How the status icon is drawn. `"classic"` (default) is a white glyph on a status-coloured disc; the others draw their own outline, with a triangle for warning and an octagon for error. */
export type TastieIconStyle = "classic" | "linear" | "bold" | "duo" | "fill" | "gestalt" | "3d" | "skeuomorphic" | "clay" | "illustrated" | "glassy";
/** A number is pixels; a string is any CSS length, such as `"4rem"` or `"calc(var(--header) + 8px)"`. */
export type TastieLength = number | string;
export interface ToasterProps {
  position?: TastiePosition;
  sound?: boolean;
  volume?: number;
  duration?: number | null;
  /** Hex color, `#rgb` or `#rrggbb`. Other values fall back to the default `#1b1b1b`. */
  fill?: string;
  /** `"hover"` shows the message on arrival, then only the title after the pointer has hovered and left; hover or focus reopens it. Default `"always"`. */
  expand?: "always" | "hover";
  /** Vibrate with each toast: Android's Vibration API, one system tap on iOS 18+ Safari. Default `false`. */
  haptics?: boolean;
  /** Distance from the viewport edges, for one side or all: clear a fixed header or tab bar. Default 26px. The phone's safe area is always added. */
  offset?: TastieLength | { top?: TastieLength; right?: TastieLength; bottom?: TastieLength; left?: TastieLength };
  /** How the status icon is drawn. Default `"classic"`. */
  iconStyle?: TastieIconStyle;
  /** `"bell"` draws a notification bell in place of the status glyph, in the same icon style. Default `"status"`. */
  icon?: "status" | "bell";
}
export interface TastieOptions extends ToasterProps {
  title: string;
  message?: string;
  cue?: TastieCue;
  action?: { label: string; onClick: () => void };
}
export type TastieInput = string | TastieOptions;
/** Any options to change on a live toast. Its type, ID, progress and repeat count stay. */
export type TastiePatch = Partial<TastieOptions>;
export function Toaster(props?: ToasterProps): ReactElement;
type Notify = (input: TastieInput) => number;
export const tastie: {
  success: Notify;
  error: Notify;
  info: Notify;
  warning: Notify;
  loading: Notify;
  dismiss(id?: number): void;
  /** Changes a live toast in place, without replaying its arrival, sound or haptics. A new `duration` restarts the countdown; other changes keep the time left. Returns false if that toast was replaced or dismissed. */
  update(id: number, patch: TastiePatch): boolean;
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
