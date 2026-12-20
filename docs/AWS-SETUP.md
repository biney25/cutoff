# AWS setup

Cutoff needs no AWS account to run locally, test both builds or verify its Cedar rules. AWS services are optional. Check the selected account, plan, region and cost limits before creating resources or calling any live service.

Never paste access keys into chat, an issue, the README or a committed file.

## 1. Hosted guest demo on AWS Amplify

The [hosted demo](https://cutoff.amplify.app/) serves static files. The Delhi example and temporary check use on-device rules. Account pages direct visitors to the local version. Credentials, model access and private trips belong on the local service.

The build generates an HTML file for each fixed route. Direct links such as `/sample` and `/check` work without a rewrite rule. It also includes `amplify.jsonc` for a single-page fallback and `customHttp.yml` for hosts that support custom headers.

**Build the static site**

```sh
npm ci --ignore-scripts
npm run build:hosted
```

For a manual deployment, zip the contents of `dist/` with `index.html` at the root. In the selected Amplify console, use a static deployment with the build step disabled.

Verify [the sample](https://cutoff.amplify.app/sample) and [the temporary check](https://cutoff.amplify.app/check) by direct navigation. Server-only pages such as `/trips` and `/sign-in` should point to the local version.

If you run the full app in this folder afterward, restore its build with `npm run build` before `npm start`.

**Update an existing app**

Open the app’s [Deployments view](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-deployments.html) and check the environment, source and URL before creating a deployment. For a manual site, select the tested prebuilt ZIP with its build step off. Keep the previous deployment available. For a connected repository, verify the branch and use its normal deployment path. Confirm the public app includes **Try the handoff**, lets you accept a corrected time and shows **Fill example** on the temporary check. A successful Git push alone does not confirm deployment.

**Connect a repository**

The newer AWS Amplify reads [amplify.jsonc](../amplify.jsonc) and the older Amplify Hosting reads [amplify.yml](../amplify.yml). Both run `npm run build:hosted`.

**Security headers.** The project provides `customHttp.yml`. Check which headers the deployment actually serves. The hosted browser tests apply the configured content security policy on a local static server.

## 2. Optional text assistance on Amazon Bedrock

The guest build runs entirely in the browser. The local Node service can use the [Bedrock Converse adapter](../apps/assist/bedrock.ts). Automated tests use an injected response. Live regional availability, IAM access, accuracy and costs remain unverified for the project account.

[AWS lists Nova 2 Lite](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-2-lite.html) as global-only from Mumbai. The direct `amazon.nova-2-lite-v1:0` ID does not support in-region inference there. Cutoff will never select a global profile automatically.

An operator who has checked access, routing and costs can select `CUTOFF_TEXT_PROVIDER=bedrock` and a supported `CUTOFF_BEDROCK_MODEL` with Converse and tool use. Configure the AWS region and credentials outside the repository. Verify the model, routing, data residency, permissions and cost limits before enabling it. Missing model selection leaves text assistance off. Selecting Bedrock does not route failed text requests to Meta. Optional voice transcription uses a separate Meta key.

A live Bedrock benchmark uses `node --import tsx scripts/muse-benchmark.ts --live --bedrock` and makes two potentially billable requests per selected case. The default suite covers 24 cases. It is separate from the offline tests.

## 3. Optional Amazon Verified Permissions preview

`npm run avp:setup` prints the namespaced bundle locally. It works without credentials. The explicit `--dry-run` flag does the same. Flags other than `--dry-run` or `--apply` are rejected.

The only write mode is `node --import tsx scripts/avp-setup.ts --apply`. It requires a configured region and creates a **new** strict-validation store. Review the account, permissions and costs first. The script refuses to modify an existing `CUTOFF_AVP_STORE` and prints the new ID before loading any rules. If a load stops partway, inspect that store before attempting another creation. A partial upload can leave a resource behind.

For an already validated store, configure `CUTOFF_AVP_STORE` and the correct region in the local runtime. The practice trip's **View access check** asks for a read-only comparison after the database transaction closes. Local Cedar authorizes every operation. The comparison can wait for an AWS response. Standard private trips skip this preview.
