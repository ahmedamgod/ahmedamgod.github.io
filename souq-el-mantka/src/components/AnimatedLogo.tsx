/**
 * Living logo: the bag pops in, its handle draws itself and gently swings,
 * the orange location pin drops in, bounces and sends out a "radar" pulse —
 * "everything you need, around you". Respects prefers-reduced-motion.
 *  - variant "hero": full intro animation (welcome / login screens)
 *  - variant "mini": header icon, only the soft pin pulse (+ wiggle on tap)
 */
export function AnimatedLogo({ size = 120, variant = 'hero' }: { size?: number; variant?: 'hero' | 'mini' | 'pulse' }) {
  return (
    <svg className={`alogo alogo-${variant}`} width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="سوق المنطقة">
      <rect className="alogo-bg" width="512" height="512" rx="112" fill="#123C32" />
      <circle className="alogo-ring" cx="256" cy="300" r="34" fill="none" stroke="#F59E0B" strokeWidth="10" />
      <circle className="alogo-ring alogo-ring2" cx="256" cy="300" r="34" fill="none" stroke="#F59E0B" strokeWidth="8" />
      <g className="alogo-bag">
        <path className="alogo-handle" d="M192 208v-28a64 64 0 0 1 128 0v28" fill="none" stroke="#fff" strokeWidth="28" strokeLinecap="round" pathLength={1} />
        <path d="M128 208h256l-20 176a24 24 0 0 1-24 21H172a24 24 0 0 1-24-21z" fill="#2E8B57" />
        <path className="alogo-shine" d="M150 226h40l-14 150h-12z" fill="#fff" opacity=".12" />
      </g>
      <g className="alogo-pin">
        <circle cx="256" cy="300" r="34" fill="#F59E0B" />
        <path d="M256 334l-22-30h44z" fill="#F59E0B" />
        <circle cx="256" cy="298" r="12" fill="#123C32" />
      </g>
      {variant === 'hero' && <g className="alogo-sparks" fill="#F59E0B">
        <circle cx="96" cy="140" r="9" /><circle cx="420" cy="120" r="7" /><circle cx="430" cy="400" r="8" /><circle cx="84" cy="410" r="6" />
      </g>}
    </svg>
  );
}
