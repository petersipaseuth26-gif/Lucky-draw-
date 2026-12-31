"use client";

// กราฟเล็กๆ วาดด้วย SVG/CSS ล้วน ไม่ต้องใช้ไลบรารีเพิ่ม

// โดนัท: parts = [{ key, value, color }] ; children แสดงตรงกลาง
export function Donut({ parts, size = 200, stroke = 26, children }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const total = parts.reduce((n, p) => n + p.value, 0);
  let offset = 0;
  return (
    <div className="ch-donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef0f6" strokeWidth={stroke} />
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => {
              const len = (p.value / total) * C;
              const draw = Math.max(0.5, len - stroke * 0.9); // เว้นช่องว่างระหว่างส่วน (ปลายมน)
              const el = (
                <circle
                  key={p.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={`${draw} ${C - draw}`}
                  strokeDashoffset={-(offset + stroke * 0.45)}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
              );
              offset += len;
              return el;
            })}
      </svg>
      <div className="ch-donut-center">{children}</div>
    </div>
  );
}

// แถบแบ่งช่อง: เติมสี value/max ของช่องทั้งหมด
export function SegBar({ value, max, color, segments = 26 }) {
  const filled = max > 0 ? Math.round((Math.min(value, max) / max) * segments) : 0;
  return (
    <div className="ch-seg" aria-hidden="true">
      {Array.from({ length: segments }, (_, i) => (
        <i key={i} style={i < filled ? { background: color } : undefined} />
      ))}
    </div>
  );
}

// กราฟแท่ง: data = [{ label, value }] ; แท่งที่สูงสุดจะเด่นสีน้ำเงินและมีป้าย +n
export function Bars({ data }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  let hi = -1;
  data.forEach((d, i) => {
    if (d.value > 0 && d.value >= (hi < 0 ? 0 : data[hi].value)) hi = i;
  });
  return (
    <div className="ch-bars">
      {data.map((d, i) => (
        <div key={i} className={`ch-col ${i === hi ? "hi" : ""}`}>
          <div className="ch-track">
            <div className="ch-bar" style={{ height: `${Math.max(10, (d.value / max) * 100)}%` }}>
              {i === hi && <em>+{d.value}</em>}
            </div>
          </div>
          <span>{d.label}</span>
        </div>
      ))}
    </div>
  );
}
