'use strict';

import config from '../config.js';
import client from './client.js';
import statusCodes from './statusCodes.js';
import adapterDetails from '../src/adapterDetails.js';

export default {
    /**
     * Checks if the caller is authorized to use the adapter.
     * Checks the provided x_adapter_auth header against the token in the .env file.
     * DO NOT CHANGE!
     */
    isAuthorized: (req, res, next) => {
        if (req.headers['x_adapter_auth'] === config.auth.adapterToken) {
            next();
        } else {
            res.status(statusCodes.UNAUTHORIZED).json({
                status: statusCodes.UNAUTHORIZED,
                statusText: 'Unauthorized'
            });
        }
    },

    /**
     * Checks, if the required authentication headers that are needed to access the external system are present.
     * Then establishes a connection to the external system and stores it in req.client
     * DO NOT CHANGE!
     */
    ensureConnection: (req, res, next) => {
        const headers = adapterDetails.getConnectionHeaders();
        let headerMissing = null;
        headers.forEach(header => {
            if (!req.headers[header.header.toLowerCase()]) {
                headerMissing = header.header.toLowerCase();
            }
        });
        if (headerMissing) {
            res.status(statusCodes.FORBIDDEN).json({
                status: statusCodes.FORBIDDEN,
                statusText: `Authentication header ${headerMissing} is missing`
            });
        } else {
            req.client = client.getClient(req.headers);
            next();
        }
    },
};
