# Tastie release-readiness review

Act as the senior frontend engineer reviewing Tastie for its next release. Joshua wants to know what users would gain most from improving performance, UI, accessibility, security, or the range of toasts. Deliver a prioritized engineering recommendation. This assignment is a review. Keep the project files intact and leave publishing and deployment to Joshua.

Work from the current local workspace. Review the React library in `outputs/tastie/`, the downloadable tarball, the Studio in `outputs/toast-studio.html`, and the relevant fixtures and checks in `work/`. Treat earlier findings as leads to verify. Distinguish what happens in the Studio, in each generated snippet, and in an app that installs the package.

1. Follow a new user's install path. Compare the npm registry release and local download with the generated Upload example. Identify the first incompatible call, the user-visible consequence, and the smallest correction that makes the instructions work today.
2. Trace one upload from loading through dismissal and settlement, then consider another notification arriving while Undo is available. Assess the value and compatibility cost of an opt-in queue. Compare an Autosave preset with the seven existing workflows and say whether it earns its place.
3. Review the mobile preset selector, close-button hit area, keyboard focus during dismissal, reduced-motion behavior, and feedback after a preset cannot be persisted. Cite concrete selectors, handlers, or observed interactions.
4. Inspect typing in the editor with the Standalone export selected and frequent progress updates in the React package. Use a small local measurement if feasible. Describe the environment and workload for any numbers. Recommend optimization only where the evidence justifies it.
5. Review how imported preset fields, caller-supplied colors, and generated code cross trust boundaries. Explain what a less-trusted source would need to control and the practical effect. Use source inspection and defensive checks with ordinary inputs.

Return the highest-impact finding first. For each material finding, give its priority, the affected user, a file and line or artifact reference, the smallest fix, and a practical acceptance check. Distinguish observed behavior from source-based inference and product suggestions. Close with what Joshua should fix before sharing the package, what belongs in the next release, and what can wait. Report your result through Orca.
