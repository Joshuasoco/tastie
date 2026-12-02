import { tastie, Toaster, type TastieOptions } from "tastie";
const options: TastieOptions = { title: "Saved", position: "bottom-center", duration: null, cue: "restored" };
tastie.dismiss(tastie.success(options));
const upload = tastie.loading("Uploading");
const active: boolean = tastie.progress(upload, 42);
if (active) tastie.settle(upload, "success", options);
const saved: Promise<number> = tastie.promise(Promise.resolve(2), {
  loading: "Saving", success: n => String(n * 2), error: err => String(err),
});
void saved;
void Toaster;
