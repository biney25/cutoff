import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.CUTOFF_DATA_DIR = mkdtempSync(join(tmpdir(), 'cutoff-browser-'))
process.env.CUTOFF_DB_PORT = '54866'
process.env.PORT = '4186'
process.env.CUTOFF_ASSIST = 'off'
delete process.env.CUTOFF_DATABASE_URL
delete process.env.CUTOFF_META_FILE
await import('../apps/api/server')
