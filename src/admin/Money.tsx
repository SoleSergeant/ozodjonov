// Money inside Keystatic. It's the same private app as /app, in a frame of its own, so neither
// one's styles, forms or shortcuts can disturb the other.
export const MoneyInAdmin = () => <iframe className="money-frame" src="/app?in=admin" title="Money" allow="clipboard-write" />;
