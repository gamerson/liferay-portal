#!/usr/bin/env bash

set -euo pipefail

#
# Deploys the function host for one account as its own Cloud Run service, run
# by its own service account with no roles, and lets only the runner invoke it.
#
# Usage: deploy-function-host.sh <accountEntryId>
#
# Set FUNCTION_HOST_IMAGE to deploy a prebuilt image instead of building
# function-host with Cloud Build.
#
# Set EGRESS_NETWORK and EGRESS_SUBNET to a VPC subnet with no Cloud NAT to
# block outbound internet access from the snippets.
#

function main {
	local account_entry_id="${1:?Usage: deploy-function-host.sh <accountEntryId>}"

	: "${GCP_PROJECT:?}" "${GCP_REGION:?}" "${RUNNER_MEMBER:?}"

	local service="wf-fn-${account_entry_id}"

	local service_account="${service}@${GCP_PROJECT}.iam.gserviceaccount.com"

	if ! gcloud iam service-accounts describe "${service_account}" --project "${GCP_PROJECT}" &> /dev/null
	then
		gcloud iam service-accounts create "${service}" \
			--display-name "Workflow functions for account ${account_entry_id}" \
			--project "${GCP_PROJECT}"
	fi

	local deploy_args=(
		--concurrency 1
		--max-instances 5
		--no-allow-unauthenticated
		--project "${GCP_PROJECT}"
		--region "${GCP_REGION}"
		--service-account "${service_account}"
		--timeout 30
	)

	if [ -n "${FUNCTION_HOST_IMAGE:-}" ]
	then
		deploy_args+=(--image "${FUNCTION_HOST_IMAGE}")
	else
		deploy_args+=(--source "$(dirname "$(readlink --canonicalize "${0}")")/../function-host")
	fi

	if [ -n "${EGRESS_NETWORK:-}" ]
	then
		deploy_args+=(
			--network "${EGRESS_NETWORK}"
			--subnet "${EGRESS_SUBNET:?}"
			--vpc-egress all-traffic
		)
	else
		echo "EGRESS_NETWORK is not set, so snippets can reach the internet." >&2
	fi

	gcloud run deploy "${service}" "${deploy_args[@]}"

	gcloud run services add-iam-policy-binding "${service}" \
		--member "${RUNNER_MEMBER}" \
		--project "${GCP_PROJECT}" \
		--region "${GCP_REGION}" \
		--role roles/run.invoker
}

main "${@}"