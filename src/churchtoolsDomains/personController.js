'use strict';

import moment from 'moment';
import client from '../../lib/client.js';
import { getLogger } from '../../lib/logger.js';
import statusCodes from '../../lib/statusCodes.js';

const logger = getLogger({ module: 'personController.js' });

const MAX_LIMIT = 500;
const YEAR_ONLY_OFFSET = 7000;
const NO_YEAR_MAGIX = 1004;
const YEAR_LENGTH = 4;
const EMAILS_LENGTH = 6;
const maxPersonsPerPage = 500;
const ONE_FROM_END = 1;
const TWO_FROM_END = 2;

function handleError(req, res, errorName, error) {
    logger.error('error: ' + error.message);
    res.status(statusCodes.INTERNAL_ERROR).json({
        status: statusCodes.INTERNAL_ERROR,
        statusText: errorName + ': ' + error.message
    });
}

function queryParameterFromArray(paramName, arr) {
    let index = 0;
    let params = arr.map(value => {
        return paramName + '[' + index++ + ']=' + value;
    });
    return params.join('&');
}

function transformDateToIncompleteUTC(dateString) {
    if (dateString === null) {
        return null;
    }
    let year = parseInt(dateString.substr(0, YEAR_LENGTH));
    if (year === NO_YEAR_MAGIX) {
        return 'XXXX' + dateString.substr(YEAR_LENGTH);
    }
    if (year >= YEAR_ONLY_OFFSET) {
        return '' + (year - YEAR_ONLY_OFFSET) + '-XX-XX';
    }
    return dateString;
}

function transformIncompleteUTCToDate(dateString) {
    if (dateString === null) {
        return null;
    }
    let year = dateString.substr(0, YEAR_LENGTH);
    if (year === 'XXXX') {
        return '' + NO_YEAR_MAGIX + dateString.substr(YEAR_LENGTH);
    }
    if (dateString.substr(YEAR_LENGTH + 1) === 'XX-XX') {
        return '' + (parseInt(year) + YEAR_ONLY_OFFSET) + '-01-01';
    }
    return dateString;
}

function transformPerson(person, fieldMap) {
    let defaultEmail = person['email'];
    let defaultEmailFoundKey = null;
    let emails = person['emails'];
    if (emails === null) {
        emails = [];
    }
    delete person['emails'];
    let emailFields = {};
    Object.keys(fieldMap).forEach(key => {
        if (key.substr(0, EMAILS_LENGTH + 1) === 'emails[') {
            emailFields[key] = [];
        }
    });
    emails.forEach(email => {
        const key = 'emails[' + email.contactLabelId + ']';
        if (email.email === defaultEmail) {
            defaultEmailFoundKey = key;
        } else {
            if (emailFields[key]) {
                emailFields[key].push(email.email);
            }
        }
    });
    if (defaultEmailFoundKey) {
        emailFields[defaultEmailFoundKey].unshift(defaultEmail);
    }
    Object.keys(emailFields).forEach(key => {
        person[key] = emailFields[key];
    });
    Object.keys(person).forEach(key => {
        const field = fieldMap[key];
        if (field && field.fieldTypeCode === 'date' && field.canBeIncomplete) {
            person[key] = transformDateToIncompleteUTC(person[key]);
        }
    });
    return person;
}

function transformParametersForPersonPost(person, fieldMap, oldPerson) {
    if (personHasEmailChanges(person)) {
        person = transformEmailsForPerson(person, fieldMap, oldPerson);
    }
    delete person['groups'];
    if (fieldMap) {
        Object.keys(person).forEach(key => {
            const field = fieldMap[key];
            if (field && field.fieldTypeCode === 'date' && field.canBeIncomplete) {
                person[key] = transformIncompleteUTCToDate(person[key]);
            }
        });
    }
    const relationshipKeys = Object.keys(person).filter(key => {
        return key.startsWith('relationships[');
    });
    relationshipKeys.forEach(key => {
        delete person[key];
    });
    return person;
}

function transformParametersForPersonPatch(person, fieldMap, oldPerson) {
    person = transformParametersForPersonPost(person, fieldMap, oldPerson);
    delete person['guid'];
    return person;
}

function getGroupMembers(req, client, withDeleted = false) {
    return client.get(req, client, '/groups/members' + (withDeleted ? '?with_deleted=true' : '')).then(members => {
        let groups = {};
        members.forEach(member => {
            if (!groups[member.personId]) {
                groups[member.personId] = [];
            }
            groups[member.personId].push({
                id: member.groupId,
                roleId: member.groupTypeRoleId,
                lastChange: member.lastChange,
                groupMemberStatus: member.groupMemberStatus
            });
        });
        return groups;
    });
}

function adjustGroupMembershipsForPerson(req, client, targetGroups, person) {
    return client
        .get(req, client, '/persons/' + person.id + '/groups?show_inactive_groups=true&show_overdue_groups=true')
        .then(members => {
            let groups = {};
            if (members) {
                members.forEach(member => {
                    groups[member.group.domainIdentifier] = member;
                });
            }
            let promise = Promise.resolve();
            targetGroups.forEach(targetMember => {
                if (!groups[targetMember.id] || groups[targetMember.id].groupTypeRoleId != targetMember.roleId) {
                    if (
                        targetMember.roleId === undefined ||
                        targetMember.roleId === null ||
                        targetMember.roleId == -1
                    ) {
                        promise = promise.then(
                            client.delete(req, client, '/groups/' + targetMember.id + '/members/' + person.id)
                        );
                    } else {
                        let data = {
                            groupTypeRoleId: targetMember.roleId.toString(),
                            ignoreGroupFull: true
                        };
                        if (groups[targetMember.id]) {
                            data.memberStartDate = groups[targetMember.id].memberStartDate;
                        }
                        promise = promise.then(
                            client.put(req, client, '/groups/' + targetMember.id + '/members/' + person.id, data)
                        );
                    }
                }
            });
            return promise;
        })
        .then(() => {
            return getGroupMembers(req, client).then(groups => {
                person.groups = groups[person.id] ? groups[person.id] : [];
                person.groups = person.groups.filter(group => {
                    let active =
                        group.roleId != -1 &&
                        (group.groupMemberStatus === undefined || group.groupMemberStatus === 'active');
                    return active;
                });
                return person;
            });
        });
}

function adjustRelationshipsForPerson(req, client, changes, person) {
    return getRelationshipTypesMap(req).then(relationshipTypes => {
        return client
            .postOldApi(req, client, 'churchdb/ajax', 'getPersonDetails', { id: person.id })
            .then(personDetails => {
                const relationships = personDetails.rels;
                let oldRelationships = {};
                relationships.forEach(relationship => {
                    if (!relationshipTypes[relationship.beziehungstyp_id]) {
                        // this is a relationship type that is not supported by the adapter, e.g. duplicate
                        return;
                    }
                    const sameDegree = !!relationshipTypes[relationship.beziehungstyp_id].sameDegree;
                    if (person.id == relationship.vater_id) {
                        const key = sameDegree
                            ? relationship.beziehungstyp_id + 'AB'
                            : relationship.beziehungstyp_id + 'B';
                        if (!oldRelationships[key]) {
                            oldRelationships[key] = {};
                        }
                        oldRelationships[key][relationship.kind_id] = relationship.id;
                    }
                    if (person.id == relationship.kind_id) {
                        const key = sameDegree
                            ? relationship.beziehungstyp_id + 'AB'
                            : relationship.beziehungstyp_id + 'A';
                        if (!oldRelationships[key]) {
                            oldRelationships[key] = {};
                        }
                        oldRelationships[key][relationship.vater_id] = relationship.id;
                    }
                });
                let promise = Promise.resolve();
                const relationshipKeys = [];
                Object.keys(relationshipTypes).forEach(relationshipTypeId => {
                    if (relationshipTypes[relationshipTypeId].sameDegree) {
                        relationshipKeys.push(relationshipTypeId + 'AB');
                    } else {
                        relationshipKeys.push(relationshipTypeId + 'A');
                        relationshipKeys.push(relationshipTypeId + 'B');
                    }
                });
                relationshipKeys.forEach(relationshipKey => {
                    let fieldname = 'relationships[' + relationshipKey + ']';
                    person[fieldname] = null;
                    if (
                        oldRelationships[relationshipKey] &&
                        Object.keys(oldRelationships[relationshipKey]).length > 0
                    ) {
                        person[fieldname] = Object.keys(oldRelationships[relationshipKey]).sort().join(';');
                    }
                    if (changes[fieldname] !== undefined) {
                        person[fieldname] = changes[fieldname];
                        let newRelationships = [];
                        if (changes[fieldname]) {
                            newRelationships = changes[fieldname].split(';');
                        }
                        if (oldRelationships[relationshipKey]) {
                            Object.keys(oldRelationships[relationshipKey]).forEach(relativeId => {
                                const index = newRelationships.indexOf(relativeId);
                                if (index === -1) {
                                    promise = promise.then(
                                        client.delete(
                                            req,
                                            client,
                                            '/persons/' +
                                                person.id +
                                                '/relationships/' +
                                                oldRelationships[relationshipKey][relativeId]
                                        )
                                    );
                                } else {
                                    newRelationships.splice(index, 1);
                                }
                            });
                        }
                        newRelationships.forEach(relativeId => {
                            let personAId = relationshipKey.endsWith('B') ? person.id : relativeId;
                            let personBId = relationshipKey.endsWith('A') ? person.id : relativeId;
                            let relationshipTypeId = relationshipKey.substring(
                                0,
                                relationshipKey.length - ONE_FROM_END
                            );
                            if (relationshipKey.endsWith('AB')) {
                                relationshipTypeId = relationshipKey.substring(
                                    0,
                                    relationshipKey.length - TWO_FROM_END
                                );
                                if (person.id < relativeId) {
                                    personAId = person.id;
                                    personBId = relativeId;
                                } else {
                                    personAId = relativeId;
                                    personBId = person.id;
                                }
                            }
                            promise = promise.then(
                                client.post(req, client, '/persons/' + personAId + '/relationships', {
                                    otherPersonId: personBId,
                                    relationshipTypeId: relationshipTypeId
                                })
                            );
                        });
                    }
                });
                promise = promise.then(() => {
                    return person;
                });
                return promise;
            });
    });
}

function personHasEmailChanges(person) {
    let hasEmails = false;
    Object.keys(person).forEach(key => {
        if (key.startsWith('emails[')) {
            hasEmails = true;
        }
    });
    return hasEmails;
}

function personHasRelationshipChanges(person) {
    let hasRelationships = false;
    Object.keys(person).forEach(key => {
        if (key.startsWith('relationships[')) {
            hasRelationships = true;
        }
    });
    return hasRelationships;
}

function transformEmailsForPerson(person, fieldMap, oldPerson) {
    let oldEmails = {};
    person['emails'] = [];
    if (oldPerson) {
        person['emails'] = oldPerson['emails'];
        oldPerson.emails.forEach(entry => {
            if (!oldEmails['' + entry.contactLabelId]) {
                oldEmails['' + entry.contactLabelId] = {};
            }
            oldEmails['' + entry.contactLabelId][entry.email.toLowerCase()] = true;
        });
    }

    let needsDefault = oldPerson === null || oldPerson.email === null || oldPerson.email === '';
    let newEmails = false;

    let emailFields = [];
    Object.keys(fieldMap).forEach(key => {
        if (key.substr(0, EMAILS_LENGTH + 1) === 'emails[') {
            if (fieldMap[key].isDefaultEmailField) {
                emailFields.push(key);
            }
        }
    });
    Object.keys(fieldMap).forEach(key => {
        if (key.substr(0, EMAILS_LENGTH + 1) === 'emails[') {
            if (!fieldMap[key].isDefaultEmailField) {
                emailFields.push(key);
            }
        }
    });

    emailFields.forEach(key => {
        if (person[key]) {
            let contactLabelId = parseInt(key.substr(EMAILS_LENGTH + 1, key.length - EMAILS_LENGTH - 1 - 1));
            let emails = person[key];
            emails.forEach(email => {
                if (!oldEmails['' + contactLabelId] || !oldEmails['' + contactLabelId][email.toLowerCase()]) {
                    person.emails.push({
                        email: email,
                        isDefault: needsDefault,
                        contactLabelId: contactLabelId
                    });
                    needsDefault = false;
                    newEmails = true;
                }
            });
        }
    });
    if (!newEmails) {
        delete person['emails'];
    }
    Object.keys(person).forEach(key => {
        if (key.substr(0, EMAILS_LENGTH + 1) === 'emails[') {
            delete person[key];
        }
    });
    return person;
}

function renamePrivacyAgreementFields(fieldKey) {
    if (fieldKey === 'privacyPolicyAgreementDate') {
        return 'privacyPolicyAgreement.date';
    }
    if (fieldKey === 'privacyPolicyAgreementTypeId') {
        return 'privacyPolicyAgreement.typeId';
    }
    if (fieldKey === 'privacyPolicyAgreementWhoId') {
        return 'privacyPolicyAgreement.whoId';
    }
    return fieldKey;
}

function getRelationshipTypesMap(req, forceFetch = false) {
    const relationshipTypes = {};
    if (!forceFetch && req.client.relationshipTypes) {
        return Promise.resolve(req.client.relationshipTypes);
    }
    return client.get(req, req.client, '/person/masterdata').then(masterdata => {
        masterdata.relationshipTypes.forEach(relationshipType => {
            if (relationshipType.name === 'duplicatecheck.name' || relationshipType.name === 'noduplicate.name') {
                return;
            }
            if (relationshipType.degreeNameA === relationshipType.degreeNameB) {
                relationshipType.sameDegree = true;
            }
            relationshipTypes[relationshipType.id] = relationshipType;
        });
        req.client.relationshipTypes = relationshipTypes;
        return relationshipTypes;
    });
}

function getFieldMap(req) {
    const personFieldCategoryCodes = ['f_address', 'f_church', 'f_category', 'f_dep', 'f_datasecurity'];
    const requiredFields = ['lastName'];
    const createDefaultsFields = ['statusId', 'campusId', 'departmentIds'];
    const privacyPolicyFields = [
        'privacyPolicyAgreementDate',
        'privacyPolicyAgreementTypeId',
        'privacyPolicyAgreementWhoId'
    ];
    let contactLabels = null;
    return client
        .get(req, req.client, '/contactlabels')
        .then(result => {
            contactLabels = result;
            return client.get(req, req.client, '/fields');
        })
        .then(fields => {
            let fieldMap = {};
            fields
                .filter(field => {
                    let fieldCategoryIndex = personFieldCategoryCodes.indexOf(field.fieldCategoryCode);
                    field.fieldCategoryIndex = fieldCategoryIndex;
                    return fieldCategoryIndex >= 0 && field.isActive === '1';
                })
                .forEach(field => {
                    field.canBeIncomplete = false;
                    if (field.key === 'departmentIds') {
                        field.fieldTypeCode = 'multiselect';
                    }
                    if (field.fieldTypeCode === 'date') {
                        field.length = 20;
                        if (field.key !== 'privacyPolicyAgreementDate') {
                            field.canBeIncomplete = true;
                        }
                    }
                    if (field.fieldTypeCode === null) {
                        field.length = 11;
                    }
                    if (field.key === 'email') {
                        contactLabels.forEach(contactLabel => {
                            fieldMap['emails[' + contactLabel.id + ']'] = {
                                key: 'emails[' + contactLabel.id + ']',
                                name: 'emails',
                                nameAddendum: contactLabel.name,
                                fieldTypeCode: 'multi', // several values, separated by ;
                                required: false,
                                length: 50, // length of a single value
                                createDefaults: false,
                                options: [],
                                nullable: false,
                                nooverwrite: false,
                                canBeIncomplete: false,
                                extendOnly: true, // if true, new values are added to existing ones
                                ignoreCase: true,
                                matchingOnly: false
                            };
                            if (contactLabel.isDefault) {
                                fieldMap['emails[' + contactLabel.id + ']'].isDefaultEmailField = true;
                            }
                        });
                    }
                    fieldMap[renamePrivacyAgreementFields(field.key)] = {
                        key: renamePrivacyAgreementFields(field.key),
                        name: field.name,
                        // nameAddendum: null,
                        fieldTypeCode: field.fieldTypeCode,
                        required:
                            requiredFields.indexOf(field.key) >= 0 && privacyPolicyFields.indexOf(field.key) === -1, // if true: this field needs to be mapped
                        length: field.length,
                        createDefaults: createDefaultsFields.indexOf(field.key) >= 0, // if true, configure create default for this fields
                        options: field.options,
                        nullable: field.nullable,
                        nooverwrite:
                            ['guid', 'email'].includes(field.key) || privacyPolicyFields.indexOf(field.key) >= 0, // if true, filled field can not be overwritten
                        canBeIncomplete: field.canBeIncomplete, // if true, date field can contain XX
                        extendOnly: false,
                        ignoreCase: field.key === 'email',
                        matchingOnly: field.key === 'email' // if true, field is only used for matching and can not be mapped in Sync frontend
                    };
                });
            return fieldMap;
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
        // For a new adapter: adjust the fields for matching here
        // Only keys that exist in both adapters will be considered
        return res.status(statusCodes.OK).json({
            data: [
                {
                    key: 'guid',
                    fields: ['guid']
                },
                {
                    key: 'firstName+lastName,optigemId',
                    fields: ['firstName+lastName', 'optigemId']
                },
                {
                    key: 'firstName+lastName,email,birthday',
                    fields: ['firstName+lastName', 'email', 'birthday']
                },
                {
                    key: 'firstName+lastName,email',
                    fields: ['firstName+lastName', 'email']
                },
                {
                    key: 'firstName+lastName,birthday',
                    fields: ['firstName+lastName', 'birthday']
                },
                {
                    key: 'rufname+lastName,birthday',
                    fields: ['firstName+lastName', 'birthday']
                },
                {
                    key: 'lastName,email,birthday',
                    fields: ['lastName', 'email', 'birthday']
                },
                {
                    key: 'lastName,birthday',
                    fields: ['lastName', 'birthday']
                },
                {
                    key: 'firstName+lastName',
                    fields: ['firstName+lastName']
                },
                {
                    key: 'rufname+lastName',
                    fields: ['firstName+lastName']
                },
                {
                    // This key is used to prevent a match if these fields are filled and different
                    key: 'noMatchIfTheseFieldsAreFilledAndDifferent', // special key
                    fields: ['birthday']
                }
            ]
        });
    },

    getMapping: (req, res) => {
        // For a new adapter: adjust the fetching for person mappings here
        let foundFieldGuid = false;
        getFieldMap(req)
            .then(fieldMap => {
                return Object.values(fieldMap)
                    .sort((fieldA, fieldB) => {
                        if (fieldA.fieldCategoryIndex < fieldB.fieldCategoryIndex) {
                            return -1;
                        }
                        if (fieldA.fieldCategoryIndex > fieldB.fieldCategoryIndex) {
                            return 1;
                        }
                        if (parseInt(fieldA.sortKey) < parseInt(fieldB.sortKey)) {
                            return -1;
                        }
                        if (parseInt(fieldA.sortKey) > parseInt(fieldB.sortKey)) {
                            return 1;
                        }
                        return 0;
                    })
                    .map(field => {
                        if (field.key === 'guid') {
                            foundFieldGuid = true;
                        }
                        return field;
                    });
            })
            .then(fields => {
                if (!foundFieldGuid) {
                    fields.unshift({
                        key: 'guid',
                        name: 'guid',
                        // nameAddendum: null,
                        fieldTypeCode: 'text',
                        required: false,
                        length: 36,
                        createDefaults: false,
                        options: [],
                        nullable: true,
                        nooverwrite: true,
                        canBeIncomplete: false,
                        extendOnly: false,
                        matchingOnly: false
                    });
                }
                return client.getAll(req, req.client, '/groups?include[]=roles').then(groups => {
                    const options = groups.map(group => {
                        return {
                            id: group.id,
                            name: group.name,
                            roles: group.roles
                                .filter(role => {
                                    return role.isActive;
                                })
                                .map(role => {
                                    return {
                                        id: role.groupTypeRoleId,
                                        name: role.name
                                    };
                                })
                        };
                    });
                    fields.push({
                        key: 'groups',
                        name: 'groups',
                        fieldTypeCode: 'member',
                        required: false,
                        length: 11,
                        createDefaults: false,
                        options: options,
                        nullable: true,
                        nooverwrite: false,
                        canBeIncomplete: false,
                        extendOnly: false,
                        matchingOnly: false,
                        memberI18nKey: 'role.in.x'
                    });
                    return fields;
                });
            })
            .then(fields => {
                return client.get(req, req.client, '/person/masterdata').then(masterdata => {
                    const groupTypes = {};
                    masterdata.groupTypes.forEach(groupType => (groupTypes[groupType.id] = groupType));
                    fields.push({
                        key: 'groupTypeRoleIds',
                        name: 'grouptype.role',
                        fieldTypeCode: 'multiselect',
                        required: false,
                        length: 11,
                        createDefaults: false,
                        options: masterdata.roles
                            .filter(role => {
                                return groupTypes[role.groupTypeId];
                            })
                            .map(role => {
                                return { id: role.id, name: groupTypes[role.groupTypeId].name + ' - ' + role.name };
                            }),
                        noMapping: true
                    });
                    const relationshipTypes = {};
                    masterdata.relationshipTypes.forEach(relationshipType => {
                        if (
                            relationshipType.name === 'duplicatecheck.name' ||
                            relationshipType.name === 'noduplicate.name'
                        ) {
                            return;
                        }
                        if (relationshipType.degreeNameA === relationshipType.degreeNameB) {
                            relationshipTypes[relationshipType.degreeNameA] = relationshipType.id + 'AB';
                        } else {
                            relationshipTypes[relationshipType.degreeNameB] = relationshipType.id + 'B';
                            relationshipTypes[relationshipType.degreeNameA] = relationshipType.id + 'A';
                        }
                    });
                    Object.keys(relationshipTypes).forEach(degreeName => {
                        fields.push({
                            key: 'relationships[' + relationshipTypes[degreeName] + ']',
                            name: 'relations',
                            nameAddendum: degreeName,
                            fieldTypeCode: 'domainTypeReference',
                            referenceType: 'person',
                            required: false,
                            length: 200,
                            createDefaults: false,
                            options: [],
                            nullable: true,
                            nooverwrite: false,
                            canBeIncomplete: false,
                            extendOnly: false,
                            matchingOnly: false
                        });
                    });
                    return fields;
                });
            })
            .then(fields => {
                logger.info('[' + req.reqId + '] returning ' + fields.length + ' mappings.');
                return res.status(statusCodes.OK).json({
                    data: fields
                });
            })
            .catch(
                /* istanbul ignore next */ error => {
                    handleError(req, res, 'Error fetching person mappings', error);
                }
            );
    },

    getObjects: (req, res) => {
        // For a new adapter: adjust the fetching of persons here
        let fieldMap = null;
        const query = req.query.ids ? '&' + queryParameterFromArray('ids', req.query.ids) : '';
        getFieldMap(req)
            .then(result => {
                fieldMap = result;
                let promise = null;
                if (req.query.page || req.query.limit) {
                    const limit = req.query.limit ? req.query.limit : MAX_LIMIT;
                    promise = client.get(
                        req,
                        req.client,
                        '/persons?page=' + (req.query.page ? req.query.page : 1) + '&limit=' + limit + query
                    );
                } else {
                    promise = client.getAll(
                        req,
                        req.client,
                        '/persons' + (query ? '?' + query : ''),
                        maxPersonsPerPage
                    );
                }
                return promise;
            })
            .then(persons => {
                return getRelationshipTypesMap(req, true).then(relationshipTypes => {
                    return Promise.resolve()
                        .then(() => {
                            return client.get(req, req.client, '/persons/relationships').catch(err => {
                                if (err.message.startsWith('{"status":400')) {
                                    return [];
                                }
                                throw err;
                            });
                        })
                        .then(relationships => {
                            const personsRelationshipsMap = {};
                            persons.forEach(person => {
                                personsRelationshipsMap[person.id] = {};
                                Object.keys(relationshipTypes).forEach(relationshipTypeId => {
                                    const relationshipType = relationshipTypes[relationshipTypeId];
                                    if (relationshipType.sameDegree) {
                                        personsRelationshipsMap[person.id][
                                            'relationships[' + relationshipTypeId + 'AB]'
                                        ] = [];
                                    } else {
                                        personsRelationshipsMap[person.id][
                                            'relationships[' + relationshipTypeId + 'A]'
                                        ] = [];
                                        personsRelationshipsMap[person.id][
                                            'relationships[' + relationshipTypeId + 'B]'
                                        ] = [];
                                    }
                                });
                            });
                            relationships.forEach(relationship => {
                                const relationshipType = relationshipTypes[relationship.relationshipType.id];
                                if (relationshipType) {
                                    const fieldNameB =
                                        'relationships[' +
                                        relationshipType.id +
                                        (relationshipType.sameDegree ? 'AB]' : 'B]');
                                    if (personsRelationshipsMap[relationship.personAId]) {
                                        personsRelationshipsMap[relationship.personAId][fieldNameB].push(
                                            relationship.personBId
                                        );
                                    }
                                    const fieldNameA =
                                        'relationships[' +
                                        relationshipType.id +
                                        (relationshipType.sameDegree ? 'AB]' : 'A]');
                                    if (personsRelationshipsMap[relationship.personBId]) {
                                        personsRelationshipsMap[relationship.personBId][fieldNameA].push(
                                            relationship.personAId
                                        );
                                    }
                                }
                            });
                            return persons.map(person => {
                                Object.keys(personsRelationshipsMap[person.id]).forEach(fieldName => {
                                    if (personsRelationshipsMap[person.id][fieldName].length > 0) {
                                        const s = new Set(personsRelationshipsMap[person.id][fieldName]);
                                        const unique = [...s];
                                        person[fieldName] = unique.sort().join(';');
                                    } else {
                                        person[fieldName] = null;
                                    }
                                });
                                return person;
                            });
                        });
                });
            })
            .then(persons => {
                return persons.map(person => {
                    let copy = { ...person };
                    return transformPerson(copy, fieldMap);
                });
            })
            .then(persons => {
                return getGroupMembers(req, req.client, true).then(groups => {
                    persons.forEach(person => {
                        person.groups = groups[person.id] ? groups[person.id] : [];
                        person.groups = person.groups.filter(group => {
                            if (
                                group.lastChange &&
                                moment(group.lastChange).isAfter(moment(person.meta.modifiedDate))
                            ) {
                                person.meta.modifiedDate = group.lastChange;
                            }
                            let active =
                                group.roleId != -1 &&
                                (group.groupMemberStatus === undefined || group.groupMemberStatus === 'active');
                            return active;
                        });
                        person.groupTypeRoleIds = groups[person.id]
                            ? groups[person.id].map(member => member.roleId)
                            : [];
                    });
                    return persons;
                });
            })
            .then(persons => {
                logger.info('[' + req.reqId + '] returning ' + persons.length + ' persons.');
                return res.status(statusCodes.OK).json({
                    data: persons
                });
            })
            .catch(error => {
                handleError(req, res, 'Error fetching persons', error);
            });
    },

    post: (req, res) => {
        // For a new adapter: adjust the creation of persons here
        let groups = req.body.groups;
        let fieldMap = null;
        getFieldMap(req)
            .then(result => {
                fieldMap = result;
                return client.post(
                    req,
                    req.client,
                    '/persons?without_privacy_policy_agreement=true&force=true',
                    transformParametersForPersonPost({ ...req.body }, fieldMap, null)
                );
            })
            .then(person => {
                if (groups) {
                    return adjustGroupMembershipsForPerson(req, req.client, groups, person);
                }
                person.groups = [];
                return person;
            })
            .then(person => {
                if (personHasRelationshipChanges(req.body)) {
                    return adjustRelationshipsForPerson(req, req.client, req.body, person);
                }
                return getRelationshipTypesMap(req).then(relationshipTypes => {
                    Object.keys(relationshipTypes).forEach(relationshipTypeId => {
                        if (relationshipTypes[relationshipTypeId].sameDegree) {
                            person['relationships[' + relationshipTypeId + 'AB]'] = null;
                        } else {
                            person['relationships[' + relationshipTypeId + 'A]'] = null;
                            person['relationships[' + relationshipTypeId + 'B]'] = null;
                        }
                    });
                    return person;
                });
            })
            .then(person => {
                logger.info('[' + req.reqId + '] created person #' + person.id);
                return res.status(statusCodes.OK).json(transformPerson(person, fieldMap));
            })
            .catch(error => {
                handleError(req, res, 'Error creating person', error);
            });
    },

    patch: (req, res) => {
        // For a new adapter: adjust the update of persons here
        let bodyGroups = req.body.groups;
        let fieldMap = null;
        getFieldMap(req)
            .then(result => {
                fieldMap = result;
                if (personHasEmailChanges(req.body)) {
                    return client.get(req, req.client, '/persons/' + req.params.objectId);
                }
                return null;
            })
            .then(oldPerson => {
                let parametersForPatch = transformParametersForPersonPatch({ ...req.body }, fieldMap, oldPerson);
                if (Object.keys(parametersForPatch).length > 0) {
                    return client.patch(req, req.client, '/persons/' + req.params.objectId, parametersForPatch);
                }
                return client.get(req, req.client, '/persons/' + req.params.objectId);
            })
            .then(person => {
                if (bodyGroups) {
                    return adjustGroupMembershipsForPerson(req, req.client, bodyGroups, person);
                }
                return getGroupMembers(req, req.client).then(groups => {
                    person.groups = groups[person.id] ? groups[person.id] : [];
                    person.groups = person.groups.filter(group => {
                        let active =
                            group.roleId != -1 &&
                            (group.groupMemberStatus === undefined || group.groupMemberStatus === 'active');
                        return active;
                    });
                    return person;
                });
            })
            .then(person => {
                return adjustRelationshipsForPerson(req, req.client, req.body, person);
            })
            .then(person => {
                logger.info('[' + req.reqId + '] patched person #' + req.params.objectId);
                return res.status(statusCodes.OK).json(transformPerson(person, fieldMap));
            })
            .catch(error => {
                handleError(req, res, 'Error updating person', error);
            });
    },

    delete: (req, res) => {
        // For a new adapter: adjust the deletion of the person here
        client
            .delete(req, req.client, '/persons/' + req.params.objectId)
            .then(() => {
                logger.info('[' + req.reqId + '] deleted person #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error deleting person', error);
            });
    },

    archive: (req, res) => {
        // For a new adapter: adjust the archiving of the person here
        client
            .post(req, req.client, '/persons/' + req.params.objectId + '/archive', { archived: true })
            .then(() => {
                logger.info('[' + req.reqId + '] archived person #' + req.params.objectId);
                return res.status(statusCodes.DELETED).send();
            })
            .catch(error => {
                handleError(req, res, 'Error archiving person', error);
            });
    }
};
