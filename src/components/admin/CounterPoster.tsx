import { A4_MM, COUNTER_LAYOUT as layout, counterOutletBadge, counterPosterContent, mmToPoints as mm, OUTLET_PIN_PATH, POSTER_CREAM, POSTER_INK, type CounterPosterInput } from "@/lib/counter-poster";

/** Fixed A4 coordinates keep the preview and native print composition identical. */
export function CounterPoster({ input, qr }: { input: CounterPosterInput; qr: string | null }) {
  const content = counterPosterContent(input);
  const badge = counterOutletBadge(content.outlet);
  const width = mm(A4_MM.width), height = mm(A4_MM.height);
  const rewards = layout.rewards, qrFrame = layout.qr, footer = layout.footer;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-full w-full" role="img" aria-labelledby="counter-poster-title" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
      <title id="counter-poster-title">{`${input.brandName} e-stamp card - ${content.outlet}`}</title>
      <rect width={width} height={height} fill={content.color} />
      {input.brandSlug === "chengdu-bowl"
        ? <image href="/branding/chengdu-bowl/logo-cream.svg" x={mm(layout.logo.x)} y={mm(layout.logo.top)} width={mm(layout.logo.width)} height={mm(layout.logo.height)} />
        : <text x={mm(layout.margin)} y={mm(35)} fontSize={30} fontWeight={800} fill={POSTER_CREAM}>{input.brandName}</text>}
      <text x={mm(layout.eyebrow.right)} y={mm(layout.eyebrow.baseline)} textAnchor="end" fontSize={layout.eyebrow.size} fontWeight={700} fill={POSTER_CREAM}>E-STAMP CARD</text>

      <g aria-label={`Location: ${content.outlet}`}>
        <rect x={mm(badge.x)} y={mm(badge.top)} width={mm(badge.width)} height={mm(badge.height)} rx={mm(badge.radius)} fill={POSTER_INK} />
        <circle cx={mm(badge.iconX)} cy={mm(badge.iconY)} r={mm(badge.iconRadius)} fill={POSTER_CREAM} />
        <g transform={`translate(${mm(badge.iconX - 12 * badge.iconScale)} ${mm(badge.iconY - 12 * badge.iconScale)}) scale(${mm(badge.iconScale)})`} aria-hidden="true">
          <path d={OUTLET_PIN_PATH} fill={content.color} />
          <circle cx={12} cy={10} r={2.7} fill={POSTER_CREAM} />
        </g>
        <text x={mm(badge.textX)} y={mm(badge.baseline)} fontSize={badge.fontSize} fontWeight={800} fill={POSTER_CREAM}>{badge.label}</text>
      </g>

      <text x={mm(layout.margin)} y={mm(layout.headline.baselines[0])} fontSize={layout.headline.size} fontWeight={800} fill={POSTER_INK}>Scan to start</text>
      <text x={mm(layout.margin)} y={mm(layout.headline.baselines[1])} fontSize={layout.headline.size} fontWeight={800} fill={POSTER_INK}>your stamp card</text>
      <text x={mm(layout.margin)} y={mm(layout.description.baseline)} fontSize={layout.description.size} fill={POSTER_INK}>{content.description}</text>

      <g aria-label="Stamp rewards">
        {content.cards.map((card, i) => {
          const x = layout.margin + (i % 2) * (rewards.width + rewards.columnGap);
          const y = rewards.top + Math.floor(i / 2) * (rewards.height + rewards.rowGap);
          return <g key={card.stamps} aria-label={`${card.stamps} stamps: ${card.title}`}>
            <rect x={mm(x)} y={mm(y)} width={mm(rewards.width)} height={mm(rewards.height)} rx={mm(rewards.radius)} fill={POSTER_CREAM} />
            <text x={mm(x + rewards.numberX)} y={mm(y + rewards.numberBaseline)} textAnchor="middle" fontSize={rewards.numberSize} fontWeight={800} fill={POSTER_INK}>{card.stamps}</text>
            <text x={mm(x + rewards.numberX)} y={mm(y + rewards.stampsBaseline)} textAnchor="middle" fontSize={rewards.stampsSize} fontWeight={700} fill={POSTER_INK}>STAMPS</text>
            <text x={mm(x + rewards.textX)} y={mm(y + rewards.titleBaseline)} fontSize={rewards.titleSize} fontWeight={700} fill={POSTER_INK}>{card.title}</text>
            <text x={mm(x + rewards.textX)} y={mm(y + rewards.descriptionBaseline)} fontSize={rewards.descriptionSize} fill={POSTER_INK}>{card.description}</text>
          </g>;
        })}
      </g>

      <g aria-label="Sign-up QR code">
        <rect x={mm(qrFrame.x)} y={mm(qrFrame.top)} width={mm(qrFrame.size)} height={mm(qrFrame.size)} rx={mm(qrFrame.radius)} fill="#FFFFFF" />
        {qr && <image href={qr} x={mm(qrFrame.x + qrFrame.inset)} y={mm(qrFrame.top + qrFrame.inset)} width={mm(qrFrame.size - 2 * qrFrame.inset)} height={mm(qrFrame.size - 2 * qrFrame.inset)} />}
      </g>
      <text x={width / 2} y={mm(layout.noApp.baseline)} textAnchor="middle" fontSize={layout.noApp.size} fontWeight={700} fill={POSTER_INK}>No app download needed</text>

      <line x1={mm(layout.margin)} x2={mm(A4_MM.width - layout.margin)} y1={mm(footer.dividerY)} y2={mm(footer.dividerY)} stroke={POSTER_INK} strokeWidth={0.75} opacity={0.25} />
      {content.phaseOut && <text x={width / 2} y={mm(footer.phaseBaseline)} textAnchor="middle" fontSize={footer.phaseSize} fontWeight={700} fill={POSTER_INK}>{content.phaseOut}</text>}
      <text x={width / 2} y={mm(footer.transferBaseline)} textAnchor="middle" fontSize={footer.transferSize} fill={POSTER_INK}>{content.transfer}</text>
      <text x={width / 2} y={mm(footer.termsBaseline)} textAnchor="middle" fontSize={footer.termsSize} fill={POSTER_INK}>{content.terms}</text>
    </svg>
  );
}
