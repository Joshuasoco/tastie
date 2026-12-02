function workflow() {
  const current = mainCopy();
  const success = { icon: "check", cue: "success" };
  const error = { icon: "error", cue: "error", action: "Retry", target: "retrying" };
  const retrying = { icon: "pending", cue: "retry", next: "success" };

  if (active === "upload") {
    return {
      label: "Upload file",
      start: "loading",
      steps: {
        loading: { title: "Uploading file", icon: "pending", cue: "loading", next: outcome.value },
        success: { ...withDefaultTitle(uploadCopy.success, presets.upload.title), ...success },
        error: { ...withDefaultTitle(uploadCopy.error, failure.title), ...error },
        retrying: { ...retrying, title: "Retrying upload" },
      },
    };
  }

  if (active === "delete") {
    return {
      label: "Delete file",
      start: "delete",
      steps: {
        delete: { ...current, icon: "delete", cue: "delete", action: "Undo", target: "restored" },
        restored: { ...restored, icon: "check", cue: "restored" },
      },
    };
  }

  return {
    label: "Try payment",
    start: "error",
    steps: {
      error: { ...current, ...error },
      retrying: { ...retrying, title: "Retrying payment" },
      success: { ...paid, ...success },
    },
  };
}

