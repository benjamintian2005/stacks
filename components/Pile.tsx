/** Never quite straight, but always the same. */
const LYING = ['translate(3px, 4px) rotate(0.6deg)', 'translate(-2px, 7px) rotate(-0.7deg)', 'translate(6px, 9px) rotate(1.3deg)', 'translate(-5px, 13px) rotate(-1.9deg)'];

/** Something on top of other prints: one for everybody else who did the same, up to four. */
export default function Pile({ under, children }: { under: number; children: React.ReactNode }) {
  return (
    <div className="relative">
      {LYING.slice(0, under)
        .reverse()
        .map((transform) => (
          <span key={transform} aria-hidden className="paper absolute inset-0" style={{ transform }} />
        ))}
      <div className="relative">{children}</div>
    </div>
  );
}
