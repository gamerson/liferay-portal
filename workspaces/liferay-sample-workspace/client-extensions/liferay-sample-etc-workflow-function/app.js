/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import express from 'express';
import {GoogleAuth} from 'google-auth-library';
import fetch from 'node-fetch';

import config from './util/configTreePath.js';
import {
	corsWithReady,
	liferayJWT,
} from './util/liferay-oauth2-resource-server.js';
import {logger} from './util/logger.js';

const app = express();
const googleAuth = new GoogleAuth();

/**
 * Each account's functions run in that account's own Cloud Run service,
 * deployed by scripts/deploy-function-host.sh. The service has its own
 * service account with no roles, so the snippet cannot reach other accounts or
 * GCP resources. This process is the trusted boundary: the snippet only ever
 * sees the payload, never the DXP access token.
 */
async function runFunction(payload) {
	const url = `https://wf-fn-${payload.accountEntryId}-${config['gcp.project.number']}.${config['gcp.region']}.run.app`;

	const idTokenClient = await googleAuth.getIdTokenClient(url);

	const response = await idTokenClient.request({
		data: {code: payload.functionReference, payload},
		method: 'POST',
		url,
	});

	return response.data.result;
}

async function transition(authorization, payload, transitionName) {
	if (!payload.nextTransitionNames.includes(transitionName)) {
		throw new Error(
			`Function returned "${transitionName}", which is not one of ${payload.nextTransitionNames}`
		);
	}

	const response = await fetch(
		`${config['com.liferay.lxc.dxp.server.protocol']}://${config['com.liferay.lxc.dxp.mainDomain']}${payload.transitionURL}`,
		{
			body: JSON.stringify({transitionName}),
			headers: {
				'Authorization': authorization,
				'Content-Type': 'application/json',
			},
			method: 'POST',
		}
	);

	if (!response.ok) {
		throw new Error(
			`Change transition failed with ${response.status}: ${await response.text()}`
		);
	}
}

logger.log(`config: ${JSON.stringify(config, null, '\t')}`);

app.use(express.json({limit: '1mb'}));
app.use(corsWithReady);
app.use(liferayJWT);

app.get(config.readyPath, (req, res) => {
	res.send('READY');
});

app.post('/workflow/function', async (req, res) => {
	const payload = req.body;

	logger.log(`User ${req.jwt.username} is authorized`);
	logger.log(`json: ${JSON.stringify(payload, null, '\t')}`);

	if (
		!/^\d+$/.test(String(payload.accountEntryId)) ||
		!payload.functionReference
	) {
		logger.log(
			`Rejected workflow task ${payload.workflowTaskId}: no account or function`
		);

		res.status(400).send('An account and a function are required');

		return;
	}

	res.status(202).send();

	try {
		const result = await runFunction(payload);

		logger.log(
			`Account ${payload.accountEntryId} workflow task ${payload.workflowTaskId} returned ${JSON.stringify(result)}`
		);

		if (payload.transitionURL) {
			await transition(req.headers.authorization, payload, result);
		}
	}
	catch (error) {
		logger.error(
			`Account ${payload.accountEntryId} workflow task ${payload.workflowTaskId} failed\n%s`,
			error
		);
	}
});

app.listen(config['server.port'], () => {
	logger.log(`App listening on ${config['server.port']}`);
});

export default app;
