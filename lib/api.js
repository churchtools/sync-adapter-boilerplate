'use strict';

import express from 'express';
import adapterController from './adapterController.js';
import auxiliary from './auxiliary.js';
import adapterDetails from '../src/adapterDetails.js';

/**
 * This file defines the API routes for the adapter.
 * DO NOT CHANGE!
 *
 * To adapt the domain types, please edit the src/adapterDetails.js file.
 */

const router = express.Router();
router.get('/api/adapter/info', adapterController.getInfo);
router.get('/api/adapter/connection', auxiliary.isAuthorized, adapterController.getConnection);
router.get('/api/adapter/logo', auxiliary.isAuthorized, adapterController.getLogo);
router.get('/api/adapter/domaintypes', auxiliary.isAuthorized, auxiliary.ensureConnection, adapterController.getDomainTypes);
router.get('/api/adapter/testconnection', auxiliary.isAuthorized, auxiliary.ensureConnection, adapterController.testConnection);

const domainTypes = adapterDetails.getDomainTypes();
Object.keys(domainTypes).forEach(domainTypeName => {
    const domainType = domainTypes[domainTypeName];
    const controller = domainType.controller;
    router.get(
        `/api/adapter/mapping/${domainTypeName}`,
        auxiliary.isAuthorized,
        auxiliary.ensureConnection,
        controller.getMapping
    );
    router.get(`/api/adapter/matching/${domainTypeName}`, auxiliary.isAuthorized, controller.getMatching);
    router.get(`/api/adapter/domainid/${domainTypeName}`, auxiliary.isAuthorized, controller.getDomainId);
    router.get(`/api/${domainTypeName}`, auxiliary.isAuthorized, auxiliary.ensureConnection, controller.getObjects);
    if (domainType.filter) {
        router.post(
            `/api/${domainTypeName}/filtered`,
            auxiliary.isAuthorized,
            auxiliary.ensureConnection,
            controller.getObjectsFiltered
        );
    }
    if (domainType.post) {
        router.post(`/api/${domainTypeName}`, auxiliary.isAuthorized, auxiliary.ensureConnection, controller.post);
    }
    if (domainType.patch) {
        router.patch(
            `/api/${domainTypeName}/:objectId`,
            auxiliary.isAuthorized,
            auxiliary.ensureConnection,
            controller.patch
        );
    }
    if (domainType.put) {
        router.put(`/api/${domainTypeName}/:objectId`, auxiliary.isAuthorized, auxiliary.ensureConnection, controller.put);
    }
    if (domainType.delete) {
        router.delete(
            `/api/${domainTypeName}/:objectId`,
            auxiliary.isAuthorized,
            auxiliary.ensureConnection,
            controller.delete
        );
    }
    if (domainType.archive) {
        router.delete(
            `/api/${domainTypeName}/:objectId/archive`,
            auxiliary.isAuthorized,
            auxiliary.ensureConnection,
            controller.archive
        );
    }
});

router.get('/api/health', (req, res) => {
    return res.send('success');
});

export default router;
