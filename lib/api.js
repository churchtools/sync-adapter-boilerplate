'use strict';

import express from 'express';
import adapterController from './adapterController.js';
import aux from './aux.js';
import adapterDetails from '../src/adapterDetails.js';

/**
 * This file defines the API routes for the adapter.
 * DO NOT CHANGE!
 *
 * To adapt the domain types, please edit the src/adapterDetails.js file.
 */

const router = express.Router();
router.get('/api/adapter/info', adapterController.getInfo);
router.get('/api/adapter/connection', aux.isAuthorized, adapterController.getConnection);
router.get('/api/adapter/logo', aux.isAuthorized, adapterController.getLogo);
router.get('/api/adapter/domaintypes', aux.isAuthorized, aux.ensureConnection, adapterController.getDomainTypes);
router.get('/api/adapter/testconnection', aux.isAuthorized, aux.ensureConnection, adapterController.testConnection);

const domainTypes = adapterDetails.getDomainTypes();
Object.keys(domainTypes).forEach(domainTypeName => {
    const domainType = domainTypes[domainTypeName];
    const controller = domainType.controller;
    router.get(
        `/api/adapter/mapping/${domainTypeName}`,
        aux.isAuthorized,
        aux.ensureConnection,
        controller.getMapping
    );
    router.get(`/api/adapter/matching/${domainTypeName}`, aux.isAuthorized, controller.getMatching);
    router.get(`/api/adapter/domainid/${domainTypeName}`, aux.isAuthorized, controller.getDomainId);
    router.get(`/api/${domainTypeName}`, aux.isAuthorized, aux.ensureConnection, controller.getObjects);
    if (domainType.filter) {
        router.post(
            `/api/${domainTypeName}/filtered`,
            aux.isAuthorized,
            aux.ensureConnection,
            controller.getObjectsFiltered
        );
    }
    if (domainType.post) {
        router.post(`/api/${domainTypeName}`, aux.isAuthorized, aux.ensureConnection, controller.post);
    }
    if (domainType.patch) {
        router.patch(
            `/api/${domainTypeName}/:objectId`,
            aux.isAuthorized,
            aux.ensureConnection,
            controller.patch
        );
    }
    if (domainType.put) {
        router.put(`/api/${domainTypeName}/:objectId`, aux.isAuthorized, aux.ensureConnection, controller.put);
    }
    if (domainType.delete) {
        router.delete(
            `/api/${domainTypeName}/:objectId`,
            aux.isAuthorized,
            aux.ensureConnection,
            controller.delete
        );
    }
    if (domainType.archive) {
        router.delete(
            `/api/${domainTypeName}/:objectId/archive`,
            aux.isAuthorized,
            aux.ensureConnection,
            controller.archive
        );
    }
});

router.get('/api/health', (req, res) => {
    return res.send('success');
});

export default router;
