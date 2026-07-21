const http = require("http");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const files = {
  "/api/attached/baseline": "/Users/dharmarajrathod/Downloads/Copy of Baseline Assessment Data and Analysis AY2025-26 - Baseline_Raw_Data.csv",
  "/api/attached/endline": "/Users/dharmarajrathod/Downloads/Prototype - Summative Assessment Analysis AY2025-26 - Endline_Raw_Data.csv",
  "/api/attached/ip": "/Users/dharmarajrathod/Downloads/Dharmaraj_Ulfa_IP_ Consolidated IP Data AY2025-26 - (Prototype)All_PM_CT_IP_Data (1).csv",
};

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const url = decodeURI(req.url.split("?")[0]);
  if (files[url]) return stream(files[url], res, "text/csv; charset=utf-8");

  const requested = url === "/" ? "/index.html" : url;
  const filePath = path.resolve(root, `.${requested}`);
  if (!filePath.startsWith(root)) return respond(res, 403, "Forbidden");
  stream(filePath, res, mime[path.extname(filePath)] || "application/octet-stream");
});

function stream(filePath, res, contentType) {
  fs.readFile(filePath, (error, data) => {
    if (error) return respond(res, 404, "Not found");
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
}

function respond(res, status, message) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(message);
}

const port = Number(process.env.PORT || 4173);
server.listen(port, () => {
  console.log(`PiJam dashboard running at http://localhost:${port}`);
});
