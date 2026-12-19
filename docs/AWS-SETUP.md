# AWS setup

Cutoff works without AWS. These three optional pieces each use an AWS account. Everything here fits the AWS free plan: AWS Amplify, Amazon Bedrock and Amazon Verified Permissions are all on its list of supported services. The free plan does not allow cross-Region inference, so Cutoff calls Amazon Nova 2 Lite directly in Asia Pacific (Mumbai), `ap-south-1`.

Never paste access keys into chat, an issue, the README or a committed file.

## 1. Hosted guest demo on AWS Amplify

The hosted demo is the same app built with `npm run build:hosted` and served as static files. The Delhi example and the temporary check run fully in the browser. Accounts, private trips and AI assistance show where to find the local version.

The build gives every app route, such as `/sample` and `/check`, its own copy of the page, so direct links work without any redirect or rewrite rule. It also writes `amplify.jsonc`, which asks the newer AWS Amplify for single-page-app fallback, and copies [customHttp.yml](../customHttp.yml) for the older Amplify Hosting.

**Upload a zip (works on both consoles, no GitHub access needed)**

```sh
npm ci --ignore-scripts
npm run build:hosted
```

Zip the **contents** of `dist/`, not the folder itself. Then, in the Amplify console in **Asia Pacific (Mumbai)**:

1. Choose **Create new app**, then **Deploy without Git**.
2. Name the app `cutoff`, name the branch or environment `production`, and choose **Drag and drop**.
3. Leave **Build** unticked. The zip already holds the built site.
4. Drop the zip and choose **Save and deploy**.
5. Open the address Amplify shows and check `/`, `/sample` and `/check`. `/trips` should say _Available in the local version_.

To update, open the app's deployments and upload a new zip. No redirect rule is needed.

**Connect the repository instead (needs admin access to it)**

The newer AWS Amplify reads [amplify.jsonc](../amplify.jsonc) and the older Amplify Hosting reads [amplify.yml](../amplify.yml). Both run `npm run build:hosted`.

**Security headers.** The older Amplify Hosting applies `customHttp.yml`. The newer AWS Amplify does not support custom headers for static sites, so there the hosted demo runs without them. The app itself works the same either way, and it sends no data because the hosted build makes no API requests.

## 2. Amazon Bedrock for text assistance

With `CUTOFF_TEXT_PROVIDER=bedrock`, text assistance (reading an update, suggesting terms, comparing two clauses, shortening a draft) runs on **Amazon Nova 2 Lite** through Amazon Bedrock. Every suggestion still passes the same checks: quoted words must exist in the traveler's text, times must appear in the source, and the traveler confirms each field. Voice stays on Meta, because transcription services are not on the AWS free plan. Each button in the app names the provider it sends to.

1. In IAM, give your user this inline policy:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": "bedrock:InvokeModel",
         "Resource": "arn:aws:bedrock:ap-south-1::foundation-model/amazon.nova-2-lite-v1:0"
       }
     ]
   }
   ```

2. Put the access key in your terminal as `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`, and set `AWS_REGION=ap-south-1`.
3. Run the benchmark once. It makes 48 small requests to Nova and prints one line per case:

   ```sh
   node --import tsx scripts/muse-benchmark.ts --live --bedrock
   ```

4. Start Cutoff with `CUTOFF_TEXT_PROVIDER=bedrock npm start`. The startup line and the buttons then say _Amazon Bedrock_.

`CUTOFF_BEDROCK_MODEL` can set a different Bedrock model ID. If you change it, change the `Resource` in the policy above to that model, or Bedrock refuses every request.

## 3. Amazon Verified Permissions for the access check

1. Give your IAM user the `AmazonVerifiedPermissionsFullAccess` managed policy.
2. With the same terminal variables, run `npm run avp:setup` and copy the printed store ID.
3. Start Cutoff with `CUTOFF_AVP_STORE=<store ID>`. On practice trips, _View access check_ shows the AWS decision next to the local one.

The setup script refuses to change a policy store it did not create.

## Running everything together

```sh
CUTOFF_TEXT_PROVIDER=bedrock CUTOFF_AVP_STORE=<store ID> AWS_REGION=ap-south-1 npm start
```

## Cleanup

Delete the Amplify app and the Verified Permissions policy store, then deactivate the access key.
