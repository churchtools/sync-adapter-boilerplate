'use strict';

import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'transactionController.js' });

const YEAR_LENGTH = 4;
const DATE_LENGTH = 10; // YYYY-MM-DD
const maxTransactionsPerPage = 5000;

function handleError(req, res, errorName, error) {
    logger.error('error: ' + error.message);
    res.status(statusCodes.INTERNAL_ERROR).json({
        status: statusCodes.INTERNAL_ERROR,
        statusText: errorName + ': ' + error.message
    });
}

// eslint-disable-next-line complexity
function addAccountDetailsToTransaction(
    transaction,
    accountId,
    contraAccountId,
    accountsMap,
    accountGroupsMap,
    accountClassesMap
) {
    if (accountsMap && accountGroupsMap && accountClassesMap) {
        const accountAccountGroupId = accountId ? accountsMap[accountId] : null;
        const accountAccountClassId = accountAccountGroupId ? accountGroupsMap[accountAccountGroupId] : null;
        const accountAccountTypeId = accountAccountClassId ? accountClassesMap[accountAccountClassId] : null;
        const contraAccountAccountGroupId = contraAccountId ? accountsMap[contraAccountId] : null;
        const contraAccountAccountClassId = contraAccountAccountGroupId
            ? accountGroupsMap[contraAccountAccountGroupId]
            : null;
        const contraAccountAccountTypeId = contraAccountAccountClassId
            ? accountClassesMap[contraAccountAccountClassId]
            : null;
        transaction.accountAccountGroupId = accountAccountGroupId;
        transaction.accountAccountClassId = accountAccountClassId;
        transaction.accountAccountTypeId = accountAccountTypeId;
        transaction.contraAccountAccountGroupId = contraAccountAccountGroupId;
        transaction.contraAccountAccountClassId = contraAccountAccountClassId;
        transaction.contraAccountAccountTypeId = contraAccountAccountTypeId;
    }
    return transaction;
}

function transformTransaction(transaction, accountsMap, accountGroupsMap, accountClassesMap, accountingPeriodMap) {
    const result = {
        id: transaction.id,
        documentDate: transaction.documentDate.substr(0, DATE_LENGTH) + 'T00:00:00',
        documentNumber: transaction.documentNumber,
        accountId: transaction.accountId
            ? [
                  {
                      id: transaction.accountingPeriodId,
                      roleId: transaction.accountId,
                      lastChange: transaction.meta.modifiedDate
                  }
              ]
            : [],
        contraAccountId: transaction.contraAccountId
            ? [
                  {
                      id: transaction.accountingPeriodId,
                      roleId: transaction.contraAccountId,
                      lastChange: transaction.meta.modifiedDate
                  }
              ]
            : [],
        amount: '' + transaction.amount,
        note: transaction.note ? transaction.note : '-',
        costCenterId: transaction.costCenterId
            ? [
                  {
                      id: transaction.accountingPeriodId,
                      roleId: transaction.costCenterId,
                      lastChange: transaction.meta.modifiedDate
                  }
              ]
            : [],
        accountingPeriodId: transaction.accountingPeriodId,
        donatorId: transaction.donatorId !== null ? '' + transaction.donatorId : null,
        donatorSpouseId: transaction.donatorSpouseId !== null ? '' + transaction.donatorSpouseId : null,
        isImmutable: transaction.isImmutable,
        meta: transaction.meta
    };
    if (accountingPeriodMap) {
        result.clientId = accountingPeriodMap[transaction.accountingPeriodId];
    }
    return addAccountDetailsToTransaction(
        result,
        transaction.accountId,
        transaction.contraAccountId,
        accountsMap,
        accountGroupsMap,
        accountClassesMap
    );
}

// eslint-disable-next-line complexity
function getAccountingPeriodIdFromTransaction(transaction) {
    let periodId = 0;
    if (transaction.accountId && transaction.accountId.length > 0) {
        periodId = transaction.accountId[0].id;
    } else {
        return 0;
    }
    if (transaction.contraAccountId && transaction.contraAccountId.length > 0) {
        let otherPeriodId = transaction.contraAccountId[0].id;
        if (periodId !== otherPeriodId) {
            return 0;
        }
    } else {
        return 0;
    }
    if (transaction.costCenterId && transaction.costCenterId.length > 0) {
        let otherPeriodId = transaction.costCenterId[0].id;
        if (periodId !== otherPeriodId) {
            return 0;
        }
    }
    return periodId;
}

function transformParametersForTransactionPost(transaction) {
    transaction = transformParametersForTransactionPut(transaction);
    transaction.isSynced = true;
    return transaction;
}

// eslint-disable-next-line complexity
function transformParametersForTransactionPut(transaction) {
    transaction.accountId =
        transaction.accountId && transaction.accountId.length > 0
            ? transaction.accountId[0].roleId === -1
                ? null
                : transaction.accountId[0].roleId
            : null;
    transaction.contraAccountId =
        transaction.contraAccountId && transaction.contraAccountId.length > 0
            ? transaction.contraAccountId[0].roleId === -1
                ? null
                : transaction.contraAccountId[0].roleId
            : null;
    transaction.costCenterId =
        transaction.costCenterId && transaction.costCenterId.length > 0
            ? transaction.costCenterId[0].roleId === -1
                ? null
                : transaction.costCenterId[0].roleId
            : null;
    transaction.documentDate = transaction.documentDate ? transaction.documentDate.substr(0, DATE_LENGTH) : null;
    return transaction;
}

function getAccountsToAccountGroupsMap(req) {
    const map = {};
    return client.get(req, req.client, '/finance/accounts').then(accounts => {
        accounts.forEach(account => {
            map[account.id] = account.accountGroupId;
        });
        return map;
    });
}

function getAccountGroupsToAccountClassesMap(req) {
    const map = {};
    return client.get(req, req.client, '/finance/accountgroups').then(accountGroups => {
        accountGroups.forEach(accountGroup => {
            map[accountGroup.id] = accountGroup.accountClassId;
        });
        return map;
    });
}

function getAccountClassesToAccountTypesMap(req) {
    const map = {};
    return client.get(req, req.client, '/finance/accountclasses').then(accountClasses => {
        accountClasses.forEach(accountClass => {
            map[accountClass.id] = accountClass.accountTypeId;
        });
        return map;
    });
}

function getAccountingPeriodMap(req) {
    const map = {};
    return client.get(req, req.client, '/finance/accountingperiods').then(accountingPeriods => {
        accountingPeriods.forEach(accountingPeriod => {
            map[accountingPeriod.id] = accountingPeriod.clientId;
        });
        return map;
    });
}

export default {
    getDomainId: (req, res) => {
        // For a new adapter: adjust the domain id key here
        return res.status(statusCodes.OK).json({
            data: 'id'
        });
    },

    getMatching: (req, res) => {
        // The keys must not be changed! They are fix for domain type transaction over all adapters
        return res.status(statusCodes.OK).json({
            // accountingPeriodId is not included here, because it is implicitly given by the account mappings
            data: [
                {
                    key: 'documentDate,documentNumber,accountId,contraAccountId,amount,note,costCenterId',
                    fields: [
                        'documentDate',
                        'documentNumber',
                        'accountId',
                        'contraAccountId',
                        'amount',
                        'note',
                        'costCenterId'
                    ]
                }
            ]
        });
    },

    getMapping: (req, res) => {
        // For a new adapter: adjust the fetching for transaction mappings here
        const fields = [];
        const clients = {};
        const accountingPeriods = {};
        const accounts = {};
        const costCenters = {};
        let accountGroups = [];
        let accountClasses = [];
        const accountTypes = [];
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
                        period.startDate.substr(0, YEAR_LENGTH) + '/' + clients['' + period.clientId];
                    accounts[period.id] = [];
                    costCenters[period.id] = [];
                });
                return client.get(req, req.client, '/finance/accounts');
            })
            .then(accs => {
                accs.forEach(acc => {
                    accounts[acc.accountingPeriodId].push({
                        id: acc.id,
                        name: acc.number + ' ' + acc.name
                    });
                });
                Object.keys(accounts).forEach(key => {
                    accounts[key].sort((a, b) => {
                        let numA = parseInt(a.name);
                        let numB = parseInt(b.name);
                        return numA - numB;
                    });
                });
                return client.get(req, req.client, '/finance/costcenters');
            })
            .then(ccs => {
                ccs.forEach(cc => {
                    costCenters[cc.accountingPeriodId].push({
                        id: cc.id,
                        name: cc.number + ' ' + cc.name
                    });
                });
                Object.keys(costCenters).forEach(key => {
                    costCenters[key].sort((a, b) => {
                        let numA = parseInt(a.name);
                        let numB = parseInt(b.name);
                        return numA - numB;
                    });
                });
                return client.get(req, req.client, '/finance/accountgroups');
            })
            .then(ags => {
                ags.forEach(ag => {
                    accountGroups.push({
                        id: '' + ag.id,
                        name: ag.name
                    });
                });
                return client.get(req, req.client, '/finance/accountclasses');
            })
            .then(acs => {
                acs.forEach(ac => {
                    accountClasses.push({
                        id: '' + ac.id,
                        name: ac.name
                    });
                });
                return client.get(req, req.client, '/finance/accounttypes');
            })
            .then(ats => {
                ats.forEach(at => {
                    accountTypes.push({
                        id: '' + at.id,
                        name: at.name
                    });
                });
                return true;
            })
            .then(() => {
                fields.push({
                    key: 'documentDate',
                    name: 'document.date',
                    fieldTypeCode: 'date',
                    required: true,
                    length: 20,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'documentNumber',
                    name: 'document.number',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                const options = Object.keys(accountingPeriods).map(periodId => {
                    return {
                        id: periodId,
                        name: accountingPeriods[periodId],
                        roles: accounts[periodId].map(account => {
                            return {
                                id: account.id,
                                name: account.name
                            };
                        })
                    };
                });
                fields.push({
                    key: 'accountId',
                    name: 'accounting.period.account',
                    fieldTypeCode: 'member',
                    required: true,
                    length: 10,
                    createDefaults: false,
                    options: options,
                    roleI18nKey: 'account'
                });
                fields.push({
                    key: 'contraAccountId',
                    name: 'accounting.period.contra.account',
                    fieldTypeCode: 'member',
                    required: true,
                    length: 10,
                    createDefaults: false,
                    options: options,
                    roleI18nKey: 'contra.account',
                    mappingCoveredBy: 'accountId' // mapping from accountId will be used for contraAccountId
                });
                fields.push({
                    key: 'amount',
                    name: 'amount',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 20,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'note',
                    name: 'transaction.note',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: [],
                    nullable: false
                });
                const costCenterOptions = Object.keys(accountingPeriods).map(periodId => {
                    return {
                        id: periodId,
                        name: accountingPeriods[periodId],
                        roles: costCenters[periodId].map(costCenter => {
                            return {
                                id: costCenter.id,
                                name: costCenter.name
                            };
                        })
                    };
                });
                fields.push({
                    key: 'costCenterId',
                    name: 'accounting.period.cost.center',
                    fieldTypeCode: 'member',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: costCenterOptions,
                    roleI18nKey: 'cost.center'
                });
                fields.push({
                    key: 'donatorId',
                    name: 'donator.id',
                    fieldTypeCode: 'domainTypeReference',
                    referenceType: 'person',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: [],
                    nullable: true,
                    noDeletion: true,
                    infoI18nKey: 'sync.adapter.optigem.info.mapping.donator'
                });
                fields.push({
                    key: 'donatorSpouseId',
                    name: 'donator.spouse.id',
                    fieldTypeCode: 'domainTypeReference',
                    referenceType: 'person',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: [],
                    nullable: true,
                    noDeletion: true,
                    infoI18nKey: 'sync.adapter.optigem.info.mapping.donator'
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
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: periodOptions,
                    noMapping: true
                    //conditionRequired: true
                });
                let clientOptions = [];
                Object.keys(clients).forEach(id => {
                    clientOptions.push({
                        id: id,
                        name: clients[id]
                    });
                });
                fields.push({
                    key: 'clientId',
                    name: 'client',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: clientOptions,
                    infoI18nKey: 'sync.adapter.churchtools.info.mapping.client'
                });
                fields.push({
                    key: 'isImmutable',
                    name: 'is.immutable',
                    fieldTypeCode: 'checkbox',
                    required: false,
                    length: 1,
                    createDefaults: false,
                    options: [],
                    noMapping: true
                });
                fields.push({
                    key: 'accountAccountGroupId',
                    name: 'sync.transaction.account.account-group',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: accountGroups,
                    noMapping: true
                });
                fields.push({
                    key: 'accountAccountClassId',
                    name: 'sync.transaction.account.account-class',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: accountClasses,
                    noMapping: true
                });
                fields.push({
                    key: 'accountAccountTypeId',
                    name: 'sync.transaction.account.account-type',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: accountTypes,
                    noMapping: true
                });
                fields.push({
                    key: 'contraAccountAccountGroupId',
                    name: 'sync.transaction.contra-account.account-group',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: accountGroups,
                    noMapping: true
                });
                fields.push({
                    key: 'contraAccountAccountClassId',
                    name: 'sync.transaction.contra-account.account-class',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: accountClasses,
                    noMapping: true
                });
                fields.push({
                    key: 'contraAccountAccountTypeId',
                    name: 'sync.transaction.contra-account.account-type',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 10,
                    createDefaults: false,
                    options: accountTypes,
                    noMapping: true
                });

                logger.info('[' + req.reqId + '] returning ' + fields.length + ' mappings.');
                return res.status(statusCodes.OK).json({
                    data: fields
                });
            })
            .catch(
                /* istanbul ignore next */ error => {
                    handleError(req, res, 'Error fetching transaction mappings', error);
                }
            );
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of transactions here
        let accountsMap = {};
        let accountGroupsMap = {};
        let accountClassesMap = {};
        let accountingPeriodMap = {};
        let promise = Promise.resolve();
        let transactions = [];
        getAccountsToAccountGroupsMap(req)
            .then(result => {
                accountsMap = result;
                return getAccountGroupsToAccountClassesMap(req);
            })
            .then(result => {
                accountGroupsMap = result;
                return getAccountClassesToAccountTypesMap(req);
            })
            .then(result => {
                accountClassesMap = result;
                return getAccountingPeriodMap(req);
            })
            .then(result => {
                accountingPeriodMap = result;
                return client.get(req, req.client, '/finance/accountingperiods');
            })
            .then(result => {
                result.forEach(period => {
                    promise = promise.then(() => {
                        return client
                            .getAll(
                                req,
                                req.client,
                                '/finance/transactions?accounting_period_id=' + period.id,
                                maxTransactionsPerPage
                            )
                            .then(result => {
                                result.forEach(transaction => {
                                    let copy = { ...transaction };
                                    copy.accountingPeriodId = period.id;
                                    transactions.push(
                                        transformTransaction(
                                            copy,
                                            accountsMap,
                                            accountGroupsMap,
                                            accountClassesMap,
                                            accountingPeriodMap
                                        )
                                    );
                                });
                            });
                    });
                });
                return promise;
            })
            .then(() => {
                logger.info('[' + req.reqId + '] returning ' + transactions.length + ' transactions.');
                return res.status(statusCodes.OK).json({
                    data: transactions
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching transactions', error);
            });
    },

    getObjectsFiltered: (req, res) => {
        // For a new adapter: adjust the fetching of transactions here
        let accountsMap = {};
        let accountGroupsMap = {};
        let accountClassesMap = {};
        let accountingPeriodMap = {};
        let promise = Promise.resolve();
        let transactions = [];
        let filter = req.body.filter;
        if (!filter || !Array.isArray(filter)) {
            handleError(req, res, 'Error fetching filtered transactions', {
                message: 'no filter given in body to /api/transaction/filtered'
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
        getAccountsToAccountGroupsMap(req)
            .then(result => {
                accountsMap = result;
                return getAccountGroupsToAccountClassesMap(req);
            })
            .then(result => {
                accountGroupsMap = result;
                return getAccountClassesToAccountTypesMap(req);
            })
            .then(result => {
                accountClassesMap = result;
                return getAccountingPeriodMap(req);
            })
            .then(result => {
                accountingPeriodMap = result;
                return periodIdsPromise;
            })
            .then(periodIds => {
                periodIds.forEach(periodId => {
                    promise = promise.then(() => {
                        return client
                            .getAll(
                                req,
                                req.client,
                                '/finance/transactions?accounting_period_id=' + periodId,
                                maxTransactionsPerPage
                            )
                            .then(result => {
                                result.forEach(transaction => {
                                    let copy = { ...transaction };
                                    copy.accountingPeriodId = periodId;
                                    transactions.push(
                                        transformTransaction(
                                            copy,
                                            accountsMap,
                                            accountGroupsMap,
                                            accountClassesMap,
                                            accountingPeriodMap
                                        )
                                    );
                                });
                            });
                    });
                });
                return promise;
            })
            .then(() => {
                logger.info('[' + req.reqId + '] returning ' + transactions.length + ' transactions.');
                return res.status(statusCodes.OK).json({
                    data: transactions
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching filtered transactions', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of transactions here
        let accountingPeriodId = getAccountingPeriodIdFromTransaction(req.body);
        if (accountingPeriodId === 0) {
            handleError(req, res, 'Error creating transaction', {
                message:
                    'missing accounts data or accounting period mismatch. Please check that account, contra-account and cost center (if mapped) all have mappings for the same accounting period, that no empty fallbacks mappings exist and that filters for the same accounting periods are set! E.g. a filter for year 2022, if you have set account mappings for accounting period 2022.'
            });
            return;
        }
        client
            .post(
                req,
                req.client,
                '/finance/transactions?ignoreDonationConstraint=true',
                transformParametersForTransactionPost(req.body)
            )
            .then(transaction => {
                logger.info('[' + req.reqId + '] created transaction #' + transaction.id);
                transaction.accountingPeriodId = accountingPeriodId;
                return res.status(statusCodes.OK).json(transformTransaction(transaction));
            })
            .catch(error => {
                handleError(req, res, 'Error creating transaction', error);
            });
    },

    put: (req, res) => {
        // For a new adapter: adjust the update of transactions here
        let accountingPeriodId = getAccountingPeriodIdFromTransaction(req.body);
        client
            .put(
                req,
                req.client,
                '/finance/transactions/' + req.params.objectId + '?ignoreDonationConstraint=true',
                transformParametersForTransactionPut(req.body)
            )
            .then(transaction => {
                logger.info('[' + req.reqId + '] patched transaction #' + transaction.id);
                transaction.accountingPeriodId = accountingPeriodId;
                return res.status(statusCodes.OK).json(transformTransaction(transaction));
            })
            .catch(error => {
                handleError(req, res, 'Error updating transaction', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of the transaction here
        client
            .delete(req, req.client, '/finance/transactions/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted transaction #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting transaction', error);
            });
    }
};
