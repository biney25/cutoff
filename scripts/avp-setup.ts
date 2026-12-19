// Creates or refreshes an Amazon Verified Permissions policy store with Cutoff's rules.
//
//   npm run avp:setup -- --dry-run       print the namespaced schema and policies, no AWS calls
//   AWS_REGION=ap-south-1 npm run avp:setup
//   CUTOFF_AVP_STORE=<id> AWS_REGION=ap-south-1 npm run avp:setup   replace the rules in that store
//
// Credentials come from the normal AWS chain (AWS_PROFILE, environment or SSO). The store
// is used only by the read-only access check. Local Cedar keeps making every decision.
import {
  CreatePolicyCommand,
  CreatePolicyStoreCommand,
  DeletePolicyCommand,
  GetPolicyStoreCommand,
  ListPoliciesCommand,
  PutSchemaCommand,
  VerifiedPermissionsClient,
} from '@aws-sdk/client-verifiedpermissions'
import { avpBundle, NAMESPACE } from '../apps/api/avp'

const bundle = avpBundle()
// Marks stores this script created, so it never clears the policies of an unrelated store.
const DESCRIPTION = 'Cutoff access rules (read-only preview)'
if (process.argv.includes('--dry-run')) {
  console.log(JSON.stringify(bundle.schema, null, 2))
  for (const p of bundle.policies) console.log('\n' + p)
  console.log(`\n${bundle.policies.length} policies in namespace ${NAMESPACE}. No AWS call was made.`)
  process.exit(0)
}
if (!process.env.AWS_REGION) {
  console.error('Set AWS_REGION first, for example AWS_REGION=ap-south-1.')
  process.exit(1)
}
const client = new VerifiedPermissionsClient({})
let store = process.env.CUTOFF_AVP_STORE?.trim()
if (!store) {
  const created = await client.send(
    new CreatePolicyStoreCommand({
      validationSettings: { mode: 'STRICT' },
      description: DESCRIPTION,
    }),
  )
  store = created.policyStoreId!
  console.log('Created policy store', store)
} else {
  // Only replace policies in a store this script created.
  const existing = await client.send(new GetPolicyStoreCommand({ policyStoreId: store }))
  if (existing.description !== DESCRIPTION) {
    console.error(`Policy store ${store} was not created by this script. Its policies were left unchanged.`)
    process.exit(1)
  }
  let nextToken: string | undefined
  const old: string[] = []
  do {
    const page = await client.send(new ListPoliciesCommand({ policyStoreId: store, nextToken }))
    old.push(...(page.policies ?? []).map((p) => p.policyId!))
    nextToken = page.nextToken
  } while (nextToken)
  for (const policyId of old) await client.send(new DeletePolicyCommand({ policyStoreId: store, policyId }))
  console.log(`Removed ${old.length} earlier policies from ${store}`)
}
await client.send(
  new PutSchemaCommand({ policyStoreId: store, definition: { cedarJson: JSON.stringify(bundle.schema) } }),
)
// If a call fails part-way, run the script again with CUTOFF_AVP_STORE to finish the load.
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
