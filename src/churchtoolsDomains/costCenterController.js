'use strict';

import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'costCenterController.js' });

const YEAR_LENGTH = 4;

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
        number: object.number,
        name: object.name,
        group: object.group,
        accountingPeriodId: object.accountingPeriodId,
        budget: object.budget,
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
                    key: 'accountingPeriodId,number',
                    fields: ['accountingPeriodId', 'number']
                }
            ]
        });
    },

    getMapping: (req, res) => {
        // For a new adapter: adjust the fetching for cost center mappings here
        let fields = [];
        let clients = {};
        let accountingPeriods = {};
        let costCentersToAccountingPeriods = {};
        let groups = [];
        client
            .get(req, req.client, '/finance/clients')
            .then(result => {
                result.forEach(client => {
                    clients['' + client.id] = client.name;
                });
                return client.get(req, req.client, '/finance/accountingperiods');
            })
            .then(result => {
                result.forEach(period => {
                    accountingPeriods['' + period.id] =
                        period.startDate.substring(0, YEAR_LENGTH) + '/' + clients['' + period.clientId];
                });
                return client.get(req, req.client, '/finance/costcenters');
            })
            .then(ccs => {
                ccs.forEach(cc => {
                    costCentersToAccountingPeriods[cc.id] = cc.accountingPeriodId;
                });
                return client.getAll(req, req.client, '/groups');
            })
            .then(gs => {
                groups = gs.map(group => {
                    return {
                        id: group.id,
                        name: group.name
                    };
                });
                return true;
            })
            .then(() => {
                fields.push({
                    key: 'number',
                    name: 'costcenter.number',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 10,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'name',
                    name: 'name',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                let periodOptions = [];
                Object.keys(accountingPeriods).forEach(id => {
                    periodOptions.push({
                        id: id,
                        name: accountingPeriods[id]
                    });
                });
                fields.push({
                    key: 'accountingPeriodId',
                    name: 'accounting.period',
                    fieldTypeCode: 'select',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: periodOptions
                    //conditionRequired: true
                });
                fields.push({
                    key: 'budget',
                    name: 'budget',
                    fieldTypeCode: 'number',
                    required: false,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'annotation',
                    name: 'glossary.annotation',
                    fieldTypeCode: 'text',
                    required: false,
                    nullable: true,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'group',
                    name: 'linked.group',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: groups
                });

                logger.info('[' + req.reqId + '] returning ' + fields.length + ' mappings.');
                return res.status(statusCodes.OK).json({
                    data: fields
                });
            })
            .catch(
                /* istanbul ignore next */ error => {
                    handleError(req, res, 'Error fetching cost center mappings', error);
                }
            );
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of cost centers here
        client
            .get(req, req.client, '/finance/costcenters')
            .then(result => {
                logger.info('[' + req.reqId + '] returning ' + result.length + ' cost centers.');
                return res.status(statusCodes.OK).json({
                    data: result.map(object => {
                        return transformObject(object);
                    })
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching cost centers', error);
            });
    },

    getObjectsFiltered: (req, res) => {
        // For a new adapter: adjust the fetching of cost centers here
        let promise = Promise.resolve();
        let costCenters = [];
        let filter = req.body.filter;
        if (!filter || !Array.isArray(filter)) {
            handleError(req, res, 'Error fetching filtered cost centers', {
                message: 'no filter given in body to /api/cost_center/filtered'
            });
            return;
        }
        let filteredPeriodIds = [];
        filter.forEach(f => {
            if (f.field === 'accountingPeriodId' && f.values && Array.isArray(f.values)) {
                f.values.forEach(value => {
                    if (value.value !== undefined) {
                        filteredPeriodIds.push(value.value);
                    }
                });
            }
        });
        let periodIdsPromise = Promise.resolve(filteredPeriodIds);
        if (filteredPeriodIds.length === 0) {
            periodIdsPromise = client.get(req, req.client, '/finance/accountingperiods').then(result => {
                return result.map(period => {
                    return period.id;
                });
            });
        }
        periodIdsPromise
            .then(periodIds => {
                periodIds.forEach(periodId => {
                    promise = promise.then(() => {
                        return client
                            .get(req, req.client, '/finance/costcenters?accounting_period_id=' + periodId)
                            .then(result => {
                                result.forEach(costCenter => {
                                    costCenters.push(transformObject(costCenter));
                                });
                            });
                    });
                });
                return promise;
            })
            .then(() => {
                logger.info('[' + req.reqId + '] returning ' + costCenters.length + ' cost centers.');
                return res.status(statusCodes.OK).json({
                    data: costCenters
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching filtered cost centers', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of cost centers here
        client
            .post(req, req.client, '/finance/costcenters', transformParametersForPost(req.body))
            .then(costCenter => {
                logger.info('[' + req.reqId + '] created cost center #' + costCenter.id);
                return res.status(statusCodes.OK).json(transformObject(costCenter));
            })
            .catch(error => {
                handleError(req, res, 'Error creating cost center', error);
            });
    },

    put: (req, res) => {
        // For a new adapter: adjust the update of cost centers here
        client
            .put(req, req.client, '/finance/costcenters/' + req.params.objectId, transformParametersForPut(req.body))
            .then(costCenter => {
                logger.info('[' + req.reqId + '] patched cost center #' + costCenter.id);
                return res.status(statusCodes.OK).json(transformObject(costCenter));
            })
            .catch(error => {
                handleError(req, res, 'Error updating cost center', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of the cost center here
        client
            .delete(req, req.client, '/finance/costcenters/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted cost center #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting cost center', error);
            });
    }
};
