// The Android WebView SDK matches the entire URL against this pattern.
export const campusNavigation = '^https://(?:[a-z0-9-]+\\.)*nwpu\\.edu\\.cn(?::443)?(?:[/?#].*)?$'
export const portalEntry = 'https://jwxt.nwpu.edu.cn/student/sso-login'

export function isAuthenticatedPortalPage(url: string): boolean {
  return /^https:\/\/jwxt\.nwpu\.edu\.cn(?::443)?\/student\/(?!sso-login(?:[/?#]|$)|login(?:[/?#]|$))[^?#]*/.test(url)
}

export class PortalReply {
  readonly url: string
  private chunks: string[] = []
  private expected = 0

  constructor(nonce: string) {
    this.url = `https://portal-bridge.invalid/${nonce}`
  }

  accept(url: string) {
    if (!url.startsWith(`${this.url}/`)) return
    const match = url.slice(this.url.length + 1).match(/^(\d+)\/(\d+)\/([\w=-]{1,1000})$/)
    if (!match) throw new Error('教务返回数据格式无效。')
    const index = Number(match[1])
    const count = Number(match[2])
    if (index !== this.chunks.length || count < 1 || count > 2000 || index >= count
      || (index > 0 && count !== this.expected)) throw new Error('教务返回数据不完整。')
    this.expected = count
    this.chunks.push(match[3])
    if (this.chunks.length < count) return { next: this.chunks.length }
    return { payload: this.chunks.join('').replace(/-/g, '+').replace(/_/g, '/') }
  }
}
