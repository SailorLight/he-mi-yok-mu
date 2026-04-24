const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || (process.env.RENDER ? "0.0.0.0" : "127.0.0.1");
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "flows.json");
const PUBLIC_FILES = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/styles.css", "styles.css"],
  ["/app.js", "app.js"],
]);

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, "[]", "utf8");
  }
}

async function readFlows() {
  await ensureDataFile();
  const text = await fs.readFile(DATA_FILE, "utf8");
  try {
    return JSON.parse(text);
  } catch {
    return [];
  }
}

async function writeFlows(flows) {
  await ensureDataFile();
  await fs.writeFile(DATA_FILE, JSON.stringify(flows, null, 2), "utf8");
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        request.destroy();
        reject(new Error("Body too large"));
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    request.on("error", reject);
  });
}

function publicUrl(request, flowId) {
  const host = request.headers.host;
  const protocol = request.headers["x-forwarded-proto"] || "http";
  return `${protocol}://${host}/istek/${flowId}`;
}

function normalizeQuestions(questions) {
  return Array.isArray(questions)
    ? questions.map((question) => String(question).trim()).filter(Boolean).slice(0, 30)
    : [];
}

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/flows") {
    const flows = await readFlows();
    sendJson(response, 200, flows);
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/flows") {
    const body = await readBody(request);
    const questions = normalizeQuestions(body.questions);

    if (!questions.length) {
      sendJson(response, 400, { error: "En az bir soru gerekli." });
      return;
    }

    const flow = {
      id: crypto.randomUUID().slice(0, 8),
      title: String(body.title || "Yilbasi soru akisi").slice(0, 80),
      questions,
      answers: Array.from({ length: questions.length }, () => null),
      sender: String(body.sender || "").slice(0, 40),
      receiver: String(body.receiver || "").slice(0, 40),
      createdAt: Date.now(),
      answeredAt: null,
    };

    const flows = await readFlows();
    flows.unshift(flow);
    await writeFlows(flows);
    sendJson(response, 201, { ...flow, link: publicUrl(request, flow.id) });
    return;
  }

  const flowMatch = url.pathname.match(/^\/api\/flows\/([a-zA-Z0-9-]+)$/);
  if (request.method === "GET" && flowMatch) {
    const flows = await readFlows();
    const flow = flows.find((item) => item.id === flowMatch[1]);
    if (!flow) {
      sendJson(response, 404, { error: "Akis bulunamadi." });
      return;
    }
    sendJson(response, 200, flow);
    return;
  }

  const answerMatch = url.pathname.match(/^\/api\/flows\/([a-zA-Z0-9-]+)\/answers$/);
  if (request.method === "POST" && answerMatch) {
    const body = await readBody(request);
    const questionIndex = Number(body.questionIndex);
    const flows = await readFlows();
    const flowIndex = flows.findIndex((item) => item.id === answerMatch[1]);

    if (flowIndex === -1 || !Number.isInteger(questionIndex)) {
      sendJson(response, 404, { error: "Akis veya soru bulunamadi." });
      return;
    }

    const flow = flows[flowIndex];
    if (questionIndex < 0 || questionIndex >= flow.questions.length) {
      sendJson(response, 400, { error: "Soru sirasi hatali." });
      return;
    }

    flow.answers[questionIndex] = {
      answer: "He",
      answeredAt: Date.now(),
    };
    flow.answeredAt = Date.now();
    flows[flowIndex] = flow;
    await writeFlows(flows);
    sendJson(response, 200, flow);
    return;
  }

  if (request.method === "DELETE" && url.pathname === "/api/flows") {
    await writeFlows([]);
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 404, { error: "Bulunamadi." });
}

async function serveStatic(response, pathname) {
  const fileName = PUBLIC_FILES.get(pathname) || (pathname.startsWith("/istek/") ? "index.html" : null);
  if (!fileName) {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Bulunamadi.");
    return;
  }

  const filePath = path.join(ROOT, fileName);
  const ext = path.extname(fileName);
  const type = ext === ".css" ? "text/css" : ext === ".js" ? "text/javascript" : "text/html";
  const file = await fs.readFile(filePath);
  response.writeHead(200, { "content-type": `${type}; charset=utf-8` });
  response.end(file);
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }
    await serveStatic(response, url.pathname);
  } catch (error) {
    sendJson(response, 500, { error: error.message || "Sunucu hatasi." });
  }
});

server.listen(PORT, HOST, () => {
  const visibleHost = HOST === "0.0.0.0" ? "127.0.0.1" : HOST;
  console.log(`He mi Yok mu calisiyor: http://${visibleHost}:${PORT}`);
});
