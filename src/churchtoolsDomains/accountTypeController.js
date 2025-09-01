'use strict';

import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'accountTypeController.js' });

function handleError(req, res, errorName, error) {
    logger.error('error: ' + error.message);
    res.status(statusCodes.INTERNAL_ERROR).json({
        status: statusCodes.INTERNAL_ERROR,
        statusText: errorName + ': ' + error.message
    });
}

function transformObject(object) {
    return {
        id: object.id,
        name: object.name,
        balanceType: object.balanceType,
        sortKey: object.sortKey,
        meta: object.meta
    };
}

function transformParametersForPost(object) {
    return transformParametersForPut(object);
}

function transformParametersForPut(object) {
    return object;
}

export default {
    getDomainId: (req, res) => {
        // For a new adapter: adjust the domain id key here
        return res.status(statusCodes.OK).json({
            data: 'id'
        });
    },

    getMatching: (req, res) => {
        // The keys must not be changed! They are fix for domain type cost_center over all adapters
        return res.status(statusCodes.OK).json({
            data: [
                {
                    key: 'name',
                    fields: ['name']
                }
            ]
        });
    },

    getMapping: (req, res) => {
        // For a new adapter: adjust the fetching for account type mappings here
        let fields = [];
        Promise.resolve()
            .then(() => {
                fields.push({
                    key: 'name',
                    name: 'name',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'balanceType',
                    name: 'finance.balance.type',
                    fieldTypeCode: 'text',
                    required: false,
                    length: 30,
                    nullable: true,
                    createDefaults: false,
                    options: []
                });

                fields.push({
                    key: 'sortKey',
                    name: 'sortkey',
                    fieldTypeCode: 'number',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: []
                });
                logger.info('[' + req.reqId + '] returning ' + fields.length + ' mappings.');
                return res.status(statusCodes.OK).json({
                    data: fields
                });
            })
            .catch(
                /* istanbul ignore next */ error => {
                    handleError(req, res, 'Error fetching account type mappings', error);
                }
            );
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of cost centers here
        client
            .get(req, req.client, '/finance/accounttypes')
            .then(result => {
                logger.info('[' + req.reqId + '] returning ' + result.length + ' account types.');
                return res.status(statusCodes.OK).json({
                    data: result.map(object => {
                        return transformObject(object);
                    })
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching account types', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of account types here
        client
            .post(req, req.client, '/finance/accounttypes', transformParametersForPost(req.body))
            .then(accountType => {
                logger.info('[' + req.reqId + '] created account type #' + accountType.id);
                return res.status(statusCodes.OK).json(transformObject(accountType));
            })
            .catch(error => {
                handleError(req, res, 'Error creating account type', error);
            });
    },

    put: (req, res) => {
        // For a new adapter: adjust the update of account types here
        client
            .put(req, req.client, '/finance/accounttypes/' + req.params.objectId, transformParametersForPut(req.body))
            .then(accountType => {
                logger.info('[' + req.reqId + '] patched cost center #' + accountType.id);
                return res.status(statusCodes.OK).json(transformObject(accountType));
            })
            .catch(error => {
                handleError(req, res, 'Error updating account type', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of the account type here
        client
            .delete(req, req.client, '/finance/accounttypes/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted account type #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting account type', error);
            });
    }
};
