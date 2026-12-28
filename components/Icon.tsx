// Stroke icons used across the app (same set as the design).
const P: Record<string, string> = {
 "check": "<path d=\"M3.5 8.5l3 3 6-7\"/>",
 "copy": "<rect x=\"5.5\" y=\"5.5\" width=\"8\" height=\"8\" rx=\"2\"/><path d=\"M3 10.5V4a1 1 0 0 1 1-1h6.5\"/>",
 "ext": "<path d=\"M9 3h4v4M13 3L7.5 8.5M11.5 9.5V12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1h2.5\"/>",
 "lock": "<rect x=\"3.5\" y=\"7\" width=\"9\" height=\"6.5\" rx=\"1.5\"/><path d=\"M5.5 7V5a2.5 2.5 0 0 1 5 0v2\"/>",
 "send": "<path d=\"M8 13V3M3.5 7.5L8 3l4.5 4.5\"/>",
 "spark": "<path d=\"M8 1.8l1.4 4.1 4.3 1.6-4.3 1.6L8 13.2 6.6 9.1 2.3 7.5l4.3-1.6z\"/>",
 "warn": "<path d=\"M8 2.5l6 10.5H2z\"/><path d=\"M8 7v2.4M8 11.2v.1\"/>",
 "plus": "<path d=\"M8 3v10M3 8h10\"/>",
 "arrow": "<path d=\"M3 8h10M9 4l4 4-4 4\"/>",
 "x": "<path d=\"M4 4l8 8M12 4l-8 8\"/>",
 "flame": "<path d=\"M8 14c-2.5 0-4.5-1.8-4.5-4.3C3.5 7 6 6 6.5 2.5 8.5 4 9 5.5 9 7c.8-.5 1.3-1.3 1.5-2.2 1.3 1.3 2 3 2 4.9C12.5 12.2 10.5 14 8 14z\"/>",
 "wallet": "<rect x=\"2\" y=\"4\" width=\"12\" height=\"9\" rx=\"2\"/><path d=\"M2 6.5h12M10.5 9.5h1\"/>",
 "globe": "<circle cx=\"8\" cy=\"8\" r=\"5.5\"/><path d=\"M2.5 8h11M8 2.5c1.6 1.6 2.3 3.4 2.3 5.5S9.6 11.9 8 13.5C6.4 11.9 5.7 10.1 5.7 8S6.4 4.1 8 2.5z\"/>",
 "code": "<path d=\"M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5\"/>",
 "branch": "<circle cx=\"4.5\" cy=\"3.5\" r=\"1.5\"/><circle cx=\"4.5\" cy=\"12.5\" r=\"1.5\"/><circle cx=\"11.5\" cy=\"5.5\" r=\"1.5\"/><path d=\"M4.5 5v6M11.5 7c0 2.5-3 2.5-7 4\"/>",
 "triangle": "<path d=\"M8 3l5.5 9.5h-11z\"/>",
 "layout": "<rect x=\"2\" y=\"3\" width=\"12\" height=\"10\" rx=\"2\"/><path d=\"M6 3v10\"/>",
 "coin": "<circle cx=\"8\" cy=\"8\" r=\"5.5\"/><path d=\"M8 5v6M6.2 6.5c0-.8.8-1.3 1.8-1.3s1.8.5 1.8 1.3S9 7.7 8 8s-1.8.7-1.8 1.5S7 10.8 8 10.8s1.8-.5 1.8-1.3\"/>",
 "refresh": "<path d=\"M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3\"/>",
 "monitor": "<rect x=\"2\" y=\"3\" width=\"12\" height=\"8.5\" rx=\"1.5\"/><path d=\"M6 13.5h4\"/>",
 "phone": "<rect x=\"4.5\" y=\"2\" width=\"7\" height=\"12\" rx=\"1.5\"/><path d=\"M7.3 12h1.4\"/>",
 "up": "<path d=\"M8 13V3M4 7l4-4 4 4\"/>",
 "image": "<rect x=\"2.5\" y=\"3\" width=\"11\" height=\"10\" rx=\"2\"/><circle cx=\"6\" cy=\"6.5\" r=\"1.2\"/><path d=\"M13.5 10.5L10 7.5l-5.5 5.5\"/>",
 "shield": "<path d=\"M8 1.8l5 2v4c0 3-2.2 5.3-5 6.4-2.8-1.1-5-3.4-5-6.4v-4z\"/>",
 "chev": "<path d=\"M4.5 6.5L8 10l3.5-3.5\"/>",
 "right": "<path d=\"m6 4 4 4-4 4\"/>",
 "dash": "<rect x=\"2\" y=\"2\" width=\"5\" height=\"5\" rx=\"1.2\"/><rect x=\"9\" y=\"2\" width=\"5\" height=\"5\" rx=\"1.2\"/><rect x=\"2\" y=\"9\" width=\"5\" height=\"5\" rx=\"1.2\"/><rect x=\"9\" y=\"9\" width=\"5\" height=\"5\" rx=\"1.2\"/>",
 "chat": "<path d=\"M3 12.5V3.8A1.3 1.3 0 0 1 4.3 2.5h7.4A1.3 1.3 0 0 1 13 3.8v5.4a1.3 1.3 0 0 1-1.3 1.3H5.5z\"/><path d=\"M5.5 5.5h5M5.5 7.7h3\"/>",
 "file": "<path d=\"M9.5 2H4.3A1.3 1.3 0 0 0 3 3.3v9.4A1.3 1.3 0 0 0 4.3 14h7.4a1.3 1.3 0 0 0 1.3-1.3V5.5z\"/><path d=\"M9.5 2v3.5H13M6.7 8.3 5.3 9.7l1.4 1.4M9.3 8.3l1.4 1.4-1.4 1.4\"/>",
 "launch": "<path d=\"M8 13.5V5M4.5 8.5 8 5l3.5 3.5\"/><path d=\"M3 2.5h10\"/>",
 "search": "<circle cx=\"7\" cy=\"7\" r=\"4.3\"/><path d=\"m10.2 10.2 3.3 3.3\"/>",
 "plug": "<path d=\"M6 2v3M10 2v3M4.5 5h7v2.5a3.5 3.5 0 0 1-7 0zM8 11v3\"/>",
 "expand": "<path d=\"M10 2.5h3.5V6M6 13.5H2.5V10M13.5 2.5 9.5 6.5M2.5 13.5l4-4\"/>",
 "collapse": "<path d=\"M13.5 6H10V2.5M2.5 10H6v3.5M10 6l3.5-3.5M6 10l-3.5 3.5\"/>"
};

export function Icon({ n, s = 16, w = 1.5 }: { n: string; s?: number; w?: number }) {
  return (
    <svg aria-hidden="true" width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={w}
      strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: P[n] ?? "" }} />
  );
}

/** Launchpad mark: an orbit with a gap and the dot that broke out of it. */
export function Mark({ size = 28, radius = 9 }: { size?: number; radius?: number }) {
  const i = Math.round(size * 0.7);
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: radius, background: "#f5f5f7", color: "#0b0b0c", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width={i} height={i} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M17.1 10.8A6.5 6.5 0 1 1 13.2 6.9" strokeWidth={2.4} />
        <circle cx="18.6" cy="5.4" r="2.3" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}
