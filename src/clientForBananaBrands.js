'use strict';

import { getLogger } from '../lib/logger.js';
const logger = getLogger({ module: 'clientForBananaBrands.js' });

// For a new adapter: implement the client for the external system here
class ClientForBananaBrands {
    constructor(headers) {
        // initialize the client with the headers
        // connection testing with error handling should be done in validateConnection(url)
        // the client is responsible for timeout handling and rate limit handling (automatic retry after a delay)
        // the timeout for a single request should not exceed 120 seconds
    }

    // the client has to expose this method for GET requests, returning a promise
    get(uri, params = {}, rawResponse = false) {
        return new Promise((resolve, reject) => {
            // For a new adapter: implement
            const data = [
                {
                    id: '1',
                    brand: 'Banana Brand',
                    tasteId: 2,
                    averageLength: 20
                },
                {
                    id: '2',
                    brand: 'Another Banana Brand',
                    tasteId: 1,
                    averageLength: 22
                }
            ];
            if (rawResponse) {
                resolve({ data: { data, totalPages: 1 } });
            } else {
                resolve(data);
            }
        });
    }

    // the client has to expose this method for GET requests, that fetch all pages, returning a promise
    getAllPages(uri, params = {}) {
        // adjust the page size here
        params.size = 1000;

        return new Promise((resolve, reject) => {
            this.getAllPagesInternal(uri, params, 0, resolve, reject);
        });
    }

    getAllPagesInternal(uri, params, page, resolve, reject, result = []) {
        params.page = page;
        this.get(uri, params, true)
            .then(response => {
                let data = response.data.data;
                if (Array.isArray(data) && data.length > 0) {
                    result.push(...data);
                }
                if (response.data.totalPages - 1 > page) {
                    this.getAllPagesInternal(uri, params, page + 1, resolve, reject, result);
                } else {
                    resolve(result);
                }
            })
            .catch(reject);
    }

    // the client has to expose this method for POST requests, returning a promise
    post(uri, data = {}) {
        return new Promise((resolve, reject) => {
            // For a new adapter: implement
            resolve(data);
        });
    }

    // the client has to expose this method for PUT requests, returning a promise
    put(uri, data) {
        return new Promise((resolve, reject) => {
            // For a new adapter: implement
            resolve(data);
        });
    }

    // the client has to expose this method for PATCH requests (if supported), returning a promise
    patch(uri, data = {}) {
        return new Promise((resolve, reject) => {
            // For a new adapter: implement
            resolve(data); // return the full object here, not only the patch data
        });
    }

    deleteApi(uri, data = {}) {
        return new Promise((resolve, reject) => {
            // For a new adapter: implement
            resolve();
        });
    }

    validateConnection() {
        // For a new adapter: implement connection test here.
        // In case of connection problems, reject the promise with an error object with error.message or error.statusText
        return new Promise((resolve, reject) => {
            resolve();
        });
    }
}

export default {
    Client: ClientForBananaBrands
};
