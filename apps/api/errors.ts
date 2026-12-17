export class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public field?: string,
    public retryAfter?: number,
  ) {
    super(message)
  }
}
export const missing = () =>
  new Problem(404, 'missing', 'This trip is unavailable. Open your trips or ask for a new invitation.')
export const denied = () => new Problem(403, 'role', 'Your role doesn’t allow this action.')
export const conflict = (code = 'revision') =>
  new Problem(409, code, 'This trip changed. Review the latest version.')
export const unavailable = () =>
  new Problem(
    503,
    'unavailable',
    'We couldn’t reach the private service. Try again or start a temporary check.',
  )
export const expired = () => new Problem(401, 'session', 'Sign in again to see your private trips.')
export const inviteGone = () =>
  new Problem(410, 'invite', 'Invite unavailable. Ask the owner for a new link.')
export const full = () =>
  new Problem(409, 'capacity', 'You have five trips. Leave or delete one before adding another.')
export const slow = (seconds: number) =>
  new Problem(429, 'throttle', `Please wait ${seconds} seconds before trying again.`, undefined, seconds)
