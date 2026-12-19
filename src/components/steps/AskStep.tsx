"use client";

import type { Analysis, ChatReply, Entry, Language, Verdict } from "@/lib/types";
import type { ChatTurn } from "@/lib/workspace";
import VoiceButton from "../VoiceButton";
import { KIND_LABEL, SUGGESTED_QUESTIONS } from "../workspace/constants";
import { Button, ConfidenceBadge, EvidenceList, StepHeading } from "../ui";

interface AskStepProps {
  analysis: Analysis;
  chat: ChatTurn[];
  lookup: Map<string, Entry>;
  lang: Language;
  thinking: boolean;
  disabled: boolean;
  question: string;
  onQuestionChange: (q: string) => void;
  onAsk: (q: string) => void;
  onVoiceError: (message: string) => void;
  onApplyRevision: (turnIndex: number) => void;
  onWithdraw: (turnIndex: number) => void;
  headingRef: React.Ref<HTMLHeadingElement>;
}

const VERDICT_BADGE: Record<Exclude<Verdict, "answer">, { label: string; className: string }> = {
  revised: { label: "✏️ Revised", className: "border-emerald-400/40 bg-emerald-400/15 text-emerald-200" },
  kept: { label: "🛡️ Kept — evidence holds", className: "border-sky-400/40 bg-sky-400/15 text-sky-200" },
  withdrawn: { label: "🗑️ Withdrawn", className: "border-rose-400/40 bg-rose-400/15 text-rose-200" },
};

/** Step 3: cited Q&A, plus challenge verdicts (revised / kept / withdrawn) the user can apply. */
export default function AskStep(props: AskStepProps) {
  const {
    analysis,
    chat,
    lookup,
    lang,
    thinking,
    disabled,
    question,
    onQuestionChange,
    onAsk,
    onVoiceError,
    onApplyRevision,
    onWithdraw,
    headingRef,
  } = props;
  return (
    <section aria-labelledby="h-ask" className="space-y-4">
      <StepHeading id="h-ask" headingRef={headingRef}>
        Ask anything, or push back
      </StepHeading>
      <p className="text-white/60">
        Every answer cites your records. Disagree with a conclusion? Say why — YearWise will revise it if your point holds up.
      </p>
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((s) => (
          <Button key={s} variant="ghost" onClick={() => onAsk(s)} disabled={disabled}>
            {s}
          </Button>
        ))}
      </div>
      <ol className="space-y-3" aria-label="Conversation">
        {chat.map((turn, i) => (
          <li
            key={i}
            className={
              turn.role === "user"
                ? "ml-auto max-w-2xl rounded-2xl bg-gradient-to-b from-[#3b8cff] to-[#0a6cff] p-4"
                : "max-w-3xl rounded-2xl border border-white/10 bg-white/[0.06] p-4"
            }
          >
            <p className="text-xs font-semibold text-white/60">{turn.role === "user" ? "You" : "YearWise"}</p>
            <p className="mt-1 whitespace-pre-wrap">{turn.text}</p>
            {turn.reply && (
              <ReplyDetails
                reply={turn.reply}
                applied={Boolean(turn.applied)}
                analysis={analysis}
                lookup={lookup}
                onApply={() => onApplyRevision(i)}
                onWithdraw={() => onWithdraw(i)}
              />
            )}
          </li>
        ))}
        {thinking && <li className="text-white/60">YearWise is thinking…</li>}
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAsk(question);
        }}
        className="flex gap-2"
      >
        <label htmlFor="q" className="sr-only">
          Your question
        </label>
        <input
          id="q"
          value={question}
          onChange={(e) => onQuestionChange(e.target.value)}
          placeholder="Which months drained me most, and why?"
          className="flex-1 rounded-lg border border-white/15 bg-black/25 px-3 py-2"
          maxLength={1000}
        />
        <VoiceButton lang={lang} onText={(text) => onQuestionChange(question ? `${question} ${text}` : text)} onError={onVoiceError} />
        <Button type="submit" disabled={!question.trim() || disabled}>
          Ask
        </Button>
      </form>
    </section>
  );
}

interface ReplyDetailsProps {
  reply: ChatReply;
  applied: boolean;
  analysis: Analysis;
  lookup: Map<string, Entry>;
  onApply: () => void;
  onWithdraw: () => void;
}

function ReplyDetails({ reply, applied, analysis, lookup, onApply, onWithdraw }: ReplyDetailsProps) {
  const badge = reply.verdict === "answer" ? null : VERDICT_BADGE[reply.verdict];
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        <ConfidenceBadge value={reply.confidence} />
        {badge && <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>}
      </div>
      <EvidenceList ids={reply.evidence} lookup={lookup} />
      {reply.withdraw && (
        <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm">
          <p>
            <strong>YearWise withdrew</strong> “{analysis[reply.withdraw.kind][reply.withdraw.index]?.title ?? "this insight"}” from{" "}
            {KIND_LABEL[reply.withdraw.kind]}.
          </p>
          <Button className="mt-2" onClick={onWithdraw} disabled={applied}>
            {applied ? "Removed ✓" : "Remove from my insights"}
          </Button>
        </div>
      )}
      {reply.revision && (
        <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
          <p>
            <strong>Proposed revision</strong> to {KIND_LABEL[reply.revision.kind]}: “{reply.revision.insight.title}”
          </p>
          <p className="mt-1 text-white/80">{reply.revision.insight.detail}</p>
          <Button className="mt-2" onClick={onApply} disabled={applied}>
            {applied ? "Applied ✓" : "Apply to my insights"}
          </Button>
        </div>
      )}
    </>
  );
}
