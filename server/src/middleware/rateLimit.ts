/**
 * Counts failed sign-ins per client and UTM ID in memory. After `maxFailures`
 * failures inside `windowMs`, further attempts are refused until the window ends.
 */
export class LoginAttemptLimiter {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 15 * 60 * 1000,
    private readonly now: () => number = Date.now,
  ) {}

  private key(ip: string, utmId: string): string {
    return `${ip}|${utmId.trim().toUpperCase()}`;
  }

  private recent(key: string): number[] {
    const cutoff = this.now() - this.windowMs;
    const list = (this.failures.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length === 0) this.failures.delete(key);
    else this.failures.set(key, list);
    return list;
  }

  isBlocked(ip: string, utmId: string): boolean {
    return this.recent(this.key(ip, utmId)).length >= this.maxFailures;
  }

  recordFailure(ip: string, utmId: string): void {
    const key = this.key(ip, utmId);
    this.failures.set(key, [...this.recent(key), this.now()]);
  }

  reset(ip: string, utmId: string): void {
    this.failures.delete(this.key(ip, utmId));
  }
}
