/**
 * SPDX-FileCopyrightText: (c) 2026 Liferay, Inc. https://liferay.com
 * SPDX-License-Identifier: LGPL-2.1-or-later OR LicenseRef-Liferay-DXP-EULA-2.0.0-2023-06
 */

export default {
	'configTreePaths': [
		process.env.LIFERAY_ROUTES_CLIENT_EXTENSION,
		process.env.LIFERAY_ROUTES_DXP,
	],
	'gcp.project.number': process.env.GCP_PROJECT_NUMBER,
	'gcp.region': process.env.GCP_REGION,
	'liferay.oauth.application.external.reference.codes':
		'liferay-sample-etc-workflow-function-oaua',
	'readyPath': '/ready',
	'server.port': 3002,
};
