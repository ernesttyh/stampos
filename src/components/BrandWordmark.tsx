/** The supplied Chengdu Bowl artwork, with its original letter shapes preserved. */
export function BrandWordmark({ tone = "orange", className = "" }: { tone?: "orange" | "cream"; className?: string }) {
  return <img src={`/branding/chengdu-bowl/logo-${tone}.svg`} width={700} height={360} alt="Chengdu Bowl" className={`cdb-wordmark ${className}`} />;
}
