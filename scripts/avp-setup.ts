// Preview by default, including when a shell removes the option separator.
// An explicit --apply can create a new store. Existing stores are never modified.
import {
  CreatePolicyCommand,
  CreatePolicyStoreCommand,
  PutSchemaCommand,
  VerifiedPermissionsClient,
} from '@aws-sdk/client-verifiedpermissions'
import { avpBundle, NAMESPACE } from '../apps/api/avp'

const args = process.argv.slice(2)
if (args.length > 1 || (args.length === 1 && !['--dry-run', '--apply'].includes(args[0]))) {
  console.error('Choose either --dry-run or --apply. No AWS call was made.')
  process.exit(1)
}
const bundle = avpBundle()
if (args[0] !== '--apply') {
  console.log(JSON.stringify(bundle.schema, null, 2))
  for (const p of bundle.policies) console.log('\n' + p)
  console.log(`\n${bundle.policies.length} policies in namespace ${NAMESPACE}. No AWS call was made.`)
  process.exit(0)
}
if (process.env.CUTOFF_AVP_STORE?.trim()) {
  console.error('An existing store is configured. No policies were changed.')
  process.exit(1)
}
if (!process.env.AWS_REGION?.trim()) {
  console.error('Set AWS_REGION before creating a store.')
  process.exit(1)
}
const client = new VerifiedPermissionsClient({})
const created = await client.send(
  new CreatePolicyStoreCommand({
    validationSettings: { mode: 'STRICT' },
    description: 'Cutoff access rules (read-only preview)',
  }),
)
const store = created.policyStoreId
if (!store) throw new Error('AWS returned no policy store ID.')
console.log('Created policy store', store)
// Print the ID before uploading so the operator can identify an incomplete store.
await client.send(
  new PutSchemaCommand({ policyStoreId: store, definition: { cedarJson: JSON.stringify(bundle.schema) } }),
)
for (const statement of bundle.policies)
  await client.send(
    new CreatePolicyCommand({
      policyStoreId: store,
      definition: { static: { statement, description: 'Cutoff access rule' } },
    }),
  )
console.log(`Loaded the schema and ${bundle.policies.length} policies. Verified Permissions validated them.`)
console.log(
  `\nStart Cutoff with:\n  CUTOFF_AVP_STORE=${store} AWS_REGION=${process.env.AWS_REGION} npm start`,
)
