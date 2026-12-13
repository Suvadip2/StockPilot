export default function StatusBadge({ status }) {
  const raw = String(status || 'active');
  const slug = raw.toLowerCase().replaceAll('_', '-').replaceAll(' ', '-');
  const label = raw.replaceAll('_', ' ');
  return <span className={`status ${slug}`}>{label}</span>;
}

