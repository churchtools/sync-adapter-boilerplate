'use strict';

import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'accountController.js' });

const YEAR_LENGTH = 4;

function handleError(req, res, errorName, error) {
    logger.error('error: ' + error.message);
    res.status(statusCodes.INTERNAL_ERROR).json({
        status: statusCodes.INTERNAL_ERROR,
        statusText: errorName + ': ' + error.message
    });
}

function transformAccount(account) {
    return {
        id: account.id,
        number: account.number,
        name: account.name,
        accountGroupId: account.accountGroupId,
        accountingPeriodId: account.accountingPeriodId,
        isDonationAccount: account.isDonationAccount,
        isOpeningBalanceAccount: account.isOpeningBalanceAccount,
        taxRateId: account.taxRateId
            ? [
                  {
                      id: account.accountingPeriodId,
                      roleId: account.taxRateId,
                      lastChange: account.meta.modifiedDate
                  }
              ]
            : [],
        budget: account.budget,
        annotation: account.annotation,
        identifier: account.identifier,
        meta: account.meta
    };
}

function getAccountingPeriodIdFromAccount(account) {
    let periodId = account.accountingPeriodId;
    if (account.taxRateId && account.taxRateId.length > 0) {
        let otherPeriodId = account.taxRateId[0].id;
        if (periodId !== otherPeriodId) {
            return 0;
        }
    }
    return periodId;
}

function transformParametersForAccountPost(account) {
    return transformParametersForAccountPut(account);
}

function transformParametersForAccountPut(account) {
    account.taxRateId =
        account.taxRateId && account.taxRateId.length > 0
            ? account.taxRateId[0].roleId === -1
                ? null
                : account.taxRateId[0].roleId
            : null;
    return account;
}

export default {
    getDomainId: (req, res) => {
        // For a new adapter: adjust the domain id key here
        return res.status(statusCodes.OK).json({
            data: 'id'
        });
    },

    getMatching: (req, res) => {
        // The keys must not be changed! They are fix for domain type account over all adapters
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
        // For a new adapter: adjust the fetching for account mappings here
        let fields = [];
        let clients = {};
        let accountingPeriods = {};
        let taxRates = {};
        let accountsToAccountingPeriods = {};
        let accountGroups = [];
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
                    taxRates[period.id] = [];
                });
                return client.get(req, req.client, '/finance/accounts');
            })
            .then(accs => {
                accs.forEach(acc => {
                    accountsToAccountingPeriods[acc.id] = acc.accountingPeriodId;
                });
                return client.get(req, req.client, '/finance/taxrates');
            })
            .then(trs => {
                trs.forEach(tr => {
                    if (tr.accountId) {
                        let periodId = accountsToAccountingPeriods[tr.accountId];
                        if (periodId) {
                            taxRates[periodId].push({
                                id: tr.id,
                                name: tr.note
                            });
                        }
                    }
                });
                Object.keys(taxRates).forEach(period => {
                    taxRates[period].sort((a, b) => {
                        let numA = parseInt(a.name);
                        let numB = parseInt(b.name);
                        return numA - numB;
                    });
                });
                return client.get(req, req.client, '/finance/accountgroups');
            })
            .then(ags => {
                accountGroups = ags.map(ag => {
                    return {
                        id: ag.id,
                        name: ag.name
                    };
                });
                return true;
            })
            .then(() => {
                fields.push({
                    key: 'number',
                    name: 'account.number',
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
                fields.push({
                    key: 'accountGroupId',
                    name: 'account.group',
                    fieldTypeCode: 'select',
                    required: true,
                    length: 10,
                    createDefaults: false,
                    options: accountGroups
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
                    key: 'isDonationAccount',
                    name: 'donation.account',
                    fieldTypeCode: 'checkbox',
                    required: false,
                    length: 1,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'isOpeningBalanceAccount',
                    name: 'opening.balance.account',
                    fieldTypeCode: 'checkbox',
                    required: false,
                    length: 1,
                    createDefaults: false,
                    options: []
                });
                const options = Object.keys(accountingPeriods).map(periodId => {
                    return {
                        id: periodId,
                        name: accountingPeriods[periodId],
                        roles: taxRates[periodId].map(taxRate => {
                            return {
                                id: taxRate.id,
                                name: taxRate.name
                            };
                        })
                    };
                });
                fields.push({
                    key: 'taxRateId',
                    name: 'tax.default',
                    fieldTypeCode: 'member',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: options,
                    nullable: true,
                    roleI18nKey: 'tax.rate'
                });
                fields.push({
                    key: 'budget',
                    name: 'budget',
                    fieldTypeCode: 'text',
                    required: false,
                    nullable: true,
                    length: 20,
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
                    key: 'identifier',
                    name: 'finance.account.identifier',
                    fieldTypeCode: 'text',
                    required: false,
                    length: 255,
                    createDefaults: false,
                    options: [],
                    nullable: false,
                    infoI18nKey: 'finance.account.identifier.placeholder'
                });
                logger.info('[' + req.reqId + '] returning ' + fields.length + ' mappings.');
                return res.status(statusCodes.OK).json({
                    data: fields
                });
            })
            .catch(
                /* istanbul ignore next */ error => {
                    handleError(req, res, 'Error fetching account mappings', error);
                }
            );
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of accounts here
        client
            .get(req, req.client, '/finance/accounts?calculate_balance=false')
            .then(result => {
                logger.info('[' + req.reqId + '] returning ' + result.length + ' accounts.');
                return res.status(statusCodes.OK).json({
                    data: result.map(account => {
                        return transformAccount(account);
                    })
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching accounts', error);
            });
    },

    getObjectsFiltered: (req, res) => {
        // For a new adapter: adjust the fetching of accounts here
        let promise = Promise.resolve();
        let accounts = [];
        let filter = req.body.filter;
        if (!filter || !Array.isArray(filter)) {
            handleError(req, res, 'Error fetching filtered accounts', {
                message: 'no filter given in body to /api/accounts/filtered'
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
                            .get(
                                req,
                                req.client,
                                '/finance/accounts?accounting_period_id=' + periodId + '&calculate_balance=false'
                            )
                            .then(result => {
                                result.forEach(account => {
                                    accounts.push(transformAccount(account));
                                });
                            });
                    });
                });
                return promise;
            })
            .then(() => {
                logger.info('[' + req.reqId + '] returning ' + accounts.length + ' accounts.');
                return res.status(statusCodes.OK).json({
                    data: accounts
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching filtered accounts', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of accounts here
        let accountingPeriodId = getAccountingPeriodIdFromAccount(req.body);
        if (accountingPeriodId === 0) {
            handleError(req, res, 'Error creating account', {
                message:
                    'accounting period mismatch with tax rate. Please check that the tax rate has mappings for the same accounting period, that no empty fallbacks mappings exist and that filters for the same accounting periods are set! E.g. a filter for year 2022, if you have set tax rate mappings for accounting period 2022.'
            });
            return;
        }
        client
            .post(req, req.client, '/finance/accounts', transformParametersForAccountPost(req.body))
            .then(account => {
                logger.info('[' + req.reqId + '] created account #' + account.id);
                account.accountingPeriodId = accountingPeriodId;
                return res.status(statusCodes.OK).json(transformAccount(account));
            })
            .catch(error => {
                handleError(req, res, 'Error creating account', error);
            });
    },

    put: (req, res) => {
        // For a new adapter: adjust the update of accounts here
        let accountingPeriodId = getAccountingPeriodIdFromAccount(req.body);
        if (accountingPeriodId === 0) {
            handleError(req, res, 'Error creating account', {
                message:
                    'accounting period mismatch with tax rate. Please check that the tax rate has mappings for the same accounting period, that no empty fallbacks mappings exist and that filters for the same accounting periods are set! E.g. a filter for year 2022, if you have set tax rate mappings for accounting period 2022.'
            });
            return;
        }
        client
            .put(
                req,
                req.client,
                '/finance/accounts/' + req.params.objectId,
                transformParametersForAccountPut(req.body)
            )
            .then(account => {
                logger.info('[' + req.reqId + '] patched account #' + account.id);
                return res.status(statusCodes.OK).json(transformAccount(account));
            })
            .catch(error => {
                handleError(req, res, 'Error updating account', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of the account here
        client
            .delete(req, req.client, '/finance/accounts/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted acount #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting account', error);
            });
    }
};
