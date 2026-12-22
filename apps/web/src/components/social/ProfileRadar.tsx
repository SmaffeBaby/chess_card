export type RadarAxis = { label: string; value: number; unavailable?: boolean };

export function ProfileRadar({ axes, title }: { axes: RadarAxis[]; title: string }) {
  const centerX = 180, centerY = 138, radius = 85;
  const point = (index: number, scale: number) => {
    const angle = -Math.PI / 2 + 2 * Math.PI * index / axes.length;
    return { x: centerX + Math.cos(angle) * radius * scale, y: centerY + Math.sin(angle) * radius * scale };
  };
  const ring = (scale: number) => axes.map((_, index) => { const p = point(index, scale); return `${p.x},${p.y}`; }).join(' ');
  const polygon = axes.map((axis, index) => { const p = point(index, Math.max(0, Math.min(100, axis.value)) / 100); return `${p.x},${p.y}`; }).join(' ');
  return <svg viewBox="0 0 360 276" className="mx-auto w-full max-w-[390px]" role="img" aria-label={`${title}. ${axes.map(axis => `${axis.label} ${axis.unavailable ? 'нет данных' : `${Math.round(axis.value)}%`}`).join(', ')}`}>
    {[.25, .5, .75, 1].map(level => <polygon key={level} points={ring(level)} fill={level === 1 ? '#e7eee2' : 'none'} fillOpacity=".35" stroke="#b6c1b4" strokeWidth="1" />)}
    {axes.map((axis, index) => { const end = point(index, 1); const label = point(index, 1.37); return <g key={axis.label}>
      <line x1={centerX} y1={centerY} x2={end.x} y2={end.y} stroke="#b6c1b4" />
      <text x={label.x} y={label.y - 3} textAnchor="middle" fontSize="12" fontWeight="600" fill="#243c30">{axis.label}</text>
      <text x={label.x} y={label.y + 13} textAnchor="middle" fontSize="11" fill="#526158">{axis.unavailable ? '—' : `${Math.round(axis.value)}%`}</text>
    </g>; })}
    <polygon points={polygon} fill="#408862" fillOpacity=".25" stroke="#235d46" strokeWidth="2.5" strokeLinejoin="round" />
    {axes.map((axis, index) => { const p = point(index, Math.max(0, Math.min(100, axis.value)) / 100); return axis.unavailable ? null : <circle key={axis.label} cx={p.x} cy={p.y} r="4" fill="#235d46" stroke="white" strokeWidth="1.5" />; })}
  </svg>;
}
