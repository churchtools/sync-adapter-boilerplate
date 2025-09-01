'use strict';

import { getLogger } from './logger.js';
import config from '../config.js';
import adapterDetails from '../src/adapterDetails.js';

const logger = getLogger({ module: 'client.js' });

let clients = {};

const RAND_MIN = 100000;
const RAND_MAX = 999999;

function handleError(error) {
    if (error.response) {
        error = error.response;
    }
    logger.error('  => ' + error.status + ' (' + error.message + ')');
    let errorData = {
        status: error.status,
        statusText: error.statusText
    };
    if (error.data) {
        logger.error('    ' + JSON.stringify(error.data));
        errorData.data = error.data;
    }
    throw new Error(JSON.stringify(errorData));
}

function get(client, path) {
    // For a new adapter: if the client does not use REST APIs, adapt the logging accordingly
    logger.debug('performing GET ' + client.host + '/api' + path + ' ...');
    return client
        .get(path)
        .then(result => {
            logger.debug('  => 200');
            return result;
        })
        .catch(
            error => {
                handleError(error);
            }
        );
}

function getAll(client, path) {
    // For a new adapter: if the client does not use REST APIs, adapt the logging accordingly
    logger.debug('performing GETs ' + client.host + '/api' + path + ' ...');
    return client
        .getAllPages(path)
        .then(result => {
            logger.debug('  => 200');
            return result;
        })
        .catch(
            error => {
                handleError(error);
            }
        );
}

function post(client, path, data) {
    // For a new adapter: if the client does not use REST APIs, adapt the logging accordingly
    logger.debug('performing POST ' + client.host + '/api' + path + ' ...');
    return client
        .post(path, data)
        .then(result => {
            logger.debug('  => 200');
            return result;
        })
        .catch(
            error => {
                handleError(error);
            }
        );
}

function patch(client, path, data) {
    // For a new adapter: if the client does not use REST APIs, adapt the logging accordingly
    logger.debug('performing PATCH ' + client.host + '/api' + path + ' ...');
    return client
        .patch(path, data)
        .then(result => {
            logger.debug('  => 200');
            return result;
        })
        .catch(
            error => {
                handleError(error);
            }
        );
}

function put(client, path, data) {
    // For a new adapter: if the client does not use REST APIs, adapt the logging accordingly
    logger.debug('performing PUT ' + client.host + '/api' + path + ' ...');
    return client
        .put(path, data)
        .then(result => {
            logger.debug('  => 200');
            return result;
        })
        .catch(
            error => {
                handleError(error);
            }
        );
}

function deleteApi(client, path) {
    // For a new adapter: if the client does not use REST APIs, adapt the logging accordingly
    logger.debug('performing DELETE ' + client.host + '/api' + path + ' ...');
    return client
        .deleteApi(path)
        .then(result => {
            logger.debug('  => 200');
            return result;
        })
        .catch(
            error => {
                handleError(error);
            }
        );
}

function getClient(host, headers) {
    if (!clients[host]) {
        const client = adapterDetails.createClient(headers);
        if (config.safeMode) {
            // For a new adapter: if the client does not use REST APIs, adapt the logging accordingly
            client.post = function (path, data) {
                logger.debug('  POST ' + path + ' prevented by SAFE_MODE=true');
                if (!data.id) {
                    data.id = Math.floor(Math.random() * (RAND_MAX - RAND_MIN + 1)) + RAND_MIN;
                }
                return Promise.resolve(data);
            };
            client.patch = function (path, data) {
                logger.debug('  PATCH ' + path + ' prevented by SAFE_MODE=true');
                return Promise.resolve(data);
            };
            client.put = function (path, data) {
                logger.debug('  PUT ' + path + ' prevented by SAFE_MODE=true');
                return Promise.resolve(data);
            };
            client.deleteApi = function (path) {
                logger.debug('  DELETE ' + path + ' prevented by SAFE_MODE=true');
                return Promise.resolve({});
            };
        }
        client.host = host;
        clients[host] = client;
    }
    return clients[host];
}

function removeClient(host) {
    if (clients[host]) {
        delete clients[host];
    }
}

export default {
    getClient,
    removeClient,
    get,
    getAll,
    post,
    patch,
    put,
    delete: deleteApi
};
