'use strict';

import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'accountGroupController.js' });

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
        accountClassId: object.accountClassId,
        isCashAssetAccount: object.isCashAssetAccount,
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
        // For a new adapter: adjust the fetching for account group mappings here
        let fields = [];
        client
            .get(req, req.client, '/finance/accountclasses')
            .then(accountClasses => {
                fields.push({
                    key: 'name',
                    name: 'name',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                const options = accountClasses.map(accountClass => {
                    return {
                        id: accountClass.id,
                        name: accountClass.name
                    };
                });
                fields.push({
                    key: 'accountClassId',
                    name: 'account.class',
                    fieldTypeCode: 'select',
                    required: true,
                    length: 10,
                    createDefaults: false,
                    options: options
                });

                fields.push({
                    key: 'isCashAssetAccount',
                    name: 'finance.accountgroup.cashasset',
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
                    handleError(req, res, 'Error fetching account group mappings', error);
                }
            );
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of account groups here
        client
            .get(req, req.client, '/finance/accountgroups')
            .then(result => {
                logger.info('[' + req.reqId + '] returning ' + result.length + ' account groups.');
                return res.status(statusCodes.OK).json({
                    data: result.map(object => {
                        return transformObject(object);
                    })
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching account groups', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of account groups here
        client
            .post(req, req.client, '/finance/accountgroups', transformParametersForPost(req.body))
            .then(accountGroup => {
                logger.info('[' + req.reqId + '] created account group #' + accountGroup.id);
                return res.status(statusCodes.OK).json(transformObject(accountGroup));
            })
            .catch(error => {
                handleError(req, res, 'Error creating account group', error);
            });
    },

    put: (req, res) => {
        // For a new adapter: adjust the update of account groups here
        client
            .put(req, req.client, '/finance/accountgroups/' + req.params.objectId, transformParametersForPut(req.body))
            .then(accountGroup => {
                logger.info('[' + req.reqId + '] patched cost center #' + accountGroup.id);
                return res.status(statusCodes.OK).json(transformObject(accountGroup));
            })
            .catch(error => {
                handleError(req, res, 'Error updating account group', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of the account group here
        client
            .delete(req, req.client, '/finance/accountgroups/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted account group #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting account group', error);
            });
    }
};
