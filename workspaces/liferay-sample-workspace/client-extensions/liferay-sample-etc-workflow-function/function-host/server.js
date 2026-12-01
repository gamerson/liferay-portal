/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

import http from 'node:http';
import vm from 'node:vm';

/**
 * Runs one account's workflow function snippets. The snippet is the body of an
 * async function that receives the workflow payload as `payload` and returns
 * the name of the transition to take. The vm context keeps the snippet away
 * from this module's globals; it is not the isolation boundary between
 * accounts. That boundary is the Cloud Run service, which is deployed once per
 * account.
 */
async function run({code, payload}) {
	const context = vm.createContext({payload});

	return await vm.runInContext(`(async () => {\n${code}\n})()`, context, {
		timeout: 5000,
	});
}

http.createServer(async (req, res) => {
	if (req.method !== 'POST') {
		res.writeHead(405).end();

		return;
	}

	let body = '';

	for await (const chunk of req) {
		body += chunk;
	}

	try {
		const result = await run(JSON.parse(body));

		res.writeHead(200, {'Content-Type': 'application/json'}).end(
			JSON.stringify({result})
		);
	}
	catch (error) {
		res.writeHead(500, {'Content-Type': 'application/json'}).end(
			JSON.stringify({error: String(error)})
		);
	}
}).listen(process.env.PORT || 8080);
