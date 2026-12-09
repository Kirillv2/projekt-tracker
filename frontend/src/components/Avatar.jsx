import { avatarColor, initials } from '../lib/format';

export default function Avatar({ name, size = 24, title }) {
  return (
    <span
      className="avatar"
      title={title ?? name}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4), background: avatarColor(name) }}
    >
      {initials(name)}
    </span>
  );
}
