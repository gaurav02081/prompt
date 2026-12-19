/** Small decorative spinner; the text beside it and the status region carry the meaning. */
export default function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none ${className}`}
    />
  );
}
