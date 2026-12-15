// Type check for tastie 0.4.0's declarations: run ../tastie-consumer/node_modules/.bin/tsc -p . from this folder.
import { tastie, Toaster, type TastieIconStyle, type TastiePatch } from "tastie";

const id = tastie.warning({ title: "Storage almost full", cue: "warning", icon: "bell", iconStyle: "duo" });
const live: boolean = tastie.update(id, { title: "Storage full", duration: null, fill: "#7f1d1d" });
const patch: TastiePatch = { message: "Free up space", action: { label: "Manage", onClick: () => {} } };
tastie.update(id, patch);
const styles: TastieIconStyle[] = ["classic", "linear", "bold", "duo", "fill", "gestalt", "3d", "skeuomorphic", "clay", "illustrated", "glassy"];

export const App = () => (
  <>
    <Toaster offset={{ top: 84, bottom: "calc(var(--tab-bar) + 12px)" }} iconStyle="glassy" icon="bell" />
    <Toaster offset={16} />
  </>
);

// @ts-expect-error An unknown icon style.
tastie.info({ title: "x", iconStyle: "neon" });
// @ts-expect-error The title must stay a string.
tastie.update(id, { title: 4 });
// @ts-expect-error update needs a patch.
tastie.update(id);
// @ts-expect-error icon is "status" or "bell".
tastie.info({ title: "x", icon: "star" });

void live;
void styles;
