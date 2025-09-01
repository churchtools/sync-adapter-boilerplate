'use strict';

import clientManager from './client.js';
import { getLogger } from './logger.js';
import statusCodes from './statusCodes.js';
import adapterDetails from '../src/adapterDetails.js';

const logger = getLogger({ module: 'adapterController.js' });

export default {
    getConnection: (req, res) => {
        return res.status(statusCodes.OK).json(adapterDetails.getConnectionHeaders());
    },

    getInfo: (req, res) => {
        return res.status(statusCodes.OK).json({
            data: adapterDetails.getInfo()
        });
    },

    getLogo: (req, res) => {
        return res.status(statusCodes.OK).json({
            data: adapterDetails.getLogo()
        });
    },

    getDomainTypes: (req, res) => {
        const domainTypes = adapterDetails.getDomainTypes(req);
        Object.keys(domainTypes).forEach(domainType => {
            domainTypes[domainType].controller = undefined;
        });
        return res.status(statusCodes.OK).json({
            data: domainTypes
        });
    },

    testConnection: (req, res) => {
        const host = req.headers[adapterDetails.getExternalSystemIdentificationHeaderName()];
        clientManager.removeClient(host);
        const client = clientManager.getClient(req.headers);
        client.validateConnection()
            .then(() => {
                logger.info('[' + req.reqId + '] Connection test to ' + host + ' successful');
                return res.status(statusCodes.OK).json({
                    status: statusCodes.OK,
                    statusText: 'Connection test to ' + host + ' successful'
                });
            })
            .catch(error => {
                const message = error.message ? error.message : error.statusText;
                const errorMessage = 'Connection test to ' + host + ' failed: ' + message;
                logger.error('[' + req.reqId + '] ' + errorMessage);
                clientManager.removeClient(host);
                return res.status(statusCodes.FORBIDDEN).json({
                    status: statusCodes.FORBIDDEN,
                    statusText: errorMessage
                });
            });
    }
};
