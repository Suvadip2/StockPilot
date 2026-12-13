/**
 * Renders a crisp deterministic SVG barcode for product labels and POS previews.
 */
export default function BarcodeSvg({ value = '8901234500001', height = 46 }) {
  const code = String(value || '000000');
  const bars = [];
  let x = 8;

  // Start guard
  bars.push({ x, w: 2 }); x += 4;
  bars.push({ x, w: 1 }); x += 3;

  for (let i = 0; i < code.length; i += 1) {
    const ch = code.charCodeAt(i);
    const pattern = [(ch % 3) + 1, ((ch >> 2) % 2) + 1, ((ch >> 4) % 3) + 1, ((ch >> 1) % 2) + 1];
    pattern.forEach((width, idx) => {
      if (idx % 2 === 0) {
        bars.push({ x, w: width });
      }
      x += width + 1;
    });
  }

  // End guard
  bars.push({ x, w: 1 }); x += 3;
  bars.push({ x, w: 2 }); x += 10;

  return (
    <div className="barcode-box">
      <svg viewBox={`0 0 ${x} ${height + 16}`} width="100%" height={height + 16} role="img" aria-label={`Barcode ${code}`}>
        <rect x="0" y="0" width={x} height={height + 16} fill="#ffffff" />
        {bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={4} width={bar.w} height={height - 2} fill="#122119" />
        ))}
        <text
          x={x / 2}
          y={height + 13}
          textAnchor="middle"
          fontSize="10"
          fontFamily="monospace"
          fill="#17221c"
        >
          {code}
        </text>
      </svg>
    </div>
  );
}

