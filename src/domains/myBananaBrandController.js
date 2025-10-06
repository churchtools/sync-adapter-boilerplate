'use strict';

import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'myBananaBrandController.js' });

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
        brand: object.brand,
        taste: object.taste,
        averageLength: object.averageLength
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
        // The keys have to be equal to the matching keys of the ChurchTools Adapter. Order from strongest to weakest matching.
        return res.status(statusCodes.OK).json({
            data: [
                {
                    key: 'brandName,countryOfOrigin',
                    fields: ['brandName', 'countryOfOrigin']
                },
                {
                    key: 'brandName',
                    fields: ['brandName']
                },
                {
                    // This key is used to prevent a match if these fields are filled and different, e.g.
                    // if the brandName matches but the countryOfOrigin is set and is different, then no match should be made
                    key: 'noMatchIfTheseFieldsAreFilledAndDifferent', // special key
                    fields: ['countryOfOrigin']
                }
            ]
        });
    },

    getMapping: (req, res) => {
        // For a new adapter: adjust the fields and if needed the dynamic fetching of field options here
        // Required field attributes: key, name, fieldTypeCode, length, options (if not options are needed, set to empty array)
        let fields = [];
        Promise.resolve()
            .then(() => {
                fields.push({
                    key: 'brandName',
                    name: 'brand.name',
                    fieldTypeCode: 'text',
                    required: true,
                    length: 255,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'countryOfOrigin',
                    name: 'country.of.origin',
                    fieldTypeCode: 'text',
                    required: false,
                    length: 255,
                    nullable: true,
                    createDefaults: false,
                    options: []
                });
                fields.push({
                    key: 'tasteId',
                    name: 'banana.taste',
                    fieldTypeCode: 'select',
                    required: false,
                    length: 30,
                    nullable: true,
                    createDefaults: false,
                    // for a real live adapter, we would fetch the available options from the extern system
                    options: [
                        {
                            id: 1,
                            name: 'Sweet'
                        },
                        {
                            id: 2,
                            name: 'Very Sweet'
                        },
                        {
                            id: 3,
                            name: 'Bitter'
                        }
                    ]
                });
                fields.push({
                    key: 'averageLength',
                    name: 'length',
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
            .catch(error => {
                handleError(req, res, 'Error fetching banana brand mappings', error);
            });
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of objects here
        client
            .get(req.client, '/bananabrands')
            .then(result => {
                logger.info('[' + req.reqId + '] returning ' + result.length + ' banana brands.');
                return res.status(statusCodes.OK).json({
                    data: result.map(object => {
                        return transformObject(object);
                    })
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching banana brands', error);
            });
    },

    getObjectsFiltered: (req, res) => {
        // For a new adapter: adjust the filtered fetching of objects here
        // In this example, we assume that banana brands can be filtered by countryOfOrigin
        let filter = req.body.filter; // expected to be an array of { field: string, values: [ { value: any } ] }
        if (!filter || !Array.isArray(filter)) {
            handleError(req, res, 'Error fetching filtered banana brands', {
                message: 'no filter given in body to /api/bananabrand/filtered'
            });
            return;
        }
        let filteredCountryOfOrigin = [];
        filter.forEach(f => {
            if (f.field === 'countryOfOrigin' && f.values && Array.isArray(f.values)) {
                f.values.forEach(value => {
                    if (value.value !== undefined) {
                        filteredCountryOfOrigin.push(value.value);
                    }
                });
            }
        });
        client
            .post(req.client, '/bananabrands/filtered', { filter: filteredCountryOfOrigin })
            .then(result => {
                logger.info('[' + req.reqId + '] returning ' + result.length + ' banana brands.');
                return res.status(statusCodes.OK).json({
                    data: result.map(object => {
                        return transformObject(object);
                    })
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching filtered banana brands', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of objects here
        client
            .post(req.client, '/bananabrands', transformParametersForPost(req.body))
            .then(bananaBrand => {
                logger.info('[' + req.reqId + '] created banana brand #' + bananaBrand.id);
                return res.status(statusCodes.OK).json(transformObject(bananaBrand));
            })
            .catch(error => {
                handleError(req, res, 'Error creating banana brand', error);
            });
    },

    put: (req, res) => {
        // For a new adapter: adjust the update of objects here
        client
            .put(req.client, '/bananabrands/' + req.params.objectId, transformParametersForPut(req.body))
            .then(bananaBrand => {
                logger.info('[' + req.reqId + '] updated banana brand #' + bananaBrand.id);
                return res.status(statusCodes.OK).json(transformObject(bananaBrand));
            })
            .catch(error => {
                handleError(req, res, 'Error updating banana brand', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of objects here
        client
            .delete(req.client, '/bananabrands/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted banana brand #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting banana brand', error);
            });
    }
};
