# AWS setup

Cutoff works without AWS. These three optional pieces each use an AWS account. Everything here fits the AWS free plan: Amplify Hosting, Amazon Bedrock and Amazon Verified Permissions are all on its list of supported services. The free plan does not allow cross-Region inference, so Cutoff calls Amazon Nova 2 Lite directly in Asia Pacific (Mumbai), `ap-south-1`.

Never paste access keys into chat, an issue, the README or a committed file.

## 1. Hosted guest demo on AWS Amplify Hosting

The hosted demo is the same app built with `VITE_HOSTED=1` and served as static files. The Delhi example and the temporary check run fully in the browser. Accounts, private trips and AI assistance show where to find the local version. The repository already contains the build settings ([amplify.yml](../amplify.yml)) and security headers ([customHttp.yml](../customHttp.yml)).

1. Open the AWS Amplify console in **Asia Pacific (Mumbai)** and create a new app.
2. Choose **GitHub**, authorize access, and pick this repository and the `main` branch. You need admin access to the repository. Otherwise ask its owner to connect it.
3. Amplify detects `amplify.yml`. Keep it and deploy.
4. Open **Hosting → Rewrites and redirects**, choose to manage them as JSON and paste:

   ```json
   [
     {
       "source": "</^[^.]+$|\\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>",
       "target": "/index.html",
       "status": "200"
     }
   ]
   ```

   This sends app routes such as `/sample` and `/check` to the single-page app.

5. Open the generated `amplifyapp.com` address and check `/`, `/sample` and `/check`. `/trips` should say _Available in the local version_.

If the console labels differ slightly, the steps are the same: connect the repository, keep the build settings, add the rewrite.

**Without GitHub access.** Build the hosted version and upload it by hand:

```sh
npm ci --ignore-scripts
VITE_HOSTED=1 npm run build
cp customHttp.yml dist/
cd dist && zip -r ../cutoff-hosted.zip . && cd ..
```

In the Amplify console choose **Deploy without Git**, upload `cutoff-hosted.zip`, then add the same rewrite as in step 4. Upload a new zip after each change.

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
