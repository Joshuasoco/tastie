// Serves the site like a static host: /x/ -> x/index.html, unknown paths -> 404.html with status 404.
// Usage: node work/serve.cjs outputs/site 48716
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const root = path.resolve(process.argv[2]), port = Number(process.argv[3] ?? 48716);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".tgz": "application/gzip", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".xml": "application/xml" };
http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html"); } catch {}
  fs.readFile(file, (error, data) => {
    if (error) {
      const missing = path.join(root, "404.html");
      return fs.readFile(missing, (e2, page) => { res.writeHead(404, { "content-type": "text/html; charset=utf-8" }); res.end(e2 ? "Not found" : page); });
    }
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  });
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port} -> ${root}`));
