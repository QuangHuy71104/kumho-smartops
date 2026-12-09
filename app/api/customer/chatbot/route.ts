import { ipAddress } from "@vercel/functions";
import { askChatbot, chatbotRequestSchema, GeminiHttpError } from "../../../../lib/server/chatbot/model.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse, problemResponse } from "../../../../lib/server/http/problem.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";

export const runtime = "nodejs";
export const maxDuration = 40;

const windowMs = 60_000;
const clients = new Map<string, number>();
let windowStart = 0;
let requests = 0;
let pending = 0;

function admit(client: string, now = Date.now()) {
  if (now - windowStart >= windowMs) {
    windowStart = now;
    requests = 0;
    clients.clear();
  }
  const count = clients.get(client) ?? 0;
  if (count >= 12 || requests >= 60 || pending >= 8) return false;
  requests += 1;
  clients.set(client, count + 1);
  return true;
}

export async function POST(request: Request) {
  let raw: unknown;
  try {
    requireSameHostMutation(request);
    raw = await readBoundedJson(request);
  } catch (error) {
    return errorProblemResponse(error);
  }

  const input = chatbotRequestSchema.safeParse(raw);
  if (!input.success) {
    return problemResponse({ status: 400, code: "INVALID_CHAT_MESSAGE", detail: "Nội dung tin nhắn không hợp lệ." });
  }
  const en = input.data.language === "en";
  const unavailable = () => problemResponse({
    status: 503,
    code: "CHATBOT_UNAVAILABLE",
    detail: en ? "Bíp is temporarily unavailable. Try again or contact customer support."
      : "Bíp đang tạm gián đoạn. Bạn có thể thử lại hoặc liên hệ bộ phận hỗ trợ.",
  });
  const busy = (retryAfter = 60) => problemResponse({
    status: 429,
    code: "CHATBOT_BUSY",
    detail: en ? "Bíp is busy. Please try again later." : "Bíp đang bận. Bạn thử lại sau nhé.",
  }, undefined, { "Retry-After": String(retryAfter) });
  const client = process.env.VERCEL === "1" ? ipAddress(request) || "unknown" : "local";
  if (!admit(client)) return busy();

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.warn("Bíp: GEMINI_API_KEY is missing");
    return unavailable();
  }

  pending += 1;
  try {
    const { modelId, ...reply } = await askChatbot(input.data, apiKey, request.signal);
    return Response.json(reply, { headers: { "Cache-Control": "no-store", "X-KumhoGo-Chat-Model": modelId } });
  } catch (error) {
    if (error instanceof GeminiHttpError && error.status === 429) return busy(Math.ceil(error.retryAfterMs / 1000));
    const reason = error instanceof Error && /^Gemini (?:HTTP \d{3}|response incomplete)$/u.test(error.message)
      ? error.message
      : error instanceof SyntaxError || error instanceof Error && error.name === "ZodError"
        ? "Gemini response format invalid"
        : "Gemini request failed";
    console.warn("Bíp:", reason);
    return unavailable();
  } finally {
    pending -= 1;
  }
}
