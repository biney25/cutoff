import pg, { type PoolClient } from 'pg'
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

export type Db = pg.Pool
export type Client = PoolClient
export type Database = { pool: Db; stop: () => Promise<void> }
const migration = readFileSync(new URL('../../infra/001.sql', import.meta.url), 'utf8')
const defaultDir = join(
  homedir(),
  process.platform === 'win32' ? 'AppData/Local' : '.local/share',
  'Cutoff',
  'v1',
)
export const secret = () => randomBytes(32).toString('base64url')
function password(dir: string, role: string) {
  const path = join(dir, role + '.key')
  if (!existsSync(path)) writeFileSync(path, secret(), { mode: 0o600, flag: 'wx' })
  const value = readFileSync(path, 'utf8').trim()
  if (!/^[a-zA-Z0-9_-]{43}$/.test(value)) throw Error('Local database key is unavailable')
  return value
}

const config = {
  max: 5,
  connectionTimeoutMillis: 4000,
  statement_timeout: 4000,
  idle_in_transaction_session_timeout: 5000,
  application_name: 'cutoff',
}
// PostgreSQL binds only to loopback. Let the OS choose a free port because
// Windows can reserve whole port ranges even with no active listener.
async function databasePort(requested: number) {
  if (!Number.isInteger(requested) || requested < 0 || requested > 65535) {
    throw Error('CUTOFF_DB_PORT must be an integer from 0 to 65535.')
  }
  if (requested) return requested
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  try {
    const address = socket.address()
    if (!address || typeof address === 'string') throw Error('No local database port available')
    return address.port
  } finally {
    const closed = once(socket, 'close')
    socket.close()
    await closed
  }
}
export async function database(
  dir = process.env.CUTOFF_DATA_DIR ?? defaultDir,
  requestedPort = Number(process.env.CUTOFF_DB_PORT ?? 0),
): Promise<Database> {
  if (process.env.CUTOFF_DATABASE_URL) {
    // This path expects a pre-migrated, dedicated database and a limited role.
    const pool = new pg.Pool({ ...config, connectionString: process.env.CUTOFF_DATABASE_URL })
    await pool.query('SELECT 1 FROM accounts LIMIT 1')
    return { pool, stop: () => pool.end() }
  }
  const { default: EmbeddedPostgres } = await import('embedded-postgres')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const admin = password(dir, 'migration')
  const service = password(dir, 'service')
  const databaseDir = join(dir, 'cluster')
  // Request a clean checkpoint on Windows. The upstream Windows stop uses a forced taskkill.
  class LocalCluster extends EmbeddedPostgres {
    private started = false
    override async start() {
      await super.start()
      this.started = true
    }
    override async stop() {
      if (!this.started) return
      this.started = false
      if (process.platform !== 'win32') return super.stop()
      const moduleName = '@embedded-postgres/windows-x64'
      const { pg_ctl: executable } = await import(moduleName)
      await promisify(execFile)(executable, ['-D', databaseDir, '-w', '-t', '10', '-m', 'fast', 'stop'], {
        windowsHide: true,
        timeout: 15000,
      })
    }
  }
  const port = await databasePort(requestedPort)
  const server = new LocalCluster({
    databaseDir,
    user: 'cutoff_migrate',
    password: admin,
    port,
    authMethod: 'scram-sha-256',
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    postgresFlags: [
      '-h',
      '127.0.0.1',
      '-c',
      'shared_buffers=32MB',
      '-c',
      'max_connections=20',
      '-c',
      'log_min_error_statement=panic',
      '-c',
      'log_parameter_max_length_on_error=0',
    ],
    onLog: () => {},
    onError: () => {},
  })
  if (!existsSync(join(databaseDir, 'PG_VERSION'))) await server.initialise()
  await server.start()
  const base = { host: '127.0.0.1', port, database: 'postgres' }
  const conn = new pg.Client({ ...base, user: 'cutoff_migrate', password: admin })
  try {
    await conn.connect()
    await conn.query('BEGIN')
    await conn.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC')
    if (!(await conn.query("SELECT 1 FROM pg_roles WHERE rolname='cutoff_runtime'")).rowCount) {
      await conn.query('CREATE ROLE cutoff_runtime LOGIN PASSWORD ' + pg.escapeLiteral(service))
    }
    await conn.query(migration)
    await conn.query('GRANT USAGE ON SCHEMA public TO cutoff_runtime')
    await conn.query(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON accounts,sessions,members,trips,receipts,quotas TO cutoff_runtime',
    )
    await conn.query('COMMIT')
  } catch (err) {
    await conn.end().catch(() => {})
    await server.stop()
    throw err
  }
  await conn.end()
  const pool = new pg.Pool({ ...config, ...base, user: 'cutoff_runtime', password: service })
  pool.on('error', () => console.error('Idle database connection lost'))
  await pool.query('SELECT 1 FROM accounts LIMIT 1')
  return {
    pool,
    stop: async () => {
      await pool.end()
      await server.stop()
    },
  }
}

export async function transaction<T>(db: Db, fn: (c: Client) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const client = await db.connect()
    try {
      await client.query('BEGIN')
      const result = await fn(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      if ((error as { code?: string })?.code !== '40P01' || attempt >= 1) throw error
    } finally {
      client.release()
    }
  }
}

export async function sweep(pool: Db, now = Date.now()) {
  for (const table of ['trips', 'receipts', 'quotas']) {
    await pool.query(
      `DELETE FROM ${table} WHERE ctid IN (SELECT ctid FROM ${table} WHERE expires <= $1 LIMIT 100)`,
      [now],
    )
  }
  await pool.query('DELETE FROM sessions WHERE seen <= $1 OR issued <= $2', [now - 1800000, now - 43200000])
}
