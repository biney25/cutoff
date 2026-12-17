import { database } from '../apps/api/db'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'cutoff-probe-'))
for (let i = 0; i < 2; i++) {
  const db = await database(dir, 54859)
  try {
    console.log(
      (
        await db.pool.query(
          "SELECT current_user,current_setting('server_version') AS version,has_table_privilege('trips','UPDATE') AS writable",
        )
      ).rows[0],
    )
  } finally {
    await db.stop()
  }
}
