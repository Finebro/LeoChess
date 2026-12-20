import { look } from '@sevenchess/content';

/** The learner's avatar: the animal in a ring (the frame bought in the shop, or a plain one). */
export function Avatar({
  equipped,
  size = 40,
  label,
}: {
  equipped: Readonly<Record<string, string>>;
  size?: number;
  label?: string;
}) {
  const l = look(equipped);
  return (
    <span
      className={l.frame ? 'avatar framed' : 'avatar'}
      role="img"
      aria-label={label ?? l.avatar?.name ?? ''}
      data-testid="avatar"
      style={{ width: size, height: size, fontSize: size * 0.58, background: l.frame?.art }}
    >
      <span className="avatar-in">{l.avatar?.art}</span>
    </span>
  );
}
