import { A4_MM, counterOutletBadge, counterPosterContent, mmToPoints as mm, OUTLET_PIN_PATH, POSTER_CREAM, POSTER_INK, type CounterPosterInput } from "@/lib/counter-poster";

/** Fixed A4 coordinates keep the preview readable and native printing on one page. */
export function CounterPoster({ input, qr }: { input: CounterPosterInput; qr: string | null }) {
  const content = counterPosterContent(input);
  const badge = counterOutletBadge(content.outlet);
  const width = mm(A4_MM.width), height = mm(A4_MM.height);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-full w-full" role="img" aria-labelledby="counter-poster-title" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
      <title id="counter-poster-title">{`${input.brandName} e-stamp card - ${content.outlet}`}</title>
      <rect width={width} height={height} fill={content.color} />
      {input.brandSlug === "chengdu-bowl"
        ? <image href="/branding/chengdu-bowl/logo-cream.svg" x={mm(15)} y={mm(10)} width={mm(76)} height={mm(39.1)} />
        : <text x={mm(15)} y={mm(35)} fontSize={30} fontWeight={800} fill={POSTER_CREAM}>{input.brandName}</text>}
      <text x={mm(195)} y={mm(20)} textAnchor="end" fontSize={9} fontWeight={700} fill={POSTER_INK}>E-STAMP CARD</text>

      <g aria-label={`Location: ${content.outlet}`}>
        <rect x={mm(badge.x)} y={mm(badge.top)} width={mm(badge.width)} height={mm(badge.height)} rx={mm(badge.radius)} fill={POSTER_INK} />
        <circle cx={mm(badge.iconX)} cy={mm(badge.iconY)} r={mm(badge.iconRadius)} fill={POSTER_CREAM} />
        <g transform={`translate(${mm(badge.iconX - 4.32)} ${mm(badge.iconY - 4.32)}) scale(${mm(0.36)})`} aria-hidden="true">
          <path d={OUTLET_PIN_PATH} fill={content.color} />
          <circle cx={12} cy={10} r={2.7} fill={POSTER_CREAM} />
        </g>
        <text x={mm(badge.textX)} y={mm(badge.baseline)} fontSize={badge.fontSize} fontWeight={800} fill={POSTER_CREAM}>{badge.label}</text>
      </g>

      <text x={mm(15)} y={mm(100)} fontSize={36} fontWeight={800} fill={POSTER_INK}>Scan to start</text>
      <text x={mm(15)} y={mm(114)} fontSize={36} fontWeight={800} fill={POSTER_INK}>your stamp card</text>
      <text x={mm(15)} y={mm(124)} fontSize={11.5} fill={POSTER_INK}>{content.description}</text>

      {content.cards.map((card, i) => {
        const x = 15 + (i % 2) * 93, y = 131 + Math.floor(i / 2) * 22;
        return <g key={card.stamps}>
          <rect x={mm(x)} y={mm(y)} width={mm(87)} height={mm(18)} fill={POSTER_CREAM} />
          <text x={mm(x + 3)} y={mm(y + 5)} fontSize={9} fontWeight={700} fill={POSTER_INK}>{card.stamps} STAMPS</text>
          <text x={mm(x + 3)} y={mm(y + 11)} fontSize={11} fontWeight={700} fill={POSTER_INK}>{card.title}</text>
          <text x={mm(x + 3)} y={mm(y + 15.5)} fontSize={8.2} fill={POSTER_INK}>{card.description}</text>
        </g>;
      })}

      <rect x={mm(64)} y={mm(173)} width={mm(82)} height={mm(82)} fill="#FFFFFF" />
      {qr && <image href={qr} x={mm(68)} y={mm(177)} width={mm(74)} height={mm(74)} />}
      <text x={width / 2} y={mm(263)} textAnchor="middle" fontSize={11} fontWeight={700} fill={POSTER_INK}>No app download needed</text>
      {content.phaseOut && <text x={width / 2} y={mm(271)} textAnchor="middle" fontSize={9.5} fill={POSTER_INK}>{content.phaseOut}</text>}
      <text x={width / 2} y={mm(279)} textAnchor="middle" fontSize={8.5} fill={POSTER_INK}>{content.transfer}</text>
      <text x={width / 2} y={mm(287)} textAnchor="middle" fontSize={7.5} fill={POSTER_INK}>{content.terms}</text>
    </svg>
  );
}
