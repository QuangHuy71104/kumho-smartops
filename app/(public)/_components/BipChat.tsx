"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { bookingPath } from "../../../lib/booking-demo-path";
import { linkChatAnswer } from "../_lib/chatbot-links";
import { translator } from "../_lib/language";
import { usePublicLanguage } from "./PublicPreferences";
import styles from "./BipChat.module.css";

const copy = {
  vi: {
    open: "Hỏi Bíp",
    close: "Đóng cửa sổ chat",
    reset: "Xóa cuộc trò chuyện",
    role: "Trợ lý KumhoGo",
    online: "Đang trực tuyến",
    greeting: "Chào bạn, Bíp đây! Bạn có thể hỏi mình về lịch xe, vé hoặc hành lý bằng ngôn ngữ bạn quen dùng.",
    suggestions: "Câu hỏi gợi ý",
    questions: ["Xem lịch chuyến xe ở đâu?", "Làm sao để tra cứu vé?", "Quy định hành lý thế nào?"],
    message: "Câu hỏi của bạn",
    placeholder: "Nhập câu hỏi cho Bíp…",
    send: "Gửi câu hỏi",
    conversation: "Cuộc trò chuyện với Bíp",
    you: "Bạn",
    sources: "Thông tin liên quan",
    thinking: "Bíp đang trả lời…",
    support: "Liên hệ hỗ trợ",
    privacy: "Tin nhắn được xử lý bằng AI. Vui lòng tránh gửi thông tin cá nhân hoặc thanh toán.",
    rateLimit: "Bíp đang bận. Bạn thử lại sau nhé.",
    offline: "Bíp tạm thời chưa trả lời được. Bạn có thể thử lại hoặc liên hệ hỗ trợ.",
  },
  en: {
    open: "Ask Bip",
    close: "Close chat",
    reset: "Clear conversation",
    role: "KumhoGo assistant",
    online: "Online",
    greeting: "Hi, I’m Bíp! Ask me about bus schedules, tickets or luggage in the language you prefer.",
    suggestions: "Suggested questions",
    questions: ["Where can I find bus schedules?", "How do I look up my ticket?", "What is the luggage policy?"],
    message: "Your question",
    placeholder: "Type your question for Bíp…",
    send: "Send question",
    conversation: "Conversation with Bíp",
    you: "You",
    sources: "Related information",
    thinking: "Bíp is composing a reply…",
    support: "Contact support",
    privacy: "AI processes messages. Please avoid sharing personal or payment information.",
    rateLimit: "Bíp is busy. Please try again later.",
    offline: "Bíp is temporarily unavailable. Try again or contact support.",
  },
} as const;

const MAX_QUESTION_LENGTH = 1000;
const MAX_VISIBLE_MESSAGES = 24;
const HISTORY_FOR_REQUEST = 8;
const SOURCE_PATHS = new Set([
  "/dat-ve", "/lich-trinh", "/gio-ve", "/tra-cuu-ve", "/lich-su-mua-ve", "/ve-cua-toi",
  "/hoa-don", "/lien-he", "/ho-tro", "/ve-chung-toi", "/tin-tuc", "/tai-khoan",
]);

type Source = { label: string; href: string };
type Message = { id: number; role: "user" | "assistant"; content: string; sources?: Source[] };

function safeSources(value: unknown): Source[] {
  if (!Array.isArray(value)) return [];
  const sources: Source[] = [];
  for (const source of value.slice(0, 4)) {
    if (!source || typeof source !== "object" || typeof source.label !== "string" || typeof source.href !== "string") continue;
    if (!/^\/(?!\/)[^\s\\]*$/u.test(source.href) || source.href.length > 300) continue;
    const url = new URL(source.href, "https://app.invalid");
    if (url.origin !== "https://app.invalid") continue;
    if (!SOURCE_PATHS.has(url.pathname) && !/^\/tin-tuc\/[a-z0-9-]+$/u.test(url.pathname)) continue;
    const label = source.label.trim().slice(0, 120);
    const target = `${url.pathname}${url.search}${url.hash}`;
    if (label && !sources.some(({ href }) => href === target)) sources.push({ label, href: target });
  }
  return sources;
}

const avatar = bookingPath("/kumhogo/chatbot-bip.webp");

export default function BipChat() {
  const language = usePublicLanguage();
  const t = copy[language];
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [failure, setFailure] = useState<"rateLimit" | "offline" | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const composingRef = useRef(false);
  const messageId = useRef(0);

  useEffect(() => () => {
    const request = requestRef.current;
    requestRef.current = null;
    request?.abort();
  }, []);

  useEffect(() => {
    const transcript = transcriptRef.current;
    if (isOpen && transcript) transcript.scrollTop = transcript.scrollHeight;
  }, [isOpen, messages, pendingQuestion]);

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    const viewport = window.visualViewport;
    if (!dialog || !viewport) return;

    function adjustViewport() {
      if (!dialog || !viewport) return;
      dialog.style.setProperty("--bip-viewport-height", `${viewport.height}px`);
      const obscured = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      dialog.style.setProperty("--bip-keyboard-offset", `${obscured}px`);
    }

    adjustViewport();
    viewport.addEventListener("resize", adjustViewport);
    viewport.addEventListener("scroll", adjustViewport);
    return () => {
      viewport.removeEventListener("resize", adjustViewport);
      viewport.removeEventListener("scroll", adjustViewport);
    };
  }, [isOpen]);

  function openChat() {
    if (!dialogRef.current?.open) {
      dialogRef.current?.showModal();
      closeRef.current?.focus({ preventScroll: true });
      setIsOpen(true);
    }
  }

  async function ask(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || question.length > MAX_QUESTION_LENGTH || requestRef.current) return;

    const request = new AbortController();
    requestRef.current = request;
    const timeout = window.setTimeout(() => request.abort(), 45_000);
    const message: Message = { id: ++messageId.current, role: "user", content: question };
    setPendingQuestion(question);
    setDraft("");
    setFailure(null);

    try {
      const history = [...messages.slice(-HISTORY_FOR_REQUEST), message]
        .map(({ role, content }) => ({ role, content: content.slice(0, MAX_QUESTION_LENGTH).replace(/\p{Surrogate}$/u, "") }));
      const response = await fetch(bookingPath("/api/customer/chatbot"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history, language }),
        signal: request.signal,
      });
      if (requestRef.current !== request) return;
      if (response.status === 429) {
        setFailure("rateLimit");
        setDraft(question);
        return;
      }
      if (!response.ok) throw new Error("Bíp response unavailable");

      const payload: { answer?: unknown; sources?: unknown } = await response.json();
      if (requestRef.current !== request) return;
      if (typeof payload.answer !== "string" || !payload.answer.trim()) throw new Error("Missing Bíp reply");

      const reply: Message = { id: ++messageId.current, role: "assistant", content: payload.answer.trim(), sources: safeSources(payload.sources) };
      setMessages((current) => [...current, message, reply].slice(-MAX_VISIBLE_MESSAGES));
    } catch {
      if (requestRef.current === request) {
        setFailure("offline");
        setDraft(question);
      }
    } finally {
      window.clearTimeout(timeout);
      if (requestRef.current === request) {
        requestRef.current = null;
        setPendingQuestion("");
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(draft);
  }

  return <>
    <button className={styles.launcher} type="button" aria-label={t.open} aria-haspopup="dialog"
      aria-expanded={isOpen} aria-controls="bip-chat" onClick={openChat}>
      <span className={styles.avatarWrap}>
        <Image className={styles.launchAvatar} src={avatar} alt="" width={48} height={48} unoptimized />
        <i className={styles.onlineDot} data-unavailable={!!failure} aria-hidden="true" />
      </span>
      <span className={styles.launchLabel}>{t.open}</span>
    </button>

    <dialog className={styles.panel} id="bip-chat" ref={dialogRef} aria-labelledby="bip-name bip-role"
      onClose={() => setIsOpen(false)} onPointerDown={(event) => {
        if (event.target === event.currentTarget && event.button === 0) event.currentTarget.close();
      }}>
      <div className={styles.panelContent}>
        <header className={styles.header}>
          <span className={styles.avatarWrap}>
            <Image className={styles.headerAvatar} src={avatar} alt="" width={50} height={50} unoptimized />
            <i className={styles.onlineDot} data-unavailable={!!failure} aria-hidden="true" />
          </span>
          <div className={styles.identity}><h2 id="bip-name">Bíp</h2><p id="bip-role">{t.role}{failure ? "" : ` · ${t.online}`}</p></div>
          {messages.length > 0 && <button type="button" className={`${styles.iconButton} ${styles.reset}`} disabled={!!pendingQuestion}
            aria-label={t.reset} title={t.reset} onClick={() => {
              setMessages([]);
              setDraft("");
              setFailure(null);
              transcriptRef.current?.focus({ preventScroll: true });
            }}>
            <span aria-hidden="true">↺</span>
          </button>}
          <button type="button" className={`${styles.iconButton} ${styles.close}`} ref={closeRef} aria-label={t.close} title={t.close}
            onClick={() => dialogRef.current?.close()}><span aria-hidden="true">×</span></button>
        </header>

        <div className={styles.transcript} ref={transcriptRef} tabIndex={-1} role="log" aria-label={t.conversation} aria-relevant="additions">
          <p className={styles.welcome}>{t.greeting}</p>
          {messages.length === 0 && !pendingQuestion && !failure && <div className={styles.suggestions} aria-label={t.suggestions} role="group">
            {t.questions.map((question) => <button type="button" key={question} onClick={() => {
              void ask(question);
              transcriptRef.current?.focus({ preventScroll: true });
            }}>{question}</button>)}
          </div>}
          {messages.map(({ id, role, content, sources }) => <div className={styles.turn} data-role={role} key={id}>
            <span className={styles.srOnly}>{role === "user" ? t.you : "Bíp"}{". "}</span>
            <p className={styles.bubble} dir="auto">{role === "user" ? content : linkChatAnswer(content, (sources ?? []).flatMap(({ href, label }) => {
              const localized = translator(language)(label);
              return localized === label ? [{ href, label }] : [{ href, label }, { href, label: localized }];
            })).map(({ text, href }, index) => !href ? text : href.startsWith("/")
              ? <Link key={index} href={href} onClick={() => dialogRef.current?.close()}>{text}</Link>
              : <a key={index} href={href} target={href.startsWith("https:") ? "_blank" : undefined}
                rel={href.startsWith("https:") ? "noopener noreferrer" : undefined}>{text}</a>)}</p>
            {!!sources?.length && <ul className={styles.sources} aria-label={t.sources}>
              {sources.map(({ label, href }) => <li key={href}>
                <Link href={href} dir="auto" onClick={() => dialogRef.current?.close()}>{label} <span aria-hidden="true">↗</span></Link>
              </li>)}
            </ul>}
          </div>)}
          {pendingQuestion && <>
            <div className={styles.turn} data-role="user"><span className={styles.srOnly}>{t.you}. </span><p className={styles.bubble} dir="auto">{pendingQuestion}</p></div>
            <p className={styles.thinking}>{t.thinking}</p>
          </>}
        </div>

        <div className={styles.bottom}>
          {failure && <p className={styles.error} role="alert">{t[failure]}</p>}
          <form className={styles.composer} onSubmit={submit}>
            <label className={styles.srOnly} htmlFor="bip-question">{t.message}</label>
            <textarea id="bip-question" rows={2} value={draft} maxLength={MAX_QUESTION_LENGTH} dir="auto"
              placeholder={t.placeholder} readOnly={!!pendingQuestion} onChange={(event) => setDraft(event.target.value)}
              onCompositionStart={() => { composingRef.current = true; }} onCompositionEnd={() => { composingRef.current = false; }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && !composingRef.current) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} />
            <button className={styles.send} type="submit" aria-label={t.send} title={t.send} disabled={!draft.trim() || !!pendingQuestion}>
              <span aria-hidden="true">↑</span>
            </button>
          </form>
          <p className={styles.privacy}>{t.privacy}{" "}<Link href="/lien-he#request-heading" onClick={() => dialogRef.current?.close()}>{t.support}</Link></p>
        </div>
      </div>
    </dialog>
  </>;
}
