// Builds the local release candidate from the package source and points the website at it.
// Run from the repository root: node work/build-candidate.cjs
//
// outputs/tastie is the authority. This packs it with `npm pack` (reproducible: the same source gives the same bytes),
// then makes the website serve exactly those packed files:
//   outputs/site/tastie-<version>.tgz   the candidate download
//   outputs/site/tastie/                the copy the preview imports, replaced by the tarball's contents
//   outputs/site/release.json           stable and candidate versions, files and integrity, for the checks
// It refuses a version without a prerelease tag, so a local build can never pass for a release on npm, and it refuses
// to run if the published 0.4.0 archive no longer matches npm. It never publishes and never touches that archive.
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.join(__dirname, "..");
const source = path.join(root, "outputs/tastie");
const site = path.join(root, "outputs/site");
// The release on npm, with the integrity npm reports for it (npm view tastie@0.4.0 dist.integrity).
const STABLE = { version: "0.4.0", integrity: "sha512-14AWgbFppPwx3VCCw5DTiRkl/HTVH3/vXbUNLbylnoAXO7LccVcMYIGpA85TkjQCij/HqHrcQJF8a3VUl1FtvQ==" };

const integrity = file => "sha512-" + crypto.createHash("sha512").update(fs.readFileSync(file)).digest("base64");

const stableFile = path.join(site, `tastie-${STABLE.version}.tgz`);
if (integrity(stableFile) !== STABLE.integrity) throw new Error(`${path.relative(root, stableFile)} no longer matches npm's ${STABLE.version}. Restore it before building.`);

const { name, version } = JSON.parse(fs.readFileSync(path.join(source, "package.json"), "utf8"));
if (name !== "tastie") throw new Error(`Unexpected package name ${name}`);
if (!/^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/.test(version)) {
  throw new Error(`outputs/tastie/package.json has version ${version}. A local candidate needs a prerelease version such as 0.4.1-rc.0.`);
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "tastie-candidate-"));
try {
  const [packed] = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", scratch, "--cache", path.join(scratch, "cache")], { cwd: source, encoding: "utf8" }));
  const tarball = path.join(scratch, packed.filename);
  fs.copyFileSync(tarball, path.join(site, packed.filename));

  // Replace the site's copy with exactly what the tarball installs.
  const unpacked = path.join(scratch, "unpacked");
  fs.mkdirSync(unpacked);
  execFileSync("tar", ["-xzf", tarball, "-C", unpacked]);
  const copy = path.join(site, "tastie");
  fs.rmSync(copy, { recursive: true, force: true });
  fs.cpSync(path.join(unpacked, "package"), copy, { recursive: true });

  const manifest = {
    stable: { version: STABLE.version, file: `/tastie-${STABLE.version}.tgz`, integrity: STABLE.integrity, onNpm: true },
    candidate: {
      version, file: "/" + packed.filename, integrity: packed.integrity, onNpm: false,
      files: packed.files.map(f => ({ path: f.path, size: f.size, sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(copy, f.path))).digest("hex") })),
    },
  };
  fs.writeFileSync(path.join(site, "release.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Built ${packed.filename} (${packed.size} bytes, ${packed.integrity}) from outputs/tastie.`);
  console.log(`outputs/site/tastie now holds its ${packed.files.length} files. ${STABLE.version} archive unchanged. Nothing was published.`);
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
