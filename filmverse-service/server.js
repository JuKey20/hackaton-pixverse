import http from "node:http";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

const PORT = Number(process.env.FILMVERSE_SERVICE_PORT || 5174);
const GENERATED_DIR = path.join(projectRoot, "assets", "generated");
const JOBS_PATH = path.join(__dirname, "jobs.json");

const ALLOWED_ASPECT_RATIOS = new Set(["16:9", "4:3", "1:1", "3:4", "9:16", "21:9", "3:2", "2:3"]);
const ALLOWED_QUALITIES = new Set(["360p", "540p", "720p", "1080p"]);

const jobs = await loadJobs();

function json(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(payload);
}

function text(res, statusCode, body) {
  res.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}

function safeIdPart(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

function pickPixverseCommand() {
  const configured = process.env.PIXVERSE_CMD;
  if (configured && configured.trim()) return configured.trim();
  return "pixverse";
}

function runPixverse(args, { timeoutMs } = {}) {
  const cmd = pickPixverseCommand();
  return new Promise((resolve, reject) => {
    const spawnConfig =
      process.platform === "win32"
        ? { command: "cmd.exe", args: ["/d", "/s", "/c", cmd, ...args] }
        : { command: cmd, args };

    const child = spawn(spawnConfig.command, spawnConfig.args, { windowsHide: true });
    const stdoutChunks = [];
    const stderrChunks = [];
    let killed = false;

    const timer =
      typeof timeoutMs === "number" && timeoutMs > 0
        ? setTimeout(() => {
            killed = true;
            child.kill("SIGKILL");
          }, timeoutMs)
        : null;

    child.stdout.on("data", (d) => stdoutChunks.push(d));
    child.stderr.on("data", (d) => stderrChunks.push(d));

    child.on("error", (err) => {
      if (timer) clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      const stdout = Buffer.concat(stdoutChunks).toString("utf8");
      const stderr = Buffer.concat(stderrChunks).toString("utf8");

      if (killed) {
        reject(new Error(`PixVerse CLI timeout after ${timeoutMs}ms`));
        return;
      }

      if (code !== 0) {
        reject(new Error(`PixVerse CLI failed (exit ${code}). ${stderr || stdout}`.trim()));
        return;
      }

      resolve({ stdout, stderr });
    });
  });
}

async function loadJobs() {
  try {
    const raw = await fs.readFile(JOBS_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function persistJobs() {
  await fs.writeFile(JOBS_PATH, JSON.stringify(jobs, null, 2), "utf8");
}

function parseJsonStdout(stdout) {
  const trimmed = String(stdout || "").trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const line = trimmed
      .split("\n")
      .map((l) => l.trim())
      .reverse()
      .find((l) => l.startsWith("{") && l.endsWith("}"));
    if (!line) return null;
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }
}

function extractVideoId(obj) {
  if (!obj || typeof obj !== "object") return null;
  return obj.video_id || obj.id || obj.task_id || obj.videoId || obj.taskId || null;
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

async function moveFile(sourcePath, targetPath) {
  await ensureDir(path.dirname(targetPath));
  try {
    await fs.rename(sourcePath, targetPath);
  } catch {
    const data = await fs.readFile(sourcePath);
    await fs.writeFile(targetPath, data);
    await fs.unlink(sourcePath).catch(() => null);
  }
}

async function findNewestMp4(dirPath) {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const candidates = [];
  for (const ent of entries) {
    if (!ent.isFile()) continue;
    if (!ent.name.toLowerCase().endsWith(".mp4")) continue;
    const abs = path.join(dirPath, ent.name);
    const st = await fs.stat(abs);
    candidates.push({ abs, mtimeMs: st.mtimeMs });
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.abs || null;
}

async function checkAuth() {
  const { stdout } = await runPixverse(["auth", "status", "--json"], { timeoutMs: 15000 });
  const parsed = parseJsonStdout(stdout);
  return parsed || { ok: true };
}

async function startGenerateJob(input) {
  const prompt = String(input.prompt || "").trim();
  const duration = Number(input.duration);
  const aspectRatio = String(input.aspectRatio || "16:9");
  const quality = String(input.quality || "720p");
  const model = String(input.model || "v6");

  const nodeId = safeIdPart(input.nodeId || "custom");
  const mode = input.mode === "replace" ? "replace" : "append";
  const segmentIndex = Number.isFinite(Number(input.segmentIndex)) ? Number(input.segmentIndex) : null;

  if (!prompt) throw new Error("Missing prompt.");
  if (!Number.isFinite(duration) || duration < 1 || duration > 15) throw new Error("Duration must be 1-15.");
  if (!ALLOWED_ASPECT_RATIOS.has(aspectRatio)) throw new Error("Invalid aspect ratio.");
  if (!ALLOWED_QUALITIES.has(quality)) throw new Error("Invalid quality.");

  const jobId = crypto.randomUUID();
  const outDir = path.join(GENERATED_DIR, nodeId);
  await ensureDir(outDir);

  const slot =
    mode === "replace" && typeof segmentIndex === "number" && segmentIndex >= 0 ? segmentIndex : Date.now();
  const fileName = `seg-${slot}.mp4`;
  const targetAbsPath = path.join(outDir, fileName);
  const targetRelUrl = path.posix.join("assets", "generated", nodeId, fileName);

  jobs[jobId] = {
    jobId,
    status: "queued",
    createdAt: Date.now(),
    prompt,
    duration,
    aspectRatio,
    quality,
    model,
    nodeId,
    mode,
    segmentIndex: typeof segmentIndex === "number" ? segmentIndex : null,
    targetRelUrl,
    targetAbsPath,
    videoId: null,
    error: null
  };
  await persistJobs();

  void processJob(jobId);

  return { jobId, targetRelUrl };
}

async function processJob(jobId) {
  const job = jobs[jobId];
  if (!job || job.status === "running" || job.status === "done") return;
  job.status = "running";
  await persistJobs();

  try {
    await checkAuth();

    const createArgs = [
      "create",
      "video",
      "--prompt",
      job.prompt,
      "--model",
      job.model,
      "--quality",
      job.quality,
      "--aspect-ratio",
      job.aspectRatio,
      "--duration",
      String(job.duration),
      "--no-wait",
      "--json"
    ];

    const { stdout: createOut } = await runPixverse(createArgs, { timeoutMs: 30000 });
    const createJson = parseJsonStdout(createOut);
    const videoId = extractVideoId(createJson);
    if (!videoId) throw new Error("Could not parse video_id from PixVerse CLI output.");
    job.videoId = videoId;
    await persistJobs();

    await runPixverse(["task", "wait", videoId, "--json"], { timeoutMs: 20 * 60 * 1000 });

    const tmpDir = path.join(__dirname, "tmp", jobId);
    await ensureDir(tmpDir);
    const { stdout: dlOut } = await runPixverse(["asset", "download", videoId, "--dest", tmpDir, "--json"], {
      timeoutMs: 10 * 60 * 1000
    });
    const dlJson = parseJsonStdout(dlOut);
    const explicitPath = dlJson?.path || dlJson?.file || dlJson?.dest || null;

    let downloaded = null;
    if (explicitPath && typeof explicitPath === "string") {
      downloaded = explicitPath.endsWith(".mp4") ? explicitPath : null;
    }
    if (!downloaded) downloaded = await findNewestMp4(tmpDir);
    if (!downloaded) throw new Error("Download completed but MP4 file was not found.");

    await moveFile(downloaded, job.targetAbsPath);

    job.status = "done";
    await persistJobs();
  } catch (err) {
    job.status = "error";
    job.error = err instanceof Error ? err.message : String(err);
    await persistJobs();
  }
}

function route(req, res) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    res.end();
    return;
  }

  if (req.method === "GET" && url.pathname === "/health") {
    checkAuth()
      .then((auth) => json(res, 200, { ok: true, auth }))
      .catch((e) => json(res, 200, { ok: false, error: e instanceof Error ? e.message : String(e) }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/generate") {
    readJsonBody(req)
      .then((body) => startGenerateJob(body))
      .then((result) => json(res, 200, result))
      .catch((e) => json(res, 400, { error: e instanceof Error ? e.message : String(e) }));
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/jobs/")) {
    const jobId = url.pathname.split("/").pop();
    const job = jobId ? jobs[jobId] : null;
    if (!job) {
      json(res, 404, { error: "Job not found." });
      return;
    }
    json(res, 200, {
      jobId: job.jobId,
      status: job.status,
      targetRelUrl: job.targetRelUrl,
      videoId: job.videoId,
      error: job.error
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/") {
    text(res, 200, "FilmVerse service running.");
    return;
  }

  json(res, 404, { error: "Not found." });
}

await ensureDir(GENERATED_DIR);

const server = http.createServer(route);
server.listen(PORT, () => {
  process.stdout.write(`FilmVerse service listening on http://localhost:${PORT}\n`);
});
