import { JourneyScene } from './travel-art'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useApp, localReturn, blank } from './context'
import { authCall, get, message, session, ApiError } from './api'
import {
  Button,
  Choice,
  CopyButton,
  handle,
  Loading,
  Modal,
  Notice,
  Page,
  TextField,
  Title,
  Unavailable,
} from './ui'
import { pass, username as nameSchema } from '../../packages/contracts/input'

function Password({
  label,
  value,
  set,
  creating = false,
}: {
  label: string
  value: string
  set: (s: string) => void
  creating?: boolean
}) {
  const [show, toggle] = useState(false)
  return (
    <div className="field">
      <label htmlFor={label.replaceAll(' ', '-')}>{label}</label>
      <div className="secret-field">
        <input
          id={label.replaceAll(' ', '-')}
          autoComplete={creating ? 'new-password' : 'current-password'}
          value={value}
          required
          type={show ? 'text' : 'password'}
          onChange={(e) => set(e.target.value)}
        />
        <Button
          variant="icon"
          aria-label={(show ? 'Hide ' : 'Show ') + label.toLowerCase()}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </Button>
      </div>
    </div>
  )
}
function KeyScreen({ value, done }: { value: string; done: () => void }) {
  const [saved, set] = useState(false)
  const { username } = useApp()
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  return (
    <Modal title="Save your recovery key" locked close={() => {}}>
      <div className="stack">
        <p>
          Keep this key with your username <b>{username}</b> in a password manager. It’s shown once and works
          for one password reset.
        </p>
        <code className="key-text">{value}</code>
        <CopyButton text={value} label="Copy recovery key" />
        <Notice tone="warn">
          Without your password or this key you can’t recover the account. Never share the key.
        </Notice>
        <Choice checked={saved} onChange={set}>
          I saved my recovery key somewhere private.
        </Choice>
        <Button disabled={!saved} onClick={done}>
          Continue <ArrowRight size={18} />
        </Button>
      </div>
    </Modal>
  )
}
export function Auth() {
  const { pathname } = useLocation()
  const create = pathname === '/create-account',
    recover = pathname === '/recover'
  const { returnTo, setReturn, account, guest, setGuest, invite, setInvite, username } = useApp()
  const loc = useLocation()
  const go = useNavigate()
  const [name, setName] = useState(''),
    [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState(''),
    [key, setKey] = useState('')
  const [given, setGiven] = useState(''),
    [error, fail] = useState(''),
    [busy, setBusy] = useState(false)
  const nameOk = nameSchema.safeParse(name)
  const title = create ? 'Create an account' : recover ? 'Recover your account' : 'Sign in'
  const atCheck = returnTo === '/check'
  const atJoin = returnTo === '/join' && !!invite
  function finish() {
    const dest = localReturn(returnTo)
    setReturn('/trips')
    setGiven('')
    if (atCheck && (!guest.transferUntil || guest.transferUntil < Date.now())) {
      setGuest(blank())
      go('/check', { replace: true, state: { lost: true } })
    } else {
      if (atCheck) setGuest((g) => ({ ...g, transferUntil: undefined }))
      go(dest, { replace: true, state: atCheck ? { screen: 'save' } : undefined })
    }
  }
  function cancel() {
    if (atJoin) setInvite('')
    if (atCheck) setGuest((g) => ({ ...g, transferUntil: undefined }))
    setReturn('/trips')
    go(atCheck ? '/check' : '/', { state: atCheck ? { screen: 'save' } : undefined })
  }
  async function submit() {
    fail('')
    const validated = pass.safeParse(password)
    if (!nameOk.success) {
      fail(create ? nameOk.error.issues[0].message : 'Check your username and try again.')
      return
    }
    if ((create || recover) && !validated.success) {
      fail(validated.error.issues[0].message)
      return
    }
    if ((create || recover) && password !== confirm) {
      fail('The passwords don’t match.')
      return
    }
    setBusy(true)
    try {
      const result = await authCall(create ? '/accounts' : recover ? '/recovery' : '/sessions', {
        username: name,
        password,
        ...(recover ? { key: key.trim() } : {}),
      })
      account(result.username)
      setPassword('')
      setConfirm('')
      setKey('')
      if (result.key) setGiven(result.key)
      else finish()
    } catch (e) {
      if (e instanceof ApiError && !e.status) {
        const s = await session().catch(() => null)
        if (s?.username === nameOk.data) {
          account(s.username)
          fail(
            create || recover
              ? 'You’re signed in, but the key wasn’t received. Replace it from Account.'
              : 'You’re signed in. Continue to your trips.',
          )
        } else fail('We couldn’t verify the result. Try signing in with the password you chose.')
      } else fail(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Page className="entry-page auth-page">
      <div className="entry-copy">
        <Title
          kicker="Private workspace"
          sub={
            recover
              ? 'Replace your password and get a new recovery key.'
              : 'Save your check, keep a history and invite one trusted companion.'
          }
        >
          {title}
        </Title>
        <JourneyScene kind="account" />
      </div>
      <div className="auth-shell">
        {atCheck && (
          <Notice>
            Your reviewed check stays in this tab for up to ten minutes. You’ll confirm it again before
            saving.
          </Notice>
        )}
        {atJoin && <Notice>After signing in, you’ll decide whether to join the shared trip.</Notice>}
        {loc.state?.expired && (
          <Notice>Your session needs a new sign-in. You’ll return to the requested page.</Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        {username ? (
          <Button onClick={finish}>
            Continue as {username} <ArrowRight size={18} />
          </Button>
        ) : (
          <form className="stack" onSubmit={handle(submit)}>
            <TextField
              label="Username"
              autoComplete="username"
              value={name}
              required
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
              hint={
                create
                  ? 'Use 3–32 letters, numbers, dots, hyphens or underscores. No email needed.'
                  : undefined
              }
            />
            {recover && (
              <TextField
                label="One-time recovery key"
                required
                value={key}
                autoComplete="off"
                onChange={(e) => setKey(e.target.value)}
              />
            )}
            <Password
              label={recover ? 'New password' : 'Password'}
              value={password}
              set={setPassword}
              creating={create || recover}
            />
            {(create || recover) && (
              <>
                <small>Use 15–128 characters. Spaces are welcome.</small>
                <Password label="Confirm password" value={confirm} set={setConfirm} creating />
              </>
            )}
            <Button type="submit" busy={busy && 'Checking account…'}>
              {recover ? 'Replace password' : title} <ArrowRight size={18} />
            </Button>
          </form>
        )}
        {recover && (
          <p className="hint">
            Lost both your password and key? You’ll need a new account. Your old trips can’t be recovered.
          </p>
        )}
        <div className="auth-links">
          {create || recover ? (
            <Link to="/sign-in">Back to sign in</Link>
          ) : (
            <>
              <Link to="/create-account">Create an account</Link>
              <Link to="/recover">Forgot password?</Link>
            </>
          )}
          <Button variant="text" onClick={cancel}>
            Cancel
          </Button>
        </div>
        <div className="fine">
          <ShieldCheck size={16} />
          Local account on this computer · <Link to="/privacy">Privacy</Link>
        </div>
      </div>
      {given && <KeyScreen value={given} done={finish} />}
    </Page>
  )
}

export function Account() {
  const { username, account, museOff, setMuseOff, say } = useApp()
  const go = useNavigate()
  const [task, setTask] = useState<'password' | 'recovery' | 'delete' | ''>('')
  const [current, setCurrent] = useState(''),
    [password, setPassword] = useState(''),
    [repeat, setRepeat] = useState('')
  const [given, setGiven] = useState(''),
    [error, fail] = useState(''),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false)
  const info = useQuery({
    queryKey: ['me', username],
    queryFn: () => get<{ username: string; count: number }>('/me'),
  })
  if (info.isPending) return <Loading label="Checking membership" />
  if (!info.data) return <Unavailable privatePage error={info.error} retry={() => info.refetch()} />
  function close() {
    setTask('')
    setCurrent('')
    setPassword('')
    setRepeat('')
    setConfirm(false)
    fail('')
  }
  async function signOut() {
    setBusy(true)
    try {
      await authCall('/sessions/current', {}, 'DELETE')
      go('/', { replace: true, flushSync: true })
      account(null)
      say('Signed out. Local drafts cleared.')
    } catch (e) {
      fail('Sign-out could not be confirmed. Reconnect and try again. ' + message(e))
    } finally {
      setBusy(false)
    }
  }
  async function submit() {
    if (task === 'password' && password !== repeat) {
      fail('The new passwords don’t match.')
      return
    }
    setBusy(true)
    try {
      const result = await authCall(
        task === 'delete' ? '/me' : '/me/' + task,
        { current, ...(task === 'delete' ? { confirm } : task === 'password' ? { password } : {}) },
        task === 'delete' ? 'DELETE' : 'POST',
      )
      if (task === 'delete') {
        go('/', { replace: true, flushSync: true })
        account(null)
        say('Account deleted.')
      } else if (result.key) setGiven(result.key)
      else say('Password changed. Other sessions signed out.')
      close()
    } catch (e) {
      if (e instanceof ApiError && !e.status && task === 'delete') {
        account(null)
        go('/sign-in')
        say('Deletion status is uncertain. Sign in again to check.')
      } else fail(message(e))
    } finally {
      setBusy(false)
    }
  }
  const label =
    task === 'password' ? 'Change password' : task === 'recovery' ? 'Replace recovery key' : 'Delete account'
  return (
    <Page narrow>
      <Title art="folio" kicker="Account" sub="Private account on this computer">
        {username}
      </Title>
      <div className="stack">
        {!task && error && <Notice tone="error">{error}</Notice>}
        <section className="panel stack">
          <h2>
            <UserRound size={23} /> Saved trips
          </h2>
          <p>
            You’re a member of {info.data.count} of 5 possible trips. Each trip expires 30 days after
            creation. Both travelers can read its entire current contents and retained history.
          </p>
          <Link to="/trips">
            Manage trips <ArrowRight size={16} />
          </Link>
        </section>
        <section className="panel stack">
          <h2>Assistance</h2>
          <Choice checked={!museOff} onChange={(v) => setMuseOff(!v)}>
            Offer AI assistance on this device
          </Choice>
          <p className="hint">
            Each text or audio request requires your choice. Turning this off stops future requests. It can’t
            recall anything already shared with the model provider (Amazon Bedrock or Meta).
          </p>
          <Link to="/privacy">Privacy and retention</Link>
        </section>
        <section className="panel stack">
          <h2>
            <KeyRound size={23} /> Sign-in and recovery
          </h2>
          <div className="actions">
            <Button variant="secondary" onClick={() => setTask('password')}>
              Change password
            </Button>
            <Button variant="secondary" onClick={() => setTask('recovery')}>
              Replace recovery key
            </Button>
          </div>
          <Button onClick={signOut} busy={busy && !task && 'Signing out…'}>
            Sign out
          </Button>
        </section>
        <section className="panel stack">
          <h2>Delete account</h2>
          <p>
            Remove your password, recovery key and sessions permanently. Leave or delete your trips first.
          </p>
          <Button variant="danger" disabled={!!info.data.count} onClick={() => setTask('delete')}>
            Delete account
          </Button>
        </section>
      </div>
      {task && (
        <Modal title={label} close={close} locked={busy}>
          <form className="stack" onSubmit={handle(submit)}>
            {error && <Notice tone="error">{error}</Notice>}
            <Password label="Current password" value={current} set={setCurrent} />
            {task === 'password' && (
              <>
                <Password label="New password" value={password} set={setPassword} creating />
                <small>Use 15–128 characters.</small>
                <Password label="Repeat new password" value={repeat} set={setRepeat} creating />
              </>
            )}
            {task === 'recovery' && (
              <p>Your previous recovery key will stop working. Other sessions will sign out.</p>
            )}
            {task === 'delete' && (
              <Choice checked={confirm} onChange={setConfirm}>
                I understand my account will be permanently deleted.
              </Choice>
            )}
            <Button
              variant={task === 'delete' ? 'danger' : 'primary'}
              disabled={task === 'delete' && !confirm}
              type="submit"
              busy={busy && 'Saving…'}
            >
              <Check size={16} />
              {label}
            </Button>
          </form>
        </Modal>
      )}
      {given && <KeyScreen value={given} done={() => setGiven('')} />}
    </Page>
  )
}
