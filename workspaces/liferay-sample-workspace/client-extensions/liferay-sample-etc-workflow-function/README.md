# Liferay Sample Etc Workflow Function

A prototype backend for account-scoped workflow functions (LCD-54666). It shows how an AI Hub customer's JavaScript snippet can run outside DXP, for that customer's account only, as a step in an AI-scoped workflow. It uses only existing client extension types: a `workflowAction` and an `oAuthApplicationUserAgent`.

## How It Works

```
DXP workflow node (function#liferay-sample-etc-workflow-function)
  │  payload: accountEntryId, functionReference (the snippet), entryDTO, transitionURL, ...
  ▼
runner (this client extension, app.js)       trusted boundary, holds the DXP token
  │  POST {code, payload} with a Google ID token
  ▼
Cloud Run service wf-fn-<accountEntryId>     one per account, own service account with no roles
  │  {result: "<transition name>"}
  ▼
runner → POST transitionURL {transitionName}
```

- DXP adds `accountEntryId` and `accountExternalReferenceCode` only for AI-scoped workflow definitions. The runner rejects payloads without them.
- The snippet never sees the DXP access token. It only gets the payload.
- The account boundary is the Cloud Run service, not the `vm` context in `function-host/server.js`.

## Writing a Function

Paste the snippet into the function node's script field in the workflow builder. It is the body of an async function that receives `payload` and returns one of `payload.nextTransitionNames`:

```js
return payload.entryDTO.amount > 1000 ? 'reject' : 'approve';
```

## Deploying a Function Host for an Account

```bash
export GCP_PROJECT=<project-id>
export GCP_REGION=<region>
export RUNNER_MEMBER=<IAM member the runner authenticates as, e.g. serviceAccount:runner@<project-id>.iam.gserviceaccount.com>

scripts/deploy-function-host.sh <accountEntryId>
```

To block outbound internet access from snippets, also set `EGRESS_NETWORK` and `EGRESS_SUBNET` to a VPC subnet with no Cloud NAT.

## Running the Runner

Set `GCP_PROJECT_NUMBER` and `GCP_REGION` so the runner can build each account's Cloud Run URL, and give it Google Application Default Credentials for `RUNNER_MEMBER`.

## Limits

- The function node must be on a task assigned to a user. The runner advances the workflow through change-transition, which only accepts the task's first assignee.
- Functions cannot call DXP. Revisit the design (LCD-54666) before allowing it.