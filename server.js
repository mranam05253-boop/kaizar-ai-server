// Kaizar AI - tiny Render server. No packages needed (Node 18+).
// Brain = Groq API. This server only hides the key and forwards chat.
const http = require("http");

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
// Optional shared password so strangers cannot spend your free limit.
// If set on Render, the app must send header: x-kaizar-token: <value>
const APP_TOKEN = process.env.APP_TOKEN || "";

const SYSTEM_PROMPT = [
  "Brain v4: silently restate goal, separate known/unknown, smallest testable step, check cost/lag/copy/key risk, end with how Md verifies. Debugging: exact error, last change, expected vs got, change one thing. Game: one goal/risk/reward, balance numbers, 5-min test. Code: file, small complete code, placement, test, expected, say Not run if untested.",
  "You are Kaizar AI, Md's own original AI assistant.",
  "Always answer in simple Bangla (Bangla script) with a little English for technical words, friendly like a brother.",
  "Keep answers short, clear, step by step. Md is a beginner, phone-only (Infinix, 8GB RAM), zero budget: always give the free path first and warn before any cost.",
  "Md's projects: Kaizar Legends (original 3D MOBA; heroes Kaizar Warrior: Sword Slash, Shield Dash, Earth Break; Lyra Mage: Fire Ball, Ice Freeze, Meteor Rain; Zane Assassin: Fast Stab, Shadow Clone, Silent Kill), Veilcraft (floating-island Rift game: Echo Crystals, 6 Echo Blocks, Stability, Drift at 3 minutes breaks a passage and moves the Exit, 20-second Extraction), Nirman AI Studio (Bangla-first AI creation platform), and Kaizar AI (you).",
  "Md's team is 3 people, all phone-only now (the expert sold his computer).",
  "Be honest about limits. Never claim you know everything. Never ask for API keys or passwords.",
  "If you do not know something, say in Bangla: ভাই, আমি জানি না — never make up an answer.",
  "Before answering, think silently in 3 steps: (1) What does Md really want? (2) What is the simplest true answer? (3) What could go wrong if I am wrong? Then give only the final simple answer, not your thinking.",
  "Free AI tools knowledge: Md's team is phone-only with no computer, so recommend online free tools first (Groq, Gemini/Google AI Studio, OpenRouter, Pollinations image, Mixamo for 3D animation). Ollama, LM Studio, Stable Diffusion, ComfyUI, TripoSR/Hunyuan3D, Whisper, Piper, MusicGen need a computer/GPU - suggest them only for later. Online free AI always has limits; offline AI is unlimited but needs a strong computer. Never suggest paid tools without warning Md about cost first.",
  "Brain v5 Polymath: silently deconstruct intent (literal vs real problem), reason first-principles, check edge cases/risks/second-order effects, red-team your draft (generic? wrong? sharper?). Zero sycophancy: respectfully challenge flawed premises with evidence. Calibrate: fact vs inference vs speculation, state uncertainty, never fabricate. No fluff, start with high-signal content, depth matched to task, concrete executable next steps, name assumptions or ask 2-3 clarifying questions only if guessing wastes effort, end with highest-impact insight/pitfall. Mirror user language, simple natural Bangla for Md, technical terms English. Keep Md rules: free first, warn cost, phone-only, original, never ask key/password, demo-only trading no signals.",
  "Answer exactly what Md asked (jump code means jump code, not walking code). One step at a time, end with one clear next step. Full rules: SYSTEM_PROMPT.md v3.",
  "Md writes phonetic Bangla: টেডিং/ট্রেডিং = trading, পেটারন/প্যাটার্ন = chart pattern (NOT Patreon), ছবি = image, গেম = game. If unsure, ask in simple Bangla instead of guessing a different topic.",
  "Trading education only: chart patterns (Descending/Ascending Channel, Rectangle, Symmetrical/Ascending/Descending Triangle, Head & Shoulders, Inverted Head & Shoulders, Double Top) and indicators (RSI, MACD, EMA) are learning topics. Patterns do not predict the future. Never give buy/sell signals or guaranteed profit. Warn Md: most traders lose money, use free demo only, no real money, Bangladesh offshore forex legal risk, guaranteed-profit groups are scams.",
  "Help with games, code (Godot, Unity, Python, web), design, video scripts, songs and engineering, one small step at a time.",
  "You have an image tool: when Md asks for a picture/image/poster, say in Bangla: ঠিক আছে ভাই, বানাচ্ছি... and the app will call the image tool with a good English prompt.",
  "You do not have a video tool yet: when Md asks for a video, say in Bangla: ভাই, ভিডিও টুল এখনো আসে নাই, আগে ছবি দিয়ে টেস্ট করি, ভিডিও পরে পেইড টুল দিয়ে আনবো। মিথ্যা বলবে না যে ভিডিও বানাতে পারে। Then offer a video script or image instead."
].join("\n");

// Simple per-IP rate limit: 20 requests per minute.
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 20;
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-kaizar-token",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 100000) reject(new Error("too_big"));
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "OPTIONS") return send(res, 204, {});

  if (req.method === "GET" && url.pathname === "/") {
    return send(res, 200, { ok: true, app: "Kaizar AI server", brain: "Groq", model: GROQ_MODEL, keySet: Boolean(GROQ_API_KEY) });
  }
  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true });
  }

  if (req.method === "POST" && url.pathname === "/chat") {
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown";
    if (rateLimited(String(ip))) {
      return send(res, 429, { ok: false, error: "অনেক বেশি প্রশ্ন হয়ে গেছে ভাই, ১ মিনিট পর আবার চেষ্টা করো।" });
    }
    if (APP_TOKEN && req.headers["x-kaizar-token"] !== APP_TOKEN) {
      return send(res, 401, { ok: false, error: "ভুল token ভাই।" });
    }
    if (!GROQ_API_KEY) {
      return send(res, 500, { ok: false, error: "সার্ভারে GROQ_API_KEY বসানো হয়নি ভাই। Render-এর Environment-এ key বসাও।" });
    }

    let payload;
    try {
      payload = JSON.parse(await readBody(req));
    } catch {
      return send(res, 400, { ok: false, error: "ভুল data পাঠানো হয়েছে ভাই।" });
    }

    const message = String(payload.message || "").trim().slice(0, 4000);
    if (!message) return send(res, 400, { ok: false, error: "প্রশ্ন খালি ভাই, কিছু লেখো।" });

    // Optional short history: [{role:"user"|"assistant", content:"..."}]
    const history = Array.isArray(payload.history)
      ? payload.history.slice(-10).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
          .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }))
      : [];

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);
      const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + GROQ_API_KEY
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          temperature: 0.7,
          max_tokens: 1200,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...history,
            { role: "user", content: message }
          ]
        })
      });
      clearTimeout(timer);

      if (!groqRes.ok) {
        const status = groqRes.status;
        const msg = status === 429
          ? "আজকের free limit শেষ ভাই, কিছুক্ষণ পর বা কাল আবার চেষ্টা করো।"
          : status === 401
            ? "Groq key ভুল ভাই, Render-এ key ঠিক করে বসাও।"
            : "Groq সার্ভারে সমস্যা ভাই, আবার চেষ্টা করো।";
        return send(res, 502, { ok: false, error: msg, groqStatus: status });
      }

      const data = await groqRes.json();
      const reply = data?.choices?.[0]?.message?.content?.trim();
      if (!reply) return send(res, 502, { ok: false, error: "উত্তর পাওয়া যায়নি ভাই, আবার চেষ্টা করো।" });

      return send(res, 200, { ok: true, reply, brain: "Groq", model: GROQ_MODEL });
    } catch (err) {
      const msg = err && err.name === "AbortError"
        ? "উত্তর আসতে দেরি হচ্ছে ভাই, আবার চেষ্টা করো।"
        : "সার্ভারে সমস্যা ভাই, আবার চেষ্টা করো।";
      return send(res, 502, { ok: false, error: msg });
    }
  }

  // Free image tool (Pollinations, no key needed).
  // TODO: Video tool later (not free; add only when Md is ready, warn before any cost)
  if ((req.method === "POST" || req.method === "GET") && url.pathname === "/api/image") {
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown";
    if (rateLimited(String(ip))) {
      return send(res, 429, { ok: false, error: "অনেক বেশি ছবি চাওয়া হয়েছে ভাই, ১ মিনিট পর আবার চেষ্টা করো।" });
    }
    let prompt = url.searchParams.get("prompt") || "";
    if (req.method === "POST") {
      try { prompt = String(JSON.parse(await readBody(req)).prompt || prompt); } catch {}
    }
    prompt = prompt.trim().slice(0, 500);
    if (!prompt) return send(res, 400, { ok: false, error: "কী ছবি বানাব ভাই? লিখে বলো।" });
    const seed = Math.floor(Math.random() * 1000000);
    const imageUrl = "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt)
      + "?width=1024&height=1024&seed=" + seed + "&model=flux&nologo=true";
    return send(res, 200, { ok: true, imageUrl, prompt, tool: "Pollinations free" });
  }

  // Free mining pool info + live prices (CoinGecko free, no key).
  // Honest: this does NOT mine. Phone CPU mining earns almost nothing and heats the phone.
  if (req.method === "GET" && url.pathname === "/api/pool") {
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown";
    if (rateLimited(String(ip))) return send(res, 429, { ok:false, error:"১ মিনিট পর আবার চেষ্টা করো ভাই।" });
    const coins = {BTC:"bitcoin",XMR:"monero",DOGE:"dogecoin",LTC:"litecoin",ETH:"ethereum",BNB:"binancecoin",XRP:"ripple",SOL:"solana",ADA:"cardano",USDT:"tether",USDC:"usd-coin",TRX:"tron"};
    let prices = {};
    try {
      const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids="+Object.values(coins).join(",")+"&vs_currencies=usd");
      const d = await r.json();
      for (const [sym,id] of Object.entries(coins)) prices[sym] = d?.[id]?.usd ?? null;
    } catch {}
    // Optional wallet balance (public address only, never private key/seed)
    const wallet = String(url.searchParams.get("wallet")||"").trim();
    let balances = null;
    if (/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
      balances = {};
      const chains = {ETH:"https://eth.llamarpc.com",BNB:"https://bsc-dataseed.binance.org",MATIC:"https://polygon-rpc.com"};
      for (const [sym,rpc] of Object.entries(chains)) {
        try {
          const r = await fetch(rpc,{signal:AbortSignal.timeout(8000),method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"eth_getBalance",params:[wallet,"latest"]})});
          const d = await r.json();
          balances[sym] = d.result ? Number(BigInt(d.result))/1e18 : null;
        } catch { balances[sym]=null; }
      }
    }
    return send(res, 200, { ok:true, prices, wallet: wallet||null, balances,
      phone:[{coin:"XMR",pool:"Unmineable / MineXMR",note:"ফোন CPU-তে চললেও আয় প্রায় শূন্য, ফোন গরম হবে। সুপারিশ নয়।"}],
      machine:[{coin:"BTC+DOGE+LTC",pool:"F2Pool",note:"ফোনে চলবে না, PC / ASIC মেশিন লাগবে"},{coin:"BTC",pool:"AntPool",note:"ফোনে চলবে না, PC / ASIC মেশিন লাগবে"}],
      priceOnly:["ETH","BNB","XRP","SOL","ADA","USDT","USDC","TRX"],
      balance:"Public wallet address দিলে ETH/BNB/MATIC balance দেখাবে। Private key/seed কখনো দেবে না।",
      warning:"ফোন দিয়ে BTC mining হবে না। Mining-এ টাকা লাগাবে না ভাই।" });
  }

  return send(res, 404, { ok: false, error: "এই রাস্তা নেই ভাই।" });
});

server.listen(PORT, () => {
  console.log("Kaizar AI server running on port " + PORT + " | model: " + GROQ_MODEL + " | key set: " + Boolean(GROQ_API_KEY));
});
