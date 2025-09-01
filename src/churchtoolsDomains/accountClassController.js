'use strict';

import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'accountClassController.js' });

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
        accountTypeId: object.accountTypeId,
        includeProfitLoss: object.includeProfitLoss,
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
        // For a new adapter: adjust the domain id field key here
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
        // For a new adapter: adjust the fetching for account class mappings here
        let fields = [];
        client
            .get(req, req.client, '/finance/accounttypes')
            .then(accountTypes => {
                fields.push({
                    key: 'name',
                    name: 'name',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                const options = accountTypes.map(accountType => {
                    return {
                        id: accountType.id,
                        name: accountType.name
                    };
                });
                fields.push({
                    key: 'accountTypeId',
                    name: 'account.type',
                    fieldTypeCode: 'select',
                    required: true,
                    length: 10,
                    createDefaults: false,
                    options: options
                });

                fields.push({
                    key: 'includeProfitLoss',
                    name: 'accountclass.includeprofitloss',
                    fieldTypeCode: 'checkbox',
                    required: true,
                    length: 1,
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
                    handleError(req, res, 'Error fetching account class mappings', error);
                }
            );
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of account classes here
        client
            .get(req, req.client, '/finance/accountclasses')
            .then(result => {
                logger.info('[' + req.reqId + '] returning ' + result.length + ' account classes.');
                return res.status(statusCodes.OK).json({
                    data: result.map(object => {
                        return transformObject(object);
                    })
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching account classes', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of account classes here
        client
            .post(req, req.client, '/finance/accountclasses', transformParametersForPost(req.body))
            .then(accountClass => {
                logger.info('[' + req.reqId + '] created account class #' + accountClass.id);
                return res.status(statusCodes.OK).json(transformObject(accountClass));
            })
            .catch(error => {
                handleError(req, res, 'Error creating account class', error);
            });
    },

    put: (req, res) => {
        // For a new adapter: adjust the update of account classes here
        client
            .put(req, req.client, '/finance/accountclasses/' + req.params.objectId, transformParametersForPut(req.body))
            .then(accountClass => {
                logger.info('[' + req.reqId + '] patched cost center #' + accountClass.id);
                return res.status(statusCodes.OK).json(transformObject(accountClass));
            })
            .catch(error => {
                handleError(req, res, 'Error updating account class', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of the account class here
        client
            .delete(req, req.client, '/finance/accountclasses/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted account class #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting account class', error);
            });
    }
};
