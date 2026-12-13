import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

export default function StatCard({ label, value, change, sublabel = 'current period', direction = 'up', icon: Icon, tone = 'green' }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <div>
          <p>{label}</p>
          <h2>{value}</h2>
        </div>
        {Icon && (
          <div className={`stat-icon ${tone}`}>
            <Icon size={20} />
          </div>
        )}
      </div>
      <div className="stat-change">
        {change && (
          <span className={direction}>
            {direction === 'up' ? <ArrowUpRight /> : <ArrowDownRight />}
            {change}
          </span>
        )}
        <small>{sublabel}</small>
      </div>
    </div>
  );
}

