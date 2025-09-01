'use strict';

// For a new adapter: adjust the import of the specific client code here
import clientForBananas from './clientForBananaBrands.js';
import myBananaBrandController from './domains/myBananaBrandController.js';

export default {
    getInfo: () => {
        // For a new adapter: adjust the translation keys here
        return {
            name: 'sync.adapter.bananas.name',
            description: 'sync.adapter.bananas.description',
            detailDescription: 'sync.adapter.bananas.detail.description'
        };
    },

    getLogo: () => {
        // For a new adapter: adjust the url to the logo here
        // The url must be accessible without authentication.
        // The logo will be shown in the sync adapter overview in ChurchTools.
        // data.url could be an individual logo/image according to the given connection headers, or the same as data.genericUrl
        // data.genericUrl is a generic logo that fits to the external system
        // Example: for ChurchTools, url would point to the logo of the connected ChurchTools instance, while genericUrl would point to the generic ChurchTools logo
        return {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9b/Cavendish_Banana_DS.jpg/500px-Cavendish_Banana_DS.jpg',
            genericUrl:
                'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9b/Cavendish_Banana_DS.jpg/500px-Cavendish_Banana_DS.jpg'
        };
    },

    getExternalSystemIdentificationHeaderName: () => {
        // For a new adapter: adjust the header, that identifies the external system (here: x_es_api_uri for the base uri)
        return 'x_es_api_uri';
    },

    getConnectionHeaders: () => {
        // For a new adapter: adjust the needed connection headers here
        return [
            {
                header: 'X_ES_API_URI', // header name
                type: 'uri', // type uri: input field for a URI, password: input field for a password; default: text input field
                name: 'sync.adapter.bananas.api-uri.name', // translation key for the name of the input field
                description: 'sync.adapter.bananas.api-uri.description', // if set, a description is shown below the input field
                default: 'https://demo.bananas.example' // default value for the input field
            },
            {
                header: 'X_ES_AUTH', // header name
                type: 'password', // type uri: input field for a URI, password: input field for a password; default: text input field
                name: 'sync.adapter.bananas.api-token.name', // translation key for the name of the input field
                description: 'sync.adapter.bananas.api-token.description' // if set, a description is shown below the input field
            }
        ];
    },

    getDomainTypes: (req) => {
        // For a new adapter: adjust here, which domain types and capabilities the external system supports
        // req.client can be used to make requests to the external system
        const data = {};
        data.bananabrand = {
            get: true, // this should be set for all domain types
            filter: true, // if set to true, the external system supports filtering data by POST /api/bananabrand/filtered
            create: true, // if set to true, the external system supports creating new data by POST /api/bananabrand
            update: true, // if set to true, the external system supports updating existing data by PUT /api/bananabrand/{id}
            patch: false, // if set to true, the external system supports updating existing data by PATCH /api/bananabrand/{id}
            delete: true, // if set to true, the external system supports deleting existing data by DELETE /api/bananabrand/{id}
            archive: false, // if set to true, the external system supports archiving existing data by DELETE /api/bananabrand/{id}/archive
            meta: false, // if set to true, the external system supports meta data for the domain type (created date/pid), modified date/pid)
            infoI18nKey: undefined, // translation key for the info text in the UI, e.g. 'sync.adapter.bananabrand.info',
            controller: myBananaBrandController // the controller that handles the domain type, e.g. myBananaBrandController
        };
        // add more domain types here as needed

        // add checks for rights here as needed
        // either remove domain types from data completely, if there are no rights at all, or
        // set any of these special flags:
        //   data.bananabrand.create_missing_rights = true;
        //   data.bananabrand.update_missing_rights = true;
        //   data.bananabrand.delete_missing_rights = true;
        //   data.bananabrand.archive_missing_rights = true;

        return data;
    },

    createClient: headers => {
        // For a new adapter: adjust here, how the client for the external system is created
        return new clientForBananas.Client(headers);
    }
};
